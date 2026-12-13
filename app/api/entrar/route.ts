import { NextResponse } from "next/server";
import { createHash, timingSafeEqual } from "node:crypto";
import { bancoForaDoAr, getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  assinarSessao,
  COOKIE_ADMIN,
  COOKIE_USER,
  opcoesCookie,
  sessaoDisponivel,
} from "@/lib/sessao";
import { estourou, ipDe, limitar, muitasTentativas, zerarLimite } from "@/lib/guarda";

export const dynamic = "force-dynamic";

// Login do painel.
// 1) Usuário cadastrado no banco (tabela `usuarios`, senha com hash/pgcrypto).
// 2) Senha de emergência: variável ADMIN_SENHA (na Vercel), para o dono não
//    ficar trancado se o banco estiver fora.
//
// NÃO existe senha padrão. Sem ADMIN_SENHA forte e sem usuário no banco,
// ninguém entra — a porta fica fechada, nunca aberta.

const MAX_TENTATIVAS = 6; // por IP
const JANELA_MS = 10 * 60 * 1000;
const MIN_SENHA_EMERGENCIA = 12;

// Senhas que já foram públicas (inclusive a antiga senha padrão do projeto) ou
// óbvias demais: recusadas sempre, mesmo que estejam cadastradas em algum lugar.
const SENHAS_BLOQUEADAS = new Set([
  "armazem",
  "armazém",
  "armazemdoqueijo",
  "admin",
  "administrador",
  "queijo",
  "senha",
  "password",
  "123456",
  "12345678",
  "123456789",
]);

function iguais(a: string, b: string): boolean {
  // Compara os hashes em tempo constante (não vaza nada pelo tempo de resposta).
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function abrirSessao(
  usuario: { id: string; nome: string; perfil: string },
  lembrar: boolean
) {
  const duracao = lembrar ? 60 * 60 * 24 * 30 : 60 * 60 * 12;
  const token = await assinarSessao(
    { tipo: "admin", sub: usuario.id, nome: usuario.nome, perfil: usuario.perfil },
    duracao
  );
  if (!token)
    return NextResponse.json({ ok: false, motivo: "indisponivel" }, { status: 503 });

  const res = NextResponse.json({ ok: true, nome: usuario.nome });
  res.cookies.set(COOKIE_ADMIN, token, opcoesCookie(duracao));
  // Só o nome, para a tela mostrar quem entrou — não dá acesso a nada.
  res.cookies.set(COOKIE_USER, encodeURIComponent(usuario.nome), {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: duracao,
  });
  return res;
}

export async function POST(request: Request) {
  const chave = `login:${ipDe(request)}`;
  const bloqueio = estourou(chave, MAX_TENTATIVAS);
  if (bloqueio) return muitasTentativas(bloqueio);

  const body = await request.json().catch(() => ({}));
  const email =
    typeof body?.email === "string" ? body.email.trim().slice(0, 200) : "";
  const senha = typeof body?.senha === "string" ? body.senha.slice(0, 200) : "";
  const lembrar = Boolean(body?.lembrar);

  if (!senha) return NextResponse.json({ ok: false }, { status: 401 });
  if (!sessaoDisponivel())
    return NextResponse.json({ ok: false, motivo: "indisponivel" }, { status: 503 });

  const padrao = SENHAS_BLOQUEADAS.has(senha.trim().toLowerCase());

  if (!padrao) {
    // 1) Usuário do banco
    // (com o banco sabidamente fora do ar, vai direto para a senha de
    // emergência — sem deixar o dono esperando a rede desistir)
    const db = getSupabaseAdmin();
    if (db && email && !bancoForaDoAr()) {
      try {
        const { data, error } = await db
          .rpc("verificar_login", { p_email: email, p_senha: senha })
          .abortSignal(AbortSignal.timeout(5000));
        if (!error && Array.isArray(data) && data.length > 0) {
          zerarLimite(chave);
          return abrirSessao(
            {
              id: String(data[0].id ?? email),
              nome: data[0].nome ?? "Usuário",
              perfil: data[0].perfil ?? "Operador",
            },
            lembrar
          );
        }
      } catch {
        // banco fora: cai na senha de emergência
      }
    }

    // 2) Senha de emergência (só vale se for forte)
    const emergencia = process.env.ADMIN_SENHA ?? "";
    if (
      emergencia.length >= MIN_SENHA_EMERGENCIA &&
      !SENHAS_BLOQUEADAS.has(emergencia.trim().toLowerCase()) &&
      iguais(senha, emergencia)
    ) {
      zerarLimite(chave);
      return abrirSessao(
        { id: "dono", nome: "Administrador", perfil: "Administrador" },
        lembrar
      );
    }
  }

  // Falhou: conta a tentativa e responde devagar (freia força bruta).
  const l = limitar(chave, MAX_TENTATIVAS, JANELA_MS);
  await esperar(450 + Math.floor(Math.random() * 250));
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  // Ajuda o dono a entender por que não entra (não ajuda um invasor: nesses
  // casos ninguém entra de jeito nenhum).
  const emergencia = process.env.ADMIN_SENHA ?? "";
  let motivo: string | undefined;
  if (padrao) motivo = "senha_padrao";
  else if (!email && !emergencia) motivo = "sem_senha";
  else if (!email && emergencia.length < MIN_SENHA_EMERGENCIA) motivo = "senha_curta";
  return NextResponse.json({ ok: false, ...(motivo ? { motivo } : {}) }, { status: 401 });
}
