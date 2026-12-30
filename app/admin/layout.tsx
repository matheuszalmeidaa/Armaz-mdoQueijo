"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import {
  useConfig,
  atualizarConfig,
  modoDaLoja,
  fimDoDia,
  type ModoLoja,
  useStatusLoja,
} from "@/lib/config-store";
import { DialogHost, confirmar } from "@/components/Dialogo";
import { usePedidosLive, useConexaoPainel } from "@/lib/pedidos-store";
import { useQuemEntrou } from "@/lib/quem-entrou";
import { ehAdministrador, paginaPermitida } from "@/lib/permissoes";
import { AppDoPainel, avisosAoSair, useAvisosEmDia, useIdDoAparelho } from "@/components/AvisosDePedido";

const NAV = [
  { href: "/admin", icon: "dashboard", label: "Dashboard" },
  { href: "/admin/recebimento", icon: "notifications_active", label: "Recebimento" },
  { href: "/admin/pedidos", icon: "receipt_long", label: "Pedidos" },
  { href: "/admin/produtos", icon: "inventory_2", label: "Produtos" },
  { href: "/admin/catalogo", icon: "tune", label: "Organizar catálogo" },
  { href: "/admin/ola", icon: "sync", label: "Conferir com o ola.click" },
  { href: "/admin/estoque", icon: "warehouse", label: "Estoque" },
  { href: "/admin/conferencia", icon: "fact_check", label: "Conferência" },
  { href: "/admin/lojas", icon: "storefront", label: "Lojas" },
  { href: "/admin/clientes", icon: "group", label: "Clientes" },
  { href: "/admin/relatorios", icon: "bar_chart", label: "Relatórios" },
  { href: "/admin/analises", icon: "insights", label: "Análises" },
  { href: "/admin/qrcode", icon: "qr_code_2", label: "QR do cardápio" },
  { href: "/admin/equipe", icon: "badge", label: "Equipe" },
  { href: "/admin/configuracoes", icon: "settings", label: "Configurações" },
];

// Mesmo menu, agrupado por assunto (sidebar do computador).
const GRUPOS = [
  { titulo: "Operação", de: 0, ate: 3 },
  { titulo: "Catálogo", de: 3, ate: 9 },
  { titulo: "Clientes e números", de: 9, ate: 12 },
  { titulo: "Loja", de: 12, ate: 15 },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const cfg = useConfig();
  // Menu conforme o perfil (Vendedor só vê as telas do dia a dia).
  const { nome: quem, perfil } = useQuemEntrou();
  const admin = ehAdministrador(perfil);
  const pode = (href: string) => paginaPermitida(perfil, href);
  // Mesmo status que o cliente vê (home/loja): horário + toggle mestre.
  // null = ainda carregando (o selo fica neutro em vez de mostrar a situação
  // do momento da publicação).
  const status = useStatusLoja();
  // Pedidos aguardando — vira o contador ao lado de "Recebimento".
  const novos = usePedidosLive().filter((p) => p.status === "Novo").length;
  // Abre/fecha da loja, na mão: seguir o horário, abrir agora (horário
  // estendido, vale até o fim do dia) ou fechar agora (até reabrir).
  const [menuLoja, setMenuLoja] = useState(false);
  const [avisoLoja, setAvisoLoja] = useState<{ ok: boolean; texto: string } | null>(null);
  // O painel está falando com o banco? (sem isso, nada salva nem chega)
  const conexao = useConexaoPainel();
  // Aplicativo no celular: mantém em dia a inscrição dos avisos de pedido.
  useAvisosEmDia();
  const idAviso = useIdDoAparelho();
  const modo = modoDaLoja(cfg);
  const hoje = cfg.excecoes.find((e) => e.data === new Date().toLocaleDateString("sv-SE")) ??
    cfg.horarios[new Date().getDay()];
  const definirModo = async (novo: ModoLoja) => {
    setMenuLoja(false);
    if (novo === modo) return;
    if (novo === "fechada") {
      const ok = await confirmar({
        titulo: "Fechar a loja agora?",
        mensagem: cfg.agendamentoAtivo
          ? "A loja fica fechada até você reabrir aqui, mesmo dentro do horário. O cliente ainda consegue pedir, e é avisado de que combinamos a entrega quando abrirmos."
          : "A loja fica fechada até você reabrir aqui, mesmo dentro do horário. Ninguém consegue fazer pedido enquanto isso.",
        okLabel: "Fechar loja",
        cancelLabel: "Cancelar",
        perigo: true,
      });
      if (!ok) return;
    }
    setAvisoLoja(null);
    const salvou = await atualizarConfig(
      novo === "aberta"
        ? { modoLoja: "aberta", abertaAte: fimDoDia(), aceitaPedidos: true }
        : novo === "fechada"
          ? { modoLoja: "fechada", abertaAte: undefined, aceitaPedidos: false }
          : { modoLoja: "auto", abertaAte: undefined, aceitaPedidos: true }
    );
    setAvisoLoja(
      salvou
        ? {
            ok: true,
            texto:
              novo === "aberta"
                ? "Loja aberta até o fim de hoje."
                : novo === "fechada"
                  ? "Loja fechada até você reabrir."
                  : "Loja seguindo o horário.",
          }
        : { ok: false, texto: "Não deu para salvar: o painel está sem conexão com o banco. Tente de novo em instantes." }
    );
    setTimeout(() => setAvisoLoja(null), salvou ? 4000 : 8000);
  };
  const OPCOES_LOJA: { modo: ModoLoja; icone: string; titulo: string; sub: string }[] = [
    {
      modo: "auto",
      icone: "schedule",
      titulo: "Seguir o horário",
      sub: hoje?.aberto ? `Hoje: ${hoje.abre} às ${hoje.fecha}` : "Hoje: fechada",
    },
    {
      modo: "aberta",
      icone: "door_open",
      titulo: "Abrir agora",
      sub: "Aberta até o fim de hoje, mesmo fora do horário.",
    },
    {
      modo: "fechada",
      icone: "door_front",
      titulo: "Fechar agora",
      sub: "Fechada até você reabrir aqui.",
    },
  ];

  const ativo = (href: string) =>
    href === "/admin" ? pathname === "/admin" : pathname.startsWith(href);

  return (
    <div className="flex h-dvh overflow-hidden bg-surface-container-low">
      <AppDoPainel />
      {/* Sidebar (desktop) */}
      <aside className="hidden w-[17rem] flex-shrink-0 flex-col border-r border-outline-variant/70 bg-surface lg:flex">
        <div className="flex items-center gap-3 px-5 pb-4 pt-5">
          <div className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-xl bg-primary-container font-titulo text-[22px] font-bold leading-none text-on-primary shadow-sm">
            A
          </div>
          <div className="min-w-0 leading-tight">
            <p className="truncate font-titulo text-[17px] font-bold text-on-surface">
              Armazém do Queijo
            </p>
            <p className="text-caption text-on-surface-variant">
              Painel de gestão
            </p>
          </div>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-3 pb-3">
          {GRUPOS.filter((g) => NAV.slice(g.de, g.ate).some((item) => pode(item.href))).map((g) => (
            <div key={g.titulo}>
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant/70">
                {g.titulo}
              </p>
              <div className="space-y-0.5">
                {NAV.slice(g.de, g.ate).filter((item) => pode(item.href)).map((item) => {
                  const on = ativo(item.href);
                  return (
                    <Link
                      key={item.href}
                      href={item.href}
                      aria-current={on ? "page" : undefined}
                      className={`group flex items-center gap-3 rounded-lg px-3 py-2 text-label-md transition-colors ${
                        on
                          ? "bg-primary-container/10 font-semibold text-on-surface"
                          : "font-medium text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
                      }`}
                    >
                      <span
                        className={`material-symbols-outlined text-[20px] ${
                          on
                            ? "text-secondary"
                            : "text-on-surface-variant group-hover:text-on-surface"
                        }`}
                      >
                        {item.icon}
                      </span>
                      <span className="truncate">{item.label}</span>
                      {item.href === "/admin/recebimento" && novos > 0 && (
                        <span className="num ml-auto rounded-full bg-primary-container px-1.5 py-0.5 text-[11px] font-semibold leading-none text-on-primary">
                          {novos}
                        </span>
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-outline-variant/70 p-3">
          <Link
            href="/"
            className="flex items-center gap-3 rounded-lg px-3 py-2 text-label-md font-medium text-on-surface-variant transition-colors hover:bg-surface-container hover:text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px]">logout</span>
            Voltar ao início
          </Link>
        </div>
      </aside>

      {/* Área principal */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="glass-nav sticky top-0 z-40 flex items-center gap-sm border-b border-outline-variant/70 bg-surface/85 px-md py-2.5 lg:px-lg">
          <label className="flex flex-grow items-center gap-2 rounded-full border border-outline-variant bg-surface-container-lowest px-4 py-2 shadow-xs transition-colors focus-within:border-outline lg:max-w-[26rem]">
            <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
              search
            </span>
            <input
              placeholder="Buscar pedidos, clientes ou produtos..."
              className="w-full bg-transparent text-body-md outline-none placeholder:text-on-surface-variant/60"
            />
          </label>
          <div className="ml-auto flex flex-shrink-0 items-center gap-1.5">
            <div className="relative">
              <button
                onClick={() => admin && setMenuLoja((v) => !v)}
                disabled={!admin}
                aria-haspopup="menu"
                aria-expanded={menuLoja}
                title={
                  status === null
                    ? "Conferindo a situação da loja"
                    : status.aberta
                      ? "Loja aberta"
                      : (status.motivo ?? "Loja fechada")
                }
                className={`flex items-center gap-2 rounded-full border px-3.5 py-2 text-label-md ${
                  status === null
                    ? "border-outline-variant bg-surface-container text-on-surface-variant"
                    : status.aberta
                      ? "border-tertiary/20 bg-tertiary-container/40 text-tertiary"
                      : "border-error/15 bg-error-container text-on-error-container"
                }`}
              >
                <span className="relative flex h-2 w-2">
                  {status?.aberta && (
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-tertiary opacity-60" />
                  )}
                  <span
                    className={`relative h-2 w-2 rounded-full ${
                      status === null ? "bg-outline" : status.aberta ? "bg-tertiary" : "bg-error"
                    }`}
                  />
                </span>
                {status === null ? "Loja" : status.aberta ? "Loja Aberta" : "Loja Fechada"}
                {modo !== "auto" && (
                  <span className="hidden text-[11px] font-normal opacity-80 sm:inline">
                    · por você
                  </span>
                )}
                {admin && <span className="material-symbols-outlined text-[18px]">expand_more</span>}
              </button>
              {avisoLoja && !menuLoja && (
                <p
                  role="status"
                  className={`absolute right-0 z-50 mt-2 w-[19rem] rounded-xl px-3 py-2 text-label-sm shadow-lg ${
                    avisoLoja.ok ? "bg-tertiary text-on-tertiary" : "bg-error-container text-on-error-container"
                  }`}
                >
                  {avisoLoja.texto}
                </p>
              )}
              {menuLoja && (
                <>
                  <button
                    aria-label="Fechar menu"
                    className="fixed inset-0 z-40 cursor-default"
                    onClick={() => setMenuLoja(false)}
                  />
                  <div
                    role="menu"
                    className="absolute right-0 z-50 mt-2 w-[19rem] rounded-2xl border border-outline-variant/60 bg-surface-container-lowest p-1.5 shadow-xl"
                  >
                    {OPCOES_LOJA.map((o) => (
                      <button
                        key={o.modo}
                        role="menuitemradio"
                        aria-checked={modo === o.modo}
                        onClick={() => definirModo(o.modo)}
                        className={`flex w-full items-start gap-sm rounded-xl px-3 py-2.5 text-left hover:bg-surface-container ${
                          modo === o.modo ? "bg-primary-container/10" : ""
                        }`}
                      >
                        <span className="material-symbols-outlined mt-0.5 text-[20px] text-on-surface-variant">
                          {o.icone}
                        </span>
                        <span className="min-w-0 flex-grow">
                          <span className="block text-label-md text-on-surface">{o.titulo}</span>
                          <span className="block text-label-sm text-on-surface-variant">
                            {o.sub}
                          </span>
                        </span>
                        {modo === o.modo && (
                          <span className="material-symbols-outlined text-[20px] text-primary">
                            check
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
            {quem && (
              <span className="hidden max-w-[12rem] truncate text-label-sm text-on-surface-variant md:inline" title={perfil && perfil !== quem ? `${quem} · ${perfil}` : quem}>
                {quem}
                {perfil !== quem && <span className="opacity-70"> · {perfil || "…"}</span>}
              </span>
            )}
            <form action="/api/sair" method="post" onSubmit={avisosAoSair}>
              {/* Quem sai do painel deixa de receber aviso de pedido neste aparelho. */}
              {idAviso && <input type="hidden" name="aviso" value={idAviso} />}
              <button
                type="submit"
                title="Sair"
                className="flex items-center gap-1.5 rounded-full px-3 py-2 text-label-md text-on-surface-variant hover:bg-surface-container hover:text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">
                  logout
                </span>
                <span className="hidden sm:inline">Sair</span>
              </button>
            </form>
          </div>
        </header>

        {/* Sem conexão com o banco: nada chega nem salva — avisa no topo. */}
        {conexao === "fora" && (
          <div role="alert" className="flex items-start gap-2 border-b border-danger-red/30 bg-error-container px-md py-2 text-label-md text-on-error-container lg:px-lg">
            <span className="material-symbols-outlined text-[20px]">cloud_off</span>
            <span>
              O painel não está conseguindo falar com o banco de dados. Produtos, pedidos e estoque não
              aparecem e as mudanças não são salvas até a conexão voltar.{" "}
              <Link href="/admin/conexao" className="font-semibold underline">
                Ver o que está errado
              </Link>
            </span>
          </div>
        )}

        {/* Nav mobile (scroll horizontal) */}
        <nav className="no-scrollbar flex gap-1.5 overflow-x-auto border-b border-outline-variant/60 bg-surface px-md py-2 lg:hidden">
          {NAV.filter((item) => pode(item.href)).map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-label-sm ${
                ativo(item.href)
                  ? "bg-primary text-on-primary"
                  : "bg-surface-container text-on-surface"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {item.icon}
              </span>
              {item.label}
              {item.href === "/admin/recebimento" && novos > 0 && (
                <span className="num rounded-full bg-primary-container px-1.5 text-[11px] font-semibold text-on-primary">
                  {novos}
                </span>
              )}
            </Link>
          ))}
        </nav>

        <main className="min-h-0 flex-1 overflow-y-auto p-md lg:p-lg">
          {children}
        </main>
      </div>
      <DialogHost />
    </div>
  );
}
