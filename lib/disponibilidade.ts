// O que do pedido ainda pode ser vendido AGORA. Roda no servidor, no instante
// em que o cliente toca em "Fazer pedido": o carrinho pode ter ficado parado
// no celular enquanto a loja vendia a última peça no balcão.
//
// A regra é a mesma da vitrine: esgotado marcado no cadastro, produto oculto
// ou fora do catálogo, e — para quem tem estoque lançado — saldo que não cobre
// a quantidade pedida. Produto sem estoque lançado não é barrado por saldo.

export type ItemPedido = {
  produtoId: string;
  /** Unidades; para produto vendido por peso, quilos. */
  qtd: number;
};

export type Falta = {
  produtoId: string;
  /** esgotou = acabou; saiu = não está mais no cardápio; faltam = há menos do que o pedido. */
  motivo: "esgotou" | "saiu" | "faltam";
  /** Quanto dá para levar (só em "faltam"), na mesma medida do pedido. */
  disponivel?: number;
  pedido?: number;
};

type LinhaProduto = { app_id: string; dados: unknown; cfg: unknown };
type Lote = { produtoId?: string; qtd?: number; usado?: number };
type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (typeof v === "object" && v !== null && !Array.isArray(v) ? (v as Obj) : {});

export function conferirDisponibilidade(itens: ItemPedido[], linhas: LinhaProduto[], saldos: unknown): Falta[] {
  // Um produto pode estar em mais de uma linha do carrinho (variações): soma.
  const pedido = new Map<string, number>();
  for (const it of itens) {
    const q = Number(it.qtd);
    if (!it.produtoId || !Number.isFinite(q) || q <= 0) continue;
    pedido.set(it.produtoId, (pedido.get(it.produtoId) ?? 0) + q);
  }
  const porId = new Map(linhas.map((l) => [l.app_id, l]));
  const est = obj(saldos);
  const lotes = Array.isArray(est.lotes) ? (est.lotes as Lote[]) : [];
  const minimos = obj(est.minimos);

  const faltas: Falta[] = [];
  for (const [produtoId, qtd] of pedido) {
    const linha = porId.get(produtoId);
    if (!linha || obj(linha.cfg).oculto === true) {
      faltas.push({ produtoId, motivo: "saiu" });
      continue;
    }
    if (obj(linha.dados).esgotado === true) {
      faltas.push({ produtoId, motivo: "esgotou" });
      continue;
    }
    const meus = lotes.filter((l) => l?.produtoId === produtoId);
    const controlado = meus.length > 0 || Number(minimos[produtoId]) > 0;
    if (!controlado) continue;
    const saldo = meus.reduce((s, l) => s + Math.max(0, (Number(l.qtd) || 0) - (Number(l.usado) || 0)), 0);
    const porPeso = obj(linha.dados).tipo === "peso";
    // Por unidade conta peça inteira; por peso, até o grama.
    const disponivel = porPeso ? Math.round(saldo * 1000) / 1000 : Math.floor(saldo + 1e-9);
    if (disponivel <= 0) faltas.push({ produtoId, motivo: "esgotou" });
    else if (disponivel + 1e-9 < qtd) faltas.push({ produtoId, motivo: "faltam", disponivel, pedido: Math.round(qtd * 1000) / 1000 });
  }
  return faltas;
}

/**
 * Pergunta ao servidor o que do carrinho não pode mais ser vendido (loja do
 * cliente). Sem resposta no prazo, devolve lista vazia: uma falha de rede não
 * trava a venda — a loja confere ao receber o pedido.
 */
export async function conferirAgora(itens: ItemPedido[], prazoMs = 7000): Promise<Falta[]> {
  const corte = new AbortController();
  const relogio = setTimeout(() => corte.abort(), prazoMs);
  try {
    const r = await fetch("/api/pedidos/conferir", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ itens }),
      cache: "no-store",
      signal: corte.signal,
    });
    if (!r.ok) return [];
    const j = (await r.json()) as { faltas?: Falta[] };
    return Array.isArray(j.faltas) ? j.faltas : [];
  } catch {
    return [];
  } finally {
    clearTimeout(relogio);
  }
}
