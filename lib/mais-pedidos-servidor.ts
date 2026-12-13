// "Mais pedido": os produtos que mais aparecem em pedidos de verdade nos
// últimos 30 dias. Só ids de produto saem daqui — nada de cliente, valor ou
// pedido. Sem pedidos suficientes, a lista fica vazia (o selo não aparece).
// NUNCA importar em componente de cliente.

import type { SupabaseClient } from "@supabase/supabase-js";

const DIAS = 30;
const MIN_PEDIDOS = 3; // um produto só vira "mais pedido" com 3+ pedidos no período
const MAX_PRODUTOS = 6;
const VALIDADE_MS = 10 * 60 * 1000;
const ESPERA_SE_FALHAR_MS = 60 * 1000; // banco com problema: tenta de novo em 1 min

let guardado: { ids: string[]; ate: number } | null = null;

export async function maisPedidos(db: SupabaseClient): Promise<string[]> {
  const agora = Date.now();
  if (guardado && guardado.ate > agora) return guardado.ids;
  try {
    const desde = new Date(agora - DIAS * 86_400_000).toISOString();
    const { data, error } = await db
      .from("pedidos")
      .select("itens, status")
      .gte("criado_em", desde)
      .order("criado_em", { ascending: false })
      .limit(3000);
    if (error) {
      guardado = { ids: guardado?.ids ?? [], ate: agora + ESPERA_SE_FALHAR_MS };
      return guardado.ids;
    }
    const conta = new Map<string, number>();
    for (const p of (data ?? []) as { itens?: { produtoId?: string }[]; status?: string }[]) {
      if (p.status === "Cancelado" || !Array.isArray(p.itens)) continue;
      const doPedido = new Set(p.itens.map((i) => i?.produtoId).filter((x): x is string => typeof x === "string"));
      for (const id of doPedido) conta.set(id, (conta.get(id) ?? 0) + 1);
    }
    const ids = Array.from(conta.entries())
      .filter(([, n]) => n >= MIN_PEDIDOS)
      .sort((a, b) => b[1] - a[1])
      .slice(0, MAX_PRODUTOS)
      .map(([id]) => id);
    guardado = { ids, ate: agora + VALIDADE_MS };
    return ids;
  } catch {
    guardado = { ids: guardado?.ids ?? [], ate: agora + ESPERA_SE_FALHAR_MS };
    return guardado.ids;
  }
}
