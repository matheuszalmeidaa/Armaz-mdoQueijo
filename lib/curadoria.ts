// Curadoria do catálogo: o "padrão da casa" para o que o lojista ainda não
// preencheu no cadastro do produto.
//
// - pares: o "Combina com" (até 5, em ordem; aparecem os 3 primeiros que
//   estiverem à venda — os outros entram quando algum esgota);
// - fabricante, origem, harmoniza e prêmio: tirados da própria descrição do
//   produto (nada de fora);
// - descricao: a mesma descrição, terminada na última frase completa (as
//   antigas vinham cortadas no meio).
//
// Vale só enquanto o campo estiver vazio no cadastro: o que o lojista escreve
// em Produtos sempre ganha. Os dados ficam em curadoria-dados.json.
//
// NUNCA importar em componente de cliente (o arquivo de dados é grande): quem
// aplica é a rota /api/catalogo.

import dados from "./curadoria-dados.json";
import type { Produto, ProdutoCfg } from "./catalogo";

type Curado = {
  pares?: string[];
  motivo?: string;
  fabricante?: string;
  origem?: string;
  harmoniza?: string;
  premio?: string;
  descricao?: string;
};

const CURADORIA = dados as Record<string, Curado>;

export function aplicarCuradoria<C extends Record<string, unknown>>(
  produtos: Produto[],
  cfg: C
): { produtos: Produto[]; cfg: C } {
  const existe = new Set(produtos.map((p) => p.id));
  const cfgNova: Record<string, unknown> = { ...cfg };

  const lista = produtos.map((p) => {
    const c = CURADORIA[p.id];
    if (!c) return p;
    const novo = { ...p };

    // Pares: só quando o lojista não escolheu os dele (lista vazia = "nenhum").
    if (!Array.isArray(p.acompanhamentos) && !p.vinculadoId && c.pares?.length) {
      const pares = c.pares.filter((id) => id !== p.id && existe.has(id));
      if (pares.length) {
        novo.acompanhamentos = pares;
        if (c.motivo) novo.combinaMotivo = c.motivo;
      }
    }
    if (p.produtor === undefined && c.fabricante) novo.produtor = c.fabricante;
    if (p.origem === undefined && c.origem) novo.origem = c.origem;
    if (p.premio === undefined && c.premio) novo.premio = c.premio;
    // Descrição cortada: troca só se ainda for a original (a curada é o começo dela).
    if (
      c.descricao &&
      p.descricao &&
      p.descricao.length > c.descricao.length &&
      p.descricao.startsWith(c.descricao)
    )
      novo.descricao = c.descricao;

    if (c.harmoniza) {
      const atual = (cfg[p.id] ?? {}) as ProdutoCfg;
      if (atual.harmonizacao === undefined)
        cfgNova[p.id] = { ...atual, harmonizacao: c.harmoniza };
    }
    return novo;
  });

  return { produtos: lista, cfg: cfgNova as C };
}
