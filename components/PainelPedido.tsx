"use client";

import { useState } from "react";
import { brl, precoBase, type Produto } from "@/lib/catalogo";
import { useCatalogo } from "@/lib/catalogo-store";
import {
  definirStatus,
  marcarPago,
  excluirPedido,
  salvarPedido,
  type PedidoLive,
  type ItemLive,
  type PagoStatus,
} from "@/lib/pedidos-store";
import { comandaPedidoLive, linkWhatsApp } from "@/lib/pedido-msg";
import { confirmar } from "@/components/Dialogo";
import { useLojas } from "@/lib/lojas-store";
import { baixarEstoqueVenda, useEstoque } from "@/lib/estoque-store";
import { avisosEstoquePedido } from "@/lib/estoque-pedido";
import { useQuemEntrou } from "@/lib/quem-entrou";
import { ehAdministrador } from "@/lib/permissoes";
import {
  LABEL_STATUS,
  ajusteDoPedido,
  rotuloAjuste,
  dataHoraCompleta,
  tipoDe,
  proximoPasso,
  combinaDoPedido,
  veioDoCombina,
  ONDE_COMBINA,
} from "@/lib/pedido-ui";

const num = (v: string) => Number(String(v).replace(",", ".")) || 0;
const cent = (n: number) => Math.round(n * 100) / 100;
// Número para mostrar num campo de texto (vírgula, sem zeros sobrando).
const txtNum = (n: number, casas = 2) =>
  String(Math.round(n * 10 ** casas) / 10 ** casas).replace(".", ",");

// Os campos guardam o TEXTO digitado (assim "0,3" e "12,5" podem ser escritos
// tecla a tecla). O item original fica junto: se nada for mexido, ele volta
// para o pedido exatamente como estava — rótulo, centavos, adicionais e a
// quantidade da baixa de estoque.
type ItemEdit = {
  nome: string;
  produtoId?: string;
  unidade: "kg" | "un";
  qtd: string;
  precoUnit: string;
  desconto: string;
  pesoRealG?: number;
  adicionais?: { nome: string; preco: number }[];
  original?: ItemLive;
  inicio?: string;
};

const assinatura = (e: ItemEdit) =>
  [e.qtd, e.precoUnit, e.desconto, e.pesoRealG ?? ""].join("|");
const mexido = (e: ItemEdit) => !e.original || assinatura(e) !== e.inicio;

function itemParaEdit(it: ItemLive): ItemEdit {
  const rotulo = String(it.qtd).toLowerCase();
  const numero = Number(rotulo.replace(/[^\d.,]/g, "").replace(",", ".")) || 0;
  const emGramas = /^\s*[\d.,]+\s*g\s*$/.test(rotulo);
  const porPeso = it.unidade ? it.unidade === "kg" : emGramas || rotulo.includes("kg");
  // Peso: vale o total da baixa de estoque (2 peças de 300 g = 0,6 kg); sem
  // ele, o que está escrito no rótulo.
  const qtdNum =
    it.qtdNum ??
    (porPeso
      ? (it.baixaQtd ?? 0) > 0
        ? (it.baixaQtd as number)
        : emGramas
          ? numero / 1000
          : numero || 1
      : numero || it.baixaQtd || 1);
  const desconto = it.desconto ?? 0;
  const precoUnit = it.precoUnit ?? (qtdNum ? (it.preco + desconto) / qtdNum : it.preco);
  const e: ItemEdit = {
    nome: it.nome,
    produtoId: it.produtoId,
    unidade: porPeso ? "kg" : "un",
    qtd: txtNum(qtdNum, 3),
    precoUnit: txtNum(precoUnit),
    desconto: txtNum(desconto),
    pesoRealG: it.pesoRealG,
    adicionais: it.adicionais,
    original: it,
  };
  e.inicio = assinatura(e);
  return e;
}

// Item não mexido: o valor gravado, sem recalcular (não cria diferença de centavo).
const subtotalEdit = (e: ItemEdit) =>
  !mexido(e) && e.original
    ? e.original.preco
    : cent(Math.max(0, num(e.qtd) * num(e.precoUnit) - num(e.desconto)));

const rotuloQtd = (q: number, unidade: "kg" | "un") =>
  unidade === "un"
    ? `${txtNum(q, 3)} un`
    : q < 1
      ? `${Math.round(q * 1000)}g`
      : `${txtNum(q, 3)} kg`;

function editParaItem(e: ItemEdit): ItemLive {
  if (!mexido(e) && e.original) return e.original;
  const qtdNum = num(e.qtd);
  const item: ItemLive = {
    nome: e.nome,
    produtoId: e.produtoId,
    qtdNum,
    unidade: e.unidade,
    precoUnit: num(e.precoUnit),
    desconto: num(e.desconto) || undefined,
    pesoRealG: e.pesoRealG,
    qtd: rotuloQtd(qtdNum, e.unidade),
    preco: subtotalEdit(e),
  };
  if (e.adicionais?.length) item.adicionais = e.adicionais;
  // Mexer na quantidade ou no preço não apaga de onde o item veio ("Combina com").
  if (e.original?.origem) item.origem = e.original.origem;
  if (e.original?.combinaDe) item.combinaDe = e.original.combinaDe;
  // Quantidade da baixa de estoque acompanha a edição (kg para peso, un para unidade).
  if (e.produtoId) item.baixaQtd = qtdNum;
  return item;
}

const FALHA_AO_GRAVAR = "Não gravou: sem resposta do servidor. Confira a internet e tente de novo.";

// Formas de pagamento do painel + a que já veio no pedido (ex.: "Maquineta (cartão)").
const FORMAS_PAGAMENTO = ["Pix", "Dinheiro", "Crédito", "Débito", "Maquineta (cartão)", "A combinar", "Outros"];

export function PainelPedido({
  pedido,
  onFechar,
  toast,
  imprimir,
}: {
  pedido: PedidoLive;
  onFechar: () => void;
  toast: (t: string) => void;
  imprimir?: (p: PedidoLive) => void;
}) {
  const catalogo = useCatalogo();
  const [itens, setItens] = useState<ItemEdit[]>(pedido.itens.map(itemParaEdit));
  // "Combina com": o que o cliente aceitou da sugestão do sistema neste pedido.
  const combina = combinaDoPedido(itens.flatMap((e) => (e.original ? [{ origem: e.original.origem, preco: subtotalEdit(e) }] : [])));
  // Nome do produto que puxou a sugestão (o que o cliente tinha escolhido antes).
  const nomeDoCombina = (id?: string) =>
    id ? (pedido.itens.find((x) => x.produtoId === id)?.nome ?? catalogo.find((p) => p.id === id)?.nome ?? "") : "";
  const [obs, setObs] = useState(pedido.observacao ?? "");
  const [pagamento, setPagamento] = useState(pedido.pagamento || "Pix");
  const [pagoStatus, setPagoStatus] = useState<PagoStatus>(
    pedido.pagoStatus ?? "pendente"
  );
  const [valorPago, setValorPago] = useState(txtNum(pedido.valorPago ?? 0));
  // Entrega e descontos do fechamento: fazem parte do total e NÃO somem ao
  // editar. O operador pode corrigir (ex.: taxa de um bairro fora da tabela).
  const [ajusteTxt, setAjusteTxt] = useState(() => txtNum(ajusteDoPedido(pedido)));
  const [addId, setAddId] = useState("");
  const [erro, setErro] = useState("");

  const somaItens = cent(itens.reduce((s, e) => s + subtotalEdit(e), 0));
  const ajuste = cent(num(ajusteTxt));
  const total = cent(Math.max(0, somaItens + ajuste));
  const pendente = cent(Math.max(0, total - num(valorPago)));
  const formas = FORMAS_PAGAMENTO.includes(pagamento) ? FORMAS_PAGAMENTO : [pagamento, ...FORMAS_PAGAMENTO];
  const zapCliente = (pedido.telefone ?? "").replace(/\D/g, "");
  const proximo = proximoPasso(pedido); // { status, label } | null — respeita o tipo

  // Baixa de estoque: o operador escolhe de qual loja saiu e dá baixa (FEFO).
  const { lojas } = useLojas();
  const [lojaBaixa, setLojaBaixa] = useState("");
  const jaBaixado = (pedido.historico ?? []).some((h) =>
    h.texto.startsWith("Estoque baixado")
  );
  const temBaixa = pedido.itens.some(
    (it) => it.produtoId && (it.baixaQtd ?? 0) > 0
  );
  // Excluir pedido é só do administrador (o servidor também recusa).
  const admin = ehAdministrador(useQuemEntrou().perfil);
  // Estoque × pedido: o que separar já e o que falta (na loja escolhida para a
  // baixa, ou somando as lojas enquanto nenhuma foi escolhida).
  useEstoque();
  const avisosEstoque =
    jaBaixado || pedido.status === "Entregue" || pedido.status === "Cancelado"
      ? []
      : avisosEstoquePedido(pedido.itens, lojaBaixa || undefined);
  function darBaixa() {
    if (!lojaBaixa) return;
    const itensBaixa = pedido.itens
      .filter((it) => it.produtoId && (it.baixaQtd ?? 0) > 0)
      .map((it) => ({ produtoId: it.produtoId, qtd: it.baixaQtd as number }));
    baixarEstoqueVenda(lojaBaixa, itensBaixa);
    const nome = lojas.find((l) => l.id === lojaBaixa)?.nome ?? "loja";
    salvarPedido(pedido.id, {}, `Estoque baixado — ${nome}`);
    toast("✓ Estoque baixado");
  }

  function updItem(i: number, patch: Partial<ItemEdit>) {
    setItens(itens.map((e, j) => (j === i ? { ...e, ...patch } : e)));
  }
  function removerItem(i: number) {
    setItens(itens.filter((_, j) => j !== i));
  }
  function adicionarProduto() {
    const p = catalogo.find((x) => x.id === addId);
    if (!p) return;
    const unidade: "kg" | "un" = p.tipo === "peso" ? "kg" : "un";
    const precoUnit =
      p.tipo === "peso" ? p.faixas[0]?.kg ?? precoBase(p) : p.preco;
    setItens([
      ...itens,
      { nome: p.nome, produtoId: p.id, unidade, qtd: "1", precoUnit: txtNum(precoUnit), desconto: "0" },
    ]);
    setAddId("");
  }

  async function salvar() {
    if (itens.length === 0) {
      setErro("O pedido precisa de pelo menos um produto.");
      return;
    }
    if (itens.some((e) => mexido(e) && (num(e.qtd) <= 0 || num(e.precoUnit) < 0 || num(e.desconto) < 0))) {
      setErro("Quantidade e preço devem ser válidos.");
      return;
    }
    setErro("");
    const gravou = await salvarPedido(
      pedido.id,
      {
        itens: itens.map(editParaItem),
        total,
        observacao: obs,
        pagamento,
        pagoStatus,
        valorPago: num(valorPago),
        pago: pagoStatus === "pago",
      },
      "Pedido editado"
    );
    toast(gravou ? "✓ Pedido atualizado" : FALHA_AO_GRAVAR);
  }

  async function marcarPagoRapido() {
    setPagoStatus("pago");
    setValorPago(txtNum(pedido.total));
    const gravou = await marcarPago(pedido.id, true);
    toast(gravou ? "✓ Pagamento atualizado" : FALHA_AO_GRAVAR);
  }
  async function avancar() {
    if (!proximo) return;
    const gravou = await definirStatus(pedido.id, proximo.status);
    toast(gravou ? `✓ ${proximo.label}` : FALHA_AO_GRAVAR);
  }

  return (
    <div className="fixed inset-0 z-[60]">
      <div className="absolute inset-0 bg-black/40" onClick={onFechar} aria-hidden />
      <aside className="absolute right-0 top-0 flex h-full w-full max-w-[32rem] flex-col overflow-y-auto bg-surface shadow-2xl">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-outline-variant/20 bg-surface px-md py-sm">
          <div>
            <h2 className="font-headline-md text-headline-md text-primary">
              Pedido #{pedido.numero}
            </h2>
            <span className="text-label-sm text-on-surface-variant">
              {tipoDe(pedido)} · {dataHoraCompleta(pedido.criadoEm)}
            </span>
          </div>
          <button
            onClick={onFechar}
            className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="space-y-lg p-md">
          {avisosEstoque.length > 0 && (
            <div
              role="status"
              className={`space-y-1 rounded-lg border p-sm ${
                avisosEstoque.some((a) => a.tipo === "falta")
                  ? "border-danger-red/40 bg-error-container/40"
                  : "border-warning-amber/50 bg-warning-amber/10"
              }`}
            >
              <p className="flex items-center gap-1 text-label-md text-on-surface">
                <span className="material-symbols-outlined text-[18px]">inventory</span>
                {avisosEstoque.some((a) => a.tipo === "falta") ? "Confira o estoque deste pedido" : "Separe estes itens já"}
              </p>
              {avisosEstoque.map((a) => (
                <p key={a.produtoId} className="text-caption text-on-surface">
                  <b>{a.nome}</b>: {a.texto}
                </p>
              ))}
            </div>
          )}
          <Secao titulo="Informações do pedido">
            <div className="grid grid-cols-2 gap-sm text-body-md">
              <Campo rotulo="Cliente" valor={pedido.cliente} />
              <Campo
                rotulo="WhatsApp"
                valor={pedido.telefone || "—"}
                href={zapCliente ? `https://wa.me/55${zapCliente}` : undefined}
              />
              <Campo rotulo="Tipo" valor={tipoDe(pedido)} />
              <Campo rotulo="Status" valor={LABEL_STATUS[pedido.status]} />
            </div>
            <p className="mt-sm flex items-center gap-1 text-body-md text-on-surface">
              <span className="material-symbols-outlined text-[18px] text-secondary">
                {pedido.modo === "entrega" ? "location_on" : "storefront"}
              </span>
              {pedido.entrega}
            </p>
          </Secao>

          <Secao titulo="Produtos">
            <div className="space-y-sm">
              {combina.itens > 0 && (
                <div data-combina-resumo className="flex items-start gap-2 rounded-lg bg-primary px-3 py-2.5 text-on-primary">
                  <span className="material-symbols-outlined text-[20px]">auto_awesome</span>
                  <p className="text-label-md leading-snug">
                    <strong>
                      {combina.itens} {combina.itens === 1 ? "item veio" : "itens vieram"} do “Combina com” (+{brl(combina.valor)})
                    </strong>
                    <br />
                    <span className="font-normal opacity-90">
                      O cliente não tinha escolhido: o sistema sugeriu e ele aceitou.
                    </span>
                  </p>
                </div>
              )}
              {itens.map((e, i) => (
                <div
                  key={i}
                  className={`rounded-lg border p-sm ${e.original && veioDoCombina(e.original) ? "border-primary/60 bg-primary/5" : "border-outline-variant/40"}`}
                >
                  {e.original && veioDoCombina(e.original) && (
                    <p data-combina-item className="mb-1.5 flex w-fit items-start gap-1 rounded-lg bg-primary px-2 py-1 text-[11px] font-semibold leading-snug text-on-primary">
                      <span className="material-symbols-outlined text-[13px]">auto_awesome</span>
                      Sugestão do sistema
                      {nomeDoCombina(e.original.combinaDe) ? ` · combina com ${nomeDoCombina(e.original.combinaDe)}` : ""}
                      {ONDE_COMBINA[e.original.origem ?? ""] ? ` · aceita ${ONDE_COMBINA[e.original.origem ?? ""]}` : ""}
                    </p>
                  )}
                  <div className="flex items-center justify-between">
                    <span className="font-medium text-on-surface">{e.nome}</span>
                    <button
                      onClick={() => removerItem(i)}
                      className="flex items-center gap-0.5 text-label-sm text-danger-red"
                    >
                      <span className="material-symbols-outlined text-[16px]">delete</span>
                      Remover
                    </button>
                  </div>
                  {(e.adicionais ?? []).length > 0 && (
                    <p className="mt-0.5 text-label-sm text-on-surface-variant">
                      {(e.adicionais ?? []).map((a) => `+ ${a.nome}`).join(" · ")}
                    </p>
                  )}
                  <div className="mt-sm grid grid-cols-3 gap-sm">
                    <MiniCampo rotulo={`Qtd (${e.unidade})`}>
                      <input
                        value={e.qtd}
                        onChange={(ev) => updItem(i, { qtd: ev.target.value })}
                        aria-label={`Quantidade de ${e.nome}`}
                        inputMode="decimal"
                        className="w-full bg-transparent text-body-md outline-none"
                      />
                    </MiniCampo>
                    <MiniCampo rotulo={`R$/${e.unidade}`}>
                      <input
                        value={e.precoUnit}
                        onChange={(ev) => updItem(i, { precoUnit: ev.target.value })}
                        aria-label={`Preço de ${e.nome}`}
                        inputMode="decimal"
                        className="w-full bg-transparent text-body-md outline-none"
                      />
                    </MiniCampo>
                    <MiniCampo rotulo="Desconto R$">
                      <input
                        value={e.desconto}
                        onChange={(ev) => updItem(i, { desconto: ev.target.value })}
                        aria-label={`Desconto em ${e.nome}`}
                        inputMode="decimal"
                        className="w-full bg-transparent text-body-md outline-none"
                      />
                    </MiniCampo>
                  </div>
                  {pedido.canal === "Atacado" && (
                    <div className="mt-sm">
                      <MiniCampo rotulo="Peso real separado (kg) — opcional">
                        <input
                          value={e.pesoRealG ? String(e.pesoRealG / 1000) : ""}
                          onChange={(ev) => {
                            const kg = num(ev.target.value);
                            updItem(i, {
                              pesoRealG: kg ? Math.round(kg * 1000) : undefined,
                              qtd: kg ? txtNum(kg, 3) : e.qtd,
                            });
                          }}
                          inputMode="decimal"
                          placeholder="ex: 30,4"
                          className="w-full bg-transparent text-body-md outline-none"
                        />
                      </MiniCampo>
                    </div>
                  )}
                  <p className="mt-sm text-right text-body-md font-semibold text-primary">
                    Subtotal: {brl(subtotalEdit(e))}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-sm flex gap-sm">
              <select
                value={addId}
                onChange={(e) => setAddId(e.target.value)}
                className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2 text-body-md outline-none focus:border-primary"
              >
                <option value="">+ Adicionar produto...</option>
                {catalogo.map((p: Produto) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>
              <button
                onClick={adicionarProduto}
                disabled={!addId}
                className="flex-shrink-0 rounded-lg border border-outline-variant px-md py-2 text-label-md text-primary disabled:opacity-40"
              >
                Adicionar
              </button>
            </div>
          </Secao>

          <Secao titulo="Pagamento">
            <div className="flex items-center justify-between text-body-md">
              <span className="text-on-surface-variant">Produtos</span>
              <span className="num text-on-surface" data-total="produtos">{brl(somaItens)}</span>
            </div>
            <div className="mt-1 flex items-center justify-between gap-sm text-body-md">
              <label htmlFor="ajuste-pedido" className="text-on-surface-variant">
                {rotuloAjuste(pedido, ajuste)}
                <span className="block text-label-sm">
                  {pedido.modo === "entrega"
                    ? "taxa de entrega menos descontos"
                    : "use valor negativo para desconto"}
                </span>
              </label>
              <span className="flex w-28 items-center gap-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-1.5 focus-within:border-primary">
                <span className="text-label-sm text-on-surface-variant">R$</span>
                <input
                  id="ajuste-pedido"
                  value={ajusteTxt}
                  onChange={(e) => setAjusteTxt(e.target.value)}
                  inputMode="decimal"
                  className="num w-full bg-transparent text-right text-body-md outline-none"
                />
              </span>
            </div>
            <div className="mt-sm flex items-center justify-between border-t border-outline-variant/40 pt-sm text-body-md">
              <span className="text-on-surface-variant">Total</span>
              <span className="font-headline-md text-headline-md text-primary" data-total="pedido">
                {brl(total)}
              </span>
            </div>
            <div className="mt-sm grid grid-cols-2 gap-sm">
              <MiniCampo rotulo="Valor pago R$">
                <input
                  value={valorPago}
                  onChange={(e) => setValorPago(e.target.value)}
                  inputMode="decimal"
                  className="w-full bg-transparent text-body-md outline-none"
                />
              </MiniCampo>
              <div>
                <label className="block text-label-sm text-on-surface-variant">Forma</label>
                <select
                  value={pagamento}
                  onChange={(e) => setPagamento(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-2 text-body-md outline-none focus:border-primary"
                >
                  {formas.map((f) => (
                    <option key={f} value={f}>
                      {f}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <p className="mt-sm text-label-md text-on-surface-variant">
              Pendente: <strong className="text-on-surface">{brl(pendente)}</strong>
            </p>
            <div className="mt-sm flex gap-sm">
              {(["pendente", "parcial", "pago"] as PagoStatus[]).map((s) => (
                <button
                  key={s}
                  onClick={() => {
                    setPagoStatus(s);
                    if (s === "pago") setValorPago(txtNum(total));
                  }}
                  className={`flex-1 rounded-lg py-2 text-label-md capitalize ${
                    pagoStatus === s
                      ? "bg-primary text-on-primary"
                      : "border border-outline-variant text-on-surface"
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
            <button
              onClick={marcarPagoRapido}
              className="mt-sm w-full rounded-lg bg-tertiary/15 py-2.5 text-label-md font-semibold text-tertiary"
            >
              Marcar como pago
            </button>
          </Secao>

          <Secao titulo="Observações">
            <textarea
              value={obs}
              onChange={(e) => setObs(e.target.value)}
              rows={2}
              placeholder="Anotações do pedido..."
              className="w-full resize-none rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2 text-body-md outline-none focus:border-primary"
            />
          </Secao>

          <Secao titulo="Histórico">
            {(pedido.historico ?? []).length === 0 ? (
              <p className="text-label-md text-on-surface-variant">Sem eventos.</p>
            ) : (
              <ul className="space-y-1">
                {(pedido.historico ?? []).map((h, i) => (
                  <li key={i} className="flex gap-sm text-label-md text-on-surface-variant">
                    <span className="text-on-surface">{dataHoraCompleta(h.em)}</span>
                    <span>—</span>
                    <span>{h.texto}</span>
                  </li>
                ))}
              </ul>
            )}
          </Secao>

          {erro && (
            <p className="flex items-center gap-1 rounded-lg bg-error-container/40 px-md py-2 text-label-md text-on-error-container">
              <span className="material-symbols-outlined text-[18px]">warning</span>
              {erro}
            </p>
          )}

          <div className="space-y-sm">
            <button
              onClick={salvar}
              className="w-full rounded-lg bg-primary py-3 text-body-lg font-semibold text-on-primary active:scale-[0.98]"
            >
              Salvar alterações
            </button>
            {proximo && (
              <button
                onClick={avancar}
                className="w-full rounded-lg border border-primary py-3 text-body-md font-semibold text-primary"
              >
                {proximo.label}
              </button>
            )}
            <div className="grid grid-cols-2 gap-sm">
              <button
                onClick={() => {
                  navigator.clipboard?.writeText(comandaPedidoLive(pedido));
                  toast("✓ Comanda copiada");
                }}
                className="rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
              >
                Criar comanda
              </button>
              {zapCliente && (
                <button
                  onClick={() => {
                    const link = linkWhatsApp(
                      pedido.telefone ?? "",
                      `Olá, ${pedido.cliente}! Sobre seu pedido #${pedido.numero}: status ${LABEL_STATUS[pedido.status]}, total ${brl(pedido.total)}.`
                    );
                    if (link) window.open(link, "_blank");
                  }}
                  className="rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
                >
                  Enviar ao cliente
                </button>
              )}
            </div>
            {imprimir && (
              <button
                onClick={() => imprimir(pedido)}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
              >
                <span className="material-symbols-outlined text-[20px]">print</span>
                Imprimir comanda (térmica)
              </button>
            )}

            {/* Baixa de estoque — operador escolhe de qual loja saiu */}
            {temBaixa && lojas.length > 0 && (
              jaBaixado ? (
                <div className="flex items-center justify-center gap-1 rounded-lg bg-tertiary-container/30 py-2.5 text-label-md text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">
                    inventory
                  </span>
                  Estoque já baixado
                </div>
              ) : (
                <div className="rounded-lg border border-outline-variant/60 bg-surface-container-low p-sm">
                  <p className="mb-sm flex items-center gap-1 text-label-md text-on-surface">
                    <span className="material-symbols-outlined text-[18px] text-secondary">
                      inventory
                    </span>
                    Dar baixa no estoque
                  </p>
                  <div className="flex gap-sm">
                    <select
                      value={lojaBaixa}
                      onChange={(e) => setLojaBaixa(e.target.value)}
                      className="flex-grow rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2 text-body-md outline-none focus:border-primary"
                    >
                      <option value="">De qual loja saiu?</option>
                      {lojas.map((l) => (
                        <option key={l.id} value={l.id}>
                          {l.nome}
                        </option>
                      ))}
                    </select>
                    <button
                      onClick={darBaixa}
                      disabled={!lojaBaixa}
                      className="rounded-lg bg-primary px-md py-2 text-label-md font-semibold text-on-primary disabled:opacity-40"
                    >
                      Baixar
                    </button>
                  </div>
                </div>
              )
            )}
            {zapCliente && (
              <button
                onClick={() => {
                  const link = `${window.location.origin}/pedido/${pedido.id}`;
                  const wa = linkWhatsApp(
                    pedido.telefone ?? "",
                    `Olá, ${pedido.cliente}! Acompanhe seu pedido #${pedido.numero} em tempo real: ${link}`
                  );
                  if (wa) window.open(wa, "_blank");
                }}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-outline-variant py-2.5 text-label-md text-primary"
              >
                <span className="material-symbols-outlined text-[20px]">
                  share_location
                </span>
                Enviar link de acompanhamento
              </button>
            )}
            {pedido.status === "Cancelado" && (
              <button
                onClick={async () => {
                  const gravou = await definirStatus(pedido.id, "Novo", "Pedido reaberto");
                  toast(gravou ? "Pedido reaberto" : FALHA_AO_GRAVAR);
                }}
                className="w-full rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
              >
                Reabrir pedido
              </button>
            )}
            <button
              hidden={pedido.status === "Cancelado"}
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: "Cancelar pedido",
                    mensagem: `Cancelar o pedido #${pedido.numero}? Ele sai do quadro de Recebimento e das somas de venda, e o cliente passa a ver "Pedido cancelado". O estoque já baixado não volta sozinho.`,
                    okLabel: "Cancelar pedido",
                    cancelLabel: "Voltar",
                    perigo: true,
                  })
                ) {
                  const gravou = await definirStatus(pedido.id, "Cancelado", "Pedido cancelado");
                  toast(gravou ? "Pedido cancelado" : FALHA_AO_GRAVAR);
                  if (gravou) onFechar();
                }
              }}
              className="w-full rounded-lg border border-danger-red/40 py-2.5 text-label-md text-danger-red"
            >
              Cancelar pedido
            </button>
            {admin && (
            <button
              onClick={async () => {
                if (
                  await confirmar({
                    titulo: "Excluir pedido",
                    mensagem: `Excluir DEFINITIVAMENTE o pedido #${pedido.numero}? Não dá para desfazer.`,
                    okLabel: "Excluir",
                    perigo: true,
                  })
                ) {
                  excluirPedido(pedido.id);
                  toast("Pedido excluído");
                  onFechar();
                }
              }}
              className="w-full py-2 text-label-sm text-on-surface-variant underline"
            >
              Excluir pedido
            </button>
            )}
          </div>
        </div>
      </aside>
    </div>
  );
}

function Secao({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section>
      <h3 className="mb-sm text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
        {titulo}
      </h3>
      {children}
    </section>
  );
}
function Campo({ rotulo, valor, href }: { rotulo: string; valor: string; href?: string }) {
  return (
    <div>
      <span className="block text-label-sm text-on-surface-variant">{rotulo}</span>
      {href ? (
        <a href={href} target="_blank" rel="noopener noreferrer" className="text-body-md text-tertiary">
          {valor}
        </a>
      ) : (
        <span className="text-body-md text-on-surface">{valor}</span>
      )}
    </div>
  );
}
function MiniCampo({ rotulo, children }: { rotulo: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="block text-label-sm text-on-surface-variant">{rotulo}</label>
      <div className="mt-1 rounded-lg border border-outline-variant bg-surface-container-lowest px-2 py-2 focus-within:border-primary">
        {children}
      </div>
    </div>
  );
}
