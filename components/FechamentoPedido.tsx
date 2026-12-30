"use client";

// O momento do "Fazer pedido":
//  - ConferindoPedido: a tela que cobre a revisão enquanto o site confere os
//    itens e o estoque e registra o pedido na loja;
//  - AvisoFaltas: o que aparece quando um item acabou enquanto o carrinho
//    estava parado — o cliente decide entre seguir sem ele ou trocar.

import { useEffect } from "react";
import { brl, gramas, getProduto } from "@/lib/catalogo";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import type { ItemCarrinho } from "@/lib/cart";
import type { Falta } from "@/lib/disponibilidade";

export type EtapaFechamento = "conferindo" | "registrando" | "pronto";

const PASSOS: { id: EtapaFechamento; fazendo: string; feito: string }[] = [
  { id: "conferindo", fazendo: "Conferindo os itens e o estoque", feito: "Itens e estoque conferidos" },
  { id: "registrando", fazendo: "Registrando seu pedido na loja", feito: "Pedido registrado na loja" },
  { id: "pronto", fazendo: "Finalizando", feito: "Tudo certo" },
];
const TITULO: Record<EtapaFechamento, string> = {
  conferindo: "Conferindo seu pedido",
  registrando: "Enviando para a loja",
  pronto: "Pedido recebido!",
};

export function ConferindoPedido({ etapa, itens }: { etapa: EtapaFechamento; itens: number }) {
  const atual = PASSOS.findIndex((p) => p.id === etapa);
  const pronto = etapa === "pronto";
  // A tela de trás não rola enquanto esta está aberta.
  useEffect(() => {
    const antes = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = antes;
    };
  }, []);

  return (
    <div
      role="status"
      aria-live="polite"
      data-conferindo={etapa}
      className="fixed inset-0 z-[80] flex flex-col items-center justify-center bg-surface px-lg text-center"
    >
      <div className="relative flex h-28 w-28 items-center justify-center">
        {/* Anel girando enquanto trabalha; fecha em verde quando termina. */}
        <span
          className={`absolute inset-0 rounded-full border-4 ${
            pronto
              ? "border-tertiary"
              : "animate-spin border-outline-variant/40 border-t-primary motion-reduce:animate-none"
          }`}
          style={pronto ? undefined : { animationDuration: "1.1s" }}
        />
        <span
          key={pronto ? "ok" : "andando"}
          className={`material-symbols-outlined animate-rise text-[52px] ${pronto ? "text-tertiary" : "text-primary"}`}
        >
          {pronto ? "check" : etapa === "conferindo" ? "inventory_2" : "storefront"}
        </span>
      </div>

      <h2 className="mt-lg font-titulo text-[26px] font-bold leading-tight text-on-surface">{TITULO[etapa]}</h2>
      <p className="mt-1 text-body-md text-on-surface-variant">
        {pronto
          ? "Já vamos mostrar o andamento."
          : `${itens} ${itens === 1 ? "item" : "itens"} · leva só um instante`}
      </p>

      <ol className="mt-lg w-full max-w-[20rem] space-y-3 text-left">
        {PASSOS.map((p, i) => {
          const feito = i < atual || pronto;
          const fazendo = i === atual && !pronto;
          return (
            <li key={p.id} data-passo={p.id} data-estado={feito ? "feito" : fazendo ? "fazendo" : "espera"} className="flex items-center gap-3">
              <span
                className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full transition-colors duration-300 ${
                  feito
                    ? "bg-tertiary text-on-tertiary"
                    : fazendo
                      ? "bg-primary-container/15 text-primary"
                      : "bg-surface-container text-outline"
                }`}
              >
                <span className={`material-symbols-outlined text-[18px] ${fazendo ? "animate-spin motion-reduce:animate-none" : ""}`}>
                  {feito ? "check" : fazendo ? "progress_activity" : "more_horiz"}
                </span>
              </span>
              <span
                className={`text-body-md transition-colors duration-300 ${
                  feito ? "text-on-surface" : fazendo ? "font-semibold text-on-surface" : "text-on-surface-variant"
                }`}
              >
                {feito ? p.feito : p.fazendo}
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}

const medida = (qtd: number, porPeso: boolean) => (porPeso ? gramas(Math.round(qtd * 1000)) : `${qtd}`);

export function AvisoFaltas({
  faltas,
  itens,
  aoContinuar,
  aoTrocar,
}: {
  faltas: Falta[];
  itens: ItemCarrinho[];
  /** Tira (ou reduz) o que falta e volta para a revisão. */
  aoContinuar: () => void;
  /** Tira o que falta e leva à loja para escolher outro. */
  aoTrocar: () => void;
}) {
  const linhas = faltas.map((f) => {
    const doCarrinho = itens.filter((i) => i.produtoId === f.produtoId);
    const item = doCarrinho[0];
    const produto = getProduto(f.produtoId);
    const porPeso = Boolean(item?.pesoG);
    const texto =
      f.motivo === "esgotou"
        ? "Vendemos a última peça enquanto você montava o pedido."
        : f.motivo === "saiu"
          ? "Este produto saiu do cardápio."
          : `Só ${porPeso || f.disponivel === 1 ? "resta" : "restam"} ${medida(f.disponivel ?? 0, porPeso)}${
              f.pedido ? ` (você pediu ${medida(f.pedido, porPeso)})` : ""
            }.`;
    return {
      f,
      nome: produto?.nome ?? item?.nome ?? "Produto",
      img: item?.img || produto?.img || "",
      icone: item?.icone ?? produto?.icone ?? "nutrition",
      valor: doCarrinho.reduce((s, i) => s + i.precoLinha, 0),
      texto,
    };
  });
  const soReduz = faltas.every((f) => f.motivo === "faltam");
  const um = faltas.length === 1;

  return (
    <div className="fixed inset-0 z-[80] flex items-end justify-center bg-black/55 sm:items-center" data-esgotou>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="esgotou-titulo"
        className="animate-rise max-h-[88dvh] w-full max-w-[28rem] overflow-y-auto rounded-t-3xl bg-surface p-lg shadow-xl sm:rounded-3xl"
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-warning-amber/20 text-secondary">
          <span className="material-symbols-outlined text-[26px]">production_quantity_limits</span>
        </div>
        <h2 id="esgotou-titulo" className="mt-sm font-titulo text-[22px] font-bold leading-tight text-on-surface">
          {soReduz
            ? "Temos menos do que você pediu"
            : um
              ? "Um item acabou agora há pouco"
              : "Alguns itens acabaram agora há pouco"}
        </h2>
        <p className="mt-1 text-body-md text-on-surface-variant">
          O pedido ainda não foi feito. Veja o que mudou e escolha como seguir.
        </p>

        <ul className="mt-md space-y-sm">
          {linhas.map((l) => (
            <li key={l.f.produtoId} data-esgotou-item={l.f.motivo} className="flex items-center gap-sm rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-sm">
              <ProdutoImagem src={l.img} alt="" icone={l.icone} className="h-14 w-14 flex-shrink-0 rounded-xl" iconSize={26} />
              <div className="min-w-0 flex-grow">
                <p className="line-clamp-2 font-produto text-[15px] font-semibold leading-tight text-on-surface">{l.nome}</p>
                <p className="mt-0.5 text-label-md leading-snug text-on-surface-variant">{l.texto}</p>
              </div>
              {l.f.motivo !== "faltam" && l.valor > 0 && (
                <span className="num flex-shrink-0 text-label-md text-on-surface-variant line-through">{brl(l.valor)}</span>
              )}
            </li>
          ))}
        </ul>

        <div className="mt-lg flex flex-col gap-sm">
          <button
            onClick={aoContinuar}
            data-esgotou-continuar
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-lg py-3.5 text-body-lg font-semibold text-on-primary active:scale-[0.98]"
          >
            {soReduz ? "Levar o que tem e continuar" : um ? "Continuar sem ele" : "Continuar sem eles"}
          </button>
          <button
            onClick={aoTrocar}
            data-esgotou-trocar
            className="flex w-full items-center justify-center gap-2 rounded-xl border border-outline-variant px-lg py-3.5 text-body-lg font-semibold text-on-surface active:scale-[0.98]"
          >
            <span className="material-symbols-outlined text-[20px]">swap_horiz</span>
            Trocar por outro produto
          </button>
        </div>
      </div>
    </div>
  );
}
