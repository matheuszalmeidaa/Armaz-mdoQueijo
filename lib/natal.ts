// Lista de destaque da época (Ano Novo ou Natal): a seleção de produtos que o
// lojista marca. Aparece na loja como uma seção própria, com cards enfeitados,
// e vira um link direto (/loja?categoria=Ano Novo) para mandar ao cliente.

import type { Produto } from "./catalogo";

// A mesma lista de destaque serve a duas épocas: Ano Novo e Natal. O lojista
// escolhe o tema em Organizar catálogo; os produtos marcados são os mesmos
// (campos `natal` e `seloNatal` do produto — o nome ficou do primeiro tema).
export type TemaEpoca = "ano-novo" | "natal";
export type Epoca = {
  id: TemaEpoca;
  nome: string; // filtro da loja, selo padrão e etiquetas ("Ano Novo")
  titulo: string; // título da seção e do indicador ("Especial de Ano Novo")
  verTudo: string; // botão da seção
  chamada: string; // linha pequena acima do título
  selos: string[]; // sugestões de selo (o lojista pode escrever o que quiser)
  exemploSelo: string;
  // Cores da seção e do filtro na loja.
  cor: {
    secaoFundo: string;
    secaoBorda: string;
    chamada: string;
    titulo: string;
    botao: string; // fundo do botão e do filtro ligado
    botaoTexto: string;
    chipFundo: string; // filtro desligado
    chipBorda: string;
    chipTexto: string;
    icone: string; // enfeite pequeno (filtro, etiquetas)
    iconeLigado: string;
  };
};

export const EPOCAS: Record<TemaEpoca, Epoca> = {
  "ano-novo": {
    id: "ano-novo",
    nome: "Ano Novo",
    titulo: "Especial de Ano Novo",
    verTudo: "Ver o especial de Ano Novo",
    chamada: "Para brindar a virada",
    selos: ["Para a ceia da virada", "Brinde de Ano Novo", "Mesa de Réveillon", "Estrela da virada"],
    exemploSelo: "Ex.: Para a ceia da virada",
    cor: {
      secaoFundo: "linear-gradient(155deg,#101a33 0%,#182a52 58%,#22366a 100%)",
      secaoBorda: "#d9b25a",
      chamada: "#f0cf7a",
      titulo: "#fff7e0",
      botao: "#e2b33c",
      botaoTexto: "#1a1403",
      chipFundo: "#14203f",
      chipBorda: "#d9b25a",
      chipTexto: "#f7dc92",
      icone: "#e9b93f",
      iconeLigado: "#1a1403",
    },
  },
  natal: {
    id: "natal",
    nome: "Natal",
    titulo: "Catálogo de Natal",
    verTudo: "Ver o catálogo de Natal",
    chamada: "Seleção da casa",
    selos: ["A Rainha do Natal", "Para a ceia", "Presente de Natal", "Mesa de Natal"],
    exemploSelo: "Ex.: A Rainha do Natal",
    cor: {
      secaoFundo: "linear-gradient(160deg,#fffaf0 0%,#fdf0cf 55%,#f8e2b4 100%)",
      secaoBorda: "#e6c36a",
      chamada: "#9a5a0c",
      titulo: "#3d2204",
      botao: "#b3261e",
      botaoTexto: "#ffffff",
      chipFundo: "#fff6dc",
      chipBorda: "#e2b74e",
      chipTexto: "#7a3d06",
      icone: "#c8322b",
      iconeLigado: "#f3c94f",
    },
  },
};

/** Tema em vigor (Ano Novo é o padrão; Natal quando o lojista escolher). */
export function epocaDe(cfg?: { temaEpoca?: string } | null): Epoca {
  return EPOCAS[cfg?.temaEpoca === "natal" ? "natal" : "ano-novo"];
}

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
