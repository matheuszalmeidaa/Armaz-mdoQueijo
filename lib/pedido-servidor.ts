// Regras do pedido no SERVIDOR: limpa o que chega de fora e decide o que cada
// um pode ver. Nada aqui confia no navegador do cliente.
// NUNCA importar em componente de cliente.

import { texto, UUID_RE } from "./guarda";
import { formatarTelefone, padronizarNome, padronizarNomeLivre } from "./padronizar";

export const STATUS_VALIDOS = ["Novo", "Preparando", "Em rota", "Entregue", "Cancelado"] as const;
const CANAIS = ["Delivery", "PDV", "Atacado"] as const;
const PAGO_STATUS = ["pendente", "pago", "parcial"] as const;

const LIMITE = {
  itens: 200,
  adicionais: 30,
  historico: 200,
  valor: 1_000_000,
};

function numero(v: unknown, max = LIMITE.valor): number {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(Math.min(n, max) * 100) / 100;
}

function quantidade(v: unknown): number | undefined {
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0) return undefined;
  return Math.round(Math.min(n, 100_000) * 1000) / 1000;
}

// Item do pedido: só os campos conhecidos, com tamanho e valores limitados.
export function limparItens(bruto: unknown): Record<string, unknown>[] {
  if (!Array.isArray(bruto)) return [];
  const itens: Record<string, unknown>[] = [];
  for (const b of bruto.slice(0, LIMITE.itens)) {
    if (!b || typeof b !== "object") continue;
    const o = b as Record<string, unknown>;
    const nome = texto(o.nome, 200);
    if (!nome) continue;
    const item: Record<string, unknown> = {
      nome,
      qtd: texto(o.qtd, 40),
      preco: numero(o.preco),
    };
    if (Array.isArray(o.adicionais)) {
      const ad = o.adicionais
        .slice(0, LIMITE.adicionais)
        .map((a) => {
          const x = (a ?? {}) as Record<string, unknown>;
          return { nome: texto(x.nome, 120), preco: numero(x.preco) };
        })
        .filter((a) => a.nome);
      if (ad.length) item.adicionais = ad;
    }
    const produtoId = texto(o.produtoId, 120);
    if (produtoId) item.produtoId = produtoId;
    // De onde o item entrou no carrinho (ex.: "combina-oferta") e, quando veio
    // do "Combina com", de qual produto.
    const origem = texto(o.origem, 24);
    if (/^[a-z][a-z-]{1,23}$/.test(origem)) item.origem = origem;
    const combinaDe = texto(o.combinaDe, 120);
    if (combinaDe && item.origem) item.combinaDe = combinaDe;
    if (o.unidade === "kg" || o.unidade === "un") item.unidade = o.unidade;
    for (const campo of ["qtdNum", "precoUnit", "desconto", "pesoRealG", "baixaQtd"]) {
      if (o[campo] === undefined || o[campo] === null) continue;
      const n = quantidade(o[campo]);
      if (n !== undefined) item[campo] = n;
    }
    itens.push(item);
  }
  return itens;
}

export function limparHistorico(bruto: unknown): { em: number; texto: string }[] {
  if (!Array.isArray(bruto)) return [];
  return bruto
    .slice(-LIMITE.historico)
    .map((h) => {
      const o = (h ?? {}) as Record<string, unknown>;
      const em = Number(o.em);
      return { em: Number.isFinite(em) ? em : Date.now(), texto: texto(o.texto, 300) };
    })
    .filter((h) => h.texto);
}

export type RegistroPedido = Record<string, unknown>;

// Colunas da medição: se o banco ainda não as tiver, o pedido é gravado sem elas.
export const CAMPOS_JORNADA = ["visitante", "sessao"] as const;

// Monta o registro a gravar. `admin` = veio do painel/PDV (com login).
// O cliente da loja NUNCA define status, pagamento ou histórico: o pedido dele
// sempre nasce "Novo", "pendente" e sem valor pago.
export function montarPedido(
  b: Record<string, unknown>,
  admin: boolean
): { registro: RegistroPedido } | { erro: string } {
  const itens = limparItens(b.itens);
  if (!itens.length) return { erro: "pedido sem itens" };

  const numeroPedido = texto(b.numero, 12);
  const canalPedido = CANAIS.find((c) => c === b.canal);
  const statusPedido = STATUS_VALIDOS.find((s) => s === b.status);
  const pagoStatus = PAGO_STATUS.find((s) => s === b.pago_status);

  const registro: RegistroPedido = {
    numero: /^[0-9A-Za-z-]{1,12}$/.test(numeroPedido)
      ? numeroPedido
      : String(8400 + Math.floor(Math.random() * 600)),
    // Nome e telefone sempre no mesmo padrão, mesmo que o navegador mande de
    // outro jeito: pedido do cliente só com letras e iniciais maiúsculas; do
    // painel/atacado pode ter número e "&" (nome de empresa).
    cliente:
      (!admin && canalPedido !== "Atacado"
        ? padronizarNome(texto(b.cliente, 120))
        : padronizarNomeLivre(texto(b.cliente, 120))) || "Cliente",
    telefone: formatarTelefone(texto(b.telefone, 30)) || null,
    canal: admin
      ? canalPedido ?? "Delivery"
      : canalPedido === "Atacado"
        ? "Atacado"
        : "Delivery",
    modo: b.modo === "retirada" ? "retirada" : "entrega",
    entrega: texto(b.entrega, 600).replace(/\s+/g, " ").trim() || null,
    pagamento: texto(b.pagamento, 120) || null,
    itens,
    total: numero(b.total),
    status: admin ? statusPedido ?? "Novo" : "Novo",
    agendado: Boolean(b.agendado),
    pago: admin ? Boolean(b.pago) : false,
    pago_status: admin ? pagoStatus ?? "pendente" : "pendente",
    valor_pago: admin ? numero(b.valor_pago) : 0,
    observacao: texto(b.observacao, 1000) || null,
    historico: admin
      ? limparHistorico(b.historico)
      : [{ em: Date.now(), texto: "Pedido criado" }],
  };
  // Códigos anônimos do aparelho (medição da loja): ligam o pedido à visita.
  for (const campo of CAMPOS_JORNADA) {
    const v = texto(b[campo], 40);
    if (/^[a-z0-9-]{16,40}$/i.test(v)) registro[campo] = v;
  }
  // O aparelho pode mandar o id que já usou (para o link/WhatsApp baterem).
  if (typeof b.id === "string" && UUID_RE.test(b.id)) registro.id = b.id.toLowerCase();
  return { registro };
}

// Campos que o painel pode alterar num pedido existente.
export function montarAlteracao(b: Record<string, unknown>): RegistroPedido {
  const patch: RegistroPedido = {};
  const status = STATUS_VALIDOS.find((s) => s === b.status);
  if (status) patch.status = status;
  if (typeof b.pago === "boolean") patch.pago = b.pago;
  const pagoStatus = PAGO_STATUS.find((s) => s === b.pago_status);
  if (pagoStatus) patch.pago_status = pagoStatus;
  if (b.valor_pago !== undefined) patch.valor_pago = numero(b.valor_pago);
  if (typeof b.observacao === "string") patch.observacao = texto(b.observacao, 1000);
  if (Array.isArray(b.itens)) patch.itens = limparItens(b.itens);
  if (b.total !== undefined) patch.total = numero(b.total);
  if (typeof b.pagamento === "string") patch.pagamento = texto(b.pagamento, 120);
  if (Array.isArray(b.historico)) patch.historico = limparHistorico(b.historico);
  return patch;
}

// O que QUALQUER pessoa com o link de acompanhamento vê: só o andamento.
// Sem nome, telefone, endereço, itens nem valores.
export function pedidoPublico(r: Record<string, unknown>) {
  return {
    id: r.id,
    numero: r.numero,
    canal: r.canal,
    modo: r.modo,
    status: r.status,
    agendado: Boolean(r.agendado),
    criado_em: r.criado_em,
    // Campos exigidos pelo formato das telas, vazios de propósito.
    cliente: "",
    telefone: null,
    entrega: null,
    pagamento: null,
    itens: [],
    total: 0,
    historico: [],
  };
}
