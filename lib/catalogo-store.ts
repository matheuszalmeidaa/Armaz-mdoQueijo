"use client";

// Catálogo ao vivo ligado ao Supabase (/api/catalogo). Cada produto é uma linha
// no banco; a tela salva só o produto que mudou e exclui só o que foi pedido.
// Se o banco estiver fora do ar, as telas seguem com o que já tinham carregado.
//
// As telas usam useCatalogo() para a grade reativa; getProduto/precoBase (de
// lib/catalogo) leem a mesma lista viva via setLive().

import { useEffect, useState } from "react";
import { comNomeExibicao,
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

// --- Reserva: cópia do catálogo publicada junto com o site ---
// Se o banco estiver fora do ar, ainda não existir ou estiver vazio (recém-
// criado, antes da importação), a LOJA DO CLIENTE não fica vazia: mostra o
// catálogo de /dados/catalogo-ola.json. O painel e o PDV nunca usam a reserva —
// lá o lojista precisa ver a situação real do banco.
// Assim que o banco responde com produtos, vale só o que está no banco.
let bancoRespondeu = false;
let reservaCategorias: string[] | null = null; // != null: a reserva está em uso
// A primeira resposta do catálogo (do banco ou da reserva) já chegou?
let primeiraCarga = false;

type ReservaJson = {
  categorias?: string[];
  itens?: { produto: Produto; cfg?: ProdutoCfg }[];
};

function telaInterna(): boolean {
  if (typeof window === "undefined") return false;
  return /^\/(admin|pdv)(\/|$)/.test(window.location.pathname);
}

// Baixa a cópia (uma vez só). Baixar não é usar: ela só entra na tela se o
// banco falhar ou estiver vazio.
let reservaBaixando: Promise<ReservaJson | null> | null = null;
function baixarReserva(): Promise<ReservaJson | null> {
  if (!reservaBaixando) {
    reservaBaixando = fetch("/dados/catalogo-ola.json")
      .then((r) => (r.ok ? (r.json() as Promise<ReservaJson>) : null))
      .catch(() => null)
      .then((j) => {
        if (!j) reservaBaixando = null; // falha de rede: tenta de novo depois
        return j;
      });
  }
  return reservaBaixando;
}

async function carregarReserva() {
  if (reservaCategorias !== null || bancoRespondeu || telaInterna()) return;
  const j = await baixarReserva();
  if (!j || !Array.isArray(j.itens) || j.itens.length === 0 || bancoRespondeu) return;
  cacheProdutos = j.itens.map((i) => comNomeExibicao(i.produto));
  const cfg: CfgMapa = {};
  for (const i of j.itens) if (i.cfg) cfg[i.produto.id] = i.cfg;
  cacheCfg = cfg;
  reservaCategorias = Array.isArray(j.categorias) ? j.categorias : [];
}

// Na loja do cliente, o catálogo não fica esperando para sempre uma resposta
// que não vem: passou disso, vale como falha (e entra a cópia).
const ESPERA_CATALOGO_MS = 6000;

async function refetch() {
  const publica = !telaInterna();
  const semBancoAinda = publica && !bancoRespondeu;
  let usarReserva = false;

  // Enquanto o banco não responde, a cópia já vem sendo baixada em paralelo —
  // se ele falhar, ela está pronta e a loja aparece sem uma segunda espera.
  const adiantar = semBancoAinda ? setTimeout(() => void baixarReserva(), 300) : null;
  const corte = semBancoAinda ? new AbortController() : null;
  const relogio = corte ? setTimeout(() => corte.abort(), ESPERA_CATALOGO_MS) : null;

  try {
    const res = await fetch("/api/catalogo", { cache: "no-store", signal: corte?.signal });
    const j = await res.json();
    if (j.semBanco || j.error || !res.ok) {
      modoServidor = false;
      usarReserva = true;
    } else {
      modoServidor = true;
      const lista = Array.isArray(j.produtos) ? (j.produtos as Produto[]) : [];
      if (lista.length === 0 && semBancoAinda) {
        // Banco no ar, mas ainda sem nenhum produto: segue com a cópia.
        usarReserva = true;
      } else {
        // Saindo da reserva: passa a valer exatamente o que está no banco.
        // Na loja do cliente, nomes em CAIXA ALTA aparecem arrumados; no painel
        // fica o nome como está no cadastro (o "Organizar catálogo" aponta para corrigir).
        if (lista.length || reservaCategorias !== null)
          cacheProdutos = publica ? lista.map(comNomeExibicao) : lista;
        cacheCfg = j.cfg && typeof j.cfg === "object" ? (j.cfg as CfgMapa) : {};
        bancoRespondeu = true;
        reservaCategorias = null;
      }
    }
  } catch {
    modoServidor = false;
    usarReserva = true;
  } finally {
    if (adiantar) clearTimeout(adiantar);
    if (relogio) clearTimeout(relogio);
  }
  if (usarReserva && !bancoRespondeu) await carregarReserva();
  primeiraCarga = true;
  setLive(cacheProdutos);
  notificar();
}

/** Busca o catálogo de novo agora (depois de uma gravação feita por outra rota). */
export function recarregarCatalogo() {
  return refetch();
}

// true até o catálogo responder pela primeira vez — as telas mostram
// "carregando" em vez de "não encontrado"/"vitrine vazia" nesse intervalo.
export function useCatalogoCarregando(): boolean {
  const [c, setC] = useState(!primeiraCarga);
  useEffect(() => assinar(() => setC(!primeiraCarga)), []);
  return c;
}

// Categorias da reserva (na ordem do cardápio) enquanto a loja estiver usando
// a cópia do catálogo; null quando o catálogo vem do banco.
export function useCategoriasReserva(): string[] | null {
  const [cats, setCats] = useState<string[] | null>(reservaCategorias);
  useEffect(() => assinar(() => setCats(reservaCategorias)), []);
  return cats;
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

// Devolve se o servidor confirmou a gravação (quem não precisa, ignora).
export function salvarProduto(p: Produto) {
  const existe = cacheProdutos.some((x) => x.id === p.id);
  cacheProdutos = existe
    ? cacheProdutos.map((x) => (x.id === p.id ? p : x))
    : [...cacheProdutos, p];
  refletir();
  return enviar([p.id]);
}

// Salva o produto E a config numa ÚNICA chamada.
export function salvarProdutoComCfg(p: Produto, cfg: ProdutoCfg) {
  const existe = cacheProdutos.some((x) => x.id === p.id);
  cacheProdutos = existe
    ? cacheProdutos.map((x) => (x.id === p.id ? p : x))
    : [...cacheProdutos, p];
  cacheCfg = { ...cacheCfg, [p.id]: cfg };
  refletir();
  return enviar([p.id]);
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
