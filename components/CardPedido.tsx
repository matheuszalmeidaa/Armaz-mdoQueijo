"use client";

import { brl } from "@/lib/catalogo";
import type { PedidoLive } from "@/lib/pedidos-store";
import {
  dataHora,
  pagamentoDe,
  PAGAMENTO_CHIP,
  PAGAMENTO_LABEL,
  resumoItens,
  tipoLista,
  ICONE_TIPO,
  LABEL_STATUS,
  STATUS_CHIP,
  anuncioDe,
  combinaDoPedido,
} from "@/lib/pedido-ui";
import { BolinhaIcone } from "@/components/Natal";
import { useConfig } from "@/lib/config-store";
import { epocaDe } from "@/lib/natal";

// Card com prévia inteligente do pedido. `maxItens` controla quantos itens
// mostrar antes do "+ X outros" (menor em telas apertadas).
export function CardPedido({
  pedido,
  onClick,
  maxItens = 3,
  novo = false,
  detalhe = false,
  natal = false,
  estoque,
}: {
  pedido: PedidoLive;
  onClick: () => void;
  maxItens?: number;
  novo?: boolean;
  /** Mostra status e tipo (lista geral de pedidos, onde tudo vem misturado). */
  detalhe?: boolean;
  /** O pedido tem item da lista de destaque da época (Ano Novo ou Natal). */
  natal?: boolean;
  /** Aviso de estoque dos itens: falta ou estoque baixo (separar já). */
  estoque?: "falta" | "baixo";
}) {
  const tipo = tipoLista(pedido);
  const epoca = epocaDe(useConfig());
  const anuncio = anuncioDe(pedido);
  const pg = pagamentoDe(pedido);
  const { linhas, extra } = resumoItens(pedido.itens, maxItens);
  // Itens que o cliente aceitou da sugestão "Combina com" (o sistema vendeu a mais).
  const combina = combinaDoPedido(pedido.itens);

  return (
    <button
      onClick={onClick}
      className={`w-full rounded-xl border bg-surface-container-lowest p-sm text-left shadow-[0_1px_4px_rgba(0,0,0,0.06)] transition-all hover:border-primary/40 active:scale-[0.99] ${
        novo
          ? "border-primary/50 ring-1 ring-primary/30"
          : "border-outline-variant/10"
      }`}
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-label-md font-semibold text-primary">
          #{pedido.numero}
        </span>
        <span
          className={`flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${PAGAMENTO_CHIP[pg]}`}
        >
          <span className="h-1.5 w-1.5 rounded-full bg-current" />
          {PAGAMENTO_LABEL[pg]}
        </span>
      </div>

      <p className="mt-0.5 line-clamp-1 text-body-md font-medium text-on-surface">
        {pedido.cliente}
      </p>
      {(detalhe || natal || anuncio || estoque || combina.itens > 0) && (
        <div className="mt-1 flex flex-wrap items-center gap-1">
          {detalhe && (
            <>
              <span className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${STATUS_CHIP[pedido.status]}`}>
                {LABEL_STATUS[pedido.status]}
              </span>
              <span className="flex items-center gap-0.5 rounded-full bg-surface-container px-1.5 py-0.5 text-[10px] font-medium text-on-surface-variant">
                <span className="material-symbols-outlined text-[12px]">{ICONE_TIPO[tipo]}</span>
                {tipo}
              </span>
            </>
          )}
          {estoque && (
            <span
              className={`flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                estoque === "falta" ? "bg-error-container text-on-error-container" : "bg-warning-amber/20 text-on-surface"
              }`}
              title={estoque === "falta" ? "Algum item não tem estoque suficiente" : "Estoque baixo: separe os itens já"}
            >
              <span className="material-symbols-outlined text-[12px]">{estoque === "falta" ? "error" : "inventory"}</span>
              {estoque === "falta" ? "Falta estoque" : "Separar já"}
            </span>
          )}
          {combina.itens > 0 && (
            <span
              data-combina
              className="flex items-center gap-1 rounded-lg bg-primary px-1.5 py-0.5 text-left text-[10px] font-semibold leading-tight text-on-primary"
              title={`${combina.itens} ${combina.itens === 1 ? "item veio" : "itens vieram"} da sugestão "Combina com"`}
            >
              <span className="material-symbols-outlined text-[12px]">auto_awesome</span>
              Combina com +{brl(combina.valor)}
            </span>
          )}
          {natal && (
            <span className="flex items-center gap-0.5 rounded-full bg-[#fff6dc] px-1.5 py-0.5 text-[10px] font-semibold text-[#7a3d06] ring-1 ring-inset ring-[#e2b74e]">
              <BolinhaIcone className="h-3 w-3" />
              {epoca.nome}
            </span>
          )}
          {anuncio && (
            <span className="flex items-center gap-0.5 rounded-full bg-tertiary-container/50 px-1.5 py-0.5 text-[10px] font-medium text-tertiary" title="Pedido vindo de anúncio">
              <span className="material-symbols-outlined text-[12px]">campaign</span>
              {anuncio}
            </span>
          )}
        </div>
      )}
      {pedido.agendado && pedido.status === "Novo" && (
        <p className="mt-0.5 flex items-center gap-1 text-[11px] font-semibold text-secondary">
          <span className="material-symbols-outlined text-[14px]">schedule</span>
          Fora do horário — combinar entrega
        </p>
      )}

      {/* Prévia dos itens */}
      <div className="mt-1 space-y-0.5">
        {linhas.map((l, i) => (
          <p key={i} className="line-clamp-1 text-caption text-on-surface-variant">
            {l}
          </p>
        ))}
        {extra > 0 && (
          <p className="text-caption font-medium text-secondary">
            + {extra} {extra === 1 ? "produto" : "produtos"}
          </p>
        )}
        {linhas.length === 0 && (
          <p className="text-caption text-on-surface-variant">Sem itens</p>
        )}
      </div>

      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-2 border-t border-outline-variant/15 pt-1.5">
        <span className="whitespace-nowrap text-caption text-on-surface-variant">
          {dataHora(pedido.criadoEm)}
        </span>
        <span className="num whitespace-nowrap text-body-lg font-semibold text-primary">
          {brl(pedido.total)}
        </span>
      </div>
    </button>
  );
}
