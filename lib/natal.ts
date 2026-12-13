// Catálogo de Natal: a seleção de produtos que o lojista marca para o Natal.
// Aparece na loja como uma seção própria, com cards enfeitados, e vira um
// link direto (/loja?categoria=Natal) para mandar ao cliente.

import type { Produto } from "./catalogo";

/** Nome usado no link e no filtro da loja. */
export const CAT_NATAL = "Natal";
export const TITULO_NATAL = "Catálogo de Natal";

/** Sugestões de selo (o lojista pode escrever o que quiser). */
export const SELOS_NATAL = [
  "A Rainha do Natal",
  "Para a ceia",
  "Presente de Natal",
  "Mesa de Natal",
];

export const MAX_SELO_NATAL = 28;
export const limparSeloNatal = (s: string) =>
  s.replace(/\s+/g, " ").trim().slice(0, MAX_SELO_NATAL);

/** O id pertence a algum produto marcado para o Natal? */
export function idsDoNatal(produtos: Produto[]): Set<string> {
  return new Set(produtos.filter((p) => p.natal).map((p) => p.id));
}

/** Quanto de um pedido é do Catálogo de Natal: nº de itens e valor. */
export function natalDoPedido(
  itens: { produtoId?: string; preco: number }[],
  ids: Set<string>
): { itens: number; valor: number } {
  let n = 0;
  let valor = 0;
  for (const it of itens) {
    if (it.produtoId && ids.has(it.produtoId)) {
      n += 1;
      valor += it.preco;
    }
  }
  return { itens: n, valor };
}

/**
 * Novembro e dezembro. Fora dessa época o painel não convida a montar a lista;
 * com produtos marcados, o indicador aparece o ano todo (quem decide é o lojista).
 */
export function epocaDeNatal(agora: Date = new Date()): boolean {
  const mes = agora.getMonth();
  return mes === 10 || mes === 11;
}
