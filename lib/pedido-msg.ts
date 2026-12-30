// Monta a mensagem do pedido para enviar ao WhatsApp da loja e o link wa.me.
// É assim que o pedido "chega na loja" hoje (sem backend).

import type { DadosCheckout } from "./cart";
import { getZona } from "./regras";

const brl = (v: number) =>
  v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

const PAG_LABEL: Record<string, string> = {
  pix: "Pix",
  cartao: "Cartão (maquineta)",
  dinheiro: "Dinheiro",
};

function telFmt(t?: string) {
  const d = (t ?? "").replace(/\D/g, "");
  if (d.length < 10) return t ?? "";
  const cel = d.length === 11;
  return `(${d.slice(0, 2)}) ${d.slice(2, cel ? 7 : 6)}-${d.slice(cel ? 7 : 6)}`;
}

export function formatarEndereco(d: DadosCheckout): string {
  if (d.modo === "retirada") return "";
  const linha1 = [d.rua, d.numero].filter(Boolean).join(", ");
  const base = [linha1, d.complemento, d.bairro].filter(Boolean).join(" — ");
  const ref = d.referencia ? ` (ref: ${d.referencia})` : "";
  const zona = getZona(d.zonaId);
  const regiao = zona ? ` — ${zona.nome}` : "";
  const cep = d.cep && /^\d{8}$/.test(d.cep) ? ` · CEP ${d.cep.slice(0, 5)}-${d.cep.slice(5)}` : "";
  return ((base + ref).trim() || (d.endereco ?? "")) + regiao + cep;
}

type ItemMsg = {
  nome: string;
  qtd: string;
  preco: number;
  adicionais?: { nome: string; preco: number }[];
};

// Linha do item + sub-linhas dos adicionais (complementos) escolhidos. A
// quantidade vai entre asteriscos: no WhatsApp aparece em negrito, que é o que
// quem separa o pedido procura primeiro.
function linhasItem(it: ItemMsg): string[] {
  const out = [`• *${String(it.qtd).trim()}* · ${it.nome} — ${brl(it.preco)}`];
  (it.adicionais ?? []).forEach((a) =>
    out.push(`   ↳ + ${a.nome} (${brl(a.preco)})`)
  );
  return out;
}

type Args = {
  numero: string;
  dados: DadosCheckout;
  itens: ItemMsg[];
  resumo: {
    subtotal: number;
    frete: number;
    descontoPix: number;
    descontoCupom: number;
    total: number;
    cupom?: { codigo: string } | null;
  };
  pixChave?: string;
  lojaRetiradaNome?: string;
  agendado?: boolean;
  origem?: string | null; // código do anúncio que trouxe o cliente (?a=)
  taxaAConferir?: boolean; // bairro fora da tabela de entrega
};

export function mensagemPedido(a: Args): string {
  const d = a.dados;
  const R = a.resumo;
  const agora = new Date().toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
  const L: string[] = [];

  L.push("*ARMAZÉM DO QUEIJO*");
  L.push(`Pedido *#${a.numero}* · ${agora}`);
  if (a.agendado)
    L.push(
      `*PEDIDO FORA DO HORÁRIO — combinar a ${d.modo === "retirada" ? "retirada" : "entrega"}*`
    );
  L.push("");

  // Cliente
  L.push(`*Cliente:* ${d.nome ?? "Cliente"}`);
  if (d.telefone) L.push(`*Telefone:* ${telFmt(d.telefone)}`);
  L.push("");

  // Itens
  L.push("*Itens*");
  a.itens.forEach((it) => L.push(...linhasItem(it)));
  L.push("");

  // Entrega ou retirada
  if (d.modo === "retirada") {
    L.push("*Retirada na loja*");
  } else {
    L.push("*Entrega*");
    L.push(formatarEndereco(d));
    if (d.geoLink) L.push(`Localização: ${d.geoLink}`);
    const avisoZona = getZona(d.zonaId)?.aviso;
    if (avisoZona) L.push(`*Atenção:* ${avisoZona}`);
  }
  L.push("");

  // Pagamento
  L.push(`*Pagamento:* ${PAG_LABEL[d.pagamento ?? "pix"]}`);
  if (d.pagamento === "dinheiro" && d.trocoPara && d.trocoPara > 0) {
    L.push(`Troco para ${brl(d.trocoPara)} (levar ${brl(Math.max(0, d.trocoPara - R.total))})`);
  }
  if (d.pagamento === "pix" && a.pixChave) L.push(`Chave Pix: ${a.pixChave}`);
  L.push("");

  // Valores
  L.push(`Subtotal: ${brl(R.subtotal)}`);
  if (d.modo !== "retirada")
    L.push(
      `Entrega: ${R.frete > 0 ? brl(R.frete) : "Grátis"}` +
        (a.taxaAConferir ? " (bairro fora da tabela — conferir taxa)" : "")
    );
  if (R.descontoPix > 0) L.push(`Desconto Pix: -${brl(R.descontoPix)}`);
  if (R.descontoCupom > 0)
    L.push(`Cupom ${R.cupom?.codigo ?? ""}: -${brl(R.descontoCupom)}`);
  L.push(`*Total: ${brl(R.total)}*`);
  if (a.origem) L.push("", `(cód. ${a.origem})`);

  return L.join("\n");
}

export function linkWhatsApp(numero: string, texto: string): string | null {
  const zap = (numero || "").replace(/\D/g, "");
  if (!zap) return null;
  return `https://wa.me/55${zap}?text=${encodeURIComponent(texto)}`;
}

// WhatsApp sem destinatário: abre o app e o lojista escolhe o contato (motoboy).
export function linkWhatsAppLivre(texto: string): string {
  return `https://wa.me/?text=${encodeURIComponent(texto)}`;
}

// Comanda a partir de um pedido já registrado (para motoboy / impressão).
type PedidoComanda = {
  numero: string;
  cliente: string;
  telefone?: string;
  modo: "entrega" | "retirada";
  entrega: string;
  pagamento: string;
  itens: ItemMsg[];
  total: number;
  agendado?: boolean;
};

export function comandaPedidoLive(p: PedidoComanda): string {
  const L: string[] = [];
  L.push("*ARMAZÉM DO QUEIJO*");
  L.push(`Comanda *#${p.numero}*`);
  if (p.agendado) L.push("*PEDIDO FORA DO HORÁRIO — combinar*");
  L.push("");
  L.push(`*Cliente:* ${p.cliente}`);
  if (p.telefone) L.push(`*Telefone:* ${telFmt(p.telefone)}`);
  L.push(
    p.modo === "retirada"
      ? "*Retirada na loja*"
      : `*Entrega:* ${p.entrega}`
  );
  L.push("");
  L.push("*Itens*");
  p.itens.forEach((it) => L.push(...linhasItem(it)));
  L.push("");
  // Entrega e descontos: a diferença entre o total e a soma dos produtos.
  const produtos = Math.round(p.itens.reduce((t, it) => t + it.preco, 0) * 100) / 100;
  const ajuste = Math.round((p.total - produtos) * 100) / 100;
  if (ajuste !== 0) {
    L.push(`Produtos: ${brl(produtos)}`);
    L.push(
      `${p.modo === "entrega" ? "Entrega e descontos" : ajuste < 0 ? "Descontos" : "Acréscimos"}: ${
        ajuste < 0 ? "- " : ""
      }${brl(Math.abs(ajuste))}`
    );
  }
  L.push(`*Pagamento:* ${p.pagamento}`);
  L.push(`*Total: ${brl(p.total)}*`);
  return L.join("\n");
}
