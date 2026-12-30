"use client";

import { useMemo, useState } from "react";
import { bateNome, brl } from "@/lib/catalogo";
import { usePedidosLive, FLUXO } from "@/lib/pedidos-store";
import { useCatalogo } from "@/lib/catalogo-store";
import { useConfig } from "@/lib/config-store";
import {
  tipoLista,
  pagamentoDe,
  noPeriodo,
  anuncioDe,
  LABEL_STATUS,
  combinaDoPedido,
} from "@/lib/pedido-ui";
import { epocaDe, idsDoNatal, natalDoPedido } from "@/lib/natal";
import { CardPedido } from "@/components/CardPedido";
import { PainelPedido } from "@/components/PainelPedido";
import { useAbertoNaUrl } from "@/lib/url-aberto";
import { KpiNatal } from "@/components/Natal";

const TIPOS = ["Todos", "Delivery", "Retirada", "Balcão", "Atacado"] as const;
const STATUS = ["Todos", ...FLUXO, "Cancelado"] as const;
const PAGTOS = ["Todos", "pago", "parcial", "pendente"] as const;
const PERIODOS = ["Tudo", "Hoje", "Ontem", "7 dias"] as const;
const SEGMENTOS = ["Todos", "Natal", "Combina com", "Fora do horário", "De anúncio"] as const;

export default function AdminPedidos() {
  const pedidos = usePedidosLive();
  const catalogo = useCatalogo();
  const [busca, setBusca] = useState("");
  const [tipo, setTipo] = useState<(typeof TIPOS)[number]>("Todos");
  const [status, setStatus] = useState<(typeof STATUS)[number]>("Todos");
  const [pagto, setPagto] = useState<(typeof PAGTOS)[number]>("Todos");
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]>("Tudo");
  const [segmento, setSegmento] = useState<(typeof SEGMENTOS)[number]>("Todos");
  // O pedido aberto fica na URL (?pedido=): o voltar do celular fecha o painel
  // e o endereço da tela leva de novo ao mesmo pedido.
  const [selId, setSelId] = useAbertoNaUrl("pedido", "produto");
  const [msg, setMsg] = useState("");

  // Catálogo de Natal: quais pedidos têm item marcado para o Natal.
  const cfgLoja = useConfig();
  const natalLigado = cfgLoja.natalAtivo === true;
  // "Natal" é o nome interno do segmento; na tela aparece o tema em vigor (Ano Novo ou Natal).
  const epoca = epocaDe(cfgLoja);
  const nomeSegmento = (s: string) => (s === "Natal" ? epoca.nome : s);
  // Os filtros ficam recolhidos: à vista só a busca, o período e o botão "Filtros".
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const ativos = [
    tipo !== "Todos" && { rotulo: `Tipo: ${tipo}`, limpar: () => setTipo("Todos") },
    status !== "Todos" && { rotulo: `Status: ${status in LABEL_STATUS ? LABEL_STATUS[status as never] : status}`, limpar: () => setStatus("Todos") },
    pagto !== "Todos" && { rotulo: `Pagamento: ${pagto}`, limpar: () => setPagto("Todos") },
    segmento !== "Todos" && { rotulo: nomeSegmento(segmento), limpar: () => setSegmento("Todos") },
  ].filter(Boolean) as { rotulo: string; limpar: () => void }[];
  const limparFiltros = () => {
    setTipo("Todos");
    setStatus("Todos");
    setPagto("Todos");
    setSegmento("Todos");
  };
  const idsNatal = useMemo(() => (natalLigado ? idsDoNatal(catalogo) : new Set<string>()), [catalogo, natalLigado]);
  const temNatal = (p: (typeof pedidos)[number]) => natalDoPedido(p.itens, idsNatal).itens > 0;

  const lista = useMemo(() => {
    const q = busca.trim();
    const digitos = q.replace(/\D/g, "");
    return pedidos
      .filter((p) => {
        if (tipo !== "Todos" && tipoLista(p) !== tipo) return false;
        if (status !== "Todos" && p.status !== status) return false;
        if (pagto !== "Todos" && pagamentoDe(p) !== pagto) return false;
        if (!noPeriodo(p.criadoEm, periodo)) return false;
        if (segmento === "Natal" && natalDoPedido(p.itens, idsNatal).itens === 0) return false;
        if (segmento === "Combina com" && combinaDoPedido(p.itens).itens === 0) return false;
        if (segmento === "Fora do horário" && !p.agendado) return false;
        if (segmento === "De anúncio" && !anuncioDe(p)) return false;
        if (q) {
          // Busca por cliente, item, endereço ou observação (sem depender de
          // acento) e por número do pedido ou telefone (só os dígitos).
          const texto = `${p.numero} ${p.cliente} ${p.entrega ?? ""} ${p.itens
            .map((i) => i.nome)
            .join(" ")} ${p.observacao ?? ""}`;
          const numeros = `${p.numero} ${(p.telefone ?? "").replace(/\D/g, "")}`;
          const achou = bateNome(texto, q) || (digitos.length >= 3 && numeros.includes(digitos));
          if (!achou) return false;
        }
        return true;
      })
      .sort((a, b) => b.criadoEm - a.criadoEm);
  }, [pedidos, busca, tipo, status, pagto, periodo, segmento, idsNatal]);

  const sel = pedidos.find((p) => p.id === selId) ?? null;
  // Números do que está na tela (cancelado não conta como venda).
  const validos = lista.filter((p) => p.status !== "Cancelado");
  const totalFiltrado = validos.reduce((s, p) => s + p.total, 0);
  const ticket = validos.length ? totalFiltrado / validos.length : 0;
  const aReceber = validos
    .filter((p) => pagamentoDe(p) !== "pago")
    .reduce((s, p) => s + Math.max(0, p.total - (p.valorPago ?? 0)), 0);
  const natal = validos.reduce(
    (acc, p) => {
      const n = natalDoPedido(p.itens, idsNatal);
      return n.itens ? { pedidos: acc.pedidos + 1, valor: acc.valor + n.valor } : acc;
    },
    { pedidos: 0, valor: 0 }
  );

  function toast(t: string) {
    setMsg(t);
    setTimeout(() => setMsg(""), 2200);
  }

  return (
    <div className="space-y-md">
      <div>
        <h1 className="font-headline-lg text-headline-lg text-primary">Pedidos</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          Central de consulta e gerenciamento. Os números abaixo são do que está
          filtrado na tela.
        </p>
      </div>

      {/* Números do filtro */}
      <div className={`grid grid-cols-2 gap-sm ${idsNatal.size > 0 ? "lg:grid-cols-5" : "lg:grid-cols-4"}`}>
        {[
          { rotulo: "Pedidos", valor: String(lista.length), detalhe: lista.length !== validos.length ? `${lista.length - validos.length} cancelado(s)` : "na tela" },
          { rotulo: "Vendido", valor: brl(totalFiltrado), detalhe: "sem os cancelados" },
          { rotulo: "Ticket médio", valor: brl(ticket), detalhe: "por pedido" },
          { rotulo: "A receber", valor: brl(aReceber), detalhe: "pendente ou parcial" },
        ].map((k) => (
          <div key={k.rotulo} data-kpi={k.rotulo} className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-md shadow-card">
            <span className="text-label-md font-medium text-on-surface-variant">{k.rotulo}</span>
            <p className="num mt-2 font-display text-headline-md text-on-surface">{k.valor}</p>
            <span className="mt-1 inline-block text-label-sm text-on-surface-variant">{k.detalhe}</span>
          </div>
        ))}
        {idsNatal.size > 0 && (
          <div className="col-span-2 lg:col-span-1">
            <KpiNatal
              rotulo={epoca.nome}
              valor={brl(natal.valor)}
              detalhe={`${natal.pedidos} ${natal.pedidos === 1 ? "pedido" : "pedidos"} com item de ${epoca.nome}`}
            />
          </div>
        )}
      </div>

      {/* Busca, período e o botão que abre os demais filtros */}
      <div className="flex flex-col gap-sm lg:flex-row lg:items-center">
        <div className="flex flex-1 items-center gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2.5">
          <span className="material-symbols-outlined text-on-surface-variant">search</span>
          <input
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nº, cliente, telefone, produto ou endereço..."
            aria-label="Buscar pedidos"
            className="w-full bg-transparent text-body-md outline-none placeholder:text-on-surface-variant/60"
          />
          {busca && (
            <button onClick={() => setBusca("")} aria-label="Limpar busca" className="material-symbols-outlined text-on-surface-variant">
              close
            </button>
          )}
        </div>
        <div className="flex items-center gap-sm">
          <div role="group" aria-label="Período" className="flex rounded-lg border border-outline-variant bg-surface-container-lowest p-0.5">
            {PERIODOS.map((o) => (
              <button
                key={o}
                onClick={() => setPeriodo(o)}
                aria-pressed={periodo === o}
                className={`whitespace-nowrap rounded-md px-2.5 py-1.5 text-label-md transition-colors ${
                  periodo === o ? "bg-primary text-on-primary" : "text-on-surface-variant hover:text-on-surface"
                }`}
              >
                {o}
              </button>
            ))}
          </div>
          <button
            data-filtros-botao
            onClick={() => setFiltrosAbertos((v) => !v)}
            aria-expanded={filtrosAbertos}
            aria-controls="filtros-pedidos"
            className={`flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-md py-2 text-label-md transition-colors ${
              filtrosAbertos || ativos.length > 0
                ? "border-primary bg-primary/5 text-primary"
                : "border-outline-variant bg-surface-container-lowest text-on-surface"
            }`}
          >
            <span className="material-symbols-outlined text-[18px]">filter_list</span>
            Filtros
            {ativos.length > 0 && (
              <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-on-primary">
                {ativos.length}
              </span>
            )}
            <span className="material-symbols-outlined text-[18px]">{filtrosAbertos ? "expand_less" : "expand_more"}</span>
          </button>
        </div>
      </div>

      {/* Filtros ligados, à vista mesmo com o painel fechado */}
      {!filtrosAbertos && ativos.length > 0 && (
        <div data-filtros-ativos className="flex flex-wrap items-center gap-1.5">
          {ativos.map((a) => (
            <button
              key={a.rotulo}
              onClick={a.limpar}
              className="flex items-center gap-1 rounded-full bg-primary px-2.5 py-1 text-label-sm font-medium text-on-primary"
              title="Tirar este filtro"
            >
              {a.rotulo}
              <span className="material-symbols-outlined text-[14px]">close</span>
            </button>
          ))}
          <button onClick={limparFiltros} className="px-1 text-label-sm text-on-surface-variant underline underline-offset-2">
            Limpar filtros
          </button>
        </div>
      )}

      {filtrosAbertos && (
        <div id="filtros-pedidos" data-filtros-painel className="space-y-sm rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-md">
          <Filtro rotulo="Tipo" opcoes={TIPOS} valor={tipo} onSel={setTipo} />
          <Filtro
            rotulo="Status"
            opcoes={STATUS}
            valor={status}
            onSel={setStatus}
            label={(s) => (s in LABEL_STATUS ? LABEL_STATUS[s as never] : s)}
          />
          <div className="flex flex-wrap gap-md">
            <Filtro rotulo="Pagamento" opcoes={PAGTOS} valor={pagto} onSel={setPagto} />
            <Filtro rotulo="Segmento" opcoes={natalLigado ? SEGMENTOS : SEGMENTOS.filter((s) => s !== "Natal")} valor={segmento} onSel={setSegmento} label={nomeSegmento} />
          </div>
          {ativos.length > 0 && (
            <button onClick={limparFiltros} className="text-label-sm text-on-surface-variant underline underline-offset-2">
              Limpar filtros
            </button>
          )}
        </div>
      )}

      {/* Lista (grade de cards) */}
      {lista.length === 0 ? (
        <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-lg text-center">
          <span className="material-symbols-outlined text-[40px] text-on-surface-variant/50">
            receipt_long
          </span>
          <p className="mt-sm text-body-md text-on-surface-variant">
            Nenhum pedido com esses filtros.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-sm sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {lista.map((p) => (
            <CardPedido
              key={p.id}
              pedido={p}
              onClick={() => setSelId(p.id)}
              maxItens={3}
              detalhe
              natal={temNatal(p)}
            />
          ))}
        </div>
      )}

      {sel && (
        <PainelPedido key={sel.id} pedido={sel} onFechar={() => setSelId(null)} toast={toast} />
      )}

      {msg && (
        <div className="fixed bottom-4 left-1/2 z-[70] -translate-x-1/2 rounded-lg bg-on-surface px-md py-2.5 text-body-md text-surface shadow-lg">
          {msg}
        </div>
      )}
    </div>
  );
}

function Filtro<T extends string>({
  rotulo,
  opcoes,
  valor,
  onSel,
  label,
}: {
  rotulo: string;
  opcoes: readonly T[];
  valor: T;
  onSel: (v: T) => void;
  label?: (v: T) => string;
}) {
  return (
    <div>
      <span className="mb-1 block text-label-sm text-on-surface-variant">{rotulo}</span>
      <div className="no-scrollbar flex gap-1 overflow-x-auto">
        {opcoes.map((o) => (
          <button
            key={o}
            onClick={() => onSel(o)}
            className={`flex-shrink-0 rounded-full px-3 py-1 text-label-sm first-letter:uppercase transition-colors ${
              valor === o
                ? "bg-primary text-on-primary"
                : "bg-surface-container text-on-surface-variant"
            }`}
          >
            {label ? label(o) : o}
          </button>
        ))}
      </div>
    </div>
  );
}
