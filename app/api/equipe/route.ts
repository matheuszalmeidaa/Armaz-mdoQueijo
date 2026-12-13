import { NextResponse } from "next/server";
import { bancoForaDoAr, getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, ipDe, limitar, muitasTentativas, SEM_CACHE, texto } from "@/lib/guarda";
import { problemaDaSenha } from "@/lib/senhas";
import { PERFIS, type Perfil } from "@/lib/permissoes";
import { EMAIL_RE, respostaDoErro } from "./erros";

export const dynamic = "force-dynamic";

const NADA = "00000000-0000-0000-0000-000000000000";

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
    db.from("usuarios").select("id, nome, email, ativo, criado_em, perfil_id").order("criado_em", { ascending: true }),
    db.from("perfis").select("id, nome"),
  ]);
  if (error) {
    const r = respostaDoErro(error);
    return NextResponse.json({ ...r, equipe: [], eu: g.sessao.sub }, { status: r.status, headers: SEM_CACHE });
  }
  const nomePerfil = new Map((perfis.data ?? []).map((p: { id: string; nome: string }) => [p.id, p.nome]));
  const equipe = (data ?? []).map(({ perfil_id, ...p }: { perfil_id: string | null } & Record<string, unknown>) => ({
    ...p,
    perfil: (perfil_id && nomePerfil.get(perfil_id)) || "Vendedor",
  }));

  // A etapa 8 (versão com perfil) já rodou? Testa a função com um id que não
  // existe — não muda nada no banco.
  const teste = await db.rpc("painel_alterar_usuario", {
    p_id: NADA, p_nome: null, p_senha: null, p_ativo: null, p_perfil: null,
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
  const nome = texto(b?.nome, 80);
  const email = texto(b?.email, 200).toLowerCase();
  const senha = typeof b?.senha === "string" ? b.senha : "";
  const perfil = b?.perfil as Perfil;
  if (!PERFIS.includes(perfil))
    return NextResponse.json({ error: "Escolha o perfil: Administrador ou Vendedor." }, { status: 400 });

  if (!nome) return NextResponse.json({ error: "Informe o nome." }, { status: 400 });
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: "Email inválido." }, { status: 400 });
  const problema = problemaDaSenha(senha, email);
  if (problema) return NextResponse.json({ error: problema }, { status: 400 });

  const { data, error } = await db.rpc("painel_criar_usuario", {
    p_nome: nome, p_email: email, p_senha: senha, p_perfil: perfil,
  });
  if (error) {
    const r = respostaDoErro(error);
    return NextResponse.json(r, { status: r.status });
  }
  return NextResponse.json({ ok: true, id: data });
}
