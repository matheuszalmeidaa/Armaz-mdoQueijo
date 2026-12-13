// Estoque × pedido: ao chegar um pedido, avisa o que precisa ser separado já
// (estoque baixo) e o que não tem quantidade suficiente. Lê o estoque ao vivo
// (setEstoqueLive) — só considera produtos com controle de estoque.

import { lotesDe, minimoDe, restanteLote, unidadeDe, fmtQtd } from "./estoque";

export type AvisoItemEstoque = {
  produtoId: string;
  nome: string;
  tipo: "falta" | "baixo";
  texto: string;
};

type ItemPedido = { nome: string; produtoId?: string; baixaQtd?: number };

/** Restante do produto numa loja (ou somando as lojas) e se há controle lá. */
function restante(produtoId: string, lojaId?: string): { tem: boolean; saldo: number } {
  const lotes = lotesDe(produtoId).filter((l) => lojaId === undefined || (l.lojaId ?? "") === lojaId);
  return { tem: lotes.length > 0, saldo: lotes.reduce((s, l) => s + restanteLote(l), 0) };
}

/**
 * Avisos de estoque para os itens de um pedido.
 * `lojaId` indefinido = soma das lojas (antes de escolher de qual loja sai).
 * Itens já baixados do estoque não devem ser passados (o saldo já desceu).
 */
export function avisosEstoquePedido(itens: ItemPedido[], lojaId?: string): AvisoItemEstoque[] {
  const porProduto = new Map<string, { nome: string; qtd: number }>();
  for (const it of itens) {
    if (!it.produtoId || !(it.baixaQtd && it.baixaQtd > 0)) continue;
    const atual = porProduto.get(it.produtoId);
    if (atual) atual.qtd += it.baixaQtd;
    else porProduto.set(it.produtoId, { nome: it.nome, qtd: it.baixaQtd });
  }
  const avisos: AvisoItemEstoque[] = [];
  for (const [produtoId, { nome, qtd }] of porProduto) {
    const { tem, saldo } = restante(produtoId, lojaId);
    if (!tem) continue; // sem controle de estoque: nada a avisar
    const un = unidadeDe(produtoId);
    const min = minimoDe(produtoId);
    if (saldo + 1e-9 < qtd)
      avisos.push({
        produtoId,
        nome,
        tipo: "falta",
        texto: `Falta estoque: o pedido leva ${fmtQtd(qtd, un)} e ${saldo > 0 ? `só há ${fmtQtd(Math.round(saldo * 1000) / 1000, un)}` : "não há nenhum"}${lojaId === undefined ? " (somando as lojas)" : ""}. Confira antes de confirmar.`,
      });
    else if (saldo - qtd <= Math.max(min, un === "un" ? 2 : 0.5))
      avisos.push({
        produtoId,
        nome,
        tipo: "baixo",
        texto: `Estoque baixo: separe já (há ${fmtQtd(Math.round(saldo * 1000) / 1000, un)}${lojaId === undefined ? " somando as lojas" : ""}, o pedido leva ${fmtQtd(qtd, un)}).`,
      });
  }
  return avisos.sort((a, b) => (a.tipo === b.tipo ? 0 : a.tipo === "falta" ? -1 : 1));
}
