"use client";

// Painel de um pedido. Abre para LER: produtos em linhas curtas com foto,
// pagamento resumido e as ações. "Editar" troca para os campos (quantidade,
// preço, desconto, forma de pagamento, valor pago, observação) e nada muda até
// salvar. Tocar num produto abre a ficha dele por cima do pedido.

import { useRef, useState } from "react";
import { brl, precoBase, type Produto } from "@/lib/catalogo";
import { useCatalogo } from "@/lib/catalogo-store";
import {
  definirStatus,
  marcarPago,
  excluirPedido,
  salvarPedido,
  type PedidoLive,
  type PagoStatus,
} from "@/lib/pedidos-store";
import { comandaPedidoLive, linkWhatsApp } from "@/lib/pedido-msg";
import { confirmar } from "@/components/Dialogo";
import { useLojas } from "@/lib/lojas-store";
import { baixarEstoqueVenda, useEstoque } from "@/lib/estoque-store";
import { avisosEstoquePedido } from "@/lib/estoque-pedido";
import { useQuemEntrou } from "@/lib/quem-entrou";
import { ehAdministrador } from "@/lib/permissoes";
import { useAbertoNaUrl } from "@/lib/url-aberto";
import {
  LABEL_STATUS,
  ajusteDoPedido,
  rotuloAjuste,
  somaDosItens,
  dataHoraCompleta,
  tipoDe,
  proximoPasso,
  combinaDoPedido,
  veioDoCombina,
  pagamentoDe,
  PAGAMENTO_CHIP,
  PAGAMENTO_LABEL,
  ONDE_COMBINA,
} from "@/lib/pedido-ui";
import {
  num,
  cent,
  txtNum,
  assinatura,
  mexido,
  itemParaEdit,
  subtotalEdit,
  editParaItem,
  type ItemEdit,
} from "@/lib/pedido-edicao";
import { ListaProdutosPedido, FichaProdutoPedido, produtoDoItem } from "@/components/PedidoProdutos";

const FALHA_AO_GRAVAR = "Não gravou: sem resposta do servidor. Confira a internet e tente de novo.";

// Formas de pagamento do painel + a que já veio no pedido (ex.: "Maquineta (cartão)").
const FORMAS_PAGAMENTO = ["Pix", "Dinheiro", "Crédito", "Débito", "Maquineta (cartão)", "A combinar", "Outros"];

// Tudo o que a edição pode mudar, num texto só: serve para saber se há algo a descartar.
const assinaturaDaEdicao = (
  itens: ItemEdit[],
  obs: string,
  pagamento: string,
  pagoStatus: string,
  valorPago: string,
  ajuste: string
) => JSON.stringify([itens.map((e) => [e.nome, e.produtoId ?? "", assinatura(e)]), obs, pagamento, pagoStatus, valorPago, ajuste]);

// Copia para a área de transferência; em navegador sem a função nova, usa a antiga.
async function copiarTexto(texto: string): Promise<boolean> {
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(texto);
      return true;
    }
  } catch {
    // segue para a forma antiga
  }
  try {
    const campo = document.createElement("textarea");
    campo.value = texto;
    campo.setAttribute("readonly", "");
    campo.style.position = "fixed";
    campo.style.opacity = "0";
    document.body.appendChild(campo);
    campo.select();
    const copiou = document.execCommand("copy");
    campo.remove();
    return copiou;
  } catch {
    return false;
  }
}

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
  const atacado = pedido.canal === "Atacado";

  // ---- Edição (só depois de tocar em "Editar") ----
  const [editando, setEditando] = useState(false);
  const [gravando, setGravando] = useState(false);
  const [inicio, setInicio] = useState(""); // como estava ao abrir a edição
  const [itens, setItens] = useState<ItemEdit[]>([]);
  const [obs, setObs] = useState("");
  const [pagamento, setPagamento] = useState("Pix");
  const [pagoStatus, setPagoStatus] = useState<PagoStatus>("pendente");
  const [valorPago, setValorPago] = useState("0");
  // Entrega e descontos do fechamento: fazem parte do total e NÃO somem ao
  // editar. O operador pode corrigir (ex.: taxa de um bairro fora da tabela).
  const [ajusteTxt, setAjusteTxt] = useState("0");
  const [addId, setAddId] = useState("");
  const [erro, setErro] = useState("");
  const refPagamento = useRef<HTMLDivElement>(null);

  const somaItens = cent(itens.reduce((s, e) => s + subtotalEdit(e), 0));
  const ajuste = cent(num(ajusteTxt));
  const total = cent(Math.max(0, somaItens + ajuste));
  const pendente = cent(Math.max(0, total - num(valorPago)));
  const formas = FORMAS_PAGAMENTO.includes(pagamento) ? FORMAS_PAGAMENTO : [pagamento, ...FORMAS_PAGAMENTO];
  const mudou = editando && assinaturaDaEdicao(itens, obs, pagamento, pagoStatus, valorPago, ajusteTxt) !== inicio;

  // ---- Leitura: sempre o pedido como está gravado agora ----
  const somaVista = somaDosItens(pedido.itens);
  const ajusteVista = ajusteDoPedido(pedido);
  const pagoVista = pagamentoDe(pedido);
  // Pedido marcado como pago sem valor anotado (registros antigos): vale o total.
  const valorPagoVista = pedido.valorPago || (pagoVista === "pago" ? pedido.total : 0);
  const faltaVista = cent(Math.max(0, pedido.total - valorPagoVista));

  // "Combina com": o que o cliente aceitou da sugestão do sistema neste pedido.
  const combina = editando
    ? combinaDoPedido(itens.flatMap((e) => (e.original ? [{ origem: e.original.origem, preco: subtotalEdit(e) }] : [])))
    : combinaDoPedido(pedido.itens);
  // Nome do produto que puxou a sugestão (o que o cliente tinha escolhido antes).
  const nomeDoCombina = (id?: string) =>
    id ? (pedido.itens.find((x) => x.produtoId === id)?.nome ?? catalogo.find((p) => p.id === id)?.nome ?? "") : "";

  const zapCliente = (pedido.telefone ?? "").replace(/\D/g, "");
  const proximo = proximoPasso(pedido); // { status, label } | null — respeita o tipo

  // Ficha do produto por cima do pedido (fica na URL: o voltar do celular fecha).
  const [produtoAberto, abrirProduto] = useAbertoNaUrl("produto");
  const produtoFicha = !editando && produtoAberto ? catalogo.find((p) => p.id === produtoAberto) : undefined;
  const linhasFicha = produtoFicha
    ? pedido.itens.filter((it) => produtoDoItem(catalogo, it)?.id === produtoFicha.id)
    : [];

  // Baixa de estoque: o operador escolhe de qual loja saiu e dá baixa (FEFO).
  const { lojas } = useLojas();
  const [lojaBaixa, setLojaBaixa] = useState("");
  const jaBaixado = (pedido.historico ?? []).some((h) => h.texto.startsWith("Estoque baixado"));
  const temBaixa = pedido.itens.some((it) => it.produtoId && (it.baixaQtd ?? 0) > 0);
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

  // Abre a edição a partir do pedido como está gravado agora.
  function editar(alvo?: "pagamento") {
    const its = pedido.itens.map(itemParaEdit);
    const o = pedido.observacao ?? "";
    const pg = pedido.pagamento || "Pix";
    const ps = pagamentoDe(pedido);
    const vp = txtNum(valorPagoVista);
    const aj = txtNum(ajusteDoPedido(pedido));
    setItens(its);
    setObs(o);
    setPagamento(pg);
    setPagoStatus(ps);
    setValorPago(vp);
    setAjusteTxt(aj);
    setInicio(assinaturaDaEdicao(its, o, pg, ps, vp, aj));
    setAddId("");
    setErro("");
    setEditando(true);
    if (alvo === "pagamento")
      setTimeout(() => refPagamento.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 80);
  }
  async function podeDescartar(): Promise<boolean> {
    if (!mudou) return true;
    return confirmar({
      titulo: "Descartar alterações?",
      mensagem: "O que você mudou neste pedido ainda não foi salvo.",
      okLabel: "Descartar",
      cancelLabel: "Continuar editando",
      perigo: true,
    });
  }
  async function cancelarEdicao() {
    if (!(await podeDescartar())) return;
    setEditando(false);
    setErro("");
  }
  async function fechar() {
    if (await podeDescartar()) onFechar();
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
    const precoUnit = p.tipo === "peso" ? p.faixas[0]?.kg ?? precoBase(p) : p.preco;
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
    setGravando(true);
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
    setGravando(false);
    toast(gravou ? "✓ Pedido atualizado" : FALHA_AO_GRAVAR);
    if (gravou) setEditando(false);
  }

  async function marcarPagoRapido() {
    const gravou = await marcarPago(pedido.id, true);
    toast(gravou ? "✓ Pagamento atualizado" : FALHA_AO_GRAVAR);
  }
  async function avancar() {
    if (!proximo) return;
    const gravou = await definirStatus(pedido.id, proximo.status);
    toast(gravou ? `✓ ${proximo.label}` : FALHA_AO_GRAVAR);
  }

  // Comanda em texto (com a quantidade em negrito no WhatsApp), sempre do pedido
  // como está gravado: depois de editar e salvar, a cópia já sai atualizada.
  const [copiado, setCopiado] = useState(false);
  async function copiarComanda() {
    const copiou = await copiarTexto(comandaPedidoLive(pedido));
    toast(copiou ? "✓ Comanda copiada" : "Não deu para copiar neste aparelho.");
    if (!copiou) return;
    setCopiado(true);
    setTimeout(() => setCopiado(false), 2000);
  }

  return (
    // m-0: as telas que abrem o painel empilham os filhos com espaço entre eles
    // (space-y); sem isso, um aviso na tela encolhia o painel em 16 px embaixo.
    <div className="fixed inset-0 z-[60] m-0">
      <div className="absolute inset-0 bg-black/40" onClick={fechar} aria-hidden />
      <aside
        data-painel-pedido={editando ? "editando" : "lendo"}
        className="absolute right-0 top-0 flex h-full w-full max-w-[32rem] flex-col overflow-y-auto bg-surface shadow-2xl"
      >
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
            onClick={fechar}
            aria-label="Fechar o pedido"
            className="flex h-9 w-9 items-center justify-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="space-y-lg p-md">
          {editando && (
            <p
              data-editando
              className="flex items-center gap-2 rounded-lg bg-warning-amber/15 px-3 py-2 text-label-md text-on-surface"
            >
              <span className="material-symbols-outlined text-[18px] text-secondary">edit</span>
              Editando o pedido. Nada muda até você salvar.
            </p>
          )}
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

          <Secao
            titulo={editando ? "Produtos" : `Produtos (${pedido.itens.length})`}
            acao={
              !editando && (
                <>
                  <BotaoSecao icone={copiado ? "check" : "content_copy"} onClick={copiarComanda} marca="copiar-comanda">
                    {copiado ? "Copiada" : "Copiar comanda"}
                  </BotaoSecao>
                  <BotaoSecao icone="edit" onClick={() => editar()} marca="editar-pedido">
                    Editar
                  </BotaoSecao>
                </>
              )
            }
          >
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

              {!editando && (
                <ListaProdutosPedido
                  itens={pedido.itens}
                  catalogo={catalogo}
                  atacado={atacado}
                  nomeDoCombina={nomeDoCombina}
                  onVer={abrirProduto}
                />
              )}

              {editando &&
                itens.map((e, i) => (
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
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-on-surface">{e.nome}</span>
                      <button
                        onClick={() => removerItem(i)}
                        className="flex flex-shrink-0 items-center gap-0.5 text-label-sm text-danger-red"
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
                    {atacado && (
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

            {editando && (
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
            )}
          </Secao>

          <div ref={refPagamento} className="scroll-mt-20">
            <Secao
              titulo="Pagamento"
              acao={
                !editando && (
                  <BotaoSecao icone="edit" onClick={() => editar("pagamento")} marca="editar-pagamento">
                    Editar
                  </BotaoSecao>
                )
              }
            >
              {!editando ? (
                <>
                  <div className="rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-sm">
                    <div className="flex items-center justify-between text-body-md">
                      <span className="text-on-surface-variant">Produtos</span>
                      <span className="num text-on-surface" data-total="produtos">{brl(somaVista)}</span>
                    </div>
                    {(pedido.modo === "entrega" || ajusteVista !== 0) && (
                      <div className="mt-1 flex items-center justify-between text-body-md">
                        <span className="text-on-surface-variant">{rotuloAjuste(pedido, ajusteVista)}</span>
                        <span className="num text-on-surface" data-total="ajuste">
                          {ajusteVista < 0 ? "- " : ""}
                          {brl(Math.abs(ajusteVista))}
                        </span>
                      </div>
                    )}
                    <div className="mt-sm flex items-center justify-between border-t border-outline-variant/40 pt-sm text-body-md">
                      <span className="text-on-surface-variant">Total</span>
                      <span className="font-headline-md text-headline-md text-primary" data-total="pedido">
                        {brl(pedido.total)}
                      </span>
                    </div>
                    <div className="mt-sm flex items-center justify-between gap-2 text-body-md">
                      <span className="text-on-surface">
                        <span className="text-on-surface-variant">Forma: </span>
                        <strong data-forma className="font-semibold">{pedido.pagamento || "A combinar"}</strong>
                      </span>
                      <span
                        data-pago-status={pagoVista}
                        className={`flex-shrink-0 rounded-full px-2.5 py-0.5 text-label-sm font-semibold ${PAGAMENTO_CHIP[pagoVista]}`}
                      >
                        {PAGAMENTO_LABEL[pagoVista]}
                      </span>
                    </div>
                    {pagoVista !== "pago" && valorPagoVista > 0 && (
                      <p data-pago-parte className="num mt-1 text-label-md text-on-surface-variant">
                        Pago {brl(valorPagoVista)} · falta <strong className="text-on-surface">{brl(faltaVista)}</strong>
                      </p>
                    )}
                  </div>
                  {pagoVista !== "pago" && pedido.status !== "Cancelado" && (
                    <button
                      onClick={marcarPagoRapido}
                      className="mt-sm w-full rounded-lg bg-tertiary/15 py-2.5 text-label-md font-semibold text-tertiary"
                    >
                      Marcar como pago
                    </button>
                  )}
                </>
              ) : (
                <>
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
                        aria-label="Valor pago"
                        inputMode="decimal"
                        className="w-full bg-transparent text-body-md outline-none"
                      />
                    </MiniCampo>
                    <div>
                      <label htmlFor="forma-pagamento" className="block text-label-sm text-on-surface-variant">
                        Forma
                      </label>
                      <select
                        id="forma-pagamento"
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
                        aria-pressed={pagoStatus === s}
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
                </>
              )}
            </Secao>
          </div>

          {editando ? (
            <Secao titulo="Observações">
              <textarea
                value={obs}
                onChange={(e) => setObs(e.target.value)}
                rows={2}
                placeholder="Anotações do pedido..."
                className="w-full resize-none rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2 text-body-md outline-none focus:border-primary"
              />
            </Secao>
          ) : (
            pedido.observacao && (
              <Secao titulo="Observações">
                <p data-obs className="whitespace-pre-line rounded-lg bg-surface-container-low px-3 py-2 text-body-md text-on-surface">
                  {pedido.observacao}
                </p>
              </Secao>
            )
          )}

          {erro && (
            <p className="flex items-center gap-1 rounded-lg bg-error-container/40 px-md py-2 text-label-md text-on-error-container">
              <span className="material-symbols-outlined text-[18px]">warning</span>
              {erro}
            </p>
          )}

          {!editando && (
            <>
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

              <div className="space-y-sm">
                {proximo && (
                  <button
                    onClick={avancar}
                    className="w-full rounded-lg bg-primary py-3 text-body-lg font-semibold text-on-primary active:scale-[0.98]"
                  >
                    {proximo.label}
                  </button>
                )}
                {zapCliente && (
                  <button
                    onClick={() => {
                      const link = linkWhatsApp(
                        pedido.telefone ?? "",
                        `Olá, ${pedido.cliente}! Sobre seu pedido #${pedido.numero}: status ${LABEL_STATUS[pedido.status]}, total ${brl(pedido.total)}.`
                      );
                      if (link) window.open(link, "_blank");
                    }}
                    className="w-full rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
                  >
                    Enviar ao cliente
                  </button>
                )}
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
            </>
          )}
        </div>

        {editando && (
          <div
            data-barra-edicao
            className="sticky bottom-0 z-10 mt-auto flex gap-sm border-t border-outline-variant/30 bg-surface px-md py-sm"
          >
            <button
              onClick={cancelarEdicao}
              disabled={gravando}
              className="flex-1 rounded-lg border border-outline-variant py-3 text-body-md font-semibold text-on-surface disabled:opacity-50"
            >
              Cancelar
            </button>
            <button
              onClick={salvar}
              disabled={gravando}
              className="flex-[2] rounded-lg bg-primary py-3 text-body-md font-semibold text-on-primary active:scale-[0.98] disabled:opacity-60"
            >
              {gravando ? "Salvando..." : "Salvar alterações"}
            </button>
          </div>
        )}
      </aside>

      {produtoFicha && linhasFicha.length > 0 && (
        <FichaProdutoPedido
          key={produtoFicha.id}
          produto={produtoFicha}
          linhas={linhasFicha}
          numero={pedido.numero}
          lojas={lojas}
          onVoltar={() => abrirProduto(null)}
        />
      )}
    </div>
  );
}

function Secao({
  titulo,
  acao,
  children,
}: {
  titulo: string;
  acao?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <section>
      <div className="mb-sm flex flex-wrap items-center justify-between gap-x-2 gap-y-1">
        <h3 className="text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
          {titulo}
        </h3>
        {acao ? <div className="flex items-center gap-1.5">{acao}</div> : null}
      </div>
      {children}
    </section>
  );
}
// Botão pequeno ao lado do título da seção (Editar, Copiar comanda).
function BotaoSecao({
  icone,
  marca,
  onClick,
  children,
}: {
  icone: string;
  marca: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      data-acao={marca}
      className="flex items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 text-label-md font-semibold text-primary active:bg-surface-container"
    >
      <span className="material-symbols-outlined text-[16px]">{icone}</span>
      {children}
    </button>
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
