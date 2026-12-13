import { NextResponse } from "next/server";
import { bancoForaDoAr, getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, ipDe, limitar, muitasTentativas, texto, UUID_RE } from "@/lib/guarda";
import { esquecerUsuario } from "@/lib/equipe-servidor";
import { problemaDaSenha } from "@/lib/senhas";
import { PERFIS, type Perfil } from "@/lib/permissoes";
import { respostaDoErro } from "../erros";

export const dynamic = "force-dynamic";

// PATCH /api/equipe/[id] — troca nome, senha ou ativa/desativa.
// Trocar a senha ou desativar encerra as sessões abertas dessa pessoa.
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const l = limitar(`equipe:${ipDe(request)}`, 20, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  const { id } = await params;
  if (!UUID_RE.test(id))
    return NextResponse.json({ error: "Pessoa não encontrada." }, { status: 404 });

  const db = getSupabaseAdmin();
  if (!db || bancoForaDoAr())
    return NextResponse.json({ error: "O banco está fora do ar agora." }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b) return NextResponse.json({ error: "Pedido inválido." }, { status: 400 });

  const nome = typeof b.nome === "string" ? texto(b.nome, 80) : "";
  const senha = typeof b.senha === "string" ? b.senha : null;
  const ativo = typeof b.ativo === "boolean" ? b.ativo : null;
  const perfil = b.perfil === undefined ? null : (b.perfil as Perfil);
  if (perfil !== null && !PERFIS.includes(perfil))
    return NextResponse.json({ error: "Perfil inválido." }, { status: 400 });
  if (!nome && senha === null && ativo === null && perfil === null)
    return NextResponse.json({ error: "Nada para mudar." }, { status: 400 });

  if (perfil !== null && id === g.sessao.sub)
    return NextResponse.json(
      { error: "Você não pode mudar o seu próprio perfil. Peça a outra pessoa da equipe." },
      { status: 400 }
    );

  if (ativo === false && id === g.sessao.sub)
    return NextResponse.json(
      { error: "Você não pode desativar a si mesmo. Peça a outra pessoa da equipe." },
      { status: 400 }
    );

  if (senha !== null) {
    const { data: pessoa } = await db.from("usuarios").select("email").eq("id", id).maybeSingle();
    const problema = problemaDaSenha(senha, pessoa?.email ?? "");
    if (problema) return NextResponse.json({ error: problema }, { status: 400 });
  }

  const { error } = await db.rpc("painel_alterar_usuario", {
    p_id: id, p_nome: nome || null, p_senha: senha, p_ativo: ativo, p_perfil: perfil,
  });
  esquecerUsuario(id);
  if (error) {
    const r = respostaDoErro(error);
    return NextResponse.json(r, { status: r.status });
  }
  return NextResponse.json({ ok: true, voceSaiu: senha !== null && id === g.sessao.sub });
}
