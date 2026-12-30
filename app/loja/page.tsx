"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { CATEGORIAS, brl, precoBase, naCategoria, ordenarNaCategoria, etiquetasDe, type Produto } from "@/lib/catalogo";
import { useCatalogo, useCfgMapa, useCategoriasReserva, useCatalogoCarregando } from "@/lib/catalogo-store";
import { useCart } from "@/lib/cart";
import { useCompradosAntes } from "@/lib/pedidos-store";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { badgesDe, estadosNaFoto, estaEsgotado, MAX_ESTADOS_CARD, MAX_SELOS_CARD } from "@/lib/badges";
import { CarimbosFoto, SelosFoto, SelosTexto } from "@/components/EtiquetasProduto";
import { flyToCart } from "@/lib/anim";
import { MenuLoja } from "@/components/MenuLoja";
import { useConfig, proximaAbertura, avisoLojaFechada, useStatusLoja } from "@/lib/config-store";
import { linksRedes } from "@/lib/redes";
import { RodapeLoja } from "@/components/RodapeLoja";
import { useProdutoCfg } from "@/lib/produto-config-store";
import { epocaDe } from "@/lib/natal";
import { BolinhasNatal, BrilhosNatal, SeloNatal, BolinhaIcone } from "@/components/Natal";
import { useEstoque } from "@/lib/estoque-store";
import { registrar } from "@/lib/jornada";

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

export default function LojaHome() {
  const [cat, setCat] = useState<string>("Todos");
  const [busca, setBusca] = useState("");
  const compradosIds = useCompradosAntes();
  const { qtdItens, total } = useCart();
  const cfg = useConfig();
  const CATALOGO = useCatalogo();
  // Estoque real: "Esgotado", "Últimas N un" e "Mais pedido" nos cards
  // (re-renderiza quando o estoque chega ou muda).
  useEstoque();
  const carregando = useCatalogoCarregando();
  const cfgMapa = useCfgMapa();
  const ocultas = cfg.categoriasOcultas ?? [];
  // Ordem das categorias: a do lojista (config) — ou a da cópia do catálogo,
  // quando o banco está fora. Categoria que tem produto mas não está na lista
  // entra no fim: nenhum produto fica "sumido" por faltar a categoria na config.
  const reserva = useCategoriasReserva();
  const baseCats = reserva ?? (cfg.categorias?.length ? cfg.categorias : CATEGORIAS);
  const emUso = CATALOGO.flatMap((p) => [p.categoria, ...(p.categoriasExtras ?? [])]);
  const CATS = [...new Set([...baseCats, ...emUso])].filter(
    (c) => c && !ocultas.includes(c)
  );
  // A categoria do link vale mesmo escrita com maiúsculas/acentos diferentes
  // (um link antigo "Zero Lactose" continua abrindo "Zero lactose").
  const catAtual =
    cat === "Todos"
      ? "Todos"
      : CATS.find((c) => semAcento(c) === semAcento(cat)) ?? cat;
  // null = ainda não sei (página recém-aberta): nada de aviso de "fechada" até
  // o aparelho ter o relógio e a configuração de agora.
  const status = useStatusLoja();
  const fechada = status !== null && !status.aberta;
  const abre = fechada ? proximaAbertura(cfg) : null;
  // Fechada, o cliente ainda pode deixar o pedido? (não em dia "sem pedidos pelo site")
  const semPedidos = fechada && status?.semPedidos === true;
  const pedeFechada = fechada && cfg.agendamentoAtivo && !semPedidos;
  const [avisoVisto, setAvisoVisto] = useState(false);
  const [menuAberto, setMenuAberto] = useState(false);

  // Lê a categoria do link (ex.: /loja?categoria=Zero%20Lactose) ao abrir —
  // permite mandar ao cliente um link já filtrado por categoria.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const c = q.get("categoria");
    if (c) setCat(c);
    const b = q.get("busca");
    if (b) setBusca(b);
  }, []);

  // Busca: atualiza a URL (sem recarregar) para o resultado ser compartilhável.
  function mudarBusca(v: string) {
    setBusca(v);
    const q = new URLSearchParams(window.location.search);
    if (v.trim()) q.set("busca", v.trim());
    else q.delete("busca");
    const txt = q.toString();
    window.history.replaceState(null, "", window.location.pathname + (txt ? `?${txt}` : ""));
  }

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
  // Catálogo de Natal: os produtos que o lojista marcou. Vira uma seção no
  // topo da loja e um filtro próprio (link /loja?categoria=Natal).
  // Tema em vigor: Ano Novo (padrão) ou Natal. Só muda nome, cores e enfeites.
  const epoca = epocaDe(cfg);
  const natalinos = visiveis
    .filter((p) => cfg.natalAtivo === true && p.natal)
    .sort((a, b) => Number(Boolean(b.seloNatal)) - Number(Boolean(a.seloNatal)));
  const verNatal = natalinos.length > 0 && semAcento(catAtual) === semAcento(epoca.nome);
  const lista = verNatal
    ? natalinos
    : catAtual === "Todos"
      ? visiveis
      : visiveis.filter((p) => naCategoria(p, catAtual));
  const grupos: { titulo: string; itens: Produto[] }[] = verNatal
    ? [{ titulo: epoca.titulo, itens: natalinos }]
    : (catAtual === "Todos" ? CATS : [catAtual])
        .filter((c) => lista.some((p) => naCategoria(p, c)))
        // Dentro de cada categoria, a mesma ordem do cardápio do ola.click.
        .map((c) => ({ titulo: c, itens: ordenarNaCategoria(lista.filter((p) => naCategoria(p, c)), c) }));

  // Busca por nome, categoria ou descrição — sem depender de acento/maiúscula;
  // todas as palavras digitadas precisam aparecer. Nome que bate vem primeiro.
  const termos = semAcento(busca).split(/\s+/).filter(Boolean);
  const buscando = termos.length > 0;
  const resultados = buscando
    ? visiveis
        .map((p) => {
          const nome = semAcento(p.nome);
          const resto = semAcento(
            [p.categoria, ...(p.categoriasExtras ?? []), p.descricao ?? ""].join(" ")
          );
          const bate = termos.every((t) => nome.includes(t) || resto.includes(t));
          return { p, bate, noNome: termos.every((t) => nome.includes(t)) };
        })
        .filter((x) => x.bate)
        .sort((a, b) => Number(b.noNome) - Number(a.noNome))
        .map((x) => x.p)
    : [];

  // Medição da loja: o que o cliente buscou e se achou (quando para de digitar).
  const totalResultados = resultados.length;
  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 3) return;
    const t = setTimeout(
      () => registrar({ tipo: "busca", texto: termo, qtd: totalResultados }),
      1800
    );
    return () => clearTimeout(t);
  }, [busca, totalResultados]);

  // "Comprados anteriormente": o que este aparelho já pediu e ainda está à venda.
  const compradosAntes = compradosIds
    .map((id) => visiveis.find((p) => p.id === id))
    .filter((p): p is Produto => Boolean(p));

  const tituloHero =
    cfg.heroTitulo || "Queijos artesanais e iguarias selecionadas";

  return (
    <main className="min-h-full pb-24">
      {/* Cabeçalho (barra full-width, conteúdo centralizado) */}
      <header className="glass-nav sticky top-0 z-50 border-b border-outline-variant/60 bg-surface/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-md py-2.5">
          <button
            onClick={() => setMenuAberto(true)}
            aria-label="Abrir menu"
            className="grid h-10 w-10 flex-shrink-0 place-items-center rounded-full border border-outline-variant bg-surface-container-lowest text-on-surface shadow-xs"
          >
            <span className="material-symbols-outlined text-[20px]">menu</span>
          </button>
          <span className="truncate font-titulo text-[22px] font-bold leading-none tracking-tight text-on-surface lg:text-[26px]">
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

      {fechada && (
        <div className="flex items-center justify-center gap-2 border-b border-secondary-container bg-secondary-container/50 px-md py-2 text-center text-label-md font-medium text-on-secondary-container">
          <span className="material-symbols-outlined text-[18px]">schedule</span>
          <span>
            {semPedidos ? (
              // Dia sem pedidos pelo site: só o recado da loja (ex.: só na loja
              // física), sem dizer quando volta.
              <>{status?.motivo ?? "Hoje não estamos recebendo pedidos pelo site."}</>
            ) : (
              <>
                Loja fechada agora{abre ? ` — abre ${abre}` : ""}.{" "}
                {pedeFechada
                  ? "Você pode pedir: combinamos a entrega quando abrirmos."
                  : "Fique à vontade para ver o catálogo."}
              </>
            )}
          </span>
        </div>
      )}

      <div className="mx-auto max-w-6xl">
        {/* Hero */}
        <section className="px-md pt-md">
          <div
            className={`relative flex flex-col justify-end overflow-hidden rounded-3xl bg-gradient-to-br from-primary-container to-primary p-md shadow-card lg:p-xl ${
              cfg.heroImg ? "h-[190px] sm:h-[250px] lg:h-[340px]" : "min-h-[112px] lg:min-h-[150px]"
            }`}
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
            <h2 className="relative mt-2 max-w-[18ch] font-titulo text-[28px] font-bold leading-[1.05] text-cream-surface sm:text-[36px] lg:text-[52px]">
              {tituloHero}
            </h2>
          </div>
        </section>

        {/* Busca */}
        <section className="mt-md px-md lg:mt-lg">
          <label className="flex items-center gap-sm rounded-full border border-outline-variant bg-surface-container-lowest px-md py-2.5 shadow-card focus-within:border-primary">
            <span className="material-symbols-outlined text-on-surface-variant">search</span>
            <input
              type="search"
              value={busca}
              onChange={(e) => mudarBusca(e.target.value)}
              placeholder="Buscar queijo, doce, geleia…"
              aria-label="Buscar produtos"
              enterKeyHint="search"
              className="w-full bg-transparent text-body-lg outline-none placeholder:text-on-surface-variant/60 [&::-webkit-search-cancel-button]:hidden"
            />
            {busca && (
              <button
                type="button"
                onClick={() => mudarBusca("")}
                aria-label="Limpar busca"
                className="grid h-7 w-7 flex-shrink-0 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
              >
                <span className="material-symbols-outlined text-[18px]">close</span>
              </button>
            )}
          </label>
        </section>

        {/* Resultado da busca */}
        {buscando && (
          <section className="mt-lg px-md" aria-live="polite">
            <div className="mb-3 flex items-baseline justify-between gap-3">
              <h3 className="font-titulo text-[24px] font-bold leading-tight text-on-surface lg:text-[28px]">
                Resultado da busca
              </h3>
              <span className="num text-label-sm text-on-surface-variant">
                {carregando && resultados.length === 0
                  ? ""
                  : `${resultados.length} ${resultados.length === 1 ? "produto" : "produtos"}`}
              </span>
            </div>
            {resultados.length === 0 && carregando ? (
              <p className="rounded-3xl border border-outline-variant/70 bg-cream-surface p-lg text-center text-body-md text-on-surface-variant" role="status">
                Procurando…
              </p>
            ) : resultados.length === 0 ? (
              <div className="rounded-3xl border border-outline-variant/70 bg-cream-surface p-lg text-center">
                <p className="text-body-md text-on-surface-variant">
                  Não achamos nada com “{busca.trim()}”. Tente outra palavra ou
                  veja as categorias.
                </p>
                <button
                  type="button"
                  onClick={() => mudarBusca("")}
                  className="mt-md rounded-full border border-outline-variant px-lg py-2 text-label-md text-on-surface"
                >
                  Ver todos os produtos
                </button>
              </div>
            ) : (
              <div className="mb-xl grid grid-cols-2 gap-gutter sm:grid-cols-3 lg:grid-cols-4 lg:gap-md xl:grid-cols-5">
                {resultados.map((p) => (
                  <CardProduto key={p.id} produto={p} origem="busca" />
                ))}
              </div>
            )}
          </section>
        )}

        {/* Categorias */}
        <section className={`mt-md lg:mt-lg ${buscando ? "hidden" : ""}`}>
          <div className="no-scrollbar flex gap-2 overflow-x-auto px-md lg:flex-wrap">
            {["Todos", ...(natalinos.length > 0 ? [epoca.nome] : []), ...CATS].map((c, i) =>
              i === 1 && c === epoca.nome && natalinos.length > 0 ? (
                <button
                  key="__natal"
                  data-epoca-filtro={epoca.id}
                  onClick={() => escolherCat(epoca.nome)}
                  className={`flex flex-shrink-0 items-center gap-1.5 rounded-full border px-4 py-2 text-label-md font-semibold ${verNatal ? "shadow-sm" : ""}`}
                  style={
                    verNatal
                      ? { background: epoca.cor.botao, borderColor: epoca.cor.botao, color: epoca.cor.botaoTexto }
                      : { background: epoca.cor.chipFundo, borderColor: epoca.cor.chipBorda, color: epoca.cor.chipTexto }
                  }
                >
                  <BolinhaIcone cor={verNatal ? epoca.cor.iconeLigado : epoca.cor.icone} />
                  {epoca.nome}
                </button>
              ) : (
                <button
                  key={c}
                  onClick={() => escolherCat(c)}
                  className={`flex-shrink-0 rounded-full border px-4 py-2 text-label-md ${
                    catAtual === c
                      ? "border-primary bg-primary text-on-primary shadow-sm"
                      : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-outline"
                  }`}
                >
                  {c}
                </button>
              )
            )}
          </div>
        </section>

        {/* Catálogo de Natal: seção de destaque no topo da loja */}
        {!buscando && catAtual === "Todos" && natalinos.length > 0 && (
          <section className="mt-lg px-md" aria-label={epoca.titulo} data-epoca-secao={epoca.id}>
            <div
              className="relative overflow-hidden rounded-3xl border p-md shadow-[0_10px_30px_-18px_rgba(160,100,0,0.7)] lg:p-lg"
              style={{ background: epoca.cor.secaoFundo, borderColor: epoca.cor.secaoBorda }}
            >
              <BolinhasNatal className="pointer-events-none absolute -top-0.5 right-4 h-16 w-24 lg:right-8 lg:h-20 lg:w-28" />
              <div className="flex items-end justify-between gap-3 pr-24 lg:pr-32">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-[0.12em]" style={{ color: epoca.cor.chamada }}>
                    {epoca.chamada}
                  </span>
                  <h3 className="font-titulo text-[26px] font-bold leading-tight lg:text-[32px]" style={{ color: epoca.cor.titulo }}>
                    {epoca.titulo}
                  </h3>
                </div>
              </div>
              <div className="no-scrollbar -mx-md mt-3 flex gap-gutter overflow-x-auto px-md pb-1 lg:mx-0 lg:grid lg:grid-cols-4 lg:gap-md lg:overflow-visible lg:px-0 xl:grid-cols-5">
                {natalinos.slice(0, 10).map((p) => (
                  <div key={p.id} className="w-[44vw] max-w-[13rem] flex-shrink-0 lg:w-auto lg:max-w-none">
                    <CardProduto produto={p} origem="natal" />
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => escolherCat(epoca.nome)}
                className="relative mt-3 inline-flex items-center gap-1 rounded-full px-4 py-2 text-label-md font-semibold shadow-sm active:scale-95"
                style={{ background: epoca.cor.botao, color: epoca.cor.botaoTexto }}
              >
                {epoca.verTudo}
                <span className="num font-normal opacity-80">({natalinos.length})</span>
                <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
              </button>
            </div>
          </section>
        )}

        {/* Comprados anteriormente (neste aparelho) */}
        {!buscando && catAtual === "Todos" && compradosAntes.length > 0 && (
          <section className="mt-lg">
            <div className="mb-3 flex items-baseline justify-between gap-3 px-md">
              <h3 className="font-titulo text-[24px] font-bold leading-tight text-on-surface lg:text-[28px]">
                Comprados anteriormente
              </h3>
              <span className="text-label-sm text-on-surface-variant">neste aparelho</span>
            </div>
            <div className="no-scrollbar flex gap-gutter overflow-x-auto px-md pb-1">
              {compradosAntes.map((p) => (
                <div key={p.id} className="w-[44vw] max-w-[13rem] flex-shrink-0">
                  <CardProduto produto={p} origem="recompra" />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Grade de produtos agrupada por categoria */}
        <section className={`mt-lg px-md ${buscando ? "hidden" : ""}`}>
          {catAtual !== "Todos" && (
            <div className="mb-md flex flex-wrap items-center justify-between gap-sm rounded-2xl border border-outline-variant/70 bg-surface-container-lowest px-md py-2.5">
              <span className="text-label-md font-medium text-on-surface-variant">
                Filtrando por{" "}
                <strong className="font-semibold text-on-surface">{catAtual}</strong>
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
          {/* Carregando: cartões "fantasma" no lugar de dizer que a vitrine
              está vazia antes de ter a resposta. */}
          {lista.length === 0 && carregando && (
            <div aria-busy="true">
              <div className="mb-3 h-7 w-40 animate-pulse rounded-lg bg-surface-container" />
              <div className="mb-xl grid grid-cols-2 gap-gutter sm:grid-cols-3 lg:grid-cols-4 lg:gap-md xl:grid-cols-5">
                {Array.from({ length: 6 }, (_, i) => (
                  <div key={i} className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-lowest">
                    <div className="aspect-square animate-pulse bg-surface-container" />
                    <div className="space-y-2 p-3">
                      <div className="h-4 w-4/5 animate-pulse rounded bg-surface-container" />
                      <div className="h-4 w-1/3 animate-pulse rounded bg-surface-container" />
                    </div>
                  </div>
                ))}
              </div>
              <p className="sr-only" role="status">
                Carregando os produtos…
              </p>
            </div>
          )}
          {lista.length === 0 && !carregando && (
            <div className="mx-auto max-w-[28rem] rounded-3xl border border-outline-variant/70 bg-cream-surface p-lg text-center">
              <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-surface-container text-on-surface-variant">
                <span className="material-symbols-outlined text-[28px]">
                  storefront
                </span>
              </span>
              <p className="mt-md text-body-md text-on-surface-variant">
                {catAtual === "Todos"
                  ? "Nossa vitrine está sendo preparada. Volte em instantes — em breve os produtos aparecem aqui."
                  : "Nenhum produto nesta categoria no momento."}
              </p>
            </div>
          )}
          {/* Com filtro: só a categoria escolhida. Em "Todos": cada categoria
              que tem produto (um produto pode aparecer em mais de uma). */}
          {grupos.map(({ titulo, itens }) => (
            <div key={titulo} className="mb-xl">
              <div className="mb-3 flex items-baseline justify-between gap-3">
                <h3 className="flex items-center gap-2 font-titulo text-[24px] font-bold leading-tight text-on-surface lg:text-[28px]">
                  {verNatal && <BolinhaIcone className="h-5 w-5" />}
                  {titulo}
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
          ))}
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
      {fechada && !avisoVisto && (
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
            <h2 className="mt-md font-titulo text-[24px] font-bold leading-tight text-on-surface">
              {/* Dia sem pedidos pelo site: quem está fechado é o delivery, não a loja. */}
              {semPedidos ? "Delivery fechado hoje" : "Estamos fechados no momento"}
            </h2>
            <p className="mt-1.5 text-body-md text-on-surface-variant">
              {pedeFechada
                ? avisoLojaFechada(cfg)
                : `${status?.motivo ?? ""} Fique à vontade para ver o catálogo — é só fechar este aviso.`}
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
              {pedeFechada ? "Ver catálogo e pedir" : "Ver catálogo"}
            </button>
          </div>
        </div>
      )}

      <MenuLoja aberto={menuAberto} onFechar={() => setMenuAberto(false)} />
    </main>
  );
}

function CardProduto({
  produto,
  origem = "vitrine",
}: {
  produto: Produto;
  origem?: string; // de onde o cliente adicionou (vai com o pedido)
}) {
  const router = useRouter();
  const { add } = useCart();
  const cfgP = useProdutoCfg(produto.id);
  // Enfeites de Natal só com o Catálogo de Natal ligado (Organizar catálogo → Natal).
  const natal = useConfig().natalAtivo === true && Boolean(produto.natal);
  const porPeso = produto.tipo === "peso";
  // Um carimbo de estado sobre a foto (o mais importante) e os selos do
  // produto (Zero açúcar, Zero lactose...): ícone na foto, nome junto do nome.
  const estados = estadosNaFoto(badgesDe(produto.id), MAX_ESTADOS_CARD);
  const selos = etiquetasDe(produto).slice(0, MAX_SELOS_CARD);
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
        origem,
      });
    }
  }

  return (
    <div className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-surface-container-lowest transition-all duration-300 hover:-translate-y-0.5 hover:shadow-md ${
        natal
          ? "border-[#dcae4a] shadow-[0_8px_24px_-10px_rgba(201,139,27,0.75)] ring-1 ring-[#f6dc94]/70"
          : "border-outline-variant/70 shadow-card"
      }`}>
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
        {natal && (
          <>
            <BrilhosNatal className="pointer-events-none absolute inset-0 z-[4] h-full w-full" />
            <BolinhasNatal className="pointer-events-none absolute -top-0.5 right-1.5 z-[5] h-12 w-[4.5rem] drop-shadow-[0_2px_2px_rgba(0,0,0,0.25)]" />
          </>
        )}
        <CarimbosFoto estados={estados} />
        <SelosFoto etiquetas={selos} />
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
        {/* Selo abaixo da foto: cabe inteiro no celular, sem disputar espaço com o "+". */}
        {natal && <SeloNatal texto={produto.seloNatal} className="mb-1.5 w-fit" />}
        <h4 className="line-clamp-2 min-h-[2.4em] font-produto text-[15px] font-semibold leading-[1.2] tracking-[-0.005em] text-on-surface">
          {produto.nome}
        </h4>
        {produto.produtor && (
          <span className="mt-0.5 line-clamp-1 text-caption text-on-surface-variant">
            {produto.produtor}
          </span>
        )}
        <SelosTexto etiquetas={selos} className="mt-1.5" />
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
