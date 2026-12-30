"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { usePedidosLive, type PedidoLive } from "@/lib/pedidos-store";
import { useCatalogo } from "@/lib/catalogo-store";
import { idsDoNatal, natalDoPedido } from "@/lib/natal";
import { useConfig } from "@/lib/config-store";
import { COLUNAS, colunaDe } from "@/lib/pedido-ui";
import { CardPedido } from "@/components/CardPedido";
import { PainelPedido } from "@/components/PainelPedido";
import { useAbertoNaUrl } from "@/lib/url-aberto";
import { ComandaTermica } from "@/components/ComandaTermica";
import { useEstoque } from "@/lib/estoque-store";
import { avisosEstoquePedido } from "@/lib/estoque-pedido";
import { BotaoAvisos } from "@/components/AvisosDePedido";

// --- Alerta sonoro (um único AudioContext, destravado no 1º gesto) ---
let audioCtx: AudioContext | null = null;
function getCtx(): AudioContext | null {
  try {
    if (!audioCtx) {
      const Ctx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      audioCtx = new Ctx();
    }
    return audioCtx;
  } catch {
    return null;
  }
}
function beep() {
  const ctx = getCtx();
  if (!ctx) return;
  if (ctx.state === "suspended") ctx.resume().catch(() => {});
  try {
    const tocar = (freq: number, atraso: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.connect(g);
      g.connect(ctx.destination);
      o.type = "sine";
      o.frequency.value = freq;
      const t = ctx.currentTime + atraso;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
      o.start(t);
      o.stop(t + 0.36);
    };
    tocar(880, 0);
    tocar(1175, 0.18);
  } catch {}
}

// Cores suaves por coluna (dentro do padrão da marca).
const COL_ACCENT: Record<string, string> = {
  ATACADO: "text-secondary",
  RETIRADA: "text-secondary",
  "ILHÉUS (SÁBADO)": "text-primary",
  "PEDIDO NOVO": "text-error",
  SEPARADO: "text-secondary",
  "EM ROTA": "text-primary",
  ENTREGUE: "text-tertiary",
};

export default function Recebimento() {
  // Estoque ao vivo: avisa no cartão quando um item precisa ser separado já
  // (estoque baixo) ou não tem quantidade suficiente. Pedido já baixado não avisa.
  useEstoque();
  const avisoEstoque = (p: PedidoLive): "falta" | "baixo" | undefined => {
    if (p.status === "Entregue" || p.status === "Cancelado") return undefined;
    if ((p.historico ?? []).some((h) => h.texto.startsWith("Estoque baixado"))) return undefined;
    const a = avisosEstoquePedido(p.itens);
    return a.some((x) => x.tipo === "falta") ? "falta" : a.length ? "baixo" : undefined;
  };

  // O quadro é só do que está em andamento ou concluído: cancelados ficam na
  // tela de Pedidos (filtro "Cancelado").
  const pedidos = usePedidosLive().filter((p) => p.status !== "Cancelado");
  // Pedidos com item do Catálogo de Natal ganham o selo no card.
  const catalogoNatal = useCatalogo();
  const natalLigado = useConfig().natalAtivo === true;
  const idsNatal = useMemo(() => (natalLigado ? idsDoNatal(catalogoNatal) : new Set<string>()), [catalogoNatal, natalLigado]);
  const [somOn, setSomOn] = useState(true);
  const [autoPrint, setAutoPrint] = useState(false);
  // O pedido aberto fica na URL (?pedido=): o voltar do celular fecha o painel
  // e o endereço da tela leva de novo ao mesmo pedido.
  const [selId, setSelId] = useAbertoNaUrl("pedido", "produto");
  const [msg, setMsg] = useState("");
  const [printAlvo, setPrintAlvo] = useState<PedidoLive | null>(null);
  const prevLen = useRef<number | null>(null);
  const prevIds = useRef<Set<string>>(new Set());
  const [flash, setFlash] = useState(false);

  // Lembra a preferência de impressão automática neste aparelho.
  useEffect(() => {
    setAutoPrint(localStorage.getItem("armazem-auto-print") === "1");
  }, []);
  function alternarAutoPrint() {
    setAutoPrint((v) => {
      const novo = !v;
      localStorage.setItem("armazem-auto-print", novo ? "1" : "0");
      return novo;
    });
  }

  // Dispara a impressão de uma comanda (manual ou automática).
  function imprimir(p: PedidoLive) {
    setPrintAlvo(p);
    // Aguarda o React pintar a comanda antes de abrir o diálogo de impressão.
    setTimeout(() => window.print(), 120);
  }

  useEffect(() => {
    if (prevLen.current !== null && pedidos.length > prevLen.current) {
      if (somOn) beep();
      setFlash(true);
      setTimeout(() => setFlash(false), 1500);
      // Impressão automática do(s) pedido(s) realmente novo(s).
      if (autoPrint) {
        const novos = pedidos.filter((p) => !prevIds.current.has(p.id));
        if (novos.length) imprimir(novos[0]);
      }
    }
    prevLen.current = pedidos.length;
    prevIds.current = new Set(pedidos.map((p) => p.id));
  }, [pedidos.length, somOn, autoPrint, pedidos]);

  useEffect(() => {
    const destravar = () => {
      getCtx()?.resume().catch(() => {});
      window.removeEventListener("pointerdown", destravar);
      window.removeEventListener("keydown", destravar);
    };
    window.addEventListener("pointerdown", destravar);
    window.addEventListener("keydown", destravar);
    return () => {
      window.removeEventListener("pointerdown", destravar);
      window.removeEventListener("keydown", destravar);
    };
  }, []);

  const sel = pedidos.find((p) => p.id === selId) ?? null;
  const porColuna = (col: string) =>
    pedidos.filter((p) => colunaDe(p) === col);
  const novos = porColuna("PEDIDO NOVO").length;

  function toast(t: string) {
    setMsg(t);
    setTimeout(() => setMsg(""), 2200);
  }

  return (
    <div className="space-y-md">
      <div className="flex flex-wrap items-center justify-between gap-md">
        <div>
          <h1 className="flex items-center gap-sm font-headline-lg text-headline-lg text-primary">
            Recebimento
            {novos > 0 && (
              <span
                className={`rounded-full bg-error px-2.5 py-0.5 text-label-sm font-bold text-on-error ${flash ? "animate-pulse" : ""}`}
              >
                {novos} novo{novos === 1 ? "" : "s"}
              </span>
            )}
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Painel operacional ao vivo. Quando entra um pedido novo, toca o alerta.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <BotaoAvisos />
          <button
            onClick={alternarAutoPrint}
            title="Imprime a comanda automaticamente quando entra um pedido novo"
            className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-label-md ${
              autoPrint
                ? "border-tertiary/40 text-tertiary"
                : "border-outline-variant text-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              {autoPrint ? "print" : "print_disabled"}
            </span>
            Impressão {autoPrint ? "automática" : "manual"}
          </button>
          <button
            onClick={() => {
              const novo = !somOn;
              setSomOn(novo);
              if (novo) beep();
            }}
            className={`flex items-center gap-1 rounded-lg border px-3 py-2 text-label-md ${
              somOn
                ? "border-tertiary/40 text-tertiary"
                : "border-outline-variant text-on-surface-variant"
            }`}
          >
            <span className="material-symbols-outlined text-[20px]">
              {somOn ? "notifications_active" : "notifications_off"}
            </span>
            Som {somOn ? "ligado" : "desligado"}
          </button>
        </div>
      </div>

      {/* Kanban — 6 colunas responsivas, sem scroll horizontal no desktop */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4 lg:gap-3 xl:grid-cols-7">
        {COLUNAS.map((col) => {
          const cards = porColuna(col);
          const ehNovo = col === "PEDIDO NOVO";
          return (
            <div
              key={col}
              className={`flex flex-col rounded-xl p-2 ${
                ehNovo
                  ? "bg-error-container/15"
                  : "bg-surface-container/40"
              }`}
            >
              <div className="mb-2 flex items-center justify-between px-0.5">
                <h2
                  className={`text-[11px] font-bold uppercase leading-tight tracking-wide ${COL_ACCENT[col]}`}
                >
                  {col}
                </h2>
                <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-surface px-1.5 text-[11px] font-bold text-on-surface-variant">
                  {cards.length}
                </span>
              </div>
              <div className="space-y-2">
                {cards.map((p) => (
                  <CardPedido
                    key={p.id}
                    pedido={p}
                    onClick={() => setSelId(p.id)}
                    maxItens={3}
                    novo={ehNovo}
                    natal={natalDoPedido(p.itens, idsNatal).itens > 0}
                    estoque={avisoEstoque(p)}
                  />
                ))}
                {cards.length === 0 && (
                  <p className="py-3 text-center text-caption text-on-surface-variant/60">
                    —
                  </p>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {sel && (
        <PainelPedido
          key={sel.id}
          pedido={sel}
          onFechar={() => setSelId(null)}
          toast={toast}
          imprimir={imprimir}
        />
      )}

      {/* Comanda térmica (oculta na tela; só aparece ao imprimir) */}
      <ComandaTermica pedido={printAlvo} />

      {msg && (
        <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-lg bg-on-surface px-md py-2.5 text-body-md text-surface shadow-lg">
          {msg}
        </div>
      )}
    </div>
  );
}
