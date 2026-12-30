// Helpers de UI compartilhados entre Recebimento (Kanban) e Pedidos (lista).
// Sem JSX — só constantes e funções puras.

import { entregaEmIlheus } from "./regras";
import type { PedidoLive, StatusLive, ItemLive } from "./pedidos-store";

export const LABEL_STATUS: Record<StatusLive, string> = {
  Novo: "Novo",
  Preparando: "Separado",
  "Em rota": "Em rota",
  Entregue: "Entregue",
  Cancelado: "Cancelado",
};

export const STATUS_CHIP: Record<StatusLive, string> = {
  Novo: "bg-error-container text-on-error-container",
  Preparando: "bg-warning-amber/20 text-secondary",
  "Em rota": "bg-primary-container/15 text-primary",
  Entregue: "bg-tertiary-container/40 text-tertiary",
  Cancelado: "bg-surface-container text-on-surface-variant line-through",
};

export const COLUNAS = [
  "ATACADO",
  "RETIRADA",
  "ILHÉUS (SÁBADO)",
  "PEDIDO NOVO",
  "SEPARADO",
  "EM ROTA",
  "ENTREGUE",
] as const;
export type Coluna = (typeof COLUNAS)[number];

// A qual coluna operacional o pedido pertence.
export function colunaDe(p: PedidoLive): Coluna {
  if (p.status === "Entregue") return "ENTREGUE";
  if (p.canal === "Atacado") return "ATACADO";
  if (p.modo === "retirada") return "RETIRADA";
  // Ilhéus e região: entrega junta no sábado de manhã; ficam numa coluna só.
  if (entregaEmIlheus(p.entrega, p.modo)) return "ILHÉUS (SÁBADO)";
  if (p.status === "Novo") return "PEDIDO NOVO";
  if (p.status === "Preparando") return "SEPARADO";
  if (p.status === "Em rota") return "EM ROTA";
  return "PEDIDO NOVO";
}

export function tipoDe(p: PedidoLive): "Atacado" | "Retirada" | "Delivery" {
  if (p.canal === "Atacado") return "Atacado";
  if (p.modo === "retirada") return "Retirada";
  return "Delivery";
}

// Tipo para MOSTRAR e FILTRAR na lista de pedidos. Diferente de tipoDe (que
// decide o fluxo): aqui a venda de balcão do PDV não se mistura com a retirada
// pedida pelo site.
export type TipoLista = "Delivery" | "Retirada" | "Balcão" | "Atacado";
export function tipoLista(p: PedidoLive): TipoLista {
  if (p.canal === "Atacado") return "Atacado";
  if (p.canal === "PDV") return "Balcão";
  return p.modo === "retirada" ? "Retirada" : "Delivery";
}
export const ICONE_TIPO: Record<TipoLista, string> = {
  Delivery: "local_shipping",
  Retirada: "storefront",
  Balcão: "point_of_sale",
  Atacado: "inventory_2",
};

// Períodos da lista de pedidos.
export type Periodo = "Hoje" | "Ontem" | "7 dias" | "Tudo";
export function noPeriodo(ms: number, periodo: Periodo): boolean {
  if (periodo === "Tudo") return true;
  const inicioHoje = new Date();
  inicioHoje.setHours(0, 0, 0, 0);
  const dia = 24 * 60 * 60 * 1000;
  const h = inicioHoje.getTime();
  if (periodo === "Hoje") return ms >= h;
  if (periodo === "Ontem") return ms >= h - dia && ms < h;
  return ms >= h - 6 * dia; // 7 dias, contando hoje
}

// O pedido veio de um anúncio? (o código do anúncio fica na observação)
export function anuncioDe(p: PedidoLive): string | null {
  const m = /Anúncio:\s*([^\s|]+)/.exec(p.observacao ?? "");
  return m ? m[1] : null;
}

// Próximo passo do fluxo conforme o TIPO do pedido. Retirada/Atacado não passam
// por "Em rota" — vão de Separado direto para concluído.
export function proximoPasso(
  p: PedidoLive
): { status: StatusLive; label: string } | null {
  const t = tipoDe(p);
  if (p.status === "Novo")
    return { status: "Preparando", label: "Marcar como separado" };
  if (p.status === "Preparando") {
    if (t === "Delivery") return { status: "Em rota", label: "Enviar para rota" };
    if (t === "Retirada")
      return { status: "Entregue", label: "Marcar como retirado" };
    return { status: "Entregue", label: "Marcar como concluído" }; // Atacado
  }
  if (p.status === "Em rota")
    return { status: "Entregue", label: "Marcar como entregue" };
  return null;
}

export function ehHoje(ms: number): boolean {
  const d = new Date(ms);
  const h = new Date();
  return (
    d.getFullYear() === h.getFullYear() &&
    d.getMonth() === h.getMonth() &&
    d.getDate() === h.getDate()
  );
}

export function dataHora(ms: number): string {
  const hora = new Date(ms).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
  if (ehHoje(ms)) return `Hoje • ${hora}`;
  const dia = new Date(ms).toLocaleDateString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
  });
  return `${dia} • ${hora}`;
}

export function dataHoraCompleta(ms: number): string {
  return new Date(ms).toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export type Pagamento = "pago" | "parcial" | "pendente";
export function pagamentoDe(p: PedidoLive): Pagamento {
  return p.pagoStatus ?? (p.pago ? "pago" : "pendente");
}
export const PAGAMENTO_CHIP: Record<Pagamento, string> = {
  pago: "bg-tertiary-container/40 text-tertiary",
  parcial: "bg-warning-amber/20 text-secondary",
  pendente: "bg-error-container text-on-error-container",
};
export const PAGAMENTO_LABEL: Record<Pagamento, string> = {
  pago: "Pago",
  parcial: "Parcial",
  pendente: "Pendente",
};

// Prévia inteligente dos itens: mostra até `max` e resume o resto.
export function resumoItens(
  itens: ItemLive[],
  max = 3
): { linhas: string[]; extra: number } {
  const linhas = itens.slice(0, max).map((it) => `${it.nome} — ${it.qtd}`);
  return { linhas, extra: Math.max(0, itens.length - max) };
}

// ---------- Total do pedido ----------
// O pedido guarda o total já com a taxa de entrega e os descontos do
// fechamento (Pix, cupom). A diferença entre o total e a soma dos produtos é
// esse "ajuste": positivo = entrega maior que os descontos; negativo = o
// contrário. Quem mostra a lista de produtos mostra também esta linha, para a
// conta fechar na tela e no papel.
const centavos = (n: number) => Math.round(n * 100) / 100;

export function somaDosItens(itens: { preco: number }[]): number {
  return centavos(itens.reduce((s, it) => s + (Number(it.preco) || 0), 0));
}

export function ajusteDoPedido(p: { total: number; itens: { preco: number }[] }): number {
  return centavos((Number(p.total) || 0) - somaDosItens(p.itens));
}

export function rotuloAjuste(p: { modo: "entrega" | "retirada" }, ajuste: number): string {
  if (p.modo === "entrega") return "Entrega e descontos";
  return ajuste < 0 ? "Descontos" : "Acréscimos";
}

// --- "Combina com": itens que o cliente não tinha escolhido e aceitou da sugestão ---

/** O item entrou no pedido pela sugestão do sistema ("Combina com")? */
export const veioDoCombina = (it: { origem?: string }): boolean => !!it.origem && it.origem.startsWith("combina");

/** Em que momento a sugestão foi aceita. */
export const ONDE_COMBINA: Record<string, string> = {
  "combina-produto": "na página do produto",
  "combina-carrinho": "no carrinho",
  "combina-oferta": "na oferta ao adicionar",
};

/** Quanto do pedido veio do "Combina com": nº de itens e valor somado. */
export function combinaDoPedido(itens: { origem?: string; preco: number }[]): { itens: number; valor: number } {
  let n = 0;
  let valor = 0;
  for (const it of itens) {
    if (veioDoCombina(it)) {
      n += 1;
      valor += it.preco;
    }
  }
  return { itens: n, valor: Math.round(valor * 100) / 100 };
}
