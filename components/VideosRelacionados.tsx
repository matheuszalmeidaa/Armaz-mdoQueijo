"use client";

// "Veja também em vídeo": faixa de vídeos curtos de OUTROS produtos que têm a
// ver com o que o cliente está vendo — mesma seção e mesmo tipo primeiro
// ("Tetra e afins"), depois o que combina. Só entram produtos com vídeo
// cadastrado. O vídeo roda sem som e só enquanto está na tela (não gasta o
// plano de dados à toa); tocar no vídeo abre o produto, e dá para adicionar
// direto. O item adicionado aqui vai marcado no pedido como sugestão "video".

import Link from "next/link";
import { useEffect, useRef } from "react";
import { useCart } from "@/lib/cart";
import { brl, getProduto, precoBase, type Produto } from "@/lib/catalogo";
import { useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { useEstoque } from "@/lib/estoque-store";
import { estaEsgotado } from "@/lib/badges";
import { notaDeRelacao } from "@/lib/sugestoes";
import { flyToCart } from "@/lib/anim";

const MAX_VIDEOS = 8;

export function VideosRelacionados({
  baseIds,
  titulo = "Veja também em vídeo",
}: {
  baseIds: string[]; // produto aberto (página do produto) ou itens do carrinho
  titulo?: string;
}) {
  const catalogo = useCatalogo();
  const cfgMapa = useCfgMapa();
  useEstoque(); // re-renderiza quando o estoque muda (esgotado some)
  const { itens } = useCart();

  const base = baseIds.map((id) => getProduto(id)).filter((p): p is Produto => Boolean(p));
  if (base.length === 0) return null;
  const fora = new Set([...baseIds, ...itens.map((i) => i.produtoId)]);
  const lista = catalogo
    .filter(
      (p) =>
        cfgMapa[p.id]?.videoUrl &&
        !fora.has(p.id) &&
        !cfgMapa[p.id]?.oculto &&
        !estaEsgotado(p.id, p)
    )
    .map((p) => ({ p, nota: Math.max(...base.map((a) => notaDeRelacao(a, p))) }))
    .sort((x, y) => y.nota - x.nota)
    .slice(0, MAX_VIDEOS)
    .map((x) => x.p);
  if (lista.length === 0) return null;

  return (
    <section className="mt-lg" aria-label={titulo}>
      <h2 className="font-headline-md text-headline-md text-on-surface">{titulo}</h2>
      <p className="mt-0.5 text-label-sm text-on-surface-variant">
        Produtos parecidos e que combinam. Toque para ver.
      </p>
      <ul className="-mx-md mt-sm flex snap-x snap-mandatory gap-sm overflow-x-auto px-md pb-sm">
        {lista.map((p) => (
          <CardVideo
            key={p.id}
            produto={p}
            src={cfgMapa[p.id]?.videoUrl ?? ""}
            precisaEscolher={p.tipo === "peso" || (cfgMapa[p.id]?.variantes?.length ?? 0) > 0}
          />
        ))}
      </ul>
    </section>
  );
}

function CardVideo({
  produto,
  src,
  precisaEscolher,
}: {
  produto: Produto;
  src: string;
  precisaEscolher: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const { add, itens } = useCart();
  const noCarrinho = itens.some((i) => i.produtoId === produto.id);

  // Toca só quando pelo menos 60% do card está na tela; pausa ao sair.
  useEffect(() => {
    const v = ref.current;
    if (!v || typeof IntersectionObserver === "undefined") return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting && e.intersectionRatio >= 0.6) {
          v.preload = "auto";
          v.play().catch(() => {});
        } else v.pause();
      },
      { threshold: [0, 0.6, 1] }
    );
    obs.observe(v);
    return () => obs.disconnect();
  }, []);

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
      sugestao: "video",
    });
  }

  return (
    <li className="w-40 flex-shrink-0 snap-start">
      <Link
        href={`/produto/${produto.id}`}
        aria-label={produto.nome}
        className="relative block overflow-hidden rounded-2xl bg-black shadow-card"
      >
        <video
          ref={ref}
          src={src}
          poster={produto.img || undefined}
          muted
          loop
          playsInline
          preload="none"
          className="aspect-[9/16] w-full object-cover"
        />
        <span className="material-symbols-outlined absolute left-2 top-2 rounded-full bg-black/50 p-1 text-[18px] text-white">
          play_arrow
        </span>
        <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-sm pb-sm pt-xl">
          <p className="line-clamp-2 text-label-md leading-snug text-white">{produto.nome}</p>
          <p className="num text-label-md font-semibold text-white">
            {precisaEscolher && <span className="font-normal">a partir de </span>}
            {brl(precoBase(produto))}
          </p>
        </div>
      </Link>
      {precisaEscolher ? (
        <Link
          href={`/produto/${produto.id}`}
          className="mt-1.5 flex w-full items-center justify-center rounded-full border border-outline-variant py-1.5 text-label-md text-on-surface"
        >
          Escolher
        </Link>
      ) : noCarrinho ? (
        <span className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-full bg-tertiary/10 py-1.5 text-label-md text-tertiary">
          <span className="material-symbols-outlined text-[16px]">check</span>
          No carrinho
        </span>
      ) : (
        <button
          type="button"
          onClick={adicionar}
          className="mt-1.5 flex w-full items-center justify-center gap-1 rounded-full bg-primary py-1.5 text-label-md font-semibold text-on-primary"
        >
          <span className="material-symbols-outlined text-[16px]">add</span>
          Adicionar
        </button>
      )}
    </li>
  );
}
