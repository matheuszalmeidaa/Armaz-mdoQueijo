// Código de barras dos produtos: limpeza, busca e conferência de repetição.
// Usado no PDV (ler para vender) e no cadastro (ler para cadastrar).

import type { Produto, ProdutoCfg, Variante } from "./catalogo";

export type AchadoPorCodigo = { produto: Produto; variante?: Variante };

/** Só letras e números: leitor e teclado às vezes mandam espaço, traço ou Enter. */
export function limparCodigo(s: string): string {
  return s.replace(/[^0-9A-Za-z]/g, "").slice(0, 40);
}

// O mesmo código pode chegar com ou sem zeros à esquerda (um UPC de 12 dígitos
// é lido por alguns leitores como EAN de 13, com um zero na frente).
const chave = (c: string) => {
  const limpo = limparCodigo(c);
  return /^\d+$/.test(limpo) ? limpo.replace(/^0+/, "") : limpo.toUpperCase();
};

export function mesmoCodigo(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false;
  const ka = chave(a);
  return ka !== "" && ka === chave(b);
}

/** Parece um código lido por leitor (e não um nome digitado na busca)? */
export function pareceCodigo(texto: string): boolean {
  return /^\d{6,}$/.test(texto.trim());
}

/** Qual produto (ou variação) tem este código? */
export function acharPorCodigo(
  codigo: string,
  produtos: Produto[],
  cfgMapa: Record<string, ProdutoCfg | undefined>
): AchadoPorCodigo | null {
  if (!chave(codigo)) return null;
  for (const produto of produtos) {
    for (const variante of cfgMapa[produto.id]?.variantes ?? []) {
      if (mesmoCodigo(variante.codigoBarras, codigo)) return { produto, variante };
    }
  }
  for (const produto of produtos) {
    if (mesmoCodigo(produto.codigoBarras, codigo)) return { produto };
  }
  return null;
}

/** Nome para mostrar de um produto/variação achado pelo código. */
export function nomeDoAchado(a: AchadoPorCodigo): string {
  return a.variante ? `${a.produto.nome} — ${a.variante.nome}` : a.produto.nome;
}
