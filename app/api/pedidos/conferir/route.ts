import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ipDe, limitar, muitasTentativas, SEM_CACHE } from "@/lib/guarda";
import { lerLinhas } from "@/lib/catalogo-servidor";
import { conferirDisponibilidade, type ItemPedido } from "@/lib/disponibilidade";

export const dynamic = "force-dynamic";

// POST /api/pedidos/conferir — { itens: [{ produtoId, qtd }] }
// Chamado quando o cliente toca em "Fazer pedido": diz o que do carrinho
// esgotou, saiu do cardápio ou tem menos do que o pedido, com o catálogo e o
// estoque deste instante. Só devolve ids e quantidades dos produtos pedidos —
// nenhum dado de cliente entra nem sai daqui.
export async function POST(request: Request) {
  const l = limitar(`conferir:${ipDe(request)}`, 40, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);
  if (Number(request.headers.get("content-length") ?? 0) > 30_000)
    return NextResponse.json({ error: "pedido grande demais" }, { status: 413 });

  const b = (await request.json().catch(() => null)) as { itens?: unknown } | null;
  if (!b || !Array.isArray(b.itens))
    return NextResponse.json({ error: "itens ausentes" }, { status: 400 });
  const itens: ItemPedido[] = [];
  for (const x of b.itens.slice(0, 200)) {
    const it = x as { produtoId?: unknown; qtd?: unknown };
    const qtd = Number(it?.qtd);
    if (typeof it?.produtoId !== "string" || !it.produtoId || it.produtoId.length > 160) continue;
    if (!Number.isFinite(qtd) || qtd <= 0 || qtd > 10_000) continue;
    itens.push({ produtoId: it.produtoId, qtd });
  }
  if (!itens.length) return NextResponse.json({ error: "itens ausentes" }, { status: 400 });

  // Sem banco não há como conferir: quem decide é a loja, ao receber o pedido.
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ ok: true, conferido: false, faltas: [] }, { headers: SEM_CACHE });

  try {
    const [linhas, estoque] = await Promise.all([
      lerLinhas(db),
      db.from("estoque_app").select("saldos").eq("id", "principal").maybeSingle(),
    ]);
    if (estoque.error) throw new Error(estoque.error.message);
    // Catálogo ainda não carregado no banco: nada a conferir.
    if (!linhas.length) return NextResponse.json({ ok: true, conferido: false, faltas: [] }, { headers: SEM_CACHE });
    const faltas = conferirDisponibilidade(itens, linhas, estoque.data?.saldos);
    return NextResponse.json({ ok: faltas.length === 0, conferido: true, faltas }, { headers: SEM_CACHE });
  } catch {
    // Falha de leitura não trava a venda: o pedido segue e a loja confere.
    return NextResponse.json({ ok: true, conferido: false, faltas: [] }, { headers: SEM_CACHE });
  }
}
