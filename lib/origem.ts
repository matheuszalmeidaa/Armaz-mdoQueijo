"use client";

// Código do anúncio que trouxe o cliente (ex.: armazemdoqueijo.com/bio?a=stories1).
// Fica guardado no aparelho por alguns dias e acompanha o pedido — é como a
// loja sabe qual anúncio está vendendo, sem contar visitas nem clicar em nada.

const KEY = "armazem-origem";
const VALIDADE_MS = 7 * 24 * 60 * 60 * 1000;

const limpar = (v: string | null) =>
  (v ?? "").toLowerCase().replace(/[^a-z0-9-]/g, "").slice(0, 20);

// Chamado ao abrir qualquer página: se a URL trouxer ?a=, guarda o código.
export function registrarOrigem() {
  if (typeof window === "undefined") return;
  try {
    const codigo = limpar(new URLSearchParams(window.location.search).get("a"));
    if (codigo) localStorage.setItem(KEY, JSON.stringify({ codigo, em: Date.now() }));
  } catch {}
}

// Código do anúncio ainda válido (ou null).
export function lerOrigem(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const o = JSON.parse(localStorage.getItem(KEY) || "null") as {
      codigo?: string;
      em?: number;
    } | null;
    if (!o?.codigo || !o.em || Date.now() - o.em > VALIDADE_MS) return null;
    return limpar(o.codigo) || null;
  } catch {
    return null;
  }
}
