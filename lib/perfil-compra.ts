// Perfil de compra de um cliente, tirado dos pedidos dele. Funções puras: a loja
// usa com os pedidos do aparelho (para escolher o "Leve também") e o painel usa
// com os pedidos do telefone (para o lojista ver quem é quem).
//
// - Fiel: a maior parte do que compra já tinha comprado antes.
// - Explorador: quase sempre leva coisa que nunca levou.
// - Misto: no meio do caminho.
// - Novo: menos de 2 compras, ainda não dá pra dizer.

export type Estilo = "novo" | "fiel" | "explorador" | "misto";

export const ESTRATEGIAS_SUGESTAO = ["combina", "secao", "habitual", "novidade"] as const;
export type EstrategiaSugestao = (typeof ESTRATEGIAS_SUGESTAO)[number];

export function estiloDeCompra(cestas: string[][]): { estilo: Estilo; repeticao: number } {
  const validas = cestas.filter((c) => c.length > 0);
  if (validas.length < 2) return { estilo: "novo", repeticao: 0 };
  const visto = new Set(validas[0]);
  let repetidos = 0;
  let total = 0;
  for (const c of validas.slice(1)) {
    for (const id of c) {
      total++;
      if (visto.has(id)) repetidos++;
    }
    for (const id of c) visto.add(id);
  }
  const repeticao = total ? repetidos / total : 0;
  const estilo: Estilo = repeticao >= 0.6 ? "fiel" : repeticao <= 0.3 ? "explorador" : "misto";
  return { estilo, repeticao };
}

type PedidoBase = {
  status?: string;
  criadoEm: number;
  total: number;
  itens: { produtoId?: string; sugestao?: string; preco?: number }[];
};

export type PerfilCliente = {
  estilo: Estilo;
  repeticao: number; // 0..1 — quanto do que leva já tinha levado
  compras: number;
  ticketMedio: number;
  comSugestao: number; // compras com pelo menos 1 item do "Leve também"
  valorSugestoes: number; // R$ que entrou pelo "Leve também"
};

export function perfilDoCliente(pedidos: PedidoBase[]): PerfilCliente {
  const compras = pedidos
    .filter((p) => p.status !== "Cancelado")
    .sort((a, b) => a.criadoEm - b.criadoEm);
  const cestas = compras.map((p) =>
    Array.from(
      new Set(p.itens.map((i) => i.produtoId).filter((x): x is string => typeof x === "string"))
    )
  );
  const { estilo, repeticao } = estiloDeCompra(cestas);
  let comSugestao = 0;
  let valorSugestoes = 0;
  for (const p of compras) {
    const sug = p.itens.filter((i) => i.sugestao);
    if (sug.length) comSugestao++;
    valorSugestoes += sug.reduce((s, i) => s + (Number(i.preco) || 0), 0);
  }
  const gasto = compras.reduce((s, p) => s + (Number(p.total) || 0), 0);
  return {
    estilo,
    repeticao,
    compras: compras.length,
    ticketMedio: compras.length ? gasto / compras.length : 0,
    comSugestao,
    valorSugestoes,
  };
}

export const ROTULO_ESTILO: Record<Estilo, string> = {
  novo: "Novo",
  fiel: "Fiel",
  explorador: "Explorador",
  misto: "Misto",
};
