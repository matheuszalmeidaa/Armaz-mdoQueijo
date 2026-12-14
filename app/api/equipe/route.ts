import { NextResponse } from "next/server";
import { bancoForaDoAr, getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, ipDe, limitar, muitasTentativas, SEM_CACHE, texto } from "@/lib/guarda";
import { problemaDaSenha } from "@/lib/senhas";
import { PERFIS, type Perfil } from "@/lib/permissoes";
import { respostaDoErro } from "./erros";
import { loginValido, normalizarLogin } from "@/lib/login";

export const dynamic = "force-dynamic";

// GET /api/equipe — quem tem acesso ao painel (nunca devolve a senha nem o hash).
export async function GET(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db || bancoForaDoAr())
    return NextResponse.json(
      { equipe: [], eu: g.sessao.sub, semBanco: true },
      { status: 503, headers: SEM_CACHE }
    );

  const [{ data, error }, perfis] = await Promise.all([
    db.from("usuarios").select("id, nome, login, email, ativo, criado_em, perfil_id").order("criado_em", { ascending: true }),
    db.from("perfis").select("id, nome"),
  ]);
  if (error) {
    // Coluna "login" ainda não existe: falta rodar a etapa 8 nova.
    const r =
      error.code === "42703"
        ? { status: 503, motivo: "sem_etapa_8", error: "Falta rodar a etapa 8 (equipe) no Supabase." }
        : respostaDoErro(error);
    return NextResponse.json({ ...r, equipe: [], eu: g.sessao.sub }, { status: r.status, headers: SEM_CACHE });
  }
  const nomePerfil = new Map((perfis.data ?? []).map((p: { id: string; nome: string }) => [p.id, p.nome]));
  const equipe = (data ?? []).map(({ perfil_id, ...p }: { perfil_id: string | null } & Record<string, unknown>) => ({
    ...p,
    perfil: (perfil_id && nomePerfil.get(perfil_id)) || "Vendedor",
  }));

  // A etapa 8 (versão com login por nome) já rodou? Chama a função com campos
  // vazios: ela recusa ("nome vazio") sem gravar nada; sem a etapa, nem existe.
  const teste = await db.rpc("painel_criar_usuario", {
    p_nome: "", p_login: "", p_senha: "", p_perfil: "",
  });
  const etapa8 = !teste.error || !["PGRST202", "42883"].includes(teste.error.code ?? "");

  return NextResponse.json(
    { equipe, eu: g.sessao.sub, etapa8, perfis: PERFIS },
    { headers: SEM_CACHE }
  );
}

// POST /api/equipe — cria uma pessoa. A senha vira hash dentro do banco.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const l = limitar(`equipe:${ipDe(request)}`, 20, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  const db = getSupabaseAdmin();
  if (!db || bancoForaDoAr())
    return NextResponse.json({ error: "O banco está fora do ar agora." }, { status: 503 });

  const b = await request.json().catch(() => null);
  const nome = texto(b?.nome, 80).replace(/\s+/g, " ");
  const login = normalizarLogin(nome);
  const senha = typeof b?.senha === "string" ? b.senha : "";
  const perfil = b?.perfil as Perfil;
  if (!PERFIS.includes(perfil))
    return NextResponse.json({ error: "Escolha o perfil: Administrador ou Vendedor." }, { status: 400 });

  if (!nome) return NextResponse.json({ error: "Informe o nome e o sobrenome." }, { status: 400 });
  if (!loginValido(login))
    return NextResponse.json({ error: "Escreva o nome e o sobrenome (ex.: Maria Silva)." }, { status: 400 });
  const problema = problemaDaSenha(senha, nome);
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });

  const { data, error } = await db.rpc("painel_criar_usuario", {
    p_nome: nome, p_login: login, p_senha: senha, p_perfil: perfil,
  });
  if (error) {
    const r = respostaDoErro(error);
    return NextResponse.json(r, { status: r.status });
  }
  return NextResponse.json({ ok: true, id: data });
}
