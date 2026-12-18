"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { useCart } from "@/lib/cart";
import { brl, gramas, getProduto } from "@/lib/catalogo";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { ItemAcompanhamento } from "@/components/Acompanhamentos";
import { VideosRelacionados } from "@/components/VideosRelacionados";
import {
  useSugestoesCarrinho,
  registrarVistas,
  registrarAdicao,
  registrarClique,
  registrarVerMais,
} from "@/lib/sugestoes";
import { calcularResumo, LOJAS_RETIRADA } from "@/lib/regras";
import { conferirCupom } from "@/lib/cupom-cliente";
import { useConfig, lojaAbertaAgora } from "@/lib/config-store";

export default function Carrinho() {
  const router = useRouter();
  const { itens, alterarQtd, remover, limpar, total, dados, setDados } =
    useCart();
  const pagamento = dados.pagamento ?? "pix";
  const modo = dados.modo ?? "entrega";

  const [cupomInput, setCupomInput] = useState(dados.cupom ?? "");
  const [cupomErro, setCupomErro] = useState(false);

  const cfg = useConfig();
  const faltaMinimo =
    modo === "entrega" && cfg.pedidoMinimo > 0 && total < cfg.pedidoMinimo;

  const status = lojaAbertaAgora(cfg);
  const podeAgendar = !status.aberta && cfg.agendamentoAtivo;
  const soVisualiza = !status.aberta && !cfg.agendamentoAtivo;

  // Garante que o modo escolhido está entre os ativos na config.
  useEffect(() => {
    if (modo === "entrega" && !cfg.entregaAtiva && cfg.retiradaAtiva) {
      setDados({ modo: "retirada" });
    } else if (modo === "retirada" && !cfg.retiradaAtiva && cfg.entregaAtiva) {
      setDados({ modo: "entrega" });
    }
  }, [modo, cfg.entregaAtiva, cfg.retiradaAtiva, setDados]);

  // "Leve também": o que combina com o carrinho, a mesma seção ("pra completar
  // a tábua"), o que o cliente sempre leva e novidades — na proporção que mais
  // funciona com ESTE cliente (lib/sugestoes). A lista cresce com o carrinho.
  const [maisSugestoes, setMaisSugestoes] = useState(0);
  const { lista: sugestoes, temMais } = useSugestoesCarrinho(maisSugestoes);
  const idsSugeridos = sugestoes.map((s) => `${s.estrategia}:${s.produto.id}`).join(",");
  useEffect(() => {
    registrarVistas(sugestoes);
    // registra só quando a lista mostrada muda
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [idsSugeridos]);

  async function aplicarCupom() {
    const c = await conferirCupom(cupomInput, cfg.cupons);
    if (c) {
      setDados({ cupom: c.codigo, cupomAuto: c });
      setCupomErro(false);
    } else {
      setCupomErro(true);
    }
  }

  function BlocoContinuar() {
    return (
      <>
        {soVisualiza && (
          <p className="mb-sm flex items-center justify-center gap-1 text-label-sm text-danger-red">
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            Loja fechada — {status.motivo} Só visualização agora.
          </p>
        )}
        {podeAgendar && (
          <p className="mb-sm flex items-center justify-center gap-1 text-label-sm text-secondary">
            <span className="material-symbols-outlined text-[16px]">event</span>
            Loja fechada agora — você pode pedir; combinamos a entrega quando abrirmos.
          </p>
        )}
        {faltaMinimo && !soVisualiza && (
          <p className="mb-sm flex items-center justify-center gap-1 text-label-sm text-danger-red">
            <span className="material-symbols-outlined text-[16px]">info</span>
            Pedido mínimo de {brl(cfg.pedidoMinimo)} — faltam{" "}
            {brl(cfg.pedidoMinimo - total)}.
          </p>
        )}
        <button
          onClick={() => router.push("/checkout/identificacao")}
          disabled={faltaMinimo || soVisualiza}
          className="flex w-full items-center justify-between rounded-lg bg-primary px-lg py-4 text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          <span className="flex items-center gap-2 text-body-lg font-semibold">
            {soVisualiza
              ? "Loja fechada"
              : "Continuar"}
            {!soVisualiza && (
              <span className="material-symbols-outlined">arrow_forward</span>
            )}
          </span>
          <span className="font-headline-md text-headline-md">{brl(total)}</span>
        </button>
      </>
    );
  }

  return (
    <main className="mx-auto min-h-full w-full max-w-[28rem] pb-40 lg:max-w-5xl lg:pb-10">
      <header className="sticky top-0 z-50 flex items-center justify-between border-b border-outline-variant/30 bg-surface/90 px-md py-sm backdrop-blur-md">
        <Link
          href="/loja"
          className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <span className="font-headline-md text-headline-md text-primary">
          Carrinho
        </span>
        <button
          onClick={limpar}
          className="text-label-sm text-on-surface-variant disabled:opacity-40"
          disabled={itens.length === 0}
        >
          Limpar
        </button>
      </header>

      {itens.length === 0 ? (
        <div className="flex flex-col items-center px-md py-xl text-center">
          <span className="material-symbols-outlined mb-md text-[64px] text-outline">
            shopping_basket
          </span>
          <p className="text-body-md text-on-surface-variant">
            Seu carrinho está vazio.
          </p>
          <Link
            href="/loja"
            className="mt-lg rounded-lg bg-primary px-lg py-3 text-on-primary"
          >
            Ver produtos
          </Link>
        </div>
      ) : (
        <div className="lg:grid lg:grid-cols-[1fr_22rem] lg:items-start lg:gap-xl lg:px-lg lg:pt-md">
          <div className="min-w-0">
          {/* Itens */}
          <h2 className="px-md pt-md font-headline-md text-headline-md text-on-surface lg:px-0">
            Seu Carrinho{" "}
            <span className="text-label-sm text-on-surface-variant">
              {itens.length} {itens.length === 1 ? "item" : "itens"}
            </span>
          </h2>
          <ul className="divide-y divide-outline-variant/20 px-md">
            {itens.map((it) => (
              <li key={it.key} className="flex items-center gap-md py-md">
                <ProdutoImagem
                  src={it.img || getProduto(it.produtoId)?.img || ""}
                  alt={it.nome}
                  icone={it.icone}
                  className="h-16 w-16 flex-shrink-0 rounded-lg"
                  iconSize={32}
                />
                <div className="flex-grow">
                  <h4 className="line-clamp-1 text-label-md text-on-surface">
                    {it.nome}
                  </h4>
                  <span className="text-caption text-on-surface-variant">
                    {it.pesoG
                      ? `Pedaço aprox. ${gramas(it.pesoG)}${it.qtd > 1 ? ` × ${it.qtd}` : ""}`
                      : `${it.qtd} un`}
                  </span>
                  {it.adicionais && it.adicionais.length > 0 && (
                    <ul className="mt-0.5">
                      {it.adicionais.map((a, i) => (
                        <li
                          key={i}
                          className="text-caption text-on-surface-variant"
                        >
                          + {a.nome}{" "}
                          <span className="text-tertiary">({brl(a.preco)})</span>
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="mt-1 font-headline-md text-headline-md text-primary">
                    {brl(it.precoLinha)}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1">
                  <button
                    onClick={() => remover(it.key)}
                    className="flex h-8 w-8 items-center justify-center rounded-full text-danger-red active:scale-90"
                    aria-label="Remover"
                  >
                    <span className="material-symbols-outlined text-[20px]">delete</span>
                  </button>
                  <div className="flex items-center gap-1 rounded-full border border-outline-variant px-1 py-0.5">
                    <button
                      onClick={() => alterarQtd(it.key, -1)}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-primary active:scale-90 disabled:opacity-30"
                      disabled={it.qtd <= 1}
                      aria-label="Menos um"
                    >
                      <span className="material-symbols-outlined text-[18px]">remove</span>
                    </button>
                    <span className="w-5 text-center text-body-md font-semibold">
                      {it.qtd}
                    </span>
                    <button
                      onClick={() => alterarQtd(it.key, 1)}
                      className="flex h-7 w-7 items-center justify-center rounded-full text-primary active:scale-90"
                      aria-label="Mais um"
                    >
                      <span className="material-symbols-outlined text-[18px]">add</span>
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {/* Leve também — sugestões que combinam com o carrinho e com o cliente */}
          {sugestoes.length > 0 && (
            <section className="mt-lg px-md" aria-label="Leve também">
              <h3 className="font-headline-md text-headline-md text-on-surface">
                Leve também
              </h3>
              <p className="mb-sm text-label-sm text-on-surface-variant">
                Escolhidos para combinar com o seu pedido.
              </p>
              <ul className="space-y-sm">
                {sugestoes.map((s) => (
                  <ItemAcompanhamento
                    key={s.produto.id}
                    produto={s.produto}
                    noCarrinho={false}
                    motivo={s.motivo}
                    sugestao={s.estrategia}
                    onAdicionar={() => registrarAdicao(s.estrategia)}
                    onAbrir={() => registrarClique(s.estrategia)}
                  />
                ))}
              </ul>
              {temMais && (
                <button
                  type="button"
                  onClick={() => {
                    registrarVerMais();
                    setMaisSugestoes((n) => n + 3);
                  }}
                  className="mt-sm flex w-full items-center justify-center gap-1 rounded-lg border border-outline-variant py-2.5 text-label-md text-primary active:scale-[0.99]"
                >
                  <span className="material-symbols-outlined text-[18px]">expand_more</span>
                  Ver mais sugestões
                </button>
              )}
            </section>
          )}

          {/* Vídeos de produtos parecidos e que combinam (só os que têm vídeo) */}
          <div className="px-md">
            <VideosRelacionados baseIds={itens.map((i) => i.produtoId)} titulo="Veja em vídeo" />
          </div>

          {/* Como quer receber */}
          <section className="mt-lg px-md">
            <h3 className="mb-sm font-headline-md text-headline-md text-on-surface">
              Como quer receber?
            </h3>
            <div className="flex rounded-lg border border-outline-variant p-1">
              {cfg.entregaAtiva && (
                <SegBtn
                  ativo={modo === "entrega"}
                  onClick={() => setDados({ modo: "entrega" })}
                  icone="local_shipping"
                  label="Entrega"
                />
              )}
              {cfg.retiradaAtiva && (
                <SegBtn
                  ativo={modo === "retirada"}
                  onClick={() => setDados({ modo: "retirada" })}
                  icone="storefront"
                  label="Retirar na loja"
                />
              )}
            </div>

            {modo === "entrega" ? (
              <p className="mt-sm flex items-center gap-sm rounded-lg bg-surface-container-low px-md py-2.5 text-body-md text-on-surface-variant">
                <span className="material-symbols-outlined text-secondary">
                  location_on
                </span>
                Você informa o endereço no próximo passo.
              </p>
            ) : (
              <p className="mt-sm flex items-center gap-sm rounded-lg bg-surface-container-low px-md py-2.5 text-body-md text-on-surface-variant">
                <span className="material-symbols-outlined text-tertiary">
                  storefront
                </span>
                Retirada no balcão — <strong className="text-tertiary">grátis</strong>.
              </p>
            )}
          </section>

          <p className="mt-lg px-md text-caption text-on-surface-variant lg:px-0">
            * Itens por peso são aproximados; o valor final pode ajustar ao corte,
            dentro da faixa escolhida. Pagamento e cupom no próximo passo.
          </p>
          </div>

          {/* Resumo fixo (desktop) */}
          <aside className="hidden lg:block">
            <div className="sticky top-20 rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
              <h3 className="mb-sm font-headline-md text-headline-md text-on-surface">
                Resumo
              </h3>
              <div className="mb-md flex items-center justify-between text-body-md">
                <span className="text-on-surface-variant">Subtotal</span>
                <span className="font-headline-md text-headline-md text-primary">
                  {brl(total)}
                </span>
              </div>
              <BlocoContinuar />
            </div>
          </aside>

          {/* Continuar (mobile) */}
          <div className="glass-nav fixed bottom-0 left-1/2 z-50 w-full max-w-[28rem] -translate-x-1/2 border-t border-outline-variant/20 bg-surface/95 px-md py-sm backdrop-blur-md lg:hidden">
            <BlocoContinuar />
          </div>
        </div>
      )}
    </main>
  );
}

function SegBtn({
  ativo,
  onClick,
  icone,
  label,
}: {
  ativo: boolean;
  onClick: () => void;
  icone: string;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-1 rounded-md py-2 text-label-md transition-colors ${
        ativo ? "bg-primary text-on-primary" : "text-on-surface"
      }`}
    >
      <span className="material-symbols-outlined text-[20px]">{icone}</span>
      {label}
    </button>
  );
}

function OpcaoPagamento({
  ativo,
  onClick,
  icone,
  titulo,
  sub,
  destaque,
}: {
  ativo: boolean;
  onClick: () => void;
  icone: string;
  titulo: string;
  sub: string;
  destaque?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-md rounded-lg border px-md py-3 text-left transition-all active:scale-[0.99] ${
        ativo
          ? "border-primary bg-primary-container/5"
          : "border-outline-variant bg-surface-container-lowest"
      }`}
    >
      <span
        className={`material-symbols-outlined ${
          destaque ? "text-tertiary" : "text-primary"
        }`}
      >
        {icone}
      </span>
      <span className="flex-grow">
        <span className="block text-label-md text-on-surface">{titulo}</span>
        <span
          className={`block text-label-sm ${
            destaque ? "text-tertiary" : "text-on-surface-variant"
          }`}
        >
          {sub}
        </span>
      </span>
      <span
        className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${
          ativo ? "border-primary" : "border-outline-variant"
        }`}
      >
        {ativo && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
      </span>
    </button>
  );
}

function Linha({
  rotulo,
  valor,
  destaque,
  verde,
}: {
  rotulo: string;
  valor: string;
  destaque?: boolean;
  verde?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1">
      <span
        className={
          destaque
            ? "text-body-lg font-semibold text-on-surface"
            : verde
              ? "text-body-md font-medium text-tertiary"
              : "text-body-md text-on-surface-variant"
        }
      >
        {rotulo}
      </span>
      <span
        className={
          destaque
            ? "font-headline-md text-headline-md text-primary"
            : verde
              ? "text-body-md font-medium text-tertiary"
              : "text-body-md text-on-surface"
        }
      >
        {valor}
      </span>
    </div>
  );
}
