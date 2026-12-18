"use client";

// "Combina com": os acompanhamentos que o lojista escolheu para um produto
// (até 3). O cliente adiciona com um toque — é o que sobe o valor do pedido
// com combinações que fazem sentido (provolone + geleia, queijo + mel...).

import Link from "next/link";
import { useCart } from "@/lib/cart";
import {
  brl,
  getProduto,
  idsAcompanhamentos,
  precoBase,
  type Produto,
} from "@/lib/catalogo";
import { useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { useEstoque } from "@/lib/estoque-store";
import { estaEsgotado } from "@/lib/badges";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { flyToCart } from "@/lib/anim";

// Acompanhamentos que podem ser oferecidos agora: existem, não estão ocultos
// nem esgotados. `ignorar` = produtos que já estão no carrinho.
export function useAcompanhamentos(
  produtoIds: string[],
  ignorar: string[] = [],
  max = 3
): Produto[] {
  const catalogo = useCatalogo(); // re-renderiza quando o catálogo carrega
  const cfgMapa = useCfgMapa();
  useEstoque(); // re-renderiza quando o estoque muda (esgotado some)
  if (!catalogo.length) return [];
  const fora = new Set([...ignorar, ...produtoIds]);
  const vistos = new Set<string>();
  const lista: Produto[] = [];
  for (const id of produtoIds) {
    for (const aid of idsAcompanhamentos(getProduto(id))) {
      if (vistos.has(aid) || fora.has(aid)) continue;
      vistos.add(aid);
      const p = getProduto(aid);
      if (!p || cfgMapa[aid]?.oculto || estaEsgotado(aid)) continue;
      lista.push(p);
      if (lista.length >= max) return lista;
    }
  }
  return lista;
}

export function Acompanhamentos({
  produtoId,
  titulo = "Combina com",
}: {
  produtoId: string;
  titulo?: string;
}) {
  const { itens } = useCart();
  const sugestoes = useAcompanhamentos([produtoId]);
  if (sugestoes.length === 0) return null;

  return (
    <section className="mt-lg" aria-label={titulo}>
      <h2 className="font-headline-md text-headline-md text-on-surface">{titulo}</h2>
      <p className="mt-0.5 text-label-sm text-on-surface-variant">
        Escolhidos pelo Armazém para acompanhar este produto.
      </p>
      <ul className="mt-sm space-y-sm">
        {sugestoes.map((p) => (
          <ItemAcompanhamento
            key={p.id}
            produto={p}
            noCarrinho={itens.some((i) => i.produtoId === p.id)}
          />
        ))}
      </ul>
    </section>
  );
}

export function ItemAcompanhamento({
  produto,
  noCarrinho,
  motivo,
  sugestao,
  onAdicionar,
  onAbrir,
}: {
  produto: Produto;
  noCarrinho: boolean;
  motivo?: string; // por que está sendo sugerido ("Combina com Queijo Reino")
  sugestao?: string; // estratégia do "Leve também" — vai marcada no item do pedido
  onAdicionar?: () => void;
  onAbrir?: () => void; // abriu a página do produto a partir da sugestão
}) {
  const { add } = useCart();
  const cfgMapa = useCfgMapa();
  // Por peso ou com variações: o cliente precisa escolher na página do produto.
  const precisaEscolher =
    produto.tipo === "peso" || (cfgMapa[produto.id]?.variantes?.length ?? 0) > 0;

  function adicionar(e: React.MouseEvent<HTMLButtonElement>) {
    if (produto.tipo !== "unidade") return;
    flyToCart(e.currentTarget, produto.img);
    add({
      key: produto.id,
      produtoId: produto.id,
      nome: produto.nome,
      icone: produto.icone,
      img: produto.img,
      qtd: 1,
      precoLinha: produto.preco,
      sugestao,
    });
    onAdicionar?.();
  }

  return (
    <li className="flex items-center gap-md rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-sm shadow-card">
      <Link
        href={`/produto/${produto.id}`}
        onClick={onAbrir}
        className="shrink-0"
        aria-label={produto.nome}
      >
        <ProdutoImagem
          src={produto.img}
          alt=""
          icone={produto.icone}
          className="h-16 w-16 rounded-xl"
          iconSize={28}
        />
      </Link>
      <div className="min-w-0 flex-grow">
        {motivo && (
          <p className="line-clamp-2 text-caption font-medium leading-tight text-tertiary">{motivo}</p>
        )}
        <Link
          href={`/produto/${produto.id}`}
          onClick={onAbrir}
          className="line-clamp-2 text-label-md leading-snug text-on-surface"
        >
          {produto.nome}
        </Link>
        <p className="num mt-0.5 text-label-md font-semibold text-on-surface">
          {precisaEscolher && (
            <span className="font-normal text-on-surface-variant">a partir de </span>
          )}
          {brl(precoBase(produto))}
        </p>
      </div>
      {precisaEscolher ? (
        <Link
          href={`/produto/${produto.id}`}
          onClick={onAbrir}
          className="shrink-0 rounded-full border border-outline-variant px-md py-2 text-label-md text-on-surface"
        >
          Escolher
        </Link>
      ) : noCarrinho ? (
        <span className="flex shrink-0 items-center gap-1 rounded-full bg-tertiary/10 px-md py-2 text-label-md text-tertiary">
          <span className="material-symbols-outlined text-[18px]">check</span>
          No carrinho
        </span>
      ) : (
        <button
          type="button"
          onClick={adicionar}
          className="flex shrink-0 items-center gap-1 rounded-full bg-primary px-md py-2 text-label-md font-semibold text-on-primary"
        >
          <span className="material-symbols-outlined text-[18px]">add</span>
          Adicionar
        </button>
      )}
    </li>
  );
}
