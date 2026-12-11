"use client";

// Catálogo ao vivo ligado ao Supabase (/api/catalogo). Cada produto é uma linha
// no banco; a tela salva só o produto que mudou e exclui só o que foi pedido.
// Se o banco estiver fora do ar, as telas seguem com o que já tinham carregado.
//
// As telas usam useCatalogo() para a grade reativa; getProduto/precoBase (de
// lib/catalogo) leem a mesma lista viva via setLive().

import { useEffect, useState } from "react";
import {
  CATALOGO,
  setLive,
  listaLive,
  type Produto,
  type ProdutoCfg,
} from "./catalogo";

type CfgMapa = Record<string, ProdutoCfg>;

const EVT = "catalogo-change";

let modoServidor: boolean | null = null;
let cacheProdutos: Produto[] = CATALOGO;
let cacheCfg: CfgMapa = {};
let timer: ReturnType<typeof setInterval> | null = null;
let assinantes = 0;

function notificar() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

async function refetch() {
  try {
    const res = await fetch("/api/catalogo", { cache: "no-store" });
    const j = await res.json();
    if (j.semBanco || j.error) {
      modoServidor = false;
    } else {
      modoServidor = true;
      if (Array.isArray(j.produtos) && j.produtos.length)
        cacheProdutos = j.produtos as Produto[];
      cacheCfg = j.cfg && typeof j.cfg === "object" ? (j.cfg as CfgMapa) : {};
    }
  } catch {
    modoServidor = false;
  }
  setLive(cacheProdutos);
  notificar();
}

// Reflete a mudança na tela na hora (o servidor confirma em seguida).
function refletir() {
  setLive(cacheProdutos);
  notificar();
}

// Envia ao servidor SÓ os produtos alterados. O servidor grava esses e não
// toca nos demais — salvar um produto nunca apaga nem sobrescreve os outros,
// mesmo com a tela desatualizada ou com duas pessoas editando ao mesmo tempo.
async function enviar(ids: string[]): Promise<{ ok: boolean; erro?: string }> {
  const alvo = new Set(ids);
  const produtos = cacheProdutos.filter((p) => alvo.has(p.id));
  if (!produtos.length) return { ok: true };
  const cfg: CfgMapa = {};
  for (const id of ids) if (cacheCfg[id]) cfg[id] = cacheCfg[id];
  try {
    const res = await fetch("/api/catalogo", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ produtos, cfg }),
    });
    const j = await res.json().catch(() => null);
    refetch();
    if (res.ok) return { ok: true };
    return {
      ok: false,
      erro:
        res.status === 401
          ? "Sua sessão expirou. Entre de novo no painel."
          : res.status === 503
            ? "Sem conexão com o banco de dados."
            : j?.error || `Erro ${res.status}`,
    };
  } catch {
    return { ok: false, erro: "Sem conexão. Tente de novo." };
  }
}

export function salvarProduto(p: Produto) {
  const existe = cacheProdutos.some((x) => x.id === p.id);
  cacheProdutos = existe
    ? cacheProdutos.map((x) => (x.id === p.id ? p : x))
    : [...cacheProdutos, p];
  refletir();
  enviar([p.id]);
}

// Salva o produto E a config numa ÚNICA chamada.
export function salvarProdutoComCfg(p: Produto, cfg: ProdutoCfg) {
  const existe = cacheProdutos.some((x) => x.id === p.id);
  cacheProdutos = existe
    ? cacheProdutos.map((x) => (x.id === p.id ? p : x))
    : [...cacheProdutos, p];
  cacheCfg = { ...cacheCfg, [p.id]: cfg };
  refletir();
  enviar([p.id]);
}

// Excluir é sempre explícito: um produto por vez, pelo id.
export function excluirProduto(id: string) {
  cacheProdutos = cacheProdutos.filter((x) => x.id !== id);
  if (cacheCfg[id]) {
    const { [id]: _, ...resto } = cacheCfg;
    cacheCfg = resto;
  }
  refletir();
  fetch(`/api/catalogo?id=${encodeURIComponent(id)}`, { method: "DELETE" })
    .then(() => refetch())
    .catch(() => {});
}

// Importação em massa: insere/atualiza vários produtos (e cfg opcional) numa
// única chamada. Produtos existentes (mesmo id) são atualizados. Devolve se o
// servidor confirmou a gravação.
export function importarProdutos(
  itens: { produto: Produto; cfg?: ProdutoCfg }[]
): Promise<{ ok: boolean; erro?: string }> {
  let lista = [...cacheProdutos];
  let cfgs = { ...cacheCfg };
  for (const { produto, cfg } of itens) {
    const existe = lista.some((x) => x.id === produto.id);
    lista = existe
      ? lista.map((x) => (x.id === produto.id ? produto : x))
      : [...lista, produto];
    if (cfg) cfgs = { ...cfgs, [produto.id]: cfg };
  }
  cacheProdutos = lista;
  cacheCfg = cfgs;
  refletir();
  return enviar(itens.map((i) => i.produto.id));
}

export function lerCfg(id: string): ProdutoCfg {
  return cacheCfg[id] ?? {};
}

export function salvarCfg(id: string, cfg: ProdutoCfg) {
  cacheCfg = { ...cacheCfg, [id]: cfg };
  refletir();
  enviar([id]);
}

function assinar(recomputar: () => void) {
  assinantes += 1;
  if (!timer) {
    refetch();
    timer = setInterval(refetch, 15000);
  } else {
    recomputar();
  }
  window.addEventListener(EVT, recomputar);
  window.addEventListener("storage", recomputar);
  return () => {
    window.removeEventListener(EVT, recomputar);
    window.removeEventListener("storage", recomputar);
    assinantes = Math.max(0, assinantes - 1);
    if (assinantes === 0 && timer) {
      clearInterval(timer);
      timer = null;
    }
  };
}

export function useCatalogo(): Produto[] {
  const [lista, setLista] = useState<Produto[]>(() => listaLive());
  useEffect(() => assinar(() => setLista([...cacheProdutos])), []);
  return lista;
}

export function useProdutoCfg(id: string): ProdutoCfg {
  const [cfg, setCfg] = useState<ProdutoCfg>(() => lerCfg(id));
  useEffect(() => assinar(() => setCfg(lerCfg(id))), [id]);
  return cfg;
}

// Mapa completo de config (usado pelo catálogo de atacado para filtrar produtos).
export function useCfgMapa(): CfgMapa {
  const [m, setM] = useState<CfgMapa>(() => ({ ...cacheCfg }));
  useEffect(() => assinar(() => setM({ ...cacheCfg })), []);
  return m;
}
