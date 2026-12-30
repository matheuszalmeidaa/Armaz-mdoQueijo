"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  getProduto,
  precoBase,
  precoPorKg,
  brl,
  gramas,
  etiquetasDe,
  type Produto,
  type Adicional,
} from "@/lib/catalogo";
import { useCart } from "@/lib/cart";
import { useConfig } from "@/lib/config-store";
import { useCatalogo, useCatalogoCarregando } from "@/lib/catalogo-store";
import { useProdutoCfg, type ProdutoCfg, type Variante } from "@/lib/produto-config-store";
import { useProdutoInicial } from "@/components/ProdutoInicial";
import { SeloNatal } from "@/components/Natal";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { Acompanhamentos } from "@/components/Acompanhamentos";
import { videoDe } from "@/lib/video";
import { badgesDe, estadosNaFoto, estaEsgotado, MAX_ESTADOS_PAGINA } from "@/lib/badges";
import { CarimbosFoto, SelosComNome, type EstadoFoto } from "@/components/EtiquetasProduto";
import { useEstoque } from "@/lib/estoque-store";
import { rastrear, reais } from "@/lib/pixel";

const SEM_CFG: ProdutoCfg = {};

function idDoLink(id: string): string {
  try {
    return decodeURIComponent(id);
  } catch {
    return id;
  }
}

export default function ProdutoPage() {
  const { id } = useParams<{ id: string }>();
  // Assina o catálogo vivo para re-renderizar quando carregar do Supabase.
  useCatalogo();
  // E o estoque: selos e "Esgotado" aparecem mesmo se o estoque chegar depois.
  useEstoque();
  const carregando = useCatalogoCarregando();
  const cfgLoja = useConfig();
  // Enquanto o catálogo deste aparelho não chega, vale o produto que o servidor
  // já mandou junto com a página — quem vem de um anúncio ou da bio vê o produto
  // na hora. Depois que o catálogo chega, vale só o que está nele.
  const inicial = useProdutoInicial();
  const doCatalogo = getProduto(id);
  const usaInicial =
    !doCatalogo &&
    carregando &&
    inicial !== null &&
    (inicial.produto.id === id || inicial.produto.id === idDoLink(id));
  const produto = doCatalogo ?? (usaInicial ? inicial?.produto : undefined);
  const cfgCatalogo = useProdutoCfg(id);
  const cfgP = usaInicial ? (inicial?.cfg ?? SEM_CFG) : cfgCatalogo;
  const variantes = cfgP.variantes ?? [];
  // Adicionais ligados a um produto do catálogo somem quando ele esgota.
  const adicionaisDisponiveis = (cfgP.adicionais ?? []).filter(
    (a) => !a.produtoId || !estaEsgotado(a.produtoId)
  );
  const [varId, setVarId] = useState<string | null>(null);
  const [mostrarVideo, setMostrarVideo] = useState(false);
  const video = videoDe(cfgP.videoUrl);

  // Pixel: produto visto (uma vez por produto aberto).
  const pid = produto?.id;
  const pnome = produto?.nome;
  const pvalor = produto ? reais(precoBase(produto)) : 0;
  useEffect(() => {
    if (!pid) return;
    rastrear("ViewContent", {
      content_ids: [pid],
      content_name: pnome,
      content_type: "product",
      value: pvalor,
      currency: "BRL",
    });
  }, [pid, pnome, pvalor]);

  // Seleciona a primeira variante automaticamente quando existirem.
  useEffect(() => {
    if (variantes.length && varId === null) setVarId(variantes[0].id);
  }, [cfgP, variantes, varId]);

  if (!produto) {
    // Ainda carregando: nunca dizer "não encontrado" antes de ter a resposta.
    if (carregando) {
      return (
        <main className="min-h-full pb-32 lg:pb-lg" aria-busy="true">
          <Header nome="Armazém do Queijo" />
          <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-2 lg:items-start lg:gap-xl lg:px-md lg:pt-lg">
            <div className="m-md aspect-square animate-pulse rounded-xl bg-surface-container lg:m-0" />
            <div className="space-y-3 px-md lg:px-0">
              <div className="h-8 w-3/4 animate-pulse rounded-lg bg-surface-container" />
              <div className="h-5 w-1/3 animate-pulse rounded-lg bg-surface-container" />
              <div className="h-24 w-full animate-pulse rounded-lg bg-surface-container" />
            </div>
          </div>
          <p className="sr-only" role="status">
            Carregando o produto…
          </p>
        </main>
      );
    }
    return (
      <main className="mx-auto max-w-[28rem] p-lg text-center">
        <p className="text-body-lg text-on-surface-variant">
          Produto não encontrado.
        </p>
        <Link href="/loja" className="mt-md inline-block text-primary underline">
          Voltar à loja
        </Link>
      </main>
    );
  }

  // Produto (ou categoria) que o lojista ocultou não é vendido nem por link
  // antigo: antes, ele sumia da vitrine mas o link direto ainda deixava pedir.
  const oculto =
    Boolean(cfgP.oculto) || (cfgLoja.categoriasOcultas ?? []).includes(produto.categoria);
  if (oculto) {
    return (
      <main className="min-h-full">
        <Header nome="Armazém do Queijo" />
        <div className="mx-auto max-w-[28rem] p-lg text-center">
          <p className="text-body-lg text-on-surface-variant">
            Este produto não está disponível no momento.
          </p>
          <Link
            href="/loja"
            className="mt-md inline-block rounded-full bg-primary px-lg py-3 text-label-md text-on-primary"
          >
            Ver outros produtos
          </Link>
        </div>
      </main>
    );
  }

  const variante = variantes.find((v) => v.id === varId);
  const imgSrc = variante?.fotoUrl || produto.img;
  // Carimbos sobre a foto: o que o produto tem de fixo ("Corte na hora") e o
  // estado (estoque, promoção, novidade). Esgotado aparece sozinho.
  const esgotadoNaFoto = estaEsgotado(produto.id, produto);
  const carimbos: EstadoFoto[] = [
    ...(produto.tipo === "peso" ? [{ tipo: "info" as const, label: "Corte na hora" }] : []),
    ...estadosNaFoto(badgesDe(produto.id, produto), MAX_ESTADOS_PAGINA),
  ];

  return (
    <main className="min-h-full pb-32 lg:pb-lg">
      <Header nome="Armazém do Queijo" />

      <div className="mx-auto max-w-5xl lg:grid lg:grid-cols-2 lg:items-start lg:gap-xl lg:px-md lg:pt-lg">
        {/* Imagem / vídeo */}
        <div className="relative m-md overflow-hidden rounded-xl lg:m-0 lg:sticky lg:top-24">
          {mostrarVideo && video ? (
            video.tipo === "arquivo" ? (
              <video
                src={video.src}
                controls
                autoPlay
                playsInline
                className="aspect-square w-full bg-black object-cover"
              />
            ) : (
              // Instagram / YouTube: só carrega depois do toque em "Ver vídeo".
              <iframe
                src={video.embed}
                title={`Vídeo: ${produto.nome}`}
                loading="lazy"
                allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                allowFullScreen
                referrerPolicy="strict-origin-when-cross-origin"
                className={`w-full border-0 bg-surface-container ${
                  video.tipo === "instagram" ? "h-[34rem] sm:h-[38rem]" : "aspect-video"
                }`}
              />
            )
          ) : (
            <ProdutoImagem
              src={imgSrc}
              alt={produto.nome}
              icone={produto.icone}
              className={`aspect-square w-full ${esgotadoNaFoto ? "opacity-50 grayscale" : ""}`}
              iconSize={96}
            />
          )}
          {video && (
            <button
              onClick={() => setMostrarVideo((v) => !v)}
              className={`absolute right-3 flex items-center gap-1 rounded-full px-3 py-1.5 text-label-md backdrop-blur active:scale-95 ${
                mostrarVideo
                  ? "top-3 bg-black/70 text-white"
                  : "bottom-3 bg-white/95 font-semibold text-primary shadow-md"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {mostrarVideo ? "image" : "play_circle"}
              </span>
              {mostrarVideo ? "Ver foto" : "Ver vídeo"}
            </button>
          )}
          {/* Carimbos sobre a foto: "Esgotado" grande no meio; os outros
              (corte na hora, estoque, promoção) no canto de cima. */}
          {!mostrarVideo && <CarimbosFoto tamanho="grande" estados={carimbos} />}
        </div>

        <div className="px-md lg:px-0">
          {cfgLoja.natalAtivo === true && produto.natal && <SeloNatal grande texto={produto.seloNatal} className="mb-2" />}
          <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">
            {produto.categoria}
            {produto.produtor ? ` · ${produto.produtor}` : ""}
          </p>
          <h1 className="mt-xs font-produto text-[28px] font-semibold leading-[1.15] tracking-[-0.01em] text-on-surface sm:text-[32px]">
            {produto.nome}
          </h1>
          <SelosComNome etiquetas={etiquetasDe(produto)} className="mt-2.5" />

          {variantes.length > 0 && (
            <div className="mt-md">
              <h3 className="mb-sm text-label-sm uppercase tracking-wide text-on-surface-variant">
                Escolha a opção
              </h3>
              <div className="flex flex-wrap gap-sm">
                {variantes.map((v) => (
                  <button
                    key={v.id}
                    onClick={() => setVarId(v.id)}
                    className={`rounded-full border px-4 py-1.5 text-label-md transition-all active:scale-95 ${
                      varId === v.id
                        ? "border-primary bg-primary text-on-primary"
                        : "border-outline-variant bg-surface-container-lowest text-on-surface"
                    }`}
                  >
                    {v.nome}
                    {produto.tipo === "unidade" && v.preco != null
                      ? ` · ${brl(v.preco)}`
                      : ""}
                  </button>
                ))}
              </div>
            </div>
          )}

          {produto.tipo === "peso" ? (
            <SeletorPeso
              produto={produto}
              variante={variante}
              adicionais={adicionaisDisponiveis}
            />
          ) : (
            <SeletorUnidade
              produto={produto}
              variante={variante}
              adicionais={adicionaisDisponiveis}
            />
          )}

          <Acompanhamentos produtoId={produto.id} />

          {cfgP.harmonizacao && (
            <div className="mt-lg flex items-start gap-sm rounded-xl border border-secondary/30 bg-cream-surface px-md py-3">
              <span className="material-symbols-outlined text-secondary">
                wine_bar
              </span>
              <div>
                <p className="text-label-sm font-semibold uppercase tracking-wide text-secondary">
                  Harmoniza com
                </p>
                <p className="text-body-md text-on-surface">{cfgP.harmonizacao}</p>
              </div>
            </div>
          )}

          {cfgP.ficha && (cfgP.ficha.fabricacao || cfgP.ficha.ingredientes) && (
            <section className="mt-lg space-y-md">
              {cfgP.ficha.fabricacao && (
                <div className="flex items-start gap-sm rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-md py-3">
                  <span className="material-symbols-outlined text-secondary">
                    factory
                  </span>
                  <div>
                    <p className="text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
                      Como é feito
                    </p>
                    <p className="mt-0.5 text-body-md leading-relaxed text-on-surface">
                      {cfgP.ficha.fabricacao}
                    </p>
                  </div>
                </div>
              )}
              {cfgP.ficha.ingredientes && (
                <div className="flex items-start gap-sm rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-md py-3">
                  <span className="material-symbols-outlined text-secondary">
                    receipt_long
                  </span>
                  <div>
                    <p className="text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
                      Ingredientes e conservação
                    </p>
                    <p className="mt-0.5 text-body-md leading-relaxed text-on-surface">
                      {cfgP.ficha.ingredientes}
                    </p>
                  </div>
                </div>
              )}
            </section>
          )}

          <Detalhes produto={produto} descricao={variante?.descricao} />
        </div>
      </div>
    </main>
  );
}

function Detalhes({
  produto,
  descricao,
}: {
  produto: Produto;
  descricao?: string;
}) {
  const texto = descricao || produto.descricao;
  const [compartilhado, setCompartilhado] = useState(false);
  const infos = [
    produto.produtor && { icone: "agriculture", rotulo: "Quem faz", valor: produto.produtor },
    produto.origem && { icone: "location_on", rotulo: "De onde vem", valor: produto.origem },
    produto.intensidade && { icone: "eco", rotulo: "Intensidade", valor: produto.intensidade },
  ].filter(Boolean) as { icone: string; rotulo: string; valor: string }[];

  async function compartilhar() {
    const url = typeof window !== "undefined" ? window.location.href : "";
    const msg = `Olha esse produto no Armazém do Queijo: ${produto.nome}`;
    if (typeof navigator !== "undefined" && navigator.share) {
      try {
        await navigator.share({ title: produto.nome, text: msg, url });
        return;
      } catch {
        // cancelou ou falhou → tenta copiar
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCompartilhado(true);
      setTimeout(() => setCompartilhado(false), 2000);
    } catch {}
  }

  return (
    <section className="mt-lg">
      {produto.nota && (
        <div className="mb-md rounded-lg border-l-4 border-warning-amber bg-cream-surface px-md py-3">
          <p className="text-body-md italic text-on-surface-variant">
            {produto.nota}
          </p>
        </div>
      )}

      {texto && (
        <>
          <h2 className="font-headline-md text-headline-md text-primary">
            Sobre este produto
          </h2>
          <p className="mt-sm whitespace-pre-line text-body-md leading-relaxed text-on-surface-variant">
            {texto}
          </p>
        </>
      )}

      {infos.length > 0 && (
        <div className="mt-md grid grid-cols-2 gap-sm">
          {infos.map((i) => (
            <InfoCard key={i.rotulo} icone={i.icone} rotulo={i.rotulo} valor={i.valor} />
          ))}
        </div>
      )}

      {produto.premio && (
        <p className="mt-sm flex items-start gap-sm rounded-xl border border-[#dcae4a]/60 bg-[#fdf6e3] px-md py-3 text-body-md text-on-surface">
          <span className="material-symbols-outlined shrink-0 text-[22px] text-[#b8860b]">workspace_premium</span>
          <span>
            <span className="block text-caption uppercase tracking-wide text-on-surface-variant">Premiado</span>
            {produto.premio}
          </span>
        </p>
      )}

      <button
        onClick={compartilhar}
        className="mt-md flex w-full items-center justify-center gap-sm rounded-lg border border-outline-variant bg-surface-container-lowest py-3 text-label-md text-primary active:scale-[0.99]"
      >
        <span className="material-symbols-outlined text-[20px]">
          {compartilhado ? "check" : "share"}
        </span>
        {compartilhado ? "Link copiado!" : "Compartilhar com amigos"}
      </button>
    </section>
  );
}

function InfoCard({
  icone,
  rotulo,
  valor,
}: {
  icone: string;
  rotulo: string;
  valor: string;
}) {
  return (
    <div className="flex items-center gap-sm rounded-xl border border-outline-variant/20 bg-surface-container-lowest px-md py-3">
      <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full bg-secondary-container/40 text-secondary">
        <span className="material-symbols-outlined text-[20px]">{icone}</span>
      </span>
      <div className="min-w-0 leading-tight">
        <span className="block text-caption uppercase tracking-wide text-on-surface-variant">
          {rotulo}
        </span>
        <span className="line-clamp-2 block text-label-md text-on-surface">
          {valor}
        </span>
      </div>
    </div>
  );
}

function Header({ nome }: { nome: string }) {
  const { qtdItens } = useCart();
  return (
    <header className="sticky top-0 z-50 border-b border-outline-variant/30 bg-surface/90 backdrop-blur-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between px-md py-sm">
      <Link
        href="/loja"
        className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
      >
        <span className="material-symbols-outlined">arrow_back</span>
      </Link>
      <span className="font-display text-headline-md text-primary">
        {nome}
      </span>
      <Link
        href="/carrinho"
        className="relative flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
      >
        <span className="material-symbols-outlined">shopping_basket</span>
        {qtdItens > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-on-primary">
            {qtdItens}
          </span>
        )}
      </Link>
      </div>
    </header>
  );
}

// ---------- Produto por PESO ----------
function useAdicionais(adicionais: Adicional[]) {
  const [sel, setSel] = useState<Record<string, boolean>>({});
  const escolhidos = adicionais.filter((a) => sel[a.id]);
  const extra = escolhidos.reduce((s, a) => s + a.preco, 0);
  const toggle = (id: string) => setSel((s) => ({ ...s, [id]: !s[id] }));
  const assinatura = escolhidos.map((a) => a.id).join("+");
  return { sel, toggle, escolhidos, extra, assinatura };
}

function ListaAdicionais({
  adicionais,
  sel,
  toggle,
}: {
  adicionais: Adicional[];
  sel: Record<string, boolean>;
  toggle: (id: string) => void;
}) {
  if (!adicionais.length) return null;
  return (
    <div className="mt-lg">
      <h2 className="mb-sm font-headline-md text-headline-md text-primary">
        Adicionais
      </h2>
      <div className="space-y-sm">
        {adicionais.map((a) => (
          <label
            key={a.id}
            className={`flex cursor-pointer items-center justify-between rounded-lg border px-md py-3 transition-colors ${
              sel[a.id]
                ? "border-primary bg-primary-container/10"
                : "border-outline-variant bg-surface-container-lowest"
            }`}
          >
            <span className="flex items-center gap-sm text-body-md text-on-surface">
              <input
                type="checkbox"
                checked={!!sel[a.id]}
                onChange={() => toggle(a.id)}
                className="h-5 w-5 accent-primary"
              />
              {a.nome}
            </span>
            <span className="text-body-md font-semibold text-primary">
              + {brl(a.preco)}
            </span>
          </label>
        ))}
      </div>
    </div>
  );
}

function SeletorPeso({
  produto,
  variante,
  adicionais,
}: {
  produto: Extract<Produto, { tipo: "peso" }>;
  variante?: Variante;
  adicionais: Adicional[];
}) {
  const { add } = useCart();
  const router = useRouter();
  const cfg = useConfig();
  const esgotado = estaEsgotado(produto.id, produto);
  const [peso, setPeso] = useState(produto.pesos[1] ?? produto.pesos[0]);
  const { sel, toggle, escolhidos, extra, assinatura } = useAdicionais(adicionais);

  const precoBaseKg = produto.faixas[0].kg;
  const kg = precoPorKg(produto, peso);
  const total = (kg * peso) / 1000 + extra;
  const economia = ((precoBaseKg - kg) * peso) / 1000;

  const proxima = produto.faixas.find((f) => f.min > peso);
  const dica =
    proxima &&
    (() => {
      const economiaProx = ((precoBaseKg - proxima.kg) * proxima.min) / 1000;
      return { peso: proxima.min, economia: economiaProx };
    })();

  function adicionar() {
    if (esgotado) return;
    add({
      key: `${produto.id}-${peso}${variante ? `-${variante.id}` : ""}${assinatura ? `-${assinatura}` : ""}`,
      produtoId: produto.id,
      nome: variante ? `${produto.nome} — ${variante.nome}` : produto.nome,
      icone: produto.icone,
      img: variante?.fotoUrl || produto.img,
      pesoG: peso,
      qtd: 1,
      precoLinha: total,
      origem: "produto",
      adicionais: escolhidos.map((a) => ({ nome: a.nome, preco: a.preco })),
    });
    router.push("/loja");
  }

  return (
    <>
      <p className="mt-sm text-body-md text-on-surface-variant">
        {brl(kg)}/kg
        {kg < precoBaseKg && (
          <span className="ml-2 text-label-sm text-tertiary">
            (desconto de volume aplicado)
          </span>
        )}
      </p>
      {cfg.descontoPix > 0 && (
        <p className="mt-1 flex items-center gap-1 text-label-md text-tertiary">
          <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
          {brl(total * (1 - cfg.descontoPix))} com{" "}
          {Math.round(cfg.descontoPix * 100)}% no Pix
        </p>
      )}

      <div className="mt-lg">
        <div className="mb-sm flex items-center justify-between">
          <h2 className="font-headline-md text-headline-md text-primary">
            Escolha o peso
          </h2>
          <span className="text-label-sm text-on-surface-variant">
            aproximado (±)
          </span>
        </div>
        <div className="grid grid-cols-3 gap-sm">
          {produto.pesos.map((g) => {
            const ativo = g === peso;
            const desc = precoPorKg(produto, g) < precoBaseKg;
            return (
              <button
                key={g}
                onClick={() => setPeso(g)}
                className={`relative flex flex-col items-center rounded-lg border py-3 transition-all active:scale-95 ${
                  ativo
                    ? "border-primary bg-primary text-on-primary shadow-md"
                    : "border-outline-variant bg-surface-container-lowest text-on-surface hover:border-primary/40"
                }`}
              >
                <span className="text-body-lg font-semibold">{gramas(g)}</span>
                <span
                  className={`text-label-sm ${
                    ativo ? "text-primary-fixed" : "text-on-surface-variant"
                  }`}
                >
                  {brl((precoPorKg(produto, g) * g) / 1000)}
                </span>
                {desc && (
                  <span className="absolute -right-1 -top-2 rounded-full bg-tertiary px-1.5 py-0.5 text-[10px] font-semibold text-on-tertiary">
                    %
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {economia > 0 && (
        <div className="mt-md flex items-center gap-sm rounded-lg bg-tertiary-container/40 px-md py-3">
          <span className="material-symbols-outlined text-tertiary">savings</span>
          <span className="text-body-md text-on-surface">
            Você está economizando{" "}
            <strong className="text-tertiary">{brl(economia)}</strong> nesse peso.
          </span>
        </div>
      )}

      {dica && dica.economia > economia && (
        <button
          onClick={() => setPeso(dica.peso)}
          className="mt-sm flex w-full items-center justify-between rounded-lg border border-dashed border-secondary/50 bg-cream-surface px-md py-3 text-left active:scale-[0.99]"
        >
          <span className="text-body-md text-on-surface">
            Leve <strong>{gramas(dica.peso)}</strong> e economize{" "}
            <strong className="text-secondary">{brl(dica.economia)}</strong>
          </span>
          <span className="material-symbols-outlined text-secondary">
            chevron_right
          </span>
        </button>
      )}

      <ListaAdicionais adicionais={adicionais} sel={sel} toggle={toggle} />

      <BarraAdicionar
        rotulo={gramas(peso)}
        total={total}
        onClick={adicionar}
        esgotado={esgotado}
      />
    </>
  );
}

// ---------- Produto por UNIDADE ----------
function SeletorUnidade({
  produto,
  variante,
  adicionais,
}: {
  produto: Extract<Produto, { tipo: "unidade" }>;
  variante?: Variante;
  adicionais: Adicional[];
}) {
  const { add } = useCart();
  const router = useRouter();
  const cfg = useConfig();
  const esgotado = estaEsgotado(produto.id, produto);
  const [qtd, setQtd] = useState(1);
  const { sel, toggle, escolhidos, extra, assinatura } = useAdicionais(adicionais);
  const precoUnit = variante?.preco ?? produto.preco;
  const total = precoUnit * qtd + extra * qtd;

  function adicionar() {
    if (esgotado) return;
    add({
      key: `${variante ? `${produto.id}-${variante.id}` : produto.id}${assinatura ? `-${assinatura}` : ""}`,
      produtoId: produto.id,
      nome: variante ? `${produto.nome} — ${variante.nome}` : produto.nome,
      icone: produto.icone,
      img: variante?.fotoUrl || produto.img,
      qtd,
      precoLinha: total,
      origem: "produto",
      adicionais: escolhidos.map((a) => ({ nome: a.nome, preco: a.preco })),
    });
    router.push("/loja");
  }

  return (
    <>
      <p className="mt-sm font-headline-md text-headline-md text-primary">
        {produto.precoAntigo && !variante?.preco && (
          <span className="mr-2 text-body-md font-normal text-on-surface-variant line-through">
            {brl(produto.precoAntigo)}
          </span>
        )}
        {brl(precoUnit)}
        <span className="ml-1 text-body-md text-on-surface-variant">/un</span>
      </p>
      {cfg.descontoPix > 0 && (
        <p className="mt-1 flex items-center gap-1 text-label-md text-tertiary">
          <span className="material-symbols-outlined text-[16px]">qr_code_2</span>
          {brl(total * (1 - cfg.descontoPix))} com{" "}
          {Math.round(cfg.descontoPix * 100)}% no Pix
        </p>
      )}

      <div className="mt-lg flex items-center gap-md">
        <h2 className="font-headline-md text-headline-md text-primary">
          Quantidade
        </h2>
        <div className="flex items-center gap-md rounded-full border border-outline-variant px-2 py-1">
          <button
            onClick={() => setQtd((q) => Math.max(1, q - 1))}
            className="flex h-8 w-8 items-center justify-center rounded-full text-primary active:scale-90"
          >
            <span className="material-symbols-outlined">remove</span>
          </button>
          <span className="w-6 text-center text-body-lg font-semibold">
            {qtd}
          </span>
          <button
            onClick={() => setQtd((q) => q + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-full text-primary active:scale-90"
          >
            <span className="material-symbols-outlined">add</span>
          </button>
        </div>
      </div>

      <ListaAdicionais adicionais={adicionais} sel={sel} toggle={toggle} />

      <BarraAdicionar
        rotulo={`${qtd} un`}
        total={total}
        onClick={adicionar}
        esgotado={esgotado}
      />
    </>
  );
}

function BarraAdicionar({
  rotulo,
  total,
  onClick,
  esgotado,
}: {
  rotulo: string;
  total: number;
  onClick: () => void;
  esgotado?: boolean;
}) {
  return (
    <div className="glass-nav fixed bottom-0 left-1/2 z-50 w-full max-w-[28rem] -translate-x-1/2 border-t border-outline-variant/20 bg-surface/95 px-md py-sm backdrop-blur-md lg:static lg:left-auto lg:z-auto lg:mt-lg lg:max-w-none lg:translate-x-0 lg:border-0 lg:bg-transparent lg:px-0 lg:py-0 lg:backdrop-blur-none">
      <button
        onClick={onClick}
        disabled={esgotado}
        className="flex w-full items-center justify-between rounded-lg bg-primary px-lg py-4 text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-50"
      >
        {esgotado ? (
          <span className="flex w-full items-center justify-center gap-2 text-body-lg font-semibold">
            <span className="material-symbols-outlined">block</span>
            Esgotado
          </span>
        ) : (
          <>
            <span className="flex items-center gap-2 text-body-lg font-semibold">
              <span className="material-symbols-outlined">add_shopping_cart</span>
              Adicionar · {rotulo}
            </span>
            <span className="font-headline-md text-headline-md">{brl(total)}</span>
          </>
        )}
      </button>
    </div>
  );
}
