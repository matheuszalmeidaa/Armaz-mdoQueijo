import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";

export const dynamic = "force-dynamic";

// GET /api/vitrine?produto=<app_id>  (ou ?q=<trecho do nome>)
// Rota PÚBLICA e só-leitura para a página de campanha: devolve, de UM produto,
// o saldo por loja e as últimas vendas (hora + loja + qtd). SEM nome de
// cliente e SEM o resto do estoque. É o que liga a página ao sistema.
const ID = "principal";

type Lote = {
  produtoId: string;
  lojaId?: string;
  qtd: number;
  usado: number;
};
type Movimento = {
  tipo: string;
  produtoId: string;
  qtd: number;
  origemLojaId?: string;
  em: number;
};

export async function GET(request: Request) {
  const db = getSupabaseAdmin();
  const headers = { "Access-Control-Allow-Origin": "*" };
  if (!db)
    return NextResponse.json({ semBanco: true }, { headers });

  const url = new URL(request.url);
  const produtoId = url.searchParams.get("produto")?.trim();
  const q = url.searchParams.get("q")?.trim().toLowerCase();

  // Lojas (id → nome)
  const { data: lojasRows } = await db
    .from("lojas")
    .select("id, nome")
    .eq("ativa", true);
  const nomeLoja = (id?: string) =>
    (id && lojasRows?.find((l) => l.id === id)?.nome) || "Loja";

  // Resolve o produto (por app_id ou por trecho do nome)
  let alvo = produtoId ?? "";
  let nomeProduto = "";
  const { data: prods } = await db
    .from("produtos")
    .select("app_id, dados")
    .eq("ativo", true);
  if (!alvo && q) {
    const achou = (prods ?? []).find((p) =>
      String((p.dados as { nome?: string })?.nome ?? "")
        .toLowerCase()
        .includes(q)
    );
    if (achou) alvo = achou.app_id;
  }
  if (alvo) {
    const p = (prods ?? []).find((x) => x.app_id === alvo);
    nomeProduto = (p?.dados as { nome?: string })?.nome ?? "";
  }
  if (!alvo)
    return NextResponse.json(
      { error: "informe ?produto=<id> ou ?q=<nome>" },
      { status: 400, headers }
    );

  // Estoque (lotes + movimentos) do JSON
  const { data: est } = await db
    .from("estoque_app")
    .select("saldos")
    .eq("id", ID)
    .maybeSingle();
  const saldos = (est?.saldos ?? {}) as {
    lotes?: Lote[];
    movimentos?: Movimento[];
  };
  const lotes = saldos.lotes ?? [];
  const movimentos = saldos.movimentos ?? [];

  // Saldo por loja. Sem nenhum lote do produto = sem controle de estoque →
  // total null (a página de campanha segue vendendo sem os números).
  const temControle = lotes.some((l) => l.produtoId === alvo);
  const porLojaMapa = new Map<string, number>();
  for (const l of lotes) {
    if (l.produtoId !== alvo) continue;
    const resta = Math.max(0, (l.qtd ?? 0) - (l.usado ?? 0));
    const k = l.lojaId ?? "";
    porLojaMapa.set(k, (porLojaMapa.get(k) ?? 0) + resta);
  }
  const porLoja = Array.from(porLojaMapa.entries()).map(([lojaId, saldo]) => ({
    lojaId,
    loja: nomeLoja(lojaId),
    saldo,
  }));
  const total = temControle
    ? porLoja.reduce((s, x) => s + x.saldo, 0)
    : null;

  // Últimas vendas (sem cliente)
  const ultimasVendas = movimentos
    .filter((m) => m.tipo === "venda" && m.produtoId === alvo)
    .sort((a, b) => b.em - a.em)
    .slice(0, 6)
    .map((m) => ({ loja: nomeLoja(m.origemLojaId), qtd: m.qtd, em: m.em }));

  return NextResponse.json(
    { produto: { id: alvo, nome: nomeProduto }, total, porLoja, ultimasVendas },
    { headers }
  );
}
