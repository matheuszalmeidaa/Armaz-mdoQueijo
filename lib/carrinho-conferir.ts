"use client";

// Conferência do carrinho com o catálogo de agora. O carrinho fica guardado no
// aparelho: um item pode ter entrado ontem e hoje o produto esgotou, saiu do
// cardápio ou mudou de preço. Sem conferir, o pedido sairia com produto que
// não existe mais ou com preço antigo.

import { useEffect, useMemo, useRef, useState } from "react";
import { precoPorKg, type Produto, type ProdutoCfg } from "./catalogo";
import { useCatalogo, useCatalogoCarregando, useCfgMapa } from "./catalogo-store";
import { estaEsgotado } from "./badges";
import { useEstoque } from "./estoque-store";
import { useCart, type ItemCarrinho } from "./cart";

export type ItemFora = { key: string; nome: string; motivo: "esgotado" | "saiu" };
export type PrecoMudou = { key: string; nome: string; antes: number; agora: number };

const cent = (v: number) => Math.round(v * 100) / 100;

// Preço que a linha teria hoje (ou null quando não dá para afirmar).
export function precoDeHoje(item: ItemCarrinho, p: Produto, cfg: ProdutoCfg | undefined): number | null {
  const extras = (item.adicionais ?? []).reduce((s, a) => s + (Number(a.preco) || 0), 0);
  const variantes = cfg?.variantes ?? [];
  const variante = variantes.find((v) => item.key.includes(`-${v.id}`) || item.key.startsWith(`${p.id}-${v.id}`));
  // Era uma variação ("Queijo — 500 g") que não existe mais: não dá para comparar.
  if (!variante && variantes.length > 0 && item.nome.includes(" — ")) return null;
  if (p.tipo === "peso") {
    if (!item.pesoG || variante) return null;
    return cent(((precoPorKg(p, item.pesoG) * item.pesoG) / 1000 + extras) * item.qtd);
  }
  const unit = variante?.preco ?? p.preco;
  if (!(unit > 0)) return null;
  return cent((unit + extras) * item.qtd);
}

export function conferirItens(
  itens: ItemCarrinho[],
  catalogo: Produto[],
  cfgMapa: Record<string, ProdutoCfg | undefined>,
): { fora: ItemFora[]; precos: PrecoMudou[] } {
  const fora: ItemFora[] = [];
  const precos: PrecoMudou[] = [];
  for (const it of itens) {
    const p = catalogo.find((x) => x.id === it.produtoId);
    if (!p || cfgMapa[it.produtoId]?.oculto) {
      fora.push({ key: it.key, nome: it.nome, motivo: "saiu" });
      continue;
    }
    if (estaEsgotado(p.id, p)) {
      fora.push({ key: it.key, nome: it.nome, motivo: "esgotado" });
      continue;
    }
    const hoje = precoDeHoje(it, p, cfgMapa[it.produtoId]);
    if (hoje !== null && Math.abs(hoje - it.precoLinha) > 0.009)
      precos.push({ key: it.key, nome: it.nome, antes: cent(it.precoLinha), agora: hoje });
  }
  return { fora, precos };
}

// Usado no carrinho e na revisão: diz o que não pode mais ser vendido e acerta
// sozinho o preço das linhas que mudaram (guardando o aviso para mostrar).
export function useCarrinhoConferido() {
  const { itens, acertarPrecos, remover } = useCart();
  const catalogo = useCatalogo();
  const cfgMapa = useCfgMapa();
  const carregando = useCatalogoCarregando();
  useEstoque(); // reavalia quando o estoque muda (esgotou agora)
  const [avisos, setAvisos] = useState<PrecoMudou[]>([]);
  const jaAvisado = useRef(new Set<string>());

  // Catálogo ainda chegando (ou vazio): não dá para afirmar nada.
  const pronto = !carregando && catalogo.length > 0;
  const { fora, precos } = useMemo(
    () => (pronto ? conferirItens(itens, catalogo, cfgMapa) : { fora: [], precos: [] }),
    [pronto, itens, catalogo, cfgMapa],
  );

  useEffect(() => {
    if (!precos.length) return;
    acertarPrecos(Object.fromEntries(precos.map((p) => [p.key, p.agora])));
    const novos = precos.filter((p) => !jaAvisado.current.has(`${p.key}|${p.agora}`));
    for (const p of novos) jaAvisado.current.add(`${p.key}|${p.agora}`);
    if (novos.length) setAvisos((a) => [...a.filter((x) => !novos.some((n) => n.key === x.key)), ...novos]);
  }, [precos, acertarPrecos]);

  return {
    pronto,
    fora,
    precosMudaram: avisos.filter((a) => itens.some((i) => i.key === a.key)),
    tirarIndisponiveis: () => fora.forEach((f) => remover(f.key)),
  };
}
