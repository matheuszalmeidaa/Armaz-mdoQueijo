"use client";

// Endereços salvos do cliente (neste aparelho). Permite escolher um já
// cadastrado no checkout em vez de digitar tudo de novo.

import { useEffect, useState } from "react";
import {
  mesmoEndereco,
  padronizarComplemento,
  padronizarLogradouro,
  padronizarNumero,
  padronizarReferencia,
} from "./padronizar";

export type EnderecoSalvo = {
  id: string;
  rua: string;
  numero: string;
  complemento?: string;
  bairro: string;
  referencia?: string;
  cep?: string; // só dígitos
  geoLink?: string;
  zonaId?: string; // região de entrega escolhida para este endereço
};

const KEY = "armazem-enderecos";
const EVT = "enderecos-change";

// Deixa o endereço sempre escrito do mesmo jeito ("Rua das Flores", "123A", "Apto 2").
function padronizar<T extends Omit<EnderecoSalvo, "id">>(e: T): T {
  const cep = (e.cep ?? "").replace(/\D/g, "");
  return {
    ...e,
    rua: padronizarLogradouro(e.rua ?? ""),
    numero: padronizarNumero(e.numero ?? ""),
    bairro: padronizarLogradouro(e.bairro ?? ""),
    complemento: padronizarComplemento(e.complemento ?? "") || undefined,
    referencia: padronizarReferencia(e.referencia ?? "") || undefined,
    cep: cep.length === 8 ? cep : undefined,
  };
}

// O mesmo endereço escrito de dois jeitos vira um só: vale o mais recente (o
// primeiro da lista) e o que faltar nele vem do antigo.
function completar<T extends Omit<EnderecoSalvo, "id">>(novo: T, antigo?: Omit<EnderecoSalvo, "id">): T {
  if (!antigo) return novo;
  return {
    ...novo,
    complemento: novo.complemento ?? antigo.complemento,
    referencia: novo.referencia ?? antigo.referencia,
    cep: novo.cep ?? antigo.cep,
    geoLink: novo.geoLink ?? antigo.geoLink,
    zonaId: novo.zonaId ?? antigo.zonaId,
  };
}
function organizar(lista: EnderecoSalvo[]): EnderecoSalvo[] {
  const saida: EnderecoSalvo[] = [];
  for (const bruto of lista) {
    if (!bruto || typeof bruto !== "object" || !bruto.rua) continue;
    const e = padronizar(bruto);
    const i = saida.findIndex((x) => mesmoEndereco(x, e));
    if (i < 0) saida.push(e);
    else saida[i] = completar(saida[i], e);
  }
  return saida.slice(0, 8);
}

function lerBruto(): EnderecoSalvo[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(KEY);
    const lista = raw ? JSON.parse(raw) : [];
    return Array.isArray(lista) ? (lista as EnderecoSalvo[]) : [];
  } catch {
    return [];
  }
}

export function lerEnderecos(): EnderecoSalvo[] {
  return organizar(lerBruto());
}

function persistir(lista: EnderecoSalvo[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(lista));
    window.dispatchEvent(new Event(EVT));
  } catch {}
}

// Salva o endereço já padronizado. Se o mesmo endereço já estava na lista —
// mesmo escrito diferente (maiúsculas, acento, "R." em vez de "Rua", ou só o
// mesmo CEP e número) — atualiza aquele em vez de criar outro. Volta para o topo.
export function salvarEndereco(e: Omit<EnderecoSalvo, "id">): EnderecoSalvo {
  const novo = padronizar(e);
  const atual = lerEnderecos();
  const existente = atual.find((x) => mesmoEndereco(x, novo));
  const salvo: EnderecoSalvo = { ...completar(novo, existente), id: existente?.id ?? crypto.randomUUID() };
  const nova = [salvo, ...atual.filter((x) => !mesmoEndereco(x, novo))].slice(0, 8);
  persistir(nova);
  return salvo;
}

export function removerEndereco(id: string) {
  persistir(lerEnderecos().filter((x) => x.id !== id));
}

export function useEnderecos(): EnderecoSalvo[] {
  const [lista, setLista] = useState<EnderecoSalvo[]>([]);
  useEffect(() => {
    const ler = () => {
      // Lista antiga com repetidos ou fora do padrão: arruma uma vez e guarda.
      const bruta = lerBruto();
      const limpa = organizar(bruta);
      if (JSON.stringify(bruta) !== JSON.stringify(limpa)) {
        try {
          localStorage.setItem(KEY, JSON.stringify(limpa));
        } catch {}
      }
      setLista(limpa);
    };
    ler();
    window.addEventListener(EVT, ler);
    window.addEventListener("storage", ler);
    return () => {
      window.removeEventListener(EVT, ler);
      window.removeEventListener("storage", ler);
    };
  }, []);
  return lista;
}
