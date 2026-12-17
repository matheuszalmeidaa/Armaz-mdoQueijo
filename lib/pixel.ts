"use client";

// Pixel da Meta (Facebook/Instagram Ads): mede visitas e vendas da LOJA para
// os anúncios. Nunca roda no painel, no PDV nem no login, e nunca envia dados
// pessoais do cliente (nome, telefone, endereço) — só produto, valor e moeda.

import { useSyncExternalStore } from "react";

declare global {
  interface Window {
    fbq?: ((...args: unknown[]) => void) & { callMethod?: (...a: unknown[]) => void; queue?: unknown[]; loaded?: boolean; version?: string; push?: unknown };
    _fbq?: unknown;
  }
}

export const PIXEL_ID_RE = /^\d{10,20}$/;
const CHAVE = "armazem-medicao-anuncios"; // "sim" | "nao"
const EVT = "armazem-medicao";

// --- Permissão do cliente (LGPD) ---
export function lerConsentimento(): "sim" | "nao" | null {
  try {
    const v = localStorage.getItem(CHAVE);
    return v === "sim" || v === "nao" ? v : null;
  } catch {
    return null;
  }
}
export function gravarConsentimento(v: "sim" | "nao" | null) {
  try {
    if (v) localStorage.setItem(CHAVE, v);
    else localStorage.removeItem(CHAVE);
  } catch {
    /* sem armazenamento: pergunta de novo na próxima visita */
  }
  window.dispatchEvent(new Event(EVT));
}
const assinar = (cb: () => void) => {
  window.addEventListener(EVT, cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener(EVT, cb);
    window.removeEventListener("storage", cb);
  };
};
export function useConsentimento(): "sim" | "nao" | null {
  return useSyncExternalStore(assinar, lerConsentimento, () => null);
}

// --- Carregar e enviar ---
let iniciado: string | null = null;
let ativo = false; // permissão e página da loja AGORA (o cliente pode voltar atrás)

/** Liga/desliga o envio conforme a permissão atual e a página. */
export function definirEnvio(ligado: boolean) {
  ativo = ligado;
  if (typeof window !== "undefined" && iniciado && window.fbq) {
    try {
      window.fbq("consent", ligado ? "grant" : "revoke");
    } catch {
      /* nada */
    }
  }
}

export function carregarPixel(id: string) {
  if (typeof window === "undefined" || iniciado === id || !PIXEL_ID_RE.test(id)) return;
  if (!window.fbq) {
    // Trecho oficial da Meta (fbevents.js), escrito sem string de código.
    const n = function (...args: unknown[]) {
      if (n.callMethod) n.callMethod(...args);
      else n.queue!.push(args);
    } as NonNullable<Window["fbq"]>;
    n.push = n;
    n.loaded = true;
    n.version = "2.0";
    n.queue = [];
    window.fbq = n;
    if (!window._fbq) window._fbq = n;
    const s = document.createElement("script");
    s.async = true;
    s.src = "https://connect.facebook.net/en_US/fbevents.js";
    document.head.appendChild(s);
  }
  window.fbq("init", id);
  iniciado = id;
}

type Evento = "PageView" | "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

type Pendente = [Evento, Record<string, unknown> | undefined, string | undefined];
// Eventos de antes de o Pixel ficar pronto (configuração ainda chegando, ou o
// cliente ainda decidindo no aviso). Quem chega de um anúncio direto na página
// do produto dispara o "produto visto" antes disso; sem a fila ele se perderia.
// Fica só na memória da aba, no máximo 10, e some se o cliente recusar.
const fila: Pendente[] = [];
let guardar = true; // falso depois que o cliente recusa: nem guarda

function enviar([evento, dados, idEvento]: Pendente) {
  try {
    if (idEvento) window.fbq!("track", evento, dados ?? {}, { eventID: idEvento });
    else window.fbq!("track", evento, dados ?? {});
  } catch {
    /* o pixel nunca pode atrapalhar a compra */
  }
}

/** Envia um evento ao Pixel (se ele estiver ligado e o cliente tiver permitido). */
export function rastrear(evento: Evento, dados?: Record<string, unknown>, idEvento?: string) {
  if (typeof window === "undefined") return;
  if (!ativo || !iniciado || !window.fbq) {
    if (evento === "PageView" || !guardar) return; // a visita da página atual sai quando ligar
    fila.push([evento, dados, idEvento]);
    if (fila.length > 10) fila.shift();
    return;
  }
  enviar([evento, dados, idEvento]);
}

/** Manda o que ficou esperando, agora que o Pixel está ligado. */
export function enviarFila() {
  while (ativo && iniciado && window.fbq && fila.length) enviar(fila.shift()!);
}

/** Cliente recusou ou saiu da loja: joga fora o que esperava e para de guardar. */
export function descartarFila() {
  fila.length = 0;
  guardar = false;
}

/** Ainda sem resposta (aviso na tela ou configuração chegando): pode guardar. */
export function guardarFila() {
  guardar = true;
}

export const reais = (v: number) => Math.round((Number(v) || 0) * 100) / 100;
