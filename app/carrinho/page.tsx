"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useCart } from "@/lib/cart";
import { brl, gramas, getProduto, type Produto } from "@/lib/catalogo";
import { useCatalogo, useCfgMapa } from "@/lib/catalogo-store";
import { estaEsgotado } from "@/lib/badges";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { useAcompanhamentos, ItemAcompanhamento } from "@/components/Acompanhamentos";
import { calcularResumo, entregaDe, getZona, LOJAS_RETIRADA, ZONAS } from "@/lib/regras";
import { conferirCupom } from "@/lib/cupom-cliente";
import { useConfig, lojaAbertaAgora } from "@/lib/config-store";
import { useCarrinhoConferido } from "@/lib/carrinho-conferir";
import { useModoReceber } from "@/lib/modo-receber";

export default function Carrinho() {
  const router = useRouter();
  const { itens, alterarQtd, remover, limpar, total, dados, setDados } =
    useCart();
  // Entrega ou retirada — só o que a loja oferece hoje (Configurações).
  const modo = useModoReceber();

  const [cupomInput, setCupomInput] = useState(dados.cupom ?? "");
  const [cupomErro, setCupomErro] = useState(false);

  const cfg = useConfig();
  const CATALOGO = useCatalogo();
  const cfgMapa = useCfgMapa();
  // Carrinho guardado de outro dia: confere com o catálogo de agora.
  const conferido = useCarrinhoConferido();
  const temIndisponivel = conferido.fora.length > 0;
  const faltaMinimo =
    modo === "entrega" && cfg.pedidoMinimo > 0 && total < cfg.pedidoMinimo;

  // Entrega: quem já pediu tem o endereço guardado neste aparelho — a taxa dele
  // já aparece aqui. Para os outros, as taxas de cada região.
  const temEndereco = modo === "entrega" && Boolean(dados.rua && dados.numero && dados.bairro);
  const entregaAtual = temEndereco ? entregaDe(dados, cfg) : null;
  const zonaEndereco = temEndereco ? getZona(dados.zonaId) ?? ZONAS[0] : null;
  const taxasPorRegiao = ZONAS.map((z) => `${z.nome} ${brl(z.taxa ?? cfg.frete)}`).join(" · ");
  const menorTaxa = Math.min(...ZONAS.map((z) => z.taxa ?? cfg.frete), ...(cfg.bairros ?? []).map((b) => b.taxa));

  const status = lojaAbertaAgora(cfg);
  const podeAgendar = !status.aberta && cfg.agendamentoAtivo;
  const soVisualiza = !status.aberta && !cfg.agendamentoAtivo;

  const noCarrinho = (id: string) => itens.some((i) => i.produtoId === id);

  // "Combina com": os acompanhamentos que o lojista escolheu para os itens do
  // carrinho (até 3; sem os que já estão no carrinho, ocultos ou esgotados).
  const vinculados = useAcompanhamentos(
    itens.map((i) => i.produtoId),
    itens.map((i) => i.produtoId)
  );

  // Sem acompanhamento cadastrado: sugestão genérica (unidades disponíveis que
  // não estão no carrinho).
  const genericos = CATALOGO.filter(
    (p) =>
      p.tipo === "unidade" &&
      !noCarrinho(p.id) &&
      !cfgMapa[p.id]?.oculto &&
      !(cfgMapa[p.id]?.variantes?.length) &&
      !estaEsgotado(p.id)
  ).slice(0, 2);

  // Do "Combina com": leva a marca até o pedido. Genérico: é só "leve também".
  const sugestoes: { produto: Produto; de?: string; origem: string }[] =
    vinculados.length > 0
      ? vinculados.map((v) => ({ ...v, origem: "combina-carrinho" }))
      : genericos.map((produto) => ({ produto, origem: "leve-tambem" }));
  const tituloUpsell =
    vinculados.length > 0 ? "Combina com seu pedido" : "Leve também";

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
        {temIndisponivel && (
          <p className="mb-sm flex items-center justify-center gap-1 text-center text-label-sm text-danger-red">
            <span className="material-symbols-outlined text-[16px]">error</span>
            Tire do carrinho o que não está mais disponível para continuar.
          </p>
        )}
        {modo === "entrega" && (
          <p data-total-carrinho className="num mb-sm flex items-center justify-between gap-sm text-label-md text-on-surface-variant">
            {entregaAtual ? (
              <span>Produtos {brl(total)} + entrega {entregaAtual.taxa > 0 ? brl(entregaAtual.taxa) : "grátis"}</span>
            ) : (
              <span>+ taxa de entrega (a partir de {brl(menorTaxa)}), conforme o endereço</span>
            )}
          </p>
        )}
        <button
          onClick={() => router.push("/checkout/identificacao")}
          disabled={faltaMinimo || soVisualiza || temIndisponivel}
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
          <span data-valor-continuar className="font-headline-md text-headline-md">
            {brl(total + (entregaAtual?.taxa ?? 0))}
          </span>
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
          {temIndisponivel && (
            <div data-carrinho-fora role="alert" className="mx-md mt-sm rounded-xl border border-danger-red/40 bg-danger-red/5 p-md lg:mx-0">
              <p className="flex items-start gap-2 text-body-md font-semibold text-on-surface">
                <span className="material-symbols-outlined text-[20px] text-danger-red">error</span>
                {conferido.fora.length === 1
                  ? "1 item do seu carrinho não está mais disponível"
                  : `${conferido.fora.length} itens do seu carrinho não estão mais disponíveis`}
              </p>
              <ul className="mt-1 pl-7 text-body-md text-on-surface-variant">
                {conferido.fora.map((f) => (
                  <li key={f.key}>
                    {f.nome} — {f.motivo === "esgotado" ? "esgotou" : "saiu do cardápio"}
                  </li>
                ))}
              </ul>
              <button
                type="button"
                onClick={conferido.tirarIndisponiveis}
                className="ml-7 mt-sm rounded-lg bg-primary px-md py-2 text-label-md font-semibold text-on-primary active:scale-[0.98]"
              >
                Tirar do carrinho
              </button>
            </div>
          )}
          {conferido.precosMudaram.length > 0 && (
            <div data-carrinho-preco role="status" className="mx-md mt-sm rounded-xl border border-warning-amber/50 bg-warning-amber/10 p-md lg:mx-0">
              <p className="flex items-start gap-2 text-body-md font-semibold text-on-surface">
                <span className="material-symbols-outlined text-[20px] text-secondary">sell</span>
                {conferido.precosMudaram.length === 1 ? "O preço de 1 item mudou" : "O preço de alguns itens mudou"}
              </p>
              <ul className="mt-1 pl-7 text-body-md text-on-surface-variant">
                {conferido.precosMudaram.map((m) => (
                  <li key={m.key}>
                    {m.nome}: de {brl(m.antes)} para <strong className="text-on-surface">{brl(m.agora)}</strong>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="divide-y divide-outline-variant/20 px-md">
            {itens.map((it) => (
              <li key={it.key} data-item-fora={conferido.fora.some((f) => f.key === it.key) || undefined} className={`flex items-center gap-md py-md ${conferido.fora.some((f) => f.key === it.key) ? "opacity-50" : ""}`}>
                <ProdutoImagem
                  src={it.img || getProduto(it.produtoId)?.img || ""}
                  alt={it.nome}
                  icone={it.icone}
                  className="h-16 w-16 flex-shrink-0 rounded-lg"
                  iconSize={32}
                />
                <div className="flex-grow">
                  <h4 className="line-clamp-1 font-produto text-[15px] font-semibold text-on-surface">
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

          {/* Sugestões — acompanhamentos escolhidos pelo lojista (ou genérico) */}
          {sugestoes.length > 0 && (
            <section className="mt-lg px-md">
              <h3 className="mb-sm font-headline-md text-headline-md text-on-surface">
                {tituloUpsell}
              </h3>
              <ul className="space-y-sm">
                {sugestoes.map((s) => (
                  <ItemAcompanhamento
                    key={s.produto.id}
                    produto={s.produto}
                    noCarrinho={false}
                    origem={s.origem}
                    de={s.de}
                  />
                ))}
              </ul>
            </section>
          )}

          {/* Como quer receber */}
          <section className="mt-lg px-md">
            <h3 className="mb-sm font-headline-md text-headline-md text-on-surface">
              {cfg.entregaAtiva && cfg.retiradaAtiva
                ? "Como quer receber?"
                : modo === "retirada"
                  ? "Retirada na loja"
                  : "Entrega"}
            </h3>
            {/* Só há o que escolher quando a loja oferece as duas formas. */}
            <div
              data-modos-receber
              className={cfg.entregaAtiva && cfg.retiradaAtiva ? "flex rounded-lg border border-outline-variant p-1" : "hidden"}
            >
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

            {modo === "entrega" && entregaAtual ? (
              <div data-entrega-carrinho="endereco" className="mt-sm rounded-lg bg-surface-container-low px-md py-2.5">
                <p className="flex items-start gap-sm text-body-md text-on-surface">
                  <span className="material-symbols-outlined text-secondary">location_on</span>
                  <span className="min-w-0">
                    <span className="block truncate">
                      {dados.rua}, {dados.numero} — {dados.bairro}
                    </span>
                    <span className="block text-label-md text-on-surface-variant">
                      Taxa de entrega:{" "}
                      <strong className="num text-on-surface">
                        {entregaAtual.taxa > 0 ? brl(entregaAtual.taxa) : "grátis"}
                      </strong>
                      {zonaEndereco ? ` (${zonaEndereco.nome})` : ""}. Dá para trocar o endereço no próximo passo.
                    </span>
                  </span>
                </p>
                {zonaEndereco?.aviso && (
                  <p className="mt-1 flex items-start gap-1 text-label-sm text-on-surface-variant">
                    <span className="material-symbols-outlined text-[16px]">event</span>
                    {zonaEndereco.aviso}
                  </p>
                )}
              </div>
            ) : modo === "entrega" ? (
              <p data-entrega-carrinho="taxas" className="mt-sm flex items-start gap-sm rounded-lg bg-surface-container-low px-md py-2.5 text-body-md text-on-surface-variant">
                <span className="material-symbols-outlined text-secondary">local_shipping</span>
                <span>
                  Taxa de entrega: <span className="num text-on-surface">{taxasPorRegiao}</span>
                  {(cfg.bairros ?? []).length > 0 ? " (alguns bairros têm taxa própria)" : ""}. Você informa o endereço no
                  próximo passo.
                </span>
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
