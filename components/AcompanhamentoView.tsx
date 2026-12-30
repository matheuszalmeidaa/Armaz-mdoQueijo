"use client";

import { entregaEmIlheus } from "@/lib/regras";
import Link from "next/link";
import { useEffect, useState } from "react";
import {
  cancelarEnvioWhatsApp,
  envioWhatsAppPendente,
  lerLinkWhatsApp,
  registrarEnvioWhatsApp,
  whatsAppJaAberto,
  type PedidoLive,
  type StatusLive,
} from "@/lib/pedidos-store";
import { useConfig } from "@/lib/config-store";
import { linkWhatsApp } from "@/lib/pedido-msg";
import { AnimacaoPedido } from "@/components/AnimacaoPedido";

type Etapa = { icone: string; titulo: string; sub: string };

// Pedido recém-feito: a conversa do WhatsApp abre sozinha depois desta contagem.
const CONTAGEM_ZAP = 5;

const ETAPAS_ENTREGA: Etapa[] = [
  { icone: "receipt_long", titulo: "Pedido recebido", sub: "Aguardando o Armazém confirmar" },
  { icone: "inventory_2", titulo: "Pedido separado", sub: "Preparando seu pedido com cuidado" },
  { icone: "local_shipping", titulo: "Saiu para entrega", sub: "A caminho do seu endereço" },
  { icone: "home", titulo: "Entregue", sub: "Bom apetite!" },
];
const PASSO_ENTREGA: Record<StatusLive, number> = {
  Novo: 0,
  Preparando: 1,
  "Em rota": 2,
  Entregue: 3,
  Cancelado: 0,
};
const HERO_ENTREGA: Record<StatusLive, Etapa> = {
  Novo: { titulo: "Pedido recebido!", sub: "O Armazém já vai confirmar seu pedido.", icone: "receipt_long" },
  Preparando: { titulo: "Preparando seu pedido...", sub: "Estamos selecionando e embalando com cuidado.", icone: "inventory_2" },
  "Em rota": { titulo: "Saiu para entrega!", sub: "Seu pedido está a caminho.", icone: "local_shipping" },
  Entregue: { titulo: "Pedido entregue!", sub: "Bom apetite! Obrigado por comprar no Armazém.", icone: "home" },
  Cancelado: { titulo: "Pedido cancelado", sub: "Este pedido foi cancelado pela loja.", icone: "cancel" },
};

const ETAPAS_RETIRADA: Etapa[] = [
  { icone: "receipt_long", titulo: "Pedido recebido", sub: "Aguardando o Armazém confirmar" },
  { icone: "inventory_2", titulo: "Pedido separado", sub: "Pronto para retirar no balcão" },
  { icone: "storefront", titulo: "Retirado", sub: "Obrigado pela preferência!" },
];
const PASSO_RETIRADA: Record<StatusLive, number> = {
  Novo: 0,
  Preparando: 1,
  "Em rota": 2,
  Entregue: 2,
  Cancelado: 0,
};
const HERO_RETIRADA: Record<StatusLive, Etapa> = {
  Novo: { titulo: "Pedido recebido!", sub: "O Armazém já vai confirmar seu pedido.", icone: "receipt_long" },
  Preparando: { titulo: "Preparando seu pedido...", sub: "Avisamos assim que estiver pronto.", icone: "inventory_2" },
  "Em rota": { titulo: "Pronto para retirar!", sub: "Pode vir buscar no balcão.", icone: "storefront" },
  Entregue: { titulo: "Pedido retirado!", sub: "Obrigado pela preferência!", icone: "storefront" },
  Cancelado: { titulo: "Pedido cancelado", sub: "Este pedido foi cancelado pela loja.", icone: "cancel" },
};

export function AcompanhamentoView({
  pedido,
  carregando,
}: {
  pedido?: PedidoLive;
  carregando?: boolean;
}) {
  const cfg = useConfig();
  const [copiado, setCopiado] = useState(false);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);
  // Link do WhatsApp com o pedido (só existe no aparelho de quem pediu).
  const [linkZap, setLinkZap] = useState<string | null>(null);
  // contando = pedido acabou de ser feito nesta aba: a conversa abre sozinha no
  // fim da contagem (ou no toque). aberto = a conversa já foi aberta uma vez.
  const [zapContando, setZapContando] = useState(false);
  const [zapAberto, setZapAberto] = useState(false);
  const [segundos, setSegundos] = useState(CONTAGEM_ZAP);
  const pedidoId = pedido?.id;
  useEffect(() => {
    const link = pedidoId ? lerLinkWhatsApp(pedidoId) : null;
    setLinkZap(link);
    setZapAberto(Boolean(pedidoId) && whatsAppJaAberto(pedidoId as string));
    setZapContando(Boolean(link && pedidoId) && envioWhatsAppPendente(pedidoId as string));
    setSegundos(CONTAGEM_ZAP);
  }, [pedidoId]);
  const novo = (pedido?.status ?? "Novo") === "Novo";
  useEffect(() => {
    if (!zapContando || !linkZap || !pedidoId || !novo) return;
    const t = setTimeout(() => {
      if (segundos > 1) {
        setSegundos(segundos - 1);
        return;
      }
      registrarEnvioWhatsApp(pedidoId);
      setZapContando(false);
      setZapAberto(true);
      // Sem toque do cliente o navegador não deixa abrir outra aba: a própria
      // aba vai para a conversa (no celular, abre o aplicativo). "Voltar"
      // retorna a esta tela.
      window.location.href = linkZap;
    }, 1000);
    return () => clearTimeout(t);
  }, [zapContando, segundos, linkZap, pedidoId, novo]);
  function aoTocarNoZap() {
    if (pedidoId) registrarEnvioWhatsApp(pedidoId);
    setZapContando(false);
    setZapAberto(true);
  }
  function naoAbrirSozinho() {
    cancelarEnvioWhatsApp();
    setZapContando(false);
  }

  const status: StatusLive = pedido?.status ?? "Novo";
  const retirada = pedido?.modo === "retirada";
  const ETAPAS = retirada ? ETAPAS_RETIRADA : ETAPAS_ENTREGA;
  const passoAtual = (retirada ? PASSO_RETIRADA : PASSO_ENTREGA)[status];
  const hero = (retirada ? HERO_RETIRADA : HERO_ENTREGA)[status];
  const numero = pedido?.numero ?? "----";

  const ajudaHref =
    linkWhatsApp(cfg.whatsapp, `Olá! Preciso de ajuda com meu pedido #${numero}.`) ??
    undefined;

  const linkPedido = pedido ? `${origin}/pedido/${pedido.id}` : "";
  async function copiarLink() {
    if (!linkPedido) return;
    try {
      await navigator.clipboard.writeText(linkPedido);
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2000);
    } catch {}
  }

  if (!pedido && carregando) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-[28rem] flex-col items-center justify-center gap-sm text-on-surface-variant">
        <span className="material-symbols-outlined animate-spin text-[32px] text-primary">
          progress_activity
        </span>
        Carregando seu pedido…
      </main>
    );
  }

  if (!pedido) {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-[28rem] flex-col items-center justify-center gap-md px-md text-center">
        <span className="material-symbols-outlined text-[56px] text-outline">
          receipt_long
        </span>
        <p className="text-body-md text-on-surface-variant">
          Não encontramos este pedido.
        </p>
        <Link href="/loja" className="rounded-lg bg-primary px-lg py-3 text-on-primary">
          Ver a loja
        </Link>
      </main>
    );
  }

  // Pedido cancelado: nada de etapas nem animação de entrega — só o aviso claro.
  if (pedido.status === "Cancelado") {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-[28rem] flex-col items-center justify-center gap-md px-md text-center">
        <span className="material-symbols-outlined text-[56px] text-outline">cancel</span>
        <h1 className="font-headline-md text-headline-md text-on-surface">
          Pedido #{pedido.numero} cancelado
        </h1>
        <p className="text-body-md text-on-surface-variant">
          Este pedido foi cancelado pela loja. Se você não pediu o cancelamento,
          fale com a gente pelo WhatsApp.
        </p>
        <Link href="/loja" className="rounded-lg bg-primary px-lg py-3 text-on-primary">
          Voltar ao catálogo
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-full max-w-[28rem] pb-24">
      <header className="sticky top-0 z-50 flex items-center justify-between border-b border-outline-variant/30 bg-surface/90 px-md py-sm backdrop-blur-md">
        <Link href="/loja" className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95">
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <span className="font-headline-md text-headline-md text-primary">Seu Pedido</span>
        <span className="text-label-sm text-on-surface-variant">Pedido #{numero}</span>
      </header>

      {/* Status atual */}
      <section className="px-md pt-md">
        <div className="flex flex-col items-center rounded-xl bg-surface-container-lowest p-lg text-center shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          {status === "Entregue" ? (
            <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 border-tertiary/40 bg-tertiary/10 text-tertiary">
              <span className="material-symbols-outlined text-[32px]">
                {retirada ? "storefront" : "home"}
              </span>
            </div>
          ) : (
            <AnimacaoPedido modo={retirada ? "retirada" : "entrega"} />
          )}
          <h1 className="mt-md font-headline-lg text-headline-lg text-primary">
            {hero.titulo}
          </h1>
          <p className="mt-xs text-body-md text-on-surface-variant">
            {!retirada && (status === "Novo" || status === "Preparando") && entregaEmIlheus(pedido.entrega, pedido.modo)
              ? `${hero.sub} Entregamos em Ilhéus e região no sábado pela manhã.`
              : hero.sub}
          </p>
        </div>
      </section>

      {/* Enviar o pedido no WhatsApp: abre sozinho depois da contagem ou no toque */}
      {linkZap && status === "Novo" && (
        <section className="px-md pt-md">
          <div
            data-zap={zapContando ? "contando" : zapAberto ? "aberto" : "parado"}
            className="rounded-xl border border-tertiary/30 bg-tertiary/5 p-md"
          >
            <p className="text-body-lg font-semibold text-on-surface">
              {zapAberto && !zapContando ? "Mensagem do pedido no WhatsApp" : "Envie o pedido para a loja no WhatsApp"}
            </p>
            <p className="mt-0.5 text-label-md text-on-surface-variant" aria-live="polite">
              {zapContando
                ? `Abrindo a conversa com a loja em ${segundos} ${segundos === 1 ? "segundo" : "segundos"}. A mensagem já vai pronta: é só enviar.`
                : zapAberto
                  ? "Se a conversa não abriu ou você não enviou a mensagem, envie de novo."
                  : "A mensagem já vai pronta: é só tocar e enviar na conversa."}
            </p>
            <a
              href={linkZap}
              target="_blank"
              rel="noopener noreferrer"
              onClick={aoTocarNoZap}
              data-zap-enviar
              className="relative mt-sm flex items-center justify-center gap-sm overflow-hidden rounded-lg bg-tertiary px-md py-3.5 text-body-lg font-semibold text-on-tertiary active:scale-[0.99]"
            >
              {zapContando && (
                // Barra que enche durante a contagem.
                <span
                  aria-hidden
                  className="absolute inset-0 origin-left bg-white/25 motion-reduce:hidden"
                  style={{ animation: `encher ${CONTAGEM_ZAP}s linear forwards` }}
                />
              )}
              <span className="material-symbols-outlined relative">send</span>
              <span className="relative">
                {zapContando
                  ? `Enviar agora no WhatsApp (${segundos})`
                  : zapAberto
                    ? "Enviar de novo no WhatsApp"
                    : "Enviar pedido no WhatsApp"}
              </span>
            </a>
            {zapContando && (
              <button
                type="button"
                onClick={naoAbrirSozinho}
                data-zap-cancelar
                className="mt-sm w-full py-1 text-center text-label-md text-on-surface-variant underline underline-offset-2"
              >
                Não abrir sozinho
              </button>
            )}
          </div>
        </section>
      )}

      {/* Timeline */}
      <section className="px-md pt-lg">
        <h2 className="mb-md font-headline-md text-headline-md text-on-surface">
          Acompanhe seu pedido
        </h2>
        <ol className="relative">
          {ETAPAS.map((e, i) => {
            const concluido = i < passoAtual;
            const atual = i === passoAtual;
            const ultimo = i === ETAPAS.length - 1;
            return (
              <li key={i} className="flex gap-md pb-lg last:pb-0">
                <div className="flex flex-col items-center">
                  <span
                    className={`flex h-10 w-10 items-center justify-center rounded-full ${
                      concluido
                        ? "bg-primary text-on-primary"
                        : atual
                          ? "border-2 border-primary bg-primary-container/10 text-primary"
                          : "bg-surface-container text-outline"
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {concluido ? "check" : e.icone}
                    </span>
                  </span>
                  {!ultimo && (
                    <span
                      className={`mt-1 w-0.5 flex-grow ${concluido ? "bg-primary" : "border-l-2 border-dashed border-outline/30"}`}
                      style={{ minHeight: 28 }}
                    />
                  )}
                </div>
                <div className={`pt-1.5 ${atual ? "" : "opacity-90"}`}>
                  <p className={`text-body-lg ${atual || concluido ? "font-semibold text-primary" : "text-on-surface-variant"}`}>
                    {e.titulo}
                  </p>
                  {e.sub && <p className="text-body-md text-on-surface-variant">{e.sub}</p>}
                </div>
              </li>
            );
          })}
        </ol>
      </section>

      {/* Ações: compartilhar link + ajuda */}
      <section className="space-y-sm px-md pt-md">
        <button
          onClick={copiarLink}
          className="flex w-full items-center justify-center gap-sm rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-md py-3 text-body-md text-on-surface active:scale-[0.99]"
        >
          <span className="material-symbols-outlined text-primary">
            {copiado ? "check" : "link"}
          </span>
          {copiado ? "Link copiado!" : "Copiar link de acompanhamento"}
        </button>
        <a
          href={ajudaHref}
          target="_blank"
          rel="noopener noreferrer"
          className={`flex items-center justify-center gap-sm rounded-lg border border-outline-variant/40 bg-surface-container-lowest px-md py-3 text-body-md text-on-surface active:scale-[0.99] ${
            ajudaHref ? "" : "pointer-events-none opacity-40"
          }`}
        >
          <span className="material-symbols-outlined text-tertiary">chat</span>
          Precisa de ajuda? Falar no WhatsApp
        </a>
        <Link
          href="/loja"
          className="flex items-center justify-center gap-sm rounded-lg bg-primary px-md py-3 text-body-md font-semibold text-on-primary shadow-lg active:scale-[0.99]"
        >
          <span className="material-symbols-outlined">storefront</span>
          Voltar ao catálogo
        </Link>
      </section>
    </main>
  );
}
