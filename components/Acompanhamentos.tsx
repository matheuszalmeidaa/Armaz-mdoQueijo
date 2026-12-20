"use client";

// "Combina com": os produtos escolhidos para acompanhar outro (a curadoria da
// casa ou o que o lojista pôs no cadastro). O cliente adiciona com um toque — é
// o que sobe o valor do pedido com combinações que fazem sentido. Cada item
// adicionado por aqui leva a marca "combina" até o pedido: é como a loja sabe
// o que essas sugestões venderam.

import Link from "next/link";
import { useCart } from "@/lib/cart";
import {
  ACOMPANHAMENTOS_VISIVEIS,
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

// Uma sugestão e o produto que a puxou.
export type Sugestao = { produto: Produto; de: string };

// Acompanhamentos que podem ser oferecidos agora: existem, não estão ocultos
// nem esgotados. `ignorar` = produtos que já estão no carrinho.
// Com vários produtos (o carrinho), vem primeiro o que combina com mais de um
// deles; no empate, o que está mais alto na lista de quem o sugere.
export function calcularSugestoes(
  produtoIds: string[],
  ignorar: string[],
  cfgMapa: Record<string, { oculto?: boolean } | undefined>,
  max = ACOMPANHAMENTOS_VISIVEIS
): Sugestao[] {
  const fora = new Set([...ignorar, ...produtoIds]);
  const candidatos = new Map<
    string,
    { produto: Produto; de: string; vezes: number; melhor: number; ordem: number }
  >();
  for (const id of new Set(produtoIds)) {
    let posicao = 0;
    for (const aid of idsAcompanhamentos(getProduto(id))) {
      if (fora.has(aid)) continue;
      const p = getProduto(aid);
      if (!p || cfgMapa[aid]?.oculto || estaEsgotado(aid)) continue;
      posicao += 1;
      if (posicao > max) break; // de cada produto, só os que apareceriam
      const c = candidatos.get(aid);
      if (!c) {
        candidatos.set(aid, { produto: p, de: id, vezes: 1, melhor: posicao, ordem: candidatos.size });
      } else {
        c.vezes += 1;
        if (posicao < c.melhor) {
          c.melhor = posicao;
          c.de = id;
        }
      }
    }
  }
  return [...candidatos.values()]
    .sort((a, b) => b.vezes - a.vezes || a.melhor - b.melhor || a.ordem - b.ordem)
    .slice(0, max)
    .map(({ produto, de }) => ({ produto, de }));
}

export function useAcompanhamentos(
  produtoIds: string[],
  ignorar: string[] = [],
  max = ACOMPANHAMENTOS_VISIVEIS
): Sugestao[] {
  const catalogo = useCatalogo(); // re-renderiza quando o catálogo carrega
  const cfgMapa = useCfgMapa();
  useEstoque(); // re-renderiza quando o estoque muda (esgotado some)
  if (!catalogo.length) return [];
  return calcularSugestoes(produtoIds, ignorar, cfgMapa, max);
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
        {getProduto(produtoId)?.combinaMotivo ??
          "Escolhidos pelo Armazém para acompanhar este produto."}
      </p>
      <ul className="mt-sm space-y-sm">
        {sugestoes.map(({ produto: p, de }) => (
          <ItemAcompanhamento
            key={p.id}
            produto={p}
            noCarrinho={itens.some((i) => i.produtoId === p.id)}
            origem="combina-produto"
            de={de}
          />
        ))}
      </ul>
    </section>
  );
}

export function ItemAcompanhamento({
  produto,
  noCarrinho,
  origem,
  de,
}: {
  produto: Produto;
  noCarrinho: boolean;
  origem?: string; // "combina-produto" | "combina-carrinho" | "combina-oferta"
  de?: string; // produto que puxou esta sugestão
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
      origem,
      combinaDe: origem?.startsWith("combina") ? de : undefined,
    });
  }

  return (
    <li className="flex items-center gap-md rounded-2xl border border-outline-variant/70 bg-surface-container-lowest p-sm shadow-card">
      <Link href={`/produto/${produto.id}`} className="shrink-0" aria-label={produto.nome}>
        <ProdutoImagem
          src={produto.img}
          alt=""
          icone={produto.icone}
          className="h-16 w-16 rounded-xl"
          iconSize={28}
        />
      </Link>
      <div className="min-w-0 flex-grow">
        <Link
          href={`/produto/${produto.id}`}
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
