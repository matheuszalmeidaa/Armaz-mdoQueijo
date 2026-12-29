"use client";

import { useCatalogo } from "@/lib/catalogo-store";
import { epocaDeNatal, idsDoNatal, natalDoPedido } from "@/lib/natal";
import { KpiNatal } from "@/components/Natal";
import { AlertasEstoque } from "@/components/AlertasEstoque";
import Link from "next/link";
import { useState, useSyncExternalStore } from "react";
import { brl } from "@/lib/catalogo";
import { usePedidosLive, type StatusLive } from "@/lib/pedidos-store";
import { useConfig } from "@/lib/config-store";

// Status em pílula suave (fundo claro + ponto + rótulo).
const STATUS_PILL: Record<StatusLive, { pill: string; dot: string }> = {
  Novo: { pill: "bg-error-container text-on-error-container", dot: "bg-error" },
  Preparando: {
    pill: "bg-warning-amber/15 text-on-secondary-container",
    dot: "bg-warning-amber",
  },
  "Em rota": {
    pill: "bg-primary-container/10 text-primary-container",
    dot: "bg-primary-container",
  },
  Entregue: { pill: "bg-tertiary-container/40 text-tertiary", dot: "bg-tertiary" },
  Cancelado: { pill: "bg-surface-container text-on-surface-variant", dot: "bg-outline" },
};

const CANAL_ICONE: Record<string, string> = {
  Delivery: "moped",
  PDV: "point_of_sale",
  Atacado: "pallet",
};

// Filtro de canal da lista de pedidos recentes. "Delivery" = pedidos do site.
type FiltroCanal = "Todos" | "Delivery" | "PDV" | "Atacado";
const FILTROS: { id: FiltroCanal; label: string }[] = [
  { id: "Todos", label: "Todos" },
  { id: "Delivery", label: "Site (delivery)" },
  { id: "PDV", label: "PDV" },
  { id: "Atacado", label: "Atacado" },
];

const CARD =
  "rounded-2xl border border-outline-variant/60 bg-surface-container-lowest shadow-card";

function iniciais(nome: string) {
  return nome
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}

const semAssinatura = () => () => {};

export default function AdminDashboard() {
  const pedidos = usePedidosLive();
  const cfg = useConfig();
  const [filtro, setFiltro] = useState<FiltroCanal>("Todos");

  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);
  // Pedido cancelado não entra nas vendas do dia nem no ticket médio.
  const pedidosHoje = pedidos.filter(
    (p) => p.criadoEm >= inicioHoje.getTime() && p.status !== "Cancelado"
  );

  const vendas = pedidosHoje.reduce((s, p) => s + p.total, 0);
  const novos = pedidos.filter((p) => p.status === "Novo").length;
  const ticket = pedidosHoje.length ? vendas / pedidosHoje.length : 0;
  const ativas = pedidos.filter(
    (p) => p.status === "Preparando" || p.status === "Em rota"
  ).length;
  const concluidas = pedidos.filter((p) => p.status === "Entregue").length;
  // Meta do dia: só a que o dono definiu em Configurações (nada inventado).
  const meta = Math.max(0, Number(cfg.metaDiaria) || 0);
  const metaPct = meta ? Math.min(100, Math.round((vendas / meta) * 100)) : 0;
  const falta = Math.max(0, meta - vendas);

  // Catálogo de Natal: quanto dos pedidos de hoje é de itens marcados para o Natal.
  const catalogo = useCatalogo();
  const idsNatal = cfg.natalAtivo === true ? idsDoNatal(catalogo) : new Set<string>();
  // Só no navegador (a página pode ter sido montada em outro mês).
  const epocaNatal = useSyncExternalStore(semAssinatura, epocaDeNatal, () => false);
  const natalHoje = pedidosHoje.reduce(
      (acc, p) => {
        const n = natalDoPedido(p.itens, idsNatal);
        return n.itens ? { pedidos: acc.pedidos + 1, valor: acc.valor + n.valor } : acc;
      },
      { pedidos: 0, valor: 0 }
    );

  const kpis = [
    { icone: "payments", rotulo: "Vendas de hoje", valor: brl(vendas), delta: `${pedidosHoje.length} ${pedidosHoje.length === 1 ? "pedido" : "pedidos"} hoje`, alerta: false },
    { icone: "receipt_long", rotulo: "Novos pedidos", valor: String(novos), delta: novos ? "aguardando" : "tudo em dia", alerta: novos > 0 },
    { icone: "shopping_cart", rotulo: "Ticket médio", valor: brl(ticket), delta: "por pedido", alerta: false },
    { icone: "local_shipping", rotulo: "Entregas ativas", valor: String(ativas), delta: `${concluidas} ${concluidas === 1 ? "concluída" : "concluídas"}`, alerta: false },
  ];

  const recentes = pedidos
    .filter((p) => filtro === "Todos" || p.canal === filtro)
    .slice(0, 6);

  const dataHoje = new Date().toLocaleDateString("pt-BR", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });

  return (
    <div className="mx-auto max-w-[1400px] space-y-lg">
      {/* Cabeçalho da página */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-display text-headline-lg text-on-surface">
            Visão geral
          </h1>
          <p
            className="mt-0.5 text-body-md text-on-surface-variant first-letter:uppercase"
            suppressHydrationWarning
          >
            {dataHoje}
          </p>
        </div>
        <div className="flex gap-2">
          <Link
            href="/admin/produtos/novo"
            className="flex items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 text-label-md text-on-surface shadow-xs transition-colors hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">add</span>
            Novo produto
          </Link>
          <Link
            href="/pdv"
            className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-label-md text-on-primary shadow-sm transition-opacity hover:opacity-90"
          >
            <span className="material-symbols-outlined text-[18px]">
              point_of_sale
            </span>
            Abrir PDV
          </Link>
        </div>
      </div>

      {/* Catálogo de Natal */}
      {cfg.natalAtivo === true && (idsNatal.size > 0 || epocaNatal) && (
      <KpiNatal
        valor={idsNatal.size > 0 ? brl(natalHoje.valor) : "Monte a sua lista"}
        detalhe={
          idsNatal.size > 0
            ? `hoje: ${natalHoje.pedidos} ${natalHoje.pedidos === 1 ? "pedido" : "pedidos"} com item de Natal · ${idsNatal.size} ${idsNatal.size === 1 ? "produto" : "produtos"} no catálogo`
            : "nenhum produto marcado para o Natal ainda"
        }
      >
        <Link
          href="/admin/catalogo"
          className="inline-flex items-center gap-1 rounded-full bg-[#b3261e] px-3 py-1.5 text-label-md font-semibold text-white"
        >
          {idsNatal.size > 0 ? "Organizar o Catálogo de Natal" : "Marcar os produtos de Natal"}
          <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </Link>
      </KpiNatal>
      )}

      {/* Estoque: acabando, vencendo e conferência semanal */}
      <AlertasEstoque />

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-md xl:grid-cols-4">
        {kpis.map((k, i) => (
          <div
            key={k.rotulo}
            className={`${CARD} animate-rise p-md transition-shadow hover:shadow-md`}
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-label-md font-medium text-on-surface-variant">
                {k.rotulo}
              </span>
              <span
                className={`grid h-9 w-9 flex-shrink-0 place-items-center rounded-xl ${
                  k.alerta
                    ? "bg-warning-amber/15 text-on-secondary-container"
                    : "bg-primary-container/10 text-secondary"
                }`}
              >
                <span className="material-symbols-outlined text-[20px]">
                  {k.icone}
                </span>
              </span>
            </div>
            <p className="num mt-3 font-display text-headline-lg text-on-surface">
              {k.valor}
            </p>
            <span
              className={`mt-2 inline-flex items-center rounded-full px-2 py-0.5 text-label-sm ${
                k.alerta
                  ? "bg-warning-amber/15 text-on-secondary-container"
                  : "bg-tertiary-container/40 text-tertiary"
              }`}
            >
              {k.delta}
            </span>
          </div>
        ))}
      </div>

      <div className="grid gap-md lg:grid-cols-3">
        {/* Pedidos recentes */}
        <section
          className={`${CARD} animate-rise p-md lg:col-span-2`}
          style={{ animationDelay: "240ms" }}
        >
          <div className="mb-md flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-headline-md text-headline-md text-on-surface">
              Pedidos recentes
            </h2>
            <Link
              href="/admin/pedidos"
              className="flex items-center gap-1 text-label-md text-secondary hover:underline"
            >
              Ver todos
              <span className="material-symbols-outlined text-[18px]">
                arrow_forward
              </span>
            </Link>
          </div>

          {/* Filtro por canal (Site = delivery) — controle segmentado */}
          <div className="no-scrollbar mb-md overflow-x-auto">
            <div className="inline-flex gap-0.5 rounded-full bg-surface-container p-1">
              {FILTROS.map((f) => (
                <button
                  key={f.id}
                  onClick={() => setFiltro(f.id)}
                  className={`whitespace-nowrap rounded-full px-3.5 py-1.5 text-label-sm ${
                    filtro === f.id
                      ? "bg-surface-container-lowest font-semibold text-on-surface shadow-xs"
                      : "text-on-surface-variant hover:text-on-surface"
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {recentes.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-center">
              <span className="grid h-12 w-12 place-items-center rounded-2xl bg-surface-container text-on-surface-variant">
                <span className="material-symbols-outlined">receipt_long</span>
              </span>
              <p className="text-body-md text-on-surface-variant">
                {filtro === "Todos"
                  ? "Nenhum pedido ainda. Delivery e PDV aparecem aqui."
                  : `Nenhum pedido no canal ${filtro === "Delivery" ? "Site (delivery)" : filtro}.`}
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left">
                <thead>
                  <tr className="border-b border-outline-variant/70 text-label-sm text-on-surface-variant">
                    <th className="pb-2.5 font-medium">Pedido</th>
                    <th className="pb-2.5 font-medium">Cliente</th>
                    <th className="pb-2.5 font-medium">Canal</th>
                    <th className="pb-2.5 font-medium">Status</th>
                    <th className="pb-2.5 text-right font-medium">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant/50">
                  {recentes.map((p) => (
                    <tr
                      key={p.id}
                      className="text-body-md text-on-surface transition-colors hover:bg-surface-container-low/70"
                    >
                      <td className="num py-3 pr-3 font-semibold">#{p.numero}</td>
                      <td className="py-3 pr-3">
                        <span className="flex items-center gap-2.5">
                          <span className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full bg-surface-container text-[11px] font-semibold text-on-surface-variant">
                            {iniciais(p.cliente)}
                          </span>
                          <span className="truncate">{p.cliente}</span>
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span className="inline-flex items-center gap-1 rounded-full border border-outline-variant px-2 py-0.5 text-label-sm text-on-surface-variant">
                          <span className="material-symbols-outlined text-[14px]">
                            {CANAL_ICONE[p.canal] ?? "shopping_bag"}
                          </span>
                          {p.canal}
                        </span>
                      </td>
                      <td className="py-3 pr-3">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-label-sm font-medium ${STATUS_PILL[p.status].pill}`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${STATUS_PILL[p.status].dot}`}
                          />
                          {p.status}
                        </span>
                      </td>
                      <td className="num py-3 text-right font-semibold">
                        {brl(p.total)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {/* Coluna lateral */}
        <div className="space-y-md">
          {/* Meta diária */}
          {meta > 0 ? (
          <section
            className="animate-rise relative overflow-hidden rounded-2xl bg-primary p-md text-on-primary shadow-lg"
            style={{ animationDelay: "300ms" }}
          >
            <div className="pointer-events-none absolute -right-10 -top-16 h-40 w-40 rounded-full bg-primary-container/50 blur-2xl" />
            <div className="relative">
              <div className="flex items-center justify-between">
                <span className="text-label-md font-medium text-on-primary/70">
                  Meta diária
                </span>
                <span className="num rounded-full bg-on-primary/15 px-2.5 py-0.5 text-label-sm font-semibold text-primary-fixed">
                  {metaPct}%
                </span>
              </div>
              <p className="num mt-2 font-display text-headline-lg text-cream-surface">
                {brl(vendas)}
                <span className="ml-1.5 text-body-md font-normal text-on-primary/60">
                  de {brl(meta)}
                </span>
              </p>
              <div className="mt-3 h-2 overflow-hidden rounded-full bg-on-primary/15">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-secondary-fixed-dim to-cream-surface transition-[width] duration-700 ease-mola"
                  style={{ width: `${metaPct}%` }}
                />
              </div>
              <p className="num mt-2.5 text-label-sm text-on-primary/70">
                {falta > 0
                  ? `Faltam ${brl(falta)} para bater a meta`
                  : "Meta do dia batida 🎉"}
              </p>
            </div>
          </section>
          ) : (
            <Link
              href="/admin/configuracoes#meta"
              className="flex items-center gap-sm rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest p-md text-label-md text-on-surface-variant hover:border-primary hover:text-primary"
            >
              <span className="material-symbols-outlined">flag</span>
              Defina a meta de vendas do dia em Configurações para acompanhar aqui.
            </Link>
          )}

          {/* Status da operação */}
          <section
            className={`${CARD} animate-rise p-md`}
            style={{ animationDelay: "360ms" }}
          >
            <h2 className="mb-md font-headline-md text-headline-md text-on-surface">
              Status da operação
            </h2>
            <div className="space-y-1.5">
              <LinhaStatus icone="notifications_active" texto="Pedidos novos" valor={String(novos)} alerta={novos > 0} />
              <LinhaStatus icone="local_shipping" texto="Entregas em andamento" valor={String(ativas)} />
              <LinhaStatus icone="check_circle" texto="Concluídos" valor={String(concluidas)} />
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

function LinhaStatus({
  icone,
  texto,
  valor,
  alerta,
}: {
  icone: string;
  texto: string;
  valor: string;
  alerta?: boolean;
}) {
  return (
    <div className="flex items-center justify-between rounded-xl border border-outline-variant/60 px-3 py-2.5">
      <span className="flex items-center gap-2.5 text-body-md text-on-surface">
        <span
          className={`grid h-8 w-8 place-items-center rounded-lg ${
            alerta
              ? "bg-warning-amber/15 text-on-secondary-container"
              : "bg-surface-container text-on-surface-variant"
          }`}
        >
          <span className="material-symbols-outlined text-[18px]">{icone}</span>
        </span>
        {texto}
      </span>
      <span
        className={`num font-headline-md text-headline-md ${
          alerta ? "text-on-secondary-container" : "text-on-surface"
        }`}
      >
        {valor}
      </span>
    </div>
  );
}
