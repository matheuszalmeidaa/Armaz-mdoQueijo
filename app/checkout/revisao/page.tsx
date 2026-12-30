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
import { useConfig, lojaAbertaAgora, avisoLojaFechada, pedeComLojaFechada } from "@/lib/config-store";
import {
  adicionarPedido,
  confirmacaoDoPedido,
  descartarPedidoLocal,
  guardarLinkWhatsApp,
  marcarEnvioWhatsApp,
} from "@/lib/pedidos-store";
import { mensagemPedido, linkWhatsApp, formatarEndereco } from "@/lib/pedido-msg";
import { CheckoutStepper } from "@/components/CheckoutStepper";
import { rastrear, reais } from "@/lib/pixel";
import { enviarJornadaAgora, registrar } from "@/lib/jornada";
import { useCarrinhoConferido } from "@/lib/carrinho-conferir";
import { useModoReceber } from "@/lib/modo-receber";
import { conferirAgora, type Falta } from "@/lib/disponibilidade";
import { AvisoFaltas, ConferindoPedido, type EtapaFechamento } from "@/components/FechamentoPedido";

// Quantos itens aparecem antes do "ver todos".
const LIMITE_ITENS = 3;
// Tempo mínimo de cada passo da tela "conferindo" (para dar tempo de ler).
const PASSO_MS = 1200;

const PAG_LABEL: Record<string, string> = {
  pix: "Pix",
  cartao: "Maquineta (cartão)",
  dinheiro: "Dinheiro",
};

export default function Revisao() {
  const router = useRouter();
  const { itens, total, dados, setDados, concluirPedido, remover, alterarQtd } = useCart();
  // A forma de pagamento não vem marcada: o cliente escolhe a cada pedido.
  const pagamento = dados.pagamento;
  // Entrega ou retirada — só o que a loja oferece hoje (Configurações).
  const modo = useModoReceber();
  const cfg = useConfig();
  const [cupomInput, setCupomInput] = useState(dados.cupom ?? "");
  const [cupomErro, setCupomErro] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erroEnvio, setErroEnvio] = useState(false);
  // Lista de itens recolhida: o cliente vê os primeiros e abre o resto se quiser.
  const [verTodos, setVerTodos] = useState(false);
  // Tocou em "Fazer pedido" sem escolher como pagar: a seção ganha destaque.
  const [faltaPagamento, setFaltaPagamento] = useState(false);
  // Tela "conferindo" (itens e estoque → registro na loja → pronto).
  const [etapa, setEtapa] = useState<EtapaFechamento | null>(null);
  // O que acabou enquanto o carrinho estava parado (visto na hora do pedido).
  const [faltas, setFaltas] = useState<Falta[]>([]);
  const [ajustado, setAjustado] = useState(false);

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
  const podeAgendar = agendado && pedeComLojaFechada(cfg);
  // Última conferência antes de enviar: produto que esgotou ou saiu do cardápio
  // segura o pedido; preço que mudou é acertado (e avisado) antes do envio.
  const carrinhoOk = useCarrinhoConferido();
  const lojaOk = status.aberta || podeAgendar;
  const podeFinalizar = lojaOk && carrinhoOk.fora.length === 0;
  const r = calcularResumo(total, dados, cfg);
  // A loja tem cupom para o cliente digitar? (a lista fica só no servidor; a
  // parte pública da configuração diz apenas se existe algum ativo)
  const temCupom = cfg.temCupom === true || (cfg.cupons ?? []).some((c) => c.ativo);
  // Bairro fora da tabela de entrega: vale a taxa da região, a loja confere.
  const bairroFora = modo === "entrega" && !entregaDe(dados, cfg).cadastrado;
  const lojaRetirada = LOJAS_RETIRADA.find((l) => l.id === dados.lojaRetiradaId);

  function escolherPagamento(forma: "pix" | "cartao" | "dinheiro") {
    setDados({ pagamento: forma });
    setFaltaPagamento(false);
  }
  function irParaPagamento() {
    setFaltaPagamento(true);
    document.getElementById("pagamento")?.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  // Tira do carrinho o que acabou (e reduz o que tem menos do que o pedido).
  // Devolve quantas linhas sobram.
  function ajustarFaltas(): number {
    let sobram = itens.length;
    for (const f of faltas) {
      const linhas = itens.filter((i) => i.produtoId === f.produtoId);
      let resta = f.motivo === "faltam" ? (f.disponivel ?? 0) : 0;
      for (const l of linhas) {
        const porLinha = l.pesoG ? l.pesoG / 1000 : 1;
        const fica = Math.min(l.qtd, Math.floor(resta / porLinha + 1e-9));
        if (fica <= 0) {
          remover(l.key);
          sobram -= 1;
        } else if (fica < l.qtd) alterarQtd(l.key, fica - l.qtd);
        resta -= Math.max(0, fica) * porLinha;
      }
    }
    return sobram;
  }
  function continuarSemFaltas() {
    const sobram = ajustarFaltas();
    setFaltas([]);
    if (sobram <= 0) router.push("/loja");
    else setAjustado(true);
  }
  function trocarFaltas() {
    const categoria = getProduto(faltas[0]?.produtoId ?? "")?.categoria;
    ajustarFaltas();
    setFaltas([]);
    router.push(categoria ? `/loja?categoria=${encodeURIComponent(categoria)}` : "/loja");
  }

  async function finalizar() {
    if (!podeFinalizar || enviando) return;
    if (!pagamento) {
      irParaPagamento();
      return;
    }
    setEnviando(true);
    setErroEnvio(false);
    setAjustado(false);
    // Cada passo fica na tela tempo suficiente para ser lido (PASSO_MS).
    const espera = (ms: number) => new Promise((ok) => setTimeout(ok, ms));

    // 1) Estoque e cardápio DESTE instante: o carrinho pode ter ficado parado
    //    enquanto a loja vendia a última peça no balcão.
    setEtapa("conferindo");
    const [achadas] = await Promise.all([
      conferirAgora(
        itens.map((it) => ({ produtoId: it.produtoId, qtd: it.pesoG ? (it.pesoG * it.qtd) / 1000 : it.qtd }))
      ),
      espera(PASSO_MS),
    ]);
    if (achadas.length > 0) {
      registrar({
        tipo: "erro",
        origem: "estoque",
        texto: `Acabou na hora do pedido: ${achadas.map((f) => f.produtoId).join(", ")}`.slice(0, 180),
      });
      setFaltas(achadas);
      setEtapa(null);
      setEnviando(false);
      return;
    }

    // 2) Registra o pedido na loja.
    setEtapa("registrando");
    const passoRegistro = espera(PASSO_MS);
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

    // Cria o pedido: aparece na hora no aparelho do cliente e sobe para o
    // painel de recebimento da loja.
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

    // A mensagem do pedido para o WhatsApp da loja fica pronta, mas quem abre a
    // conversa é a tela de acompanhamento (com contagem ou no toque do cliente).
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
      guardarLinkWhatsApp(pedido.id, link);
      marcarEnvioWhatsApp(pedido.id);
    }

    // Espera a loja confirmar o registro (sem prender o cliente: depois de
    // alguns segundos segue, e o envio continua em segundo plano).
    const gravou = await Promise.race([confirmacaoDoPedido(pedido.id), espera(6000).then(() => false)]);
    if (!gravou && !link) {
      // Sem WhatsApp configurado, o pedido só chega se o servidor gravar. Se
      // não gravou, avisa o cliente — nunca fingir que o pedido foi feito.
      descartarPedidoLocal(pedido.id);
      registrar({ tipo: "erro", origem: "pedido", texto: "O pedido não chegou à loja (sem gravação)" });
      setErroEnvio(true);
      setEtapa(null);
      setEnviando(false);
      return;
    }
    await passoRegistro;

    // 3) Pronto: mostra o "recebido" e vai para o acompanhamento.
    setEtapa("pronto");
    await espera(1000);
    // O carrinho é esvaziado ANTES de sair daqui (e gravado na hora): não fica
    // dependendo de um temporizador numa tela que está sendo trocada. A tela
    // "Pedido recebido!" continua cobrindo a revisão até o acompanhamento abrir.
    concluirPedido();
    router.push(`/pedido/${pedido.id}`);
  }

  // (com a tela "conferindo" aberta o carrinho é esvaziado no fim: não é "nada para revisar")
  if (itens.length === 0 && !etapa) {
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
              {modo !== "retirada" && (
                <p data-taxa-entrega className="mt-1.5 flex items-center gap-1 text-label-md font-semibold text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-secondary">local_shipping</span>
                  Taxa de entrega: {r.frete > 0 ? brl(r.frete) : "grátis"}
                </p>
              )}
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
        <div className="mt-lg flex items-baseline justify-between">
          <h3 className="text-label-sm uppercase tracking-wide text-on-surface-variant">
            Itens do pedido
          </h3>
          <span className="num text-label-sm text-on-surface-variant">
            {itens.length} {itens.length === 1 ? "item" : "itens"} · {brl(r.subtotal)}
          </span>
        </div>
        <ul data-itens-revisao className="mt-sm divide-y divide-outline-variant/20 rounded-xl bg-surface-container-lowest px-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          {(verTodos ? itens : itens.slice(0, LIMITE_ITENS)).map((it) => (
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
        {itens.length > LIMITE_ITENS && (
          <button
            type="button"
            data-ver-itens
            aria-expanded={verTodos}
            onClick={() => setVerTodos((v) => !v)}
            className="mt-sm flex w-full items-center justify-center gap-1 rounded-lg bg-surface-container-low py-3 text-label-md font-semibold text-on-surface active:scale-[0.99]"
          >
            {verTodos ? "Mostrar menos" : `Ver os ${itens.length} itens`}
            <span className={`material-symbols-outlined text-[20px] transition-transform ${verTodos ? "rotate-180" : ""}`}>
              expand_more
            </span>
          </button>
        )}
        <Link
          href="/loja"
          className="mt-sm flex items-center justify-center rounded-lg border border-dashed border-outline/30 py-3 text-label-md text-on-surface-variant active:scale-[0.99]"
        >
          + Adicionar mais itens
        </Link>

        {/* Pagamento: o cliente escolhe (nada vem marcado) */}
        <div id="pagamento" className="mt-lg flex scroll-mt-24 items-baseline justify-between">
          <h3 id="pagamento-titulo" className="text-label-sm uppercase tracking-wide text-on-surface-variant">
            Forma de pagamento
          </h3>
          {!pagamento && (
            <span
              data-pagamento-falta
              role={faltaPagamento ? "alert" : undefined}
              className={`text-label-sm ${faltaPagamento ? "font-semibold text-danger-red" : "text-on-surface-variant"}`}
            >
              Escolha uma opção
            </span>
          )}
        </div>
        <div
          role="radiogroup"
          aria-labelledby="pagamento-titulo"
          data-pagamento={pagamento ?? ""}
          className={`mt-sm flex flex-col gap-sm rounded-2xl ${
            !pagamento && faltaPagamento ? "outline outline-2 outline-offset-4 outline-danger-red/70" : ""
          }`}
        >
          <PagBtn
            ativo={pagamento === "pix"}
            onClick={() => escolherPagamento("pix")}
            icone="qr_code_2"
            titulo="Pix"
            sub={cfg.descontoPix > 0 ? `${Math.round(cfg.descontoPix * 100)}% de desconto` : "Pagamento instantâneo"}
          />
          <PagBtn
            ativo={pagamento === "cartao"}
            onClick={() => escolherPagamento("cartao")}
            icone="credit_card"
            titulo="Cartão (maquineta)"
            sub={modo === "retirada" ? "Débito ou crédito, na retirada" : "Débito ou crédito, na entrega"}
          />
          <PagBtn
            ativo={pagamento === "dinheiro"}
            onClick={() => escolherPagamento("dinheiro")}
            icone="payments"
            titulo="Dinheiro"
            sub={modo === "retirada" ? "Pague na retirada" : "Pague na entrega"}
          />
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

        {/* Cupom — só quando a loja tem cupom ativo (Configurações → Cupons) */}
        {(temCupom || r.cupom) && (
        <>
        <h3 data-cupom className="mt-lg text-label-sm uppercase tracking-wide text-on-surface-variant">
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
        </>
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
        <div className="mb-sm flex items-center justify-between gap-sm">
          <span className="flex min-w-0 flex-col leading-tight">
            <span className="text-body-md text-on-surface-variant">Total a pagar</span>
            {/* De onde vem o total: produtos, entrega e descontos. */}
            <span data-total-detalhe className="num text-caption text-on-surface-variant">
              Produtos {brl(r.subtotal)}
              {modo === "retirada"
                ? " · retirada na loja"
                : ` + entrega ${r.frete > 0 ? brl(r.frete) : "grátis"}`}
              {r.descontoPix + r.descontoCupom > 0 ? ` − desconto ${brl(r.descontoPix + r.descontoCupom)}` : ""}
            </span>
          </span>
          <span data-total className="font-display text-headline-lg text-primary">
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
        {!lojaOk && (
          <p className="mb-sm flex items-center justify-center gap-1 text-label-sm text-danger-red">
            <span className="material-symbols-outlined text-[16px]">schedule</span>
            {status.semPedidos ? "" : "Loja fechada — "}
            {status.motivo}
          </p>
        )}
        {ajustado && (
          <p data-ajustado role="status" className="mb-sm flex items-start gap-1 rounded-lg bg-tertiary/10 px-md py-2 text-label-md text-on-surface">
            <span className="material-symbols-outlined text-[18px] text-tertiary">check_circle</span>
            Pedido ajustado. Confira o total e toque em Fazer pedido.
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
          data-fazer-pedido={!podeFinalizar ? "bloqueado" : pagamento ? "pronto" : "falta-pagamento"}
          aria-describedby={erroEnvio ? "erro-envio" : undefined}
          className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary px-lg py-4 text-body-lg font-semibold text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          {enviando ? (
            <>
              <span className="material-symbols-outlined animate-spin">progress_activity</span>
              Conferindo seu pedido...
            </>
          ) : !lojaOk ? (
            status.semPedidos ? "Delivery fechado hoje" : "Loja fechada no momento"
          ) : !podeFinalizar ? (
            "Reveja o carrinho para continuar"
          ) : !pagamento ? (
            <>
              <span className="material-symbols-outlined">payments</span>
              Escolher forma de pagamento
            </>
          ) : (
            <>
              <span className="material-symbols-outlined">check_circle</span>
              Fazer pedido
            </>
          )}
        </button>
      </div>

      {etapa && <ConferindoPedido etapa={etapa} itens={itens.length} />}
      {faltas.length > 0 && (
        <AvisoFaltas faltas={faltas} itens={itens} aoContinuar={continuarSemFaltas} aoTrocar={trocarFaltas} />
      )}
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
      type="button"
      role="radio"
      aria-checked={ativo}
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
      <span className={`material-symbols-outlined ml-auto ${ativo ? "text-primary" : "text-outline"}`}>
        {ativo ? "check_circle" : "radio_button_unchecked"}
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
