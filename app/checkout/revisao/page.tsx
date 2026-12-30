"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { brl, gramas, getProduto } from "@/lib/catalogo";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { calcularResumo, entregaDe, getZona, LOJAS_RETIRADA } from "@/lib/regras";
import { conferirCupom } from "@/lib/cupom-cliente";
import { CODIGOS_AUTO } from "@/lib/promocoes";
import { lerOrigem } from "@/lib/origem";
import { useConfig, lojaAbertaAgora, avisoLojaFechada } from "@/lib/config-store";
import {
  adicionarPedido,
  confirmacaoDoPedido,
  descartarPedidoLocal,
  guardarLinkWhatsApp,
} from "@/lib/pedidos-store";
import { mensagemPedido, linkWhatsApp, formatarEndereco } from "@/lib/pedido-msg";
import { CheckoutStepper } from "@/components/CheckoutStepper";
import { rastrear, reais } from "@/lib/pixel";
import { enviarJornadaAgora, registrar } from "@/lib/jornada";
import { useCarrinhoConferido } from "@/lib/carrinho-conferir";

const PAG_LABEL: Record<string, string> = {
  pix: "Pix",
  cartao: "Maquineta (cartão)",
  dinheiro: "Dinheiro",
};

export default function Revisao() {
  const router = useRouter();
  const { itens, total, dados, setDados, limpar } = useCart();
  const pagamento = dados.pagamento ?? "pix";
  const modo = dados.modo ?? "entrega";
  const cfg = useConfig();
  const [cupomInput, setCupomInput] = useState(dados.cupom ?? "");
  const [cupomErro, setCupomErro] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState(false);

  // Último código já conferido com a loja nesta tela (evita conferir em dobro).
  const conferido = useRef("");

  async function aplicarCupom() {
    const c = await conferirCupom(cupomInput, cfg.cupons);
    if (c) {
      conferido.current = c.codigo.toUpperCase();
      setDados({ cupom: c.codigo, cupomAuto: c });
      setCupomErro(false);
    } else {
      setCupomErro(true);
    }
  }

  // Cupom digitado antes (no carrinho ou em outra visita): confere de novo com
  // a loja ao abrir a revisão — se foi desativado ou alterado nesse meio tempo,
  // vale o que está valendo agora.
  useEffect(() => {
    const codigo = dados.cupom?.trim().toUpperCase();
    if (!codigo || CODIGOS_AUTO.includes(codigo) || conferido.current === codigo) return;
    conferido.current = codigo;
    let vivo = true;
    conferirCupom(codigo, cfg.cupons).then((c) => {
      if (!vivo) return;
      if (c) setDados({ cupom: c.codigo, cupomAuto: c });
      else setDados({ cupom: "", cupomAuto: undefined });
    });
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dados.cupom]);
  const status = lojaAbertaAgora(cfg);
  const agendado = !status.aberta; // fechada → pedido agendado
  const podeAgendar = agendado && cfg.agendamentoAtivo;
  // Última conferência antes de enviar: produto que esgotou ou saiu do cardápio
  // segura o pedido; preço que mudou é acertado (e avisado) antes do envio.
  const carrinhoOk = useCarrinhoConferido();
  const podeFinalizar = (status.aberta || podeAgendar) && carrinhoOk.fora.length === 0;
  const r = calcularResumo(total, dados, cfg);
  // Bairro fora da tabela de entrega: vale a taxa da região, a loja confere.
  const bairroFora = modo === "entrega" && !entregaDe(dados, cfg).cadastrado;
  const lojaRetirada = LOJAS_RETIRADA.find((l) => l.id === dados.lojaRetiradaId);

  async function finalizar() {
    if (!podeFinalizar || enviando) return;
    setEnviando(true);
    setErroEnvio(false);

    const origem = lerOrigem();
    const itensMsg = itens.map((it) => ({
      nome: it.nome,
      qtd: it.pesoG ? gramas(it.pesoG) : `${it.qtd} un`,
      preco: it.precoLinha,
      adicionais: it.adicionais,
      // Para a baixa de estoque ao aceitar o pedido (kg p/ peso, un p/ unidade).
      produtoId: it.produtoId,
      baixaQtd: it.pesoG ? (it.pesoG * it.qtd) / 1000 : it.qtd,
      // De onde o item entrou no carrinho (o que o "Combina com" vendeu).
      origem: it.origem,
      combinaDe: it.combinaDe,
    }));

    // Cria o pedido na "espinha temporária" (localStorage) — cai no painel de
    // recebimento do lojista. Com o Supabase, vira realtime.
    const pedido = adicionarPedido({
      cliente: dados.nome || "Cliente",
      telefone: dados.telefone,
      canal: "Delivery",
      modo,
      entrega:
        modo === "retirada"
          ? "Retirada na loja"
          : formatarEndereco(dados) || "Endereço não informado",
      pagamento: PAG_LABEL[pagamento] ?? pagamento,
      itens: itensMsg,
      total: r.total,
      agendado,
      // De qual anúncio o cliente veio (aparece no painel junto do pedido).
      observacao: origem ? `Anúncio: ${origem}` : undefined,
    });

    // Pixel: pedido feito (o id do pedido evita contar duas vezes).
    rastrear(
      "Purchase",
      {
        content_ids: itens.map((it) => it.produtoId),
        content_type: "product",
        contents: itens.map((it) => ({ id: it.produtoId, quantity: it.qtd })),
        num_items: itens.reduce((s, it) => s + it.qtd, 0),
        value: reais(r.total),
        currency: "BRL",
      },
      pedido.id
    );

    // Medição da loja: o pedido fecha a jornada desta visita.
    registrar({
      tipo: "pedido",
      valor: reais(r.total),
      qtd: itens.reduce((s, it) => s + it.qtd, 0),
      dados: { modo },
    });
    enviarJornadaAgora();

    // Envia o pedido para o WhatsApp da loja (é como o pedido chega hoje).
    const texto = mensagemPedido({
      numero: pedido.numero,
      dados,
      itens: itensMsg,
      resumo: r,
      taxaAConferir: bairroFora,
      pixChave: cfg.pixChave,
      lojaRetiradaNome: lojaRetirada?.nome,
      agendado,
      origem,
    });
    const link = linkWhatsApp(cfg.whatsapp, texto);
    if (link) {
      // Guarda o link: se a conversa não abrir ou a mensagem não for enviada,
      // o cliente manda de novo pela tela de acompanhamento.
      guardarLinkWhatsApp(pedido.id, link);
      window.open(link, "_blank");
    } else {
      // Sem WhatsApp configurado, o pedido só chega se o servidor gravar. Se
      // não gravou, avisa o cliente — nunca fingir que o pedido foi feito.
      const gravou = await confirmacaoDoPedido(pedido.id);
      if (!gravou) {
        descartarPedidoLocal(pedido.id);
        registrar({ tipo: "erro", origem: "pedido", texto: "O pedido não chegou à loja (sem gravação)" });
        setErroEnvio(true);
        setEnviando(false);
        return;
      }
    }

    // Pequena pausa para o cliente ver o "Enviando..." antes do acompanhamento.
    setTimeout(() => {
      router.push(`/pedido/${pedido.id}`);
      setTimeout(limpar, 600);
    }, 700);
  }

  if (itens.length === 0) {
    return (
      <main className="mx-auto max-w-[28rem] p-lg text-center">
        <p className="text-body-md text-on-surface-variant">
          Nada para revisar.
        </p>
        <Link href="/loja" className="mt-md inline-block text-primary underline">
          Voltar à loja
        </Link>
      </main>
    );
  }

  return (
    <main className="mx-auto min-h-full max-w-[28rem] pb-32">
      <header className="sticky top-0 z-50 flex items-center gap-md border-b border-outline-variant/30 bg-surface/90 px-md py-sm backdrop-blur-md">
        <Link
          href={modo === "retirada" ? "/checkout/identificacao" : "/checkout/endereco"}
          className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <span className="font-headline-md text-headline-md text-primary">
          Revisar Pedido
        </span>
      </header>

      <CheckoutStepper atual="revisao" modo={modo} />

      <div className="px-md pt-sm">
        {/* Entrega ou retirada */}
        <h3 className="text-label-sm uppercase tracking-wide text-on-surface-variant">
          {modo === "retirada" ? "Retirada na loja" : "Endereço de entrega"}
        </h3>
        <div className="mt-sm flex items-start justify-between rounded-xl bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex items-start gap-sm">
            <span className="material-symbols-outlined text-secondary">
              {modo === "retirada" ? "storefront" : "location_on"}
            </span>
            <div>
              <p className="text-body-lg text-on-surface">
                {modo === "retirada"
                  ? "Retirada na loja — Armazém do Queijo"
                  : dados.endereco || "Endereço não informado"}
              </p>
              <p className="text-label-sm text-on-surface-variant">
                {modo === "retirada"
                  ? "Retire no balcão quando estiver pronto"
                  : getZona(dados.zonaId)?.aviso
                    ? `${getZona(dados.zonaId)?.nome} · ${getZona(dados.zonaId)?.aviso}`
                    : `${getZona(dados.zonaId) ? getZona(dados.zonaId)?.nome + " · " : ""}Entregamos assim que o pedido estiver pronto`}
              </p>
            </div>
          </div>
          <Link
            href={modo === "retirada" ? "/carrinho" : "/checkout/endereco"}
            className="text-label-md text-secondary"
          >
            Alterar
          </Link>
        </div>

        {/* Itens */}
        <h3 className="mt-lg text-label-sm uppercase tracking-wide text-on-surface-variant">
          Itens do pedido
        </h3>
        <ul className="mt-sm divide-y divide-outline-variant/20 rounded-xl bg-surface-container-lowest px-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          {itens.map((it) => (
            <li key={it.key} className="flex items-center gap-md py-md">
              <ProdutoImagem
                src={it.img || getProduto(it.produtoId)?.img || ""}
                alt={it.nome}
                icone={it.icone}
                className="h-12 w-12 flex-shrink-0 rounded-lg"
                iconSize={24}
              />
              <div className="min-w-0 flex-grow leading-tight">
                <p className="line-clamp-2 font-produto text-[15px] font-semibold leading-tight text-on-surface">
                  {it.nome}
                  {it.pesoG ? ` - ${gramas(it.pesoG)}` : ""}
                </p>
                <span className="text-caption text-on-surface-variant">
                  Qtd: {it.qtd}
                </span>
                {it.adicionais && it.adicionais.length > 0 && (
                  <span className="block text-caption text-on-surface-variant">
                    + {it.adicionais.map((a) => a.nome).join(", ")}
                  </span>
                )}
              </div>
              <span className="font-headline-md text-headline-md text-primary">
                {brl(it.precoLinha)}
              </span>
            </li>
          ))}
        </ul>
        <Link
          href="/loja"
          className="mt-sm flex items-center justify-center rounded-lg border border-dashed border-outline/30 py-3 text-label-md text-on-surface-variant active:scale-[0.99]"
        >
          + Adicionar mais itens
        </Link>

        {/* Pagamento (escolha aqui) */}
        <h3 className="mt-lg text-label-sm uppercase tracking-wide text-on-surface-variant">
          Forma de pagamento
        </h3>
        <div className="mt-sm flex flex-col gap-sm">
          <PagBtn ativo={pagamento === "pix"} onClick={() => setDados({ pagamento: "pix" })} icone="qr_code_2" titulo="Pix" sub={cfg.descontoPix > 0 ? `${Math.round(cfg.descontoPix * 100)}% de desconto` : "Pagamento instantâneo"} />
          <PagBtn ativo={pagamento === "cartao"} onClick={() => setDados({ pagamento: "cartao" })} icone="credit_card" titulo="Cartão (maquineta na entrega)" sub="Débito ou crédito" />
          <PagBtn ativo={pagamento === "dinheiro"} onClick={() => setDados({ pagamento: "dinheiro" })} icone="payments" titulo="Dinheiro" sub="Pague na entrega" />
        </div>

        {pagamento === "pix" && cfg.pixChave && (
          <div className="mt-sm flex items-center justify-between gap-sm rounded-lg bg-surface-container-low px-md py-2.5">
            <div className="min-w-0">
              <p className="text-label-sm text-on-surface-variant">Chave Pix</p>
              <p className="truncate text-body-md text-on-surface">{cfg.pixChave}</p>
            </div>
            <button
              onClick={() => navigator.clipboard?.writeText(cfg.pixChave)}
              className="flex flex-shrink-0 items-center gap-1 rounded-lg border border-outline-variant px-3 py-2 text-label-md text-primary active:scale-95"
            >
              <span className="material-symbols-outlined text-[18px]">content_copy</span>
              Copiar
            </button>
          </div>
        )}

        {pagamento === "dinheiro" && (
          <div className="mt-sm rounded-lg bg-surface-container-low px-md py-2.5">
            <label className="block text-label-sm text-on-surface-variant">
              Precisa de troco? Troco para quanto?
            </label>
            <div className="mt-1 flex items-center gap-1">
              <span className="text-body-md text-on-surface-variant">R$</span>
              <input
                inputMode="decimal"
                value={dados.trocoPara ? String(dados.trocoPara) : ""}
                onChange={(e) =>
                  setDados({
                    trocoPara: Number(e.target.value.replace(",", ".")) || undefined,
                  })
                }
                placeholder="Sem troco"
                className="w-full bg-transparent text-body-lg outline-none"
              />
            </div>
          </div>
        )}

        {/* Cupom */}
        <h3 className="mt-lg text-label-sm uppercase tracking-wide text-on-surface-variant">
          Cupom de desconto
        </h3>
        {r.cupom ? (
          <div className="mt-sm rounded-lg bg-tertiary-container/40 px-md py-3">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-sm text-body-md text-on-surface">
                <span className="material-symbols-outlined text-tertiary">local_activity</span>
                <strong>{r.cupom.codigo}</strong> — {r.cupom.descricao}
              </span>
              <button
                onClick={() => {
                  setDados({ cupom: "" });
                  setCupomInput("");
                }}
                className="text-danger-red"
              >
                <span className="material-symbols-outlined">close</span>
              </button>
            </div>
            {!r.atingiuMinimo && (
              <p className="mt-1 flex items-center gap-1 text-label-sm text-secondary">
                <span className="material-symbols-outlined text-[16px]">info</span>
                Válido a partir de {brl(r.cupom.minimo)} — faltam{" "}
                {brl(r.cupom.minimo - r.subtotal)} em produtos.
              </p>
            )}
          </div>
        ) : (
          <div className="mt-sm">
            <div className="flex gap-sm">
              <input
                value={cupomInput}
                onChange={(e) => {
                  setCupomInput(e.target.value);
                  setCupomErro(false);
                }}
                placeholder="Digite o código"
                className="flex-grow rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2.5 text-body-lg uppercase outline-none focus:border-primary"
              />
              <button
                onClick={aplicarCupom}
                className="rounded-lg bg-secondary px-lg text-label-md text-on-secondary active:scale-95"
              >
                Aplicar
              </button>
            </div>
            {cupomErro && (
              <p className="mt-1 text-label-sm text-danger-red">
                Cupom inválido ou inativo.
              </p>
            )}
          </div>
        )}

        {/* Resumo */}
        <div className="mt-lg rounded-xl bg-cream-surface p-md">
          <Linha rotulo="Subtotal" valor={brl(r.subtotal)} />
          <Linha
            rotulo={modo === "retirada" ? "Retirada na loja" : "Taxa de Entrega"}
            valor={r.frete > 0 ? brl(r.frete) : "Grátis"}
            verde={r.frete === 0}
          />
          {bairroFora && (
            <p className="-mt-1 mb-1 text-label-sm text-on-surface-variant">
              Seu bairro não está na nossa lista: se a taxa for diferente,
              avisamos pelo WhatsApp antes de enviar.
            </p>
          )}
          {r.descontoPix > 0 && (
            <Linha
              rotulo={`Desconto Pix (${Math.round(cfg.descontoPix * 100)}%)`}
              valor={`- ${brl(r.descontoPix)}`}
              verde
            />
          )}
          {r.descontoCupom > 0 && (
            <Linha
              rotulo={`Cupom ${r.cupom?.codigo ?? ""}`}
              valor={`- ${brl(r.descontoCupom)}`}
              verde
            />
          )}
          <div className="my-sm border-t border-dashed border-outline/20" />
          <Linha rotulo="Total" valor={brl(r.total)} destaque />
        </div>
      </div>

      {/* Finalizar */}
      <div className="glass-nav fixed bottom-0 left-1/2 z-50 w-full max-w-[28rem] -translate-x-1/2 border-t border-outline-variant/20 bg-surface/95 px-md py-sm backdrop-blur-md">
        <div className="mb-sm flex items-center justify-between">
          <span className="text-body-md text-on-surface-variant">
            Total a pagar
          </span>
          <span className="font-display text-headline-lg text-primary">
            {brl(r.total)}
          </span>
        </div>
        {podeAgendar && (
          <p
            role="note"
            className="mb-sm flex items-start gap-sm rounded-lg border border-warning-amber/50 bg-warning-amber/10 px-md py-2.5 text-label-md text-on-surface"
          >
            <span className="material-symbols-outlined text-[20px] text-secondary">
              schedule
            </span>
            <span>{avisoLojaFechada(cfg, modo)}</span>
          </p>
        )}
        {!podeFinalizar && (
          <p className="mb-sm flex items-center justify-center gap-1 text-label-sm text-danger-red">
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            Loja fechada — {status.motivo}
          </p>
        )}
        {erroEnvio && (
          <p
            id="erro-envio"
            role="alert"
            className="mb-sm flex items-start gap-1 rounded-lg bg-error-container px-md py-2 text-label-md text-on-error-container"
          >
            <span className="material-symbols-outlined text-[18px]">error</span>
            Não conseguimos registrar seu pedido agora. Seu carrinho continua
            aqui — tente de novo em instantes.
          </p>
        )}
        {carrinhoOk.fora.length > 0 && (
          <p data-revisao-fora role="alert" className="mb-sm flex items-start gap-1 rounded-lg bg-error-container px-md py-2 text-label-md text-on-error-container">
            <span className="material-symbols-outlined text-[18px]">error</span>
            <span>
              {carrinhoOk.fora.map((f) => f.nome).join(", ")}{" "}
              {carrinhoOk.fora.length === 1 ? "não está mais disponível" : "não estão mais disponíveis"}.{" "}
              <Link href="/carrinho" className="font-semibold underline">
                Rever o carrinho
              </Link>
            </span>
          </p>
        )}
        {carrinhoOk.precosMudaram.length > 0 && (
          <p data-revisao-preco role="status" className="mb-sm flex items-start gap-1 rounded-lg bg-warning-amber/15 px-md py-2 text-label-md text-on-surface">
            <span className="material-symbols-outlined text-[18px] text-secondary">sell</span>
            <span>
              Preço atualizado:{" "}
              {carrinhoOk.precosMudaram.map((m) => `${m.nome} agora ${brl(m.agora)}`).join("; ")}. O total acima já está certo.
            </span>
          </p>
        )}
        <button
          onClick={finalizar}
          disabled={!podeFinalizar || enviando}
          aria-describedby={erroEnvio ? "erro-envio" : undefined}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-lg py-4 text-body-lg font-semibold text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {enviando ? (
            <>
              <span className="material-symbols-outlined animate-spin">
                progress_activity
              </span>
              Enviando seu pedido...
            </>
          ) : (
            <>
              {podeFinalizar && (
                <span className="material-symbols-outlined">check_circle</span>
              )}
              {podeFinalizar ? "Fazer pedido" : "Loja fechada no momento"}
            </>
          )}
        </button>
      </div>
    </main>
  );
}

function PagBtn({
  ativo,
  onClick,
  icone,
  titulo,
  sub,
}: {
  ativo: boolean;
  onClick: () => void;
  icone: string;
  titulo: string;
  sub: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-sm rounded-xl border p-md text-left transition-all active:scale-[0.99] ${
        ativo
          ? "border-primary bg-primary-container/10"
          : "border-outline-variant bg-surface-container-lowest"
      }`}
    >
      <span
        className={`material-symbols-outlined ${ativo ? "text-primary" : "text-secondary"}`}
      >
        {icone}
      </span>
      <span className="leading-tight">
        <span className="block text-body-lg text-on-surface">{titulo}</span>
        <span className="block text-label-sm text-on-surface-variant">{sub}</span>
      </span>
      {ativo && (
        <span className="material-symbols-outlined ml-auto text-primary">
          check_circle
        </span>
      )}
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
