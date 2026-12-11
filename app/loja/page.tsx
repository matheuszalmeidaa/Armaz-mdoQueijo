"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CATEGORIAS, brl, precoBase, naCategoria, type Produto } from "@/lib/catalogo";
import { useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { useCart } from "@/lib/cart";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { badgesDe, BADGE_CLS, estaEsgotado } from "@/lib/badges";
import { flyToCart } from "@/lib/anim";
import { MenuLoja } from "@/components/MenuLoja";
import { useConfig, lojaAbertaAgora } from "@/lib/config-store";
import { linksRedes } from "@/lib/redes";
import { RodapeLoja } from "@/components/RodapeLoja";
import { useProdutoCfg } from "@/lib/produto-config-store";

export default function LojaHome() {
  const [cat, setCat] = useState<string>("Todos");
  const { qtdItens, total } = useCart();
  const cfg = useConfig();
  const CATALOGO = useCatalogo();
  const cfgMapa = useCfgMapa();
  const ocultas = cfg.categoriasOcultas ?? [];
  const CATS = (cfg.categorias?.length ? cfg.categorias : CATEGORIAS).filter(
    (c) => !ocultas.includes(c)
  );
  const status = lojaAbertaAgora(cfg);
  const [avisoVisto, setAvisoVisto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);

  // Lê a categoria do link (ex.: /loja?categoria=Zero%20Lactose) ao abrir —
  // permite mandar ao cliente um link já filtrado por categoria.
  useEffect(() => {
    const c = new URLSearchParams(window.location.search).get("categoria");
    if (c) setCat(c);
  }, []);

  const [linkCopiado, setLinkCopiado] = useState(false);
  // Clicar no filtro atualiza a URL (sem recarregar) para ficar compartilhável.
  function escolherCat(c: string) {
    setCat(c);
    setLinkCopiado(false);
    const url =
      c === "Todos"
        ? window.location.pathname
        : `${window.location.pathname}?categoria=${encodeURIComponent(c)}`;
    window.history.replaceState(null, "", url);
  }
  async function copiarLinkCategoria() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setLinkCopiado(true);
      setTimeout(() => setLinkCopiado(false), 2000);
    } catch {}
  }

  // Só produtos visíveis ao cliente: não ocultos e categoria não escondida.
  const visiveis = CATALOGO.filter(
    (p) => !cfgMapa[p.id]?.oculto && !ocultas.includes(p.categoria)
  );
  const lista =
    cat === "Todos" ? visiveis : visiveis.filter((p) => naCategoria(p, cat));

  const tituloHero =
    cfg.heroTitulo || "Queijos artesanais e iguarias selecionadas";

  return (
    <main className="min-h-full pb-24">
      {/* Cabeçalho (barra full-width, conteúdo centralizado) */}
      <header className="glass-nav sticky top-0 z-50 border-b border-outline-variant/60 bg-surface/85">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-md py-2.5">
          <button
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface shadow-xs"
          >
            <span className="material-symbols-outlined text-[20px]">menu</span>
          </button>
          <span className="truncate font-marca text-[22px] font-bold leading-none tracking-tight text-on-surface lg:text-[26px]">
            Armazém do Queijo
          </span>
          <Link
            href="/carrinho"
            aria-label="Ver carrinho"
            className="relative grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface shadow-xs active:scale-95"
          >
            <span className="material-symbols-outlined text-[20px]">
              shopping_basket
            </span>
            {qtdItens > 0 && (
              <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-primary-container px-1 text-[10px] font-bold text-on-primary">
                {qtdItens}
              </span>
            )}
          </Link>
        </div>
      </header>

      {!status.aberta && (
        <div className="flex items-center justify-center gap-2 border-b border-secondary-container bg-secondary-container/50 px-md py-2 text-center text-label-md font-medium text-on-secondary-container">
          <span className="material-symbols-outlined text-[18px]">schedule</span>
          <span>
            Loja fechada — {status.motivo}{" "}
            {cfg.agendamentoAtivo
              ? "Você pode agendar seu pedido."
              : "Fique à vontade para ver o catálogo."}
          </span>
        </div>
      )}

      <div className="mx-auto max-w-6xl">
        {/* Hero */}
        <section className="px-md pt-md">
          <div
            className="relative flex h-[190px] flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br from-primary-container to-primary p-md shadow-card sm:h-[250px] lg:h-[340px] lg:p-xl"
            style={
              cfg.heroImg
                ? {
                    backgroundImage: `url('${cfg.heroImg}')`,
                    backgroundSize: "cover",
                    backgroundPosition: "center",
                  }
                : undefined
            }
          >
            {cfg.heroImg && (
              <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/25 to-transparent" />
            )}
            {cfg.heroTag && (
              <span className="relative w-fit rounded-full border border-white/25 bg-white/15 px-3 py-1 text-label-sm font-semibold text-white backdrop-blur-md">
                {cfg.heroTag}
              </span>
            )}
            <h2 className="relative mt-2 max-w-[18ch] font-marca text-[28px] font-bold leading-[1.05] text-cream-surface sm:text-[36px] lg:text-[52px]">
              {tituloHero}
            </h2>
          </div>
        </section>

        {/* Categorias */}
        <section className="mt-md lg:mt-lg">
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-md lg:flex-wrap">
            {["Todos", ...CATS].map((c) => (
              <button
                key={c}
                onClick={() => escolherCat(c)}
                className={`flex-shrink-0 rounded-full border px-4 py-2 text-label-md ${
                  cat === c
                    ? "border-primary bg-primary text-on-primary shadow-sm"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
                }`}
              >
                {c}
              </button>
            ))}
          </div>
        </section>

        {/* Grade de produtos agrupada por categoria */}
        <section className="mt-lg px-md">
          {cat !== "Todos" && (
            <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-2xl border border-outline-variant/70 bg-surface-container-lowest px-md py-2.5">
              <span className="text-label-md font-medium text-on-surface-variant">
                Filtrando por{" "}
                <strong className="font-semibold text-on-surface">{cat}</strong>
              </span>
              <button
                onClick={copiarLinkCategoria}
                className="flex items-center gap-1 text-label-md text-secondary active:scale-95"
              >
                <span className="material-symbols-outlined text-[18px]">
                  {linkCopiado ? "check" : "link"}
                </span>
                {linkCopiado ? "Link copiado!" : "Copiar link desta categoria"}
              </button>
            </div>
          )}
          {lista.length === 0 && (
            <div className="mx-auto max-w-[28rem] rounded-3xl border border-outline-variant/70 bg-cream-surface p-lg text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-surface-container text-on-surface-variant">
                <span className="material-symbols-outlined text-[28px]">
                  storefront
                </span>
              </span>
              <p className="mt-md text-body-md text-on-surface-variant">
                Nossa vitrine está sendo preparada. Volte em instantes — em breve
                os produtos aparecem aqui.
              </p>
            </div>
          )}
          {/* Com filtro: só a categoria escolhida. Em "Todos": cada categoria
              que tem produto (um produto pode aparecer em mais de uma). */}
          {(cat === "Todos" ? CATS : [cat]).filter((c) => lista.some((p) => naCategoria(p, c))).map(
            (c) => {
              const itens = lista.filter((p) => naCategoria(p, c));
              return (
                <div key={c} className="mb-xl">
                  <div className="mb-3 flex items-baseline justify-between gap-3">
                    <h3 className="font-marca text-[24px] font-bold leading-tight text-on-surface lg:text-[28px]">
                      {c}
                    </h3>
                    <span className="num text-label-sm text-on-surface-variant">
                      {itens.length} {itens.length === 1 ? "produto" : "produtos"}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-gutter sm:grid-cols-3 lg:grid-cols-4 lg:gap-md xl:grid-cols-5">
                    {itens.map((p) => (
                      <CardProduto key={p.id} produto={p} />
                    ))}
                  </div>
                </div>
              );
            }
          )}
        </section>
      </div>

      <RodapeLoja />

      {/* Mini-carrinho fixo */}
      {qtdItens > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-50 px-md pb-md">
          <Link
            href="/carrinho"
            className="animate-rise mx-auto flex max-w-[36rem] items-center justify-between gap-md rounded-full bg-primary py-2 pl-2 pr-5 text-on-primary shadow-xl ring-1 ring-white/10 active:scale-[0.99]"
          >
            <span className="flex items-center gap-3">
              <span
                id="barra-carrinho"
                className="relative grid h-11 w-11 place-items-center rounded-full bg-on-primary/15"
              >
                <span className="material-symbols-outlined text-[22px]">
                  shopping_basket
                </span>
                <span className="num absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-warning-amber px-1 text-[11px] font-bold text-on-secondary-fixed">
                  {qtdItens}
                </span>
              </span>
              <span className="flex flex-col leading-tight">
                <span className="text-label-md font-semibold">Ver meu pedido</span>
                <span className="text-label-sm text-on-primary/70">
                  {qtdItens} {qtdItens === 1 ? "item" : "itens"}
                </span>
              </span>
            </span>
            <span className="num flex items-center gap-1.5 text-body-lg font-semibold">
              {brl(total)}
              <span className="material-symbols-outlined text-[20px]">
                arrow_forward
              </span>
            </span>
          </Link>
        </div>
      )}

      {/* Aviso de loja fechada — X fecha e deixa navegar o catálogo */}
      {!status.aberta && !avisoVisto && (
        <div
          className="animate-surgir fixed inset-0 z-[60] flex items-end justify-center bg-black/45 p-md backdrop-blur-[2px] sm:items-center"
          onClick={() => setAvisoVisto(true)}
        >
          <div
            className="animate-rise w-full max-w-[26rem] rounded-3xl bg-surface-container-lowest p-lg shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="grid h-12 w-12 place-items-center rounded-2xl bg-secondary-container/70 text-on-secondary-container">
                <span className="material-symbols-outlined">schedule</span>
              </div>
              <button
                onClick={() => setAvisoVisto(true)}
                className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
                aria-label="Fechar aviso"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>
            <h2 className="mt-md font-marca text-[24px] font-bold leading-tight text-on-surface">
              Estamos fechados no momento
            </h2>
            <p className="mt-1.5 text-body-md text-on-surface-variant">
              {status.motivo}{" "}
              {cfg.agendamentoAtivo
                ? "Você ainda pode montar o pedido e enviar como agendado — combinamos o horário."
                : "Fique à vontade para ver o catálogo — é só fechar este aviso."}
            </p>

            {linksRedes(cfg.redes, cfg.whatsapp).length > 0 && (
              <>
                <p className="mt-md text-[11px] font-semibold uppercase tracking-[0.08em] text-on-surface-variant/80">
                  Enquanto isso, siga a gente
                </p>
                <div className="mt-sm flex flex-wrap gap-sm">
                  {linksRedes(cfg.redes, cfg.whatsapp).map((l) => (
                    <a
                      key={l.rotulo}
                      href={l.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center gap-1.5 rounded-full border border-outline-variant px-3.5 py-2 text-label-md text-on-surface transition-colors hover:bg-surface-container active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[18px]">
                        {l.icone}
                      </span>
                      {l.rotulo}
                    </a>
                  ))}
                </div>
              </>
            )}

            <button
              onClick={() => setAvisoVisto(true)}
              className="mt-lg w-full rounded-full bg-primary py-3 text-body-lg font-semibold text-on-primary active:scale-[0.98]"
            >
              Ver catálogo
            </button>
          </div>
        </div>
      )}

      <MenuLoja aberto={menuAberto} onFechar={() => setMenuAberto(false)} />
    </main>
  );
}

function CardProduto({ produto }: { produto: Produto }) {
  const router = useRouter();
  const { add } = useCart();
  const cfgP = useProdutoCfg(produto.id);
  const porPeso = produto.tipo === "peso";
  const badges = badgesDe(produto.id);
  const esgotado = estaEsgotado(produto.id);
  const temVariantes = (cfgP.variantes?.length ?? 0) > 0;
  const precisaEscolher = porPeso || temVariantes;

  function clicarMais(e: React.MouseEvent<HTMLButtonElement>) {
    if (esgotado) return;
    if (precisaEscolher) {
      router.push(`/produto/${produto.id}`);
      return;
    }
    if (produto.tipo === "unidade") {
      flyToCart(e.currentTarget, produto.img);
      add({
        key: produto.id,
        produtoId: produto.id,
        nome: produto.nome,
        icone: produto.icone,
        img: produto.img,
        qtd: 1,
        precoLinha: produto.preco,
      });
    }
  }

  return (
    <div className="group relative flex flex-col overflow-hidden rounded-2xl border border-outline-variant/70 bg-surface-container-lowest shadow-card transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md">
      {/* Área clicável (foto + textos) → página do produto */}
      <Link
        href={`/produto/${produto.id}`}
        aria-label={produto.nome}
        className="absolute inset-0 z-10"
      />

      <div className="relative overflow-hidden">
        <ProdutoImagem
          src={produto.img}
          alt={produto.nome}
          icone={produto.icone}
          className={`aspect-square w-full transition-transform duration-500 ease-mola group-hover:scale-[1.04] ${esgotado ? "opacity-50 grayscale" : ""}`}
        />
        {badges.length > 0 && (
          <div className="absolute left-2 top-2 flex flex-col items-start gap-1">
            {badges.map((b) => (
              <span
                key={b.label}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold shadow-sm ${BADGE_CLS[b.tipo]}`}
              >
                {b.label}
              </span>
            ))}
          </div>
        )}
        <button
          onClick={clicarMais}
          disabled={esgotado}
          aria-label={
            esgotado
              ? "Esgotado"
              : precisaEscolher
                ? `Ver ${produto.nome}`
                : `Adicionar ${produto.nome}`
          }
          className="absolute bottom-2 right-2 z-20 grid h-10 w-10 place-items-center rounded-full bg-surface-container-lowest text-on-surface shadow-md ring-1 ring-black/5 active:scale-90 disabled:opacity-50"
        >
          <span className="material-symbols-outlined text-[22px]">
            {precisaEscolher ? "tune" : "add"}
          </span>
        </button>
      </div>
      <div className="flex flex-grow flex-col p-3">
        <h4 className="line-clamp-2 min-h-[2.5em] text-label-md font-semibold leading-tight text-on-surface">
          {produto.nome}
        </h4>
        {produto.produtor && (
          <span className="mt-0.5 line-clamp-1 text-caption text-on-surface-variant">
            {produto.produtor}
          </span>
        )}
        <div className="mt-auto flex flex-col pt-2 leading-tight">
          {porPeso && (
            <span className="text-caption text-on-surface-variant">
              a partir de
            </span>
          )}
          {produto.tipo === "unidade" && produto.precoAntigo ? (
            <>
              <div className="flex items-center gap-1.5">
                <span className="num text-caption text-on-surface-variant line-through">
                  {brl(produto.precoAntigo)}
                </span>
                <span className="num rounded-full bg-primary-container/10 px-1.5 py-0.5 text-[10px] font-bold text-primary-container">
                  -{Math.round((1 - produto.preco / produto.precoAntigo) * 100)}%
                </span>
              </div>
              <span className="num text-[17px] font-bold tracking-tight text-on-surface">
                {brl(produto.preco)}
              </span>
            </>
          ) : (
            <span className="num text-[17px] font-bold tracking-tight text-on-surface">
              {brl(precoBase(produto))}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
