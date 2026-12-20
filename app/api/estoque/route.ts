import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, SEM_CACHE } from "@/lib/guarda";
import { maisPedidos } from "@/lib/mais-pedidos-servidor";
import { avisarEstoque } from "@/lib/ao-vivo-servidor";

export const dynamic = "force-dynamic";

const ID = "principal";

type Lote = { produtoId?: string; lojaId?: string; qtd?: number; usado?: number };

// O que a loja do cliente recebe: só QUANTO RESTA de cada produto por loja
// (para "Esgotado"/"Últimas unidades"). Lotes, validades, códigos, entradas e
// o histórico de vendas ficam só no painel.
function parteParaCliente(saldos: unknown) {
  const d = (saldos ?? {}) as { lotes?: Lote[]; minimos?: Record<string, number> };
  if (!Array.isArray(d.lotes)) return { lotes: [], minimos: {}, movimentos: [] };
  const resto = new Map<string, { produtoId: string; lojaId?: string; qtd: number }>();
  for (const l of d.lotes) {
    if (!l?.produtoId) continue;
    const chave = `${l.produtoId}|${l.lojaId ?? ""}`;
    const sobra = Math.max(0, (Number(l.qtd) || 0) - (Number(l.usado) || 0));
    const atual = resto.get(chave);
    if (atual) atual.qtd += sobra;
    else resto.set(chave, { produtoId: l.produtoId, lojaId: l.lojaId, qtd: sobra });
  }
  return {
    lotes: Array.from(resto.entries()).map(([chave, r]) => ({
      id: chave,
      produtoId: r.produtoId,
      lojaId: r.lojaId,
      qtd: Math.round(r.qtd * 1000) / 1000,
      usado: 0,
      entradaEm: 0,
    })),
    minimos: d.minimos ?? {},
    movimentos: [],
  };
}

// GET /api/estoque
//   /api/estoque            → saldo por produto (loja do cliente)
//   /api/estoque?completo=1 → estoque inteiro, só para o painel (com login)
export async function GET(request: Request) {
  const completo = new URL(request.url).searchParams.get("completo") === "1";
  if (completo) {
    const g = await exigirAdmin(request);
    if (!g.ok) return g.resposta;
  }

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ saldos: {}, semBanco: true });

  const { data, error } = await db
    .from("estoque_app")
    .select("saldos")
    .eq("id", ID)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  if (completo)
    return NextResponse.json(
      { saldos: data?.saldos ?? {}, completo: true },
      { headers: SEM_CACHE }
    );
  // "Mais pedido" sai dos pedidos reais (só ids de produto, guardado 10 min).
  const saldos = { ...parteParaCliente(data?.saldos), maisPedidos: await maisPedidos(db) };
  return NextResponse.json({ saldos });
}

// Confere o formato do estoque antes de gravar por cima: uma tela antiga, com
// erro ou com só o resumo da loja não pode apagar lotes, mínimos e histórico.
const MAX_BYTES = 3_500_000;
function problemaNoEstoque(s: unknown): string | null {
  if (!s || typeof s !== "object" || Array.isArray(s)) return "estoque em formato inválido";
  const d = s as Record<string, unknown>;
  if (!Array.isArray(d.lotes)) return "lotes ausentes";
  if (!d.minimos || typeof d.minimos !== "object" || Array.isArray(d.minimos)) return "mínimos ausentes";
  if (!Array.isArray(d.movimentos)) return "histórico ausente";
  if (d.conferencias !== undefined && !Array.isArray(d.conferencias)) return "conferências em formato inválido";
  for (const l of d.lotes as Record<string, unknown>[]) {
    if (!l || typeof l.id !== "string" || typeof l.produtoId !== "string") return "lote sem identificação";
    if (typeof l.qtd !== "number" || typeof l.usado !== "number" || !Number.isFinite(l.qtd) || !Number.isFinite(l.usado))
      return "lote com quantidade inválida";
    if (l.qtd < 0 || l.usado < 0) return "lote com quantidade negativa";
    if (typeof l.entradaEm !== "number" || l.entradaEm <= 0) return "lote do resumo da loja (não é o estoque completo)";
  }
  for (const v of Object.values(d.minimos as Record<string, unknown>))
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return "mínimo inválido";
  if (JSON.stringify(s).length > MAX_BYTES) return "estoque grande demais para salvar de uma vez";
  return null;
}

// PUT /api/estoque — o painel salva o estoque.
export async function PUT(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b || typeof b.saldos !== "object" || b.saldos === null)
    return NextResponse.json({ error: "saldos ausentes" }, { status: 400 });
  const problema = problemaNoEstoque(b.saldos);
  if (problema)
    return NextResponse.json({ error: `Estoque não salvo: ${problema}.` }, { status: 400 });

  const { error } = await db.from("estoque_app").upsert({
    id: ID,
    saldos: b.saldos,
    atualizado_em: new Date().toISOString(),
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  avisarEstoque(); // venda, chegada ou conferência: as outras telas atualizam na hora
  return NextResponse.json({ ok: true });
}
