"use client";

// Jornada do cliente na loja, medida de forma ANÔNIMA.
//
// Cada aparelho recebe um código aleatório (visitante) e cada visita um outro
// (sessão). Os eventos dizem o que foi visto, buscado e posto no carrinho —
// nunca nome, telefone ou endereço. Serve para a loja enxergar onde o cliente
// trava, quais carrinhos ficaram pelo caminho e o que o "Combina com" vende.
//
// Os dados ficam só no banco da loja (nada vai para terceiros) e o cliente pode
// desligar a medição no rodapé. Navegadores com o sinal "não me rastreie" (GPC)
// não são medidos.

import { lerOrigem } from "./origem";

export type TipoEvento =
  | "visita"
  | "ver_produto"
  | "busca"
  | "add"
  | "tira"
  | "carrinho"
  | "etapa"
  | "oferta"
  | "pedido"
  | "erro";

export type EventoJornada = {
  tipo: TipoEvento;
  produto?: string;
  origem?: string;
  etapa?: string;
  valor?: number;
  qtd?: number;
  ms?: number;
  texto?: string;
  dados?: Record<string, unknown>;
};

const K_VISITANTE = "armazem-visitante";
const K_SESSAO = "armazem-sessao";
const K_DESLIGADA = "armazem-medicao-loja"; // "nao" = não medir neste aparelho
const EVT_PREFERENCIA = "armazem-medicao-loja";
const PAUSA_SESSAO_MS = 30 * 60 * 1000;
const ESPERA_ENVIO_MS = 3000;
const MAX_FILA = 60;
const MAX_ERROS_POR_VISITA = 5;

type NaFila = EventoJornada & { em: number };
let fila: NaFila[] = [];
let relogio: ReturnType<typeof setTimeout> | null = null;
let ouvindo = false;
let erros = 0;

const novoId = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}-${Math.random().toString(36).slice(2, 12)}`;

// Painel, PDV e login não fazem parte da jornada do cliente.
const foraDaLoja = () => /^\/(admin|pdv|entrar)(\/|$)/.test(window.location.pathname);

/** A medição está ligada neste aparelho? */
export function medicaoLigada(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if ((navigator as Navigator & { globalPrivacyControl?: boolean }).globalPrivacyControl) return false;
    return localStorage.getItem(K_DESLIGADA) !== "nao";
  } catch {
    return false; // sem armazenamento não há como reconhecer a visita
  }
}

/** O cliente liga ou desliga a medição (rodapé da loja). */
export function definirMedicao(ligada: boolean) {
  try {
    if (ligada) localStorage.removeItem(K_DESLIGADA);
    else {
      localStorage.setItem(K_DESLIGADA, "nao");
      localStorage.removeItem(K_VISITANTE);
      localStorage.removeItem(K_SESSAO);
      fila = [];
    }
    window.dispatchEvent(new Event(EVT_PREFERENCIA));
  } catch {
    /* sem armazenamento: nada a guardar */
  }
}
export const EVENTO_PREFERENCIA_MEDICAO = EVT_PREFERENCIA;

function visitante(): string {
  let v = localStorage.getItem(K_VISITANTE);
  if (!v || !/^[a-z0-9-]{16,40}$/i.test(v)) {
    v = novoId();
    localStorage.setItem(K_VISITANTE, v);
  }
  return v;
}

// A visita continua enquanto houver atividade; parou 30 minutos, é outra.
function sessao(): { id: string; nova: boolean } {
  const agora = Date.now();
  let s: { id?: string; em?: number } | null = null;
  try {
    s = JSON.parse(localStorage.getItem(K_SESSAO) || "null");
  } catch {
    s = null;
  }
  const nova = !s?.id || !s.em || agora - s.em > PAUSA_SESSAO_MS;
  const id = nova ? novoId() : (s!.id as string);
  localStorage.setItem(K_SESSAO, JSON.stringify({ id, em: agora }));
  return { id, nova };
}

/** Códigos anônimos que acompanham o pedido (ou null com a medição desligada). */
export function idsJornada(): { visitante: string; sessao: string } | null {
  if (!medicaoLigada() || foraDaLoja()) return null;
  try {
    return { visitante: visitante(), sessao: sessao().id };
  } catch {
    return null;
  }
}

// De onde a visita chegou: código do anúncio (?a=) ou o site de origem.
function deOndeVeio(): string {
  const anuncio = lerOrigem();
  if (anuncio) return `anuncio:${anuncio}`;
  let host = "";
  let caminho = "";
  try {
    const r = new URL(document.referrer);
    host = r.host;
    caminho = r.pathname;
  } catch {
    return "direto";
  }
  if (host === window.location.host) return caminho.startsWith("/bio") ? "bio" : "direto";
  if (/instagram/i.test(host)) return "instagram";
  if (/facebook|fb\.|messenger/i.test(host)) return "facebook";
  if (/whatsapp|wa\.me|wl\.co/i.test(host)) return "whatsapp";
  if (/google/i.test(host)) return "google";
  if (/ola\.click/i.test(host)) return "ola.click";
  return "outro site";
}

function enviar(aoSair = false) {
  if (relogio) {
    clearTimeout(relogio);
    relogio = null;
  }
  if (!fila.length) return;
  let ids: { visitante: string; sessao: string } | null = null;
  try {
    ids = { visitante: visitante(), sessao: sessao().id };
  } catch {
    ids = null;
  }
  const lote = fila;
  fila = [];
  if (!ids) return;
  const corpo = JSON.stringify({ v: ids.visitante, s: ids.sessao, agora: Date.now(), e: lote });
  try {
    if (aoSair && "sendBeacon" in navigator) {
      navigator.sendBeacon("/api/eventos", new Blob([corpo], { type: "application/json" }));
      return;
    }
    void fetch("/api/eventos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: corpo,
      keepalive: corpo.length < 50_000,
    }).catch(() => {});
  } catch {
    /* medição nunca atrapalha a loja */
  }
}

function prepararEscuta() {
  if (ouvindo) return;
  ouvindo = true;
  const sair = () => enviar(true);
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "hidden") sair();
  });
  window.addEventListener("pagehide", sair);
  // Erros que o cliente encontrou na tela (no máximo alguns por visita).
  const anotarErro = (mensagem: string) => {
    if (erros >= MAX_ERROS_POR_VISITA) return;
    erros += 1;
    registrar({ tipo: "erro", origem: "pagina", texto: `${mensagem} · ${window.location.pathname}` });
  };
  window.addEventListener("error", (e) => {
    if (e.message) anotarErro(e.message);
  });
  window.addEventListener("unhandledrejection", (e) => {
    const r = e.reason as { message?: string } | string | undefined;
    const m = typeof r === "string" ? r : r?.message;
    if (m) anotarErro(m);
  });
}

/** Anota um passo da jornada. Nunca lança erro e nunca atrasa a tela. */
export function registrar(ev: EventoJornada) {
  if (!medicaoLigada() || foraDaLoja()) return;
  try {
    prepararEscuta();
    const s = sessao();
    if (s.nova) {
      fila.push({
        tipo: "visita",
        origem: deOndeVeio(),
        texto: window.location.pathname,
        em: Date.now(),
      });
      erros = 0;
    }
    fila.push({ ...ev, em: Date.now() });
    if (fila.length >= MAX_FILA) enviar();
    else if (!relogio) relogio = setTimeout(() => enviar(), ESPERA_ENVIO_MS);
  } catch {
    /* medição nunca atrapalha a loja */
  }
}

/** Abre a visita ao chegar numa página da loja (sem evento próprio). */
export function marcarPresenca() {
  if (!medicaoLigada() || foraDaLoja()) return;
  try {
    prepararEscuta();
    if (sessao().nova) {
      fila.push({
        tipo: "visita",
        origem: deOndeVeio(),
        texto: window.location.pathname,
        em: Date.now(),
      });
      erros = 0;
      if (!relogio) relogio = setTimeout(() => enviar(), ESPERA_ENVIO_MS);
    }
  } catch {
    /* medição nunca atrapalha a loja */
  }
}

/** Manda já o que estiver na fila (antes de sair para o WhatsApp, por exemplo). */
export function enviarJornadaAgora() {
  enviar(true);
}
