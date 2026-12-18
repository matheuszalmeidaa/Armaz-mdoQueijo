// "Sai junto": pares de produtos que aparecem no MESMO pedido de verdade nos
// últimos 180 dias. Só ids de produto e uma nota de 0 a 1 saem daqui — nada de
// cliente, valor ou pedido. Um par só conta com 2+ pedidos diferentes: um
// pedido sozinho nunca revela a cesta de ninguém.
// NUNCA importar em componente de cliente.

import type { SupabaseClient } from "@supabase/supabase-js";

const DIAS = 180;
const MIN_PEDIDOS_PAR = 2;
const MAX_POR_PRODUTO = 8;
const MAX_PEDIDOS = 6000;
const PAGINA = 1000; // limite do PostgREST por consulta
const VALIDADE_MS = 10 * 60 * 1000;
const ESPERA_SE_FALHAR_MS = 60 * 1000; // banco com problema: tenta de novo em 1 min
const SEP = "\u0001";

// produtoId -> [[outroProdutoId, nota 0..1], ...] (melhores primeiro)
export type Combinados = Record<string, [string, number][]>;

let guardado: { pares: Combinados; ate: number } | null = null;

type Linha = { itens?: { produtoId?: unknown }[]; status?: string };

export async function combinados(db: SupabaseClient): Promise<Combinados> {
  const agora = Date.now();
  if (guardado && guardado.ate > agora) return guardado.pares;
  try {
    const desde = new Date(agora - DIAS * 86_400_000).toISOString();
    const cestas: string[][] = [];
    for (let de = 0; de < MAX_PEDIDOS; de += PAGINA) {
      const { data, error } = await db
        .from("pedidos")
        .select("itens, status")
        .gte("criado_em", desde)
        .order("criado_em", { ascending: false })
        .range(de, de + PAGINA - 1);
      if (error) throw new Error(error.message);
      const lote = (data ?? []) as Linha[];
      for (const p of lote) {
        if (p.status === "Cancelado" || !Array.isArray(p.itens)) continue;
        const ids = Array.from(
          new Set(
            p.itens
              .map((i) => i?.produtoId)
              .filter((x): x is string => typeof x === "string" && x.length > 0)
          )
        );
        // Pedido gigante (atacado) distorce as combinações: fica de fora.
        if (ids.length > 0 && ids.length <= 30) cestas.push(ids);
      }
      if (lote.length < PAGINA) break;
    }

    const total = cestas.length;
    const vezes = new Map<string, number>(); // em quantos pedidos o produto aparece
    const juntos = new Map<string, number>(); // em quantos pedidos o PAR aparece
    for (const c of cestas) {
      for (const id of c) vezes.set(id, (vezes.get(id) ?? 0) + 1);
      if (c.length < 2) continue;
      const ord = [...c].sort();
      for (let i = 0; i < ord.length; i++)
        for (let j = i + 1; j < ord.length; j++) {
          const k = ord[i] + SEP + ord[j];
          juntos.set(k, (juntos.get(k) ?? 0) + 1);
        }
    }

    // Nota = confiança (de quem leva A, quantos levam B) × lift limitado (o
    // quanto B sai MAIS com A do que sairia sozinho). Assim um item que todo
    // mundo leva não vira "combinação" de tudo.
    const pares: Combinados = {};
    for (const [k, n] of juntos) {
      if (n < MIN_PEDIDOS_PAR) continue;
      const [a, b] = k.split(SEP);
      for (const [x, y] of [
        [a, b],
        [b, a],
      ]) {
        const nx = vezes.get(x) ?? 0;
        const ny = vezes.get(y) ?? 0;
        if (!nx || !ny || !total) continue;
        const confianca = n / nx;
        const lift = confianca / (ny / total);
        const nota = Math.min(1, (confianca * Math.min(lift, 4)) / 2);
        (pares[x] ??= []).push([y, Math.round(nota * 1000) / 1000]);
      }
    }
    for (const x of Object.keys(pares))
      pares[x] = pares[x].sort((p, q) => q[1] - p[1]).slice(0, MAX_POR_PRODUTO);

    guardado = { pares, ate: agora + VALIDADE_MS };
    return pares;
  } catch {
    guardado = { pares: guardado?.pares ?? {}, ate: agora + ESPERA_SE_FALHAR_MS };
    return guardado.pares;
  }
}
