import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ehAdmin, exigirAdmin, SEM_CACHE, UUID_RE } from "@/lib/guarda";
import { montarAlteracao, pedidoPublico } from "@/lib/pedido-servidor";
import { avisarMudanca } from "@/lib/ao-vivo-servidor";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

// GET /api/pedidos/[id] — um pedido.
// - Painel (com login): o pedido completo.
// - Qualquer outra pessoa com o link: só o andamento (número, status, modo).
//   Nome, telefone, endereço, itens e valores NÃO saem daqui.
export async function GET(request: Request, { params }: Ctx) {
  const { id } = await params;
  if (!UUID_RE.test(id))
    return NextResponse.json({ error: "pedido não encontrado" }, { status: 404 });

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ pedido: null, semBanco: true });

  const { data, error } = await db.from("pedidos").select("*").eq("id", id).maybeSingle();
  if (error || !data)
    return NextResponse.json({ error: "pedido não encontrado" }, { status: 404 });

  if (await ehAdmin(request))
    return NextResponse.json({ pedido: data }, { headers: SEM_CACHE });
  return NextResponse.json(
    { pedido: pedidoPublico(data), publico: true },
    { headers: SEM_CACHE }
  );
}

// PATCH /api/pedidos/[id] — o painel altera status, pagamento, itens...
export async function PATCH(request: Request, { params }: Ctx) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const { id } = await params;
  if (!UUID_RE.test(id))
    return NextResponse.json({ error: "pedido não encontrado" }, { status: 404 });
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object")
    return NextResponse.json({ error: "corpo inválido" }, { status: 400 });

  const patch = montarAlteracao(b as Record<string, unknown>);
  if (!Object.keys(patch).length)
    return NextResponse.json({ error: "nada para atualizar" }, { status: 400 });

  const { data, error } = await db
    .from("pedidos")
    .update(patch)
    .eq("id", id)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  avisarMudanca(id); // a página de acompanhamento e o painel atualizam na hora
  return NextResponse.json({ pedido: data }, { headers: SEM_CACHE });
}

// DELETE /api/pedidos/[id] — o painel exclui/cancela um pedido.
export async function DELETE(request: Request, { params }: Ctx) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const { id } = await params;
  if (!UUID_RE.test(id))
    return NextResponse.json({ error: "pedido não encontrado" }, { status: 404 });
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const { error } = await db.from("pedidos").delete().eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  avisarMudanca(id);
  return NextResponse.json({ ok: true });
}
