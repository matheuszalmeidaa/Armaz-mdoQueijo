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
import { MIN_SENHA_MESTRA, senhaBloqueada } from "@/lib/senhas";
import { normalizarLogin } from "@/lib/login";
import { COOKIE_PERFIL } from "@/lib/permissoes";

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
  const visivel = {
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge: duracao,
  };
  // (o Next já codifica o valor do cookie — não codificar de novo)
  res.cookies.set(COOKIE_USER, usuario.nome, visivel);
  // Só para o menu mostrar as telas certas; quem decide o acesso é o servidor.
  res.cookies.set(COOKIE_PERFIL, usuario.perfil, visivel);
  return res;
}

export async function POST(request: Request) {
  const chave = `login:${ipDe(request)}`;
  const bloqueio = estourou(chave, MAX_TENTATIVAS);
  if (bloqueio) return muitasTentativas(bloqueio);

  const body = await request.json().catch(() => ({}));
  // Login = nome e sobrenome (sem acento/maiúsculas); quem foi cadastrado com
  // email continua entrando pelo email.
  const bruto = typeof body?.login === "string" ? body.login : typeof body?.email === "string" ? body.email : "";
  const login = normalizarLogin(bruto.slice(0, 200));
  const senha = typeof body?.senha === "string" ? body.senha.slice(0, 200) : "";
  const lembrar = Boolean(body?.lembrar);

  if (!senha) return NextResponse.json({ ok: false }, { status: 401 });
  if (!sessaoDisponivel())
    return NextResponse.json({ ok: false, motivo: "indisponivel" }, { status: 503 });

  const padrao = senhaBloqueada(senha);
  // O banco chegou a conferir o login? (falha de rede não tem código de erro)
  let bancoRespondeu = false;

  if (!padrao) {
    // 1) Usuário do banco
    // (com o banco sabidamente fora do ar, vai direto para a senha de
    // emergência — sem deixar o dono esperando a rede desistir)
    const db = getSupabaseAdmin();
    if (db && login && !bancoForaDoAr()) {
      try {
        const { data, error } = await db
          .rpc("verificar_login", { p_email: login, p_senha: senha })
          .abortSignal(AbortSignal.timeout(5000));
        bancoRespondeu = !error || Boolean(error.code);
        if (!error && Array.isArray(data) && data.length > 0) {
          zerarLimite(chave);
          return abrirSessao(
            {
              id: String(data[0].id ?? login),
              nome: data[0].nome ?? "Usuário",
              perfil: data[0].perfil ?? "Vendedor",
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
      emergencia.length >= MIN_SENHA_MESTRA &&
      !senhaBloqueada(emergencia) &&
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
  // Quando o login não pôde ser conferido (em branco ou banco fora do ar), só a
  // senha mestra entra: diz o que impede, em vez de "nome ou senha incorretos".
  const soMestra = !bancoRespondeu;
  let motivo: string | undefined;
  if (padrao) motivo = "senha_padrao";
  else if (soMestra && !emergencia) motivo = "sem_senha";
  else if (soMestra && emergencia.length < MIN_SENHA_MESTRA) motivo = "senha_curta";
  else if (login && !bancoRespondeu) motivo = "banco_fora";
  return NextResponse.json({ ok: false, ...(motivo ? { motivo } : {}) }, { status: 401 });
}
