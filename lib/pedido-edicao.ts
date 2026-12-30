// Edição dos itens de um pedido no painel: converte o item gravado para os
// campos de texto da tela e de volta. Funções puras (sem tela), usadas pelo
// painel do pedido tanto para editar quanto para mostrar quantidade e preço.

import type { ItemLive } from "./pedidos-store";

export const num = (v: string) => Number(String(v).replace(",", ".")) || 0;
export const cent = (n: number) => Math.round(n * 100) / 100;
// Número para mostrar num campo de texto (vírgula, sem zeros sobrando).
export const txtNum = (n: number, casas = 2) =>
  String(Math.round(n * 10 ** casas) / 10 ** casas).replace(".", ",");

// Os campos guardam o TEXTO digitado (assim "0,3" e "12,5" podem ser escritos
// tecla a tecla). O item original fica junto: se nada for mexido, ele volta
// para o pedido exatamente como estava — rótulo, centavos, adicionais e a
// quantidade da baixa de estoque.
export type ItemEdit = {
  nome: string;
  produtoId?: string;
  unidade: "kg" | "un";
  qtd: string;
  precoUnit: string;
  desconto: string;
  pesoRealG?: number;
  adicionais?: { nome: string; preco: number }[];
  original?: ItemLive;
  inicio?: string;
};

export const assinatura = (e: ItemEdit) =>
  [e.qtd, e.precoUnit, e.desconto, e.pesoRealG ?? ""].join("|");
export const mexido = (e: ItemEdit) => !e.original || assinatura(e) !== e.inicio;

/** Quantidade, unidade, preço unitário e desconto de um item gravado. */
export function leituraDoItem(it: ItemLive): {
  qtdNum: number;
  unidade: "kg" | "un";
  precoUnit: number;
  desconto: number;
} {
  const rotulo = String(it.qtd).toLowerCase();
  const numero = Number(rotulo.replace(/[^\d.,]/g, "").replace(",", ".")) || 0;
  const emGramas = /^\s*[\d.,]+\s*g\s*$/.test(rotulo);
  const porPeso = it.unidade ? it.unidade === "kg" : emGramas || rotulo.includes("kg");
  // Peso: vale o total da baixa de estoque (2 peças de 300 g = 0,6 kg); sem
  // ele, o que está escrito no rótulo.
  const qtdNum =
    it.qtdNum ??
    (porPeso
      ? (it.baixaQtd ?? 0) > 0
        ? (it.baixaQtd as number)
        : emGramas
          ? numero / 1000
          : numero || 1
      : numero || it.baixaQtd || 1);
  const desconto = it.desconto ?? 0;
  const precoUnit = it.precoUnit ?? (qtdNum ? (it.preco + desconto) / qtdNum : it.preco);
  return { qtdNum, unidade: porPeso ? "kg" : "un", precoUnit, desconto };
}

export function itemParaEdit(it: ItemLive): ItemEdit {
  const l = leituraDoItem(it);
  const e: ItemEdit = {
    nome: it.nome,
    produtoId: it.produtoId,
    unidade: l.unidade,
    qtd: txtNum(l.qtdNum, 3),
    precoUnit: txtNum(l.precoUnit),
    desconto: txtNum(l.desconto),
    pesoRealG: it.pesoRealG,
    adicionais: it.adicionais,
    original: it,
  };
  e.inicio = assinatura(e);
  return e;
}

// Item não mexido: o valor gravado, sem recalcular (não cria diferença de centavo).
export const subtotalEdit = (e: ItemEdit) =>
  !mexido(e) && e.original
    ? e.original.preco
    : cent(Math.max(0, num(e.qtd) * num(e.precoUnit) - num(e.desconto)));

export const rotuloQtd = (q: number, unidade: "kg" | "un") =>
  unidade === "un"
    ? `${txtNum(q, 3)} un`
    : q < 1
      ? `${Math.round(q * 1000)}g`
      : `${txtNum(q, 3)} kg`;

export function editParaItem(e: ItemEdit): ItemLive {
  if (!mexido(e) && e.original) return e.original;
  const qtdNum = num(e.qtd);
  const item: ItemLive = {
    nome: e.nome,
    produtoId: e.produtoId,
    qtdNum,
    unidade: e.unidade,
    precoUnit: num(e.precoUnit),
    desconto: num(e.desconto) || undefined,
    pesoRealG: e.pesoRealG,
    qtd: rotuloQtd(qtdNum, e.unidade),
    preco: subtotalEdit(e),
  };
  if (e.adicionais?.length) item.adicionais = e.adicionais;
  // Mexer na quantidade ou no preço não apaga de onde o item veio ("Combina com").
  if (e.original?.origem) item.origem = e.original.origem;
  if (e.original?.combinaDe) item.combinaDe = e.original.combinaDe;
  // Quantidade da baixa de estoque acompanha a edição (kg para peso, un para unidade).
  if (e.produtoId) item.baixaQtd = qtdNum;
  return item;
}
