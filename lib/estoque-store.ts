"use client";

// Estoque ao vivo no Supabase (/api/estoque, service_role) — agora por LOTES.
// Guarda { lotes, minimos } numa única linha JSON. Mantém o padrão das outras
// stores (fallback local, polling) e injeta no lib/estoque via setEstoqueLive.

import { useEffect, useState } from "react";
import {
  setEstoqueLive,
  restanteLote,
  type EstoqueDados,
  type Conferencia,
  type Lote,
  type Movimento,
} from "./estoque";
import { aplicarContagem, type ContagemProduto } from "./conferencia";
import { escutar } from "./ao-vivo";

const EVT = "estoque-change";

let modoServidor: boolean | null = null;
// O estoque COMPLETO (lotes, validades, histórico) já chegou do servidor? Só o
// painel/PDV recebe; a loja do cliente recebe apenas o saldo por produto.
let completo = false;
let cache: EstoqueDados = { lotes: [], minimos: {}, movimentos: [], conferencias: [] };

function telaInterna(): boolean {
  if (typeof window === "undefined") return false;
  return /^\/(admin|pdv)(\/|$)/.test(window.location.pathname);
}
let timer: ReturnType<typeof setInterval> | null = null;
let pararEscuta: (() => void) | null = null;
let assinantes = 0;

function notificar() {
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVT));
}

// Aceita o formato novo { lotes, minimos } e migra o formato antigo
// ({ produtoId: { saldo, min, validade } }) para lotes.
function normalizar(bruto: unknown): EstoqueDados {
  const d = (bruto ?? {}) as Record<string, unknown>;
  if (Array.isArray(d.lotes)) {
    return {
      lotes: d.lotes as Lote[],
      minimos: (d.minimos as Record<string, number>) ?? {},
      movimentos: (d.movimentos as Movimento[]) ?? [],
      conferencias: (d.conferencias as Conferencia[]) ?? [],
      maisPedidos: Array.isArray(d.maisPedidos) ? (d.maisPedidos as string[]) : [],
    };
  }
  // Formato antigo → migra
  const lotes: Lote[] = [];
  const minimos: Record<string, number> = {};
  for (const [produtoId, v] of Object.entries(d)) {
    const s = v as { saldo?: number; min?: number; validade?: string };
    if (typeof s?.saldo === "number" && s.saldo > 0) {
      lotes.push({
        id: crypto.randomUUID(),
        produtoId,
        qtd: s.saldo,
        usado: 0,
        entradaEm: Date.now(),
        validade: s.validade,
      });
    }
    if (typeof s?.min === "number" && s.min > 0) minimos[produtoId] = s.min;
  }
  return { lotes, minimos, movimentos: [], conferencias: [] };
}

async function refetch() {
  const interna = telaInterna();
  try {
    const res = await fetch(interna ? "/api/estoque?completo=1" : "/api/estoque", {
      cache: "no-store",
    });
    const j = await res.json();
    if (j.semBanco) {
      modoServidor = false;
      completo = false;
    } else if (j.error || !res.ok) {
      // Falha do servidor ou sessão vencida: mantém o que a tela já tinha e
      // não libera salvar por cima.
      completo = false;
    } else {
      modoServidor = true;
      completo = interna && j.completo === true;
      cache = normalizar(j.saldos);
    }
  } catch {
    completo = false;
  }
  setEstoqueLive(cache);
  notificar();
}

function publicar() {
  setEstoqueLive(cache);
  notificar();
  if (modoServidor === false) return; // sem banco: vale só nesta tela
  // Nunca grava por cima do banco sem ter o estoque completo carregado (a
  // versão da loja do cliente é só um resumo — gravá-la apagaria lotes e histórico).
  if (!completo) {
    console.warn("Estoque não salvo: o estoque completo ainda não foi carregado do servidor.");
    refetch();
    return;
  }
  fetch("/api/estoque", {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ saldos: cache }),
  })
    .then(() => refetch())
    .catch(() => {});
}

// Registra uma chegada: um ou mais lotes para o mesmo produto NUMA loja.
export function registrarChegada(
  produtoId: string,
  entradas: { qtd: number; validade?: string; codigo?: string }[],
  lojaId?: string
) {
  const novos: Lote[] = entradas
    .filter((e) => e.qtd > 0)
    .map((e) => ({
      id: crypto.randomUUID(),
      produtoId,
      lojaId: lojaId || undefined,
      qtd: e.qtd,
      usado: 0,
      entradaEm: Date.now(),
      validade: e.validade || undefined,
      codigo: e.codigo || undefined,
    }));
  if (!novos.length) return;
  const mov: Movimento = {
    id: crypto.randomUUID(),
    tipo: "entrada",
    produtoId,
    qtd: novos.reduce((s, l) => s + l.qtd, 0),
    destinoLojaId: lojaId || undefined,
    em: Date.now(),
  };
  cache = {
    ...cache,
    lotes: [...cache.lotes, ...novos],
    movimentos: [mov, ...cache.movimentos],
  };
  publicar();
}

// Chegada com confirmação: busca o estoque mais novo, soma os lotes recebidos
// (cada um na sua loja) e grava ESPERANDO o servidor confirmar — a tela só diz
// "registrado" quando registrou mesmo. Usada na chegada pelo leitor, onde um
// produto vem atrás do outro e dois aparelhos podem receber ao mesmo tempo.
export async function registrarChegadaConfirmada(
  produtoId: string,
  entradas: { lojaId?: string; qtd: number; validade?: string; codigo?: string }[]
): Promise<{ ok: true } | { ok: false; erro: string }> {
  const validas = entradas.filter((e) => e.qtd > 0);
  if (!validas.length) return { ok: false, erro: "Informe a quantidade que chegou." };
  await refetch();
  if (modoServidor !== false && !completo)
    return {
      ok: false,
      erro: "Não deu para carregar o estoque atual do servidor. Confira a internet e tente de novo.",
    };
  const agora = Date.now();
  const novos: Lote[] = validas.map((e) => ({
    id: crypto.randomUUID(),
    produtoId,
    lojaId: e.lojaId || undefined,
    qtd: e.qtd,
    usado: 0,
    entradaEm: agora,
    validade: e.validade || undefined,
    codigo: e.codigo || undefined,
  }));
  // Um movimento de entrada por loja.
  const porLoja = new Map<string, number>();
  for (const l of novos) porLoja.set(l.lojaId ?? "", (porLoja.get(l.lojaId ?? "") ?? 0) + l.qtd);
  const movimentos: Movimento[] = [...porLoja].map(([loja, qtd]) => ({
    id: crypto.randomUUID(),
    tipo: "entrada",
    produtoId,
    qtd,
    destinoLojaId: loja || undefined,
    em: agora,
  }));
  const dados: EstoqueDados = {
    ...cache,
    lotes: [...cache.lotes, ...novos],
    movimentos: [...movimentos, ...cache.movimentos],
  };
  if (modoServidor !== false) {
    try {
      const res = await fetch("/api/estoque", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ saldos: dados }),
      });
      if (!res.ok) {
        const j = await res.json().catch(() => ({}));
        return { ok: false, erro: j.error || `O servidor recusou (erro ${res.status}).` };
      }
    } catch {
      return { ok: false, erro: "Sem conexão. Nada foi registrado; tente de novo." };
    }
  }
  cache = dados;
  setEstoqueLive(cache);
  notificar();
  return { ok: true };
}

// Transfere `qtd` de um produto da loja ORIGEM para a loja DESTINO.
// Consome os lotes da origem em FEFO (validade mais próxima primeiro),
// REDUZINDO a quantidade deles (não conta como venda), e cria lotes
// equivalentes na loja destino — mantendo o estoque real de cada loja.
export function transferirEstoque(
  produtoId: string,
  origemLojaId: string | undefined,
  destinoLojaId: string | undefined,
  qtd: number
): { ok: boolean; motivo?: string } {
  if (qtd <= 0) return { ok: false, motivo: "Quantidade inválida." };
  if ((origemLojaId ?? "") === (destinoLojaId ?? ""))
    return { ok: false, motivo: "Origem e destino não podem ser iguais." };

  // Lotes da origem com saldo, em FEFO (validade asc, depois entrada asc).
  const origem = cache.lotes
    .filter(
      (l) =>
        l.produtoId === produtoId &&
        (l.lojaId ?? "") === (origemLojaId ?? "") &&
        restanteLote(l) > 0
    )
    .sort(
      (a, b) =>
        (a.validade ?? "9999").localeCompare(b.validade ?? "9999") ||
        a.entradaEm - b.entradaEm
    );

  const disponivel = origem.reduce((s, l) => s + restanteLote(l), 0);
  if (qtd > disponivel + 1e-9)
    return {
      ok: false,
      motivo: `Saldo insuficiente na origem (disponível: ${disponivel}).`,
    };

  let restante = qtd;
  const lotesAtualizados = [...cache.lotes];
  const novosDestino: Lote[] = [];

  for (const l of origem) {
    if (restante <= 1e-9) break;
    const pega = Math.min(restanteLote(l), restante);
    // Reduz a quantidade do lote de origem (mantém o "usado" já vendido).
    const idx = lotesAtualizados.findIndex((x) => x.id === l.id);
    lotesAtualizados[idx] = { ...l, qtd: l.qtd - pega };
    // Cria lote equivalente no destino (preserva validade/código).
    novosDestino.push({
      id: crypto.randomUUID(),
      produtoId,
      lojaId: destinoLojaId || undefined,
      qtd: pega,
      usado: 0,
      entradaEm: Date.now(),
      validade: l.validade,
      codigo: l.codigo,
    });
    restante -= pega;
  }

  const mov: Movimento = {
    id: crypto.randomUUID(),
    tipo: "transferencia",
    produtoId,
    qtd,
    origemLojaId: origemLojaId || undefined,
    destinoLojaId: destinoLojaId || undefined,
    em: Date.now(),
  };

  cache = {
    ...cache,
    // Remove lotes de origem que zeraram (qtd 0 e sem usado) para não poluir.
    lotes: [...lotesAtualizados, ...novosDestino].filter(
      (l) => l.qtd > 0 || l.usado > 0
    ),
    movimentos: [mov, ...cache.movimentos],
  };
  publicar();
  return { ok: true };
}

// Baixa de VENDA: consome dos lotes da loja (FEFO, aumentando "usado") a
// quantidade vendida de cada item. Só mexe em produtos que têm lote nessa loja
// (sem controle de estoque = ignora). Registra a movimentação. Idempotência
// fica a cargo de quem chama (chamar uma vez por venda).
export function baixarEstoqueVenda(
  lojaId: string | undefined,
  itens: { produtoId?: string; qtd: number }[]
) {
  let lotes = [...cache.lotes];
  const movs: Movimento[] = [];

  for (const it of itens) {
    if (!it.produtoId || it.qtd <= 0) continue;
    const doProduto = lotes
      .filter(
        (l) =>
          l.produtoId === it.produtoId &&
          (l.lojaId ?? "") === (lojaId ?? "") &&
          restanteLote(l) > 0
      )
      .sort(
        (a, b) =>
          (a.validade ?? "9999").localeCompare(b.validade ?? "9999") ||
          a.entradaEm - b.entradaEm
      );
    if (!doProduto.length) continue; // sem controle nessa loja → ignora

    let restante = it.qtd;
    for (const l of doProduto) {
      if (restante <= 1e-9) break;
      const pega = Math.min(restanteLote(l), restante);
      const idx = lotes.findIndex((x) => x.id === l.id);
      lotes[idx] = { ...l, usado: l.usado + pega };
      restante -= pega;
    }
    const baixado = it.qtd - Math.max(0, restante);
    if (baixado > 0) {
      movs.push({
        id: crypto.randomUUID(),
        tipo: "venda",
        produtoId: it.produtoId,
        qtd: baixado,
        origemLojaId: lojaId || undefined,
        em: Date.now(),
      });
    }
  }

  if (!movs.length) return;
  cache = { ...cache, lotes, movimentos: [...movs, ...cache.movimentos] };
  publicar();
}

export function definirMinimo(produtoId: string, min: number) {
  cache = { ...cache, minimos: { ...cache.minimos, [produtoId]: min } };
  publicar();
}

export function excluirLote(loteId: string) {
  cache = { ...cache, lotes: cache.lotes.filter((l) => l.id !== loteId) };
  publicar();
}

// Ajusta o "usado" de um lote (baixa manual/correção).
export function ajustarUsado(loteId: string, usado: number) {
  cache = {
    ...cache,
    lotes: cache.lotes.map((l) =>
      l.id === loteId ? { ...l, usado: Math.max(0, Math.min(l.qtd, usado)) } : l
    ),
  };
  publicar();
}

export function useEstoque(): EstoqueDados {
  const [dados, setDados] = useState<EstoqueDados>(() => cache);
  useEffect(() => {
    assinantes += 1;
    if (!timer) {
      refetch();
      timer = setInterval(refetch, 15000);
      // Painel e PDV: o estoque atualiza na hora em que outro aparelho vende,
      // recebe mercadoria ou confere. (A loja do cliente confere a cada 15 s.)
      if (/^\/(admin|pdv)(\/|$)/.test(window.location.pathname))
        pararEscuta = escutar("estoque-mudou", () => void refetch());
    }
    const h = () => setDados({ ...cache });
    window.addEventListener(EVT, h);
    window.addEventListener("storage", h);
    setDados({ ...cache });
    return () => {
      window.removeEventListener(EVT, h);
      window.removeEventListener("storage", h);
      assinantes = Math.max(0, assinantes - 1);
      if (assinantes === 0 && timer) {
        clearInterval(timer);
        timer = null;
        pararEscuta?.();
        pararEscuta = null;
      }
    };
  }, []);
  return dados;
}

// Conferência: busca o estoque mais novo, aplica a contagem de uma loja e grava,
// ESPERANDO o servidor confirmar (a tela só diz "salvo" quando salvou mesmo).
export async function salvarConferencia(
  lojaId: string | undefined,
  contagens: ContagemProduto[],
  por: string
): Promise<{ ok: true; conferencia: Conferencia } | { ok: false; erro: string }> {
  await refetch();
  if (modoServidor !== false && !completo)
    return { ok: false, erro: "Não deu para carregar o estoque atual do servidor. Confira a internet e tente de novo." };
  const r = aplicarContagem(cache, lojaId, contagens, por, Date.now());
  if (modoServidor === false) {
    cache = r.dados;
    setEstoqueLive(cache);
    notificar();
    return { ok: true, conferencia: r.conferencia };
  }
  try {
    const res = await fetch("/api/estoque", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saldos: r.dados }),
    });
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      return { ok: false, erro: j.error || `O servidor recusou (erro ${res.status}).` };
    }
  } catch {
    return { ok: false, erro: "Sem conexão. A contagem continua guardada neste aparelho; tente salvar de novo." };
  }
  cache = r.dados;
  setEstoqueLive(cache);
  notificar();
  refetch();
  return { ok: true, conferencia: r.conferencia };
}
