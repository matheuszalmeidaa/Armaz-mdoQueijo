import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ehAdmin, ipDe, limitar, texto } from "@/lib/guarda";

export const dynamic = "force-dynamic";

// POST /api/eventos — a loja manda, em lotes, os passos anônimos da jornada do
// cliente (viu produto, pôs no carrinho, chegou ao endereço…). Rota pública de
// escrita, então tudo é conferido aqui: tipos conhecidos, tamanhos limitados e
// nenhum campo livre além de busca e mensagem de erro (curtos). Nome, telefone
// e endereço nunca fazem parte de um evento.
//
// Falha de gravação nunca vira erro para o cliente: a loja segue igual.

const TIPOS = new Set([
  "visita",
  "ver_produto",
  "busca",
  "add",
  "tira",
  "carrinho",
  "etapa",
  "oferta",
  "pedido",
  "erro",
]);
const ETAPAS = new Set(["carrinho", "identificacao", "endereco", "revisao"]);
const ID_ANONIMO = /^[a-z0-9-]{16,40}$/i;
const ID_PRODUTO = /^[a-z0-9][a-z0-9-_]{0,119}$/i;
const ORIGEM = /^[a-z0-9][a-z0-9 .:_-]{0,39}$/i;
const MAX_POR_LOTE = 60;
const SEIS_HORAS = 6 * 60 * 60 * 1000;
const TREZE_MESES = 400 * 24 * 60 * 60 * 1000;

// A etapa do banco ainda não foi rodada: para de tentar por um tempo.
let semTabelaAte = 0;

const numero = (v: unknown, max: number): number | null => {
  const n = Number(v);
  if (v === undefined || v === null || !Number.isFinite(n) || n < 0) return null;
  return Math.min(n, max);
};

const idProduto = (v: unknown): string | null => {
  const t = texto(v, 120);
  return ID_PRODUTO.test(t) ? t : null;
};

// Sequências longas de dígitos (um telefone digitado na busca, por engano) não
// são guardadas.
const semNumerosLongos = (t: string) => t.replace(/\d{7,}/g, "…");

function limparDados(tipo: string, bruto: unknown): Record<string, unknown> | null {
  if (!bruto || typeof bruto !== "object") return null;
  const d = bruto as Record<string, unknown>;
  const saida: Record<string, unknown> = {};
  if (tipo === "carrinho" && Array.isArray(d.itens)) {
    saida.itens = d.itens
      .slice(0, 40)
      .map((i) => {
        const o = (i ?? {}) as Record<string, unknown>;
        return {
          p: idProduto(o.p),
          n: texto(o.n, 120),
          q: numero(o.q, 100_000) ?? 1,
          v: numero(o.v, 1_000_000) ?? 0,
        };
      })
      .filter((i) => i.p);
  }
  if (tipo === "add" || tipo === "oferta") {
    const de = idProduto(d.de);
    if (de) saida.de = de;
  }
  if (tipo === "oferta" && Array.isArray(d.pares)) {
    saida.pares = d.pares.slice(0, 5).map(idProduto).filter(Boolean);
  }
  if (tipo === "pedido") {
    const modo = texto(d.modo, 12);
    if (modo === "entrega" || modo === "retirada") saida.modo = modo;
  }
  return Object.keys(saida).length ? saida : null;
}

export async function POST(request: Request) {
  const vazio = new NextResponse(null, { status: 204 });
  if (!limitar(`eventos:${ipDe(request)}`, 90, 60_000).ok)
    return new NextResponse(null, { status: 429 });
  if (Number(request.headers.get("content-length") ?? 0) > 80_000)
    return new NextResponse(null, { status: 413 });
  if (Date.now() < semTabelaAte) return vazio;

  const b = (await request.json().catch(() => null)) as Record<string, unknown> | null;
  if (!b || typeof b !== "object") return new NextResponse(null, { status: 400 });
  const visitante = texto(b.v, 40);
  const sessao = texto(b.s, 40);
  if (!ID_ANONIMO.test(visitante) || !ID_ANONIMO.test(sessao) || !Array.isArray(b.e))
    return new NextResponse(null, { status: 400 });

  const db = getSupabaseAdmin();
  if (!db) return vazio;

  // Quem está logado no painel é da equipe: fica marcado para não entrar na conta.
  const equipe = await ehAdmin(request);
  const servidor = Date.now();
  const relogioCliente = Number(b.agora);

  const linhas: Record<string, unknown>[] = [];
  for (const bruto of b.e.slice(0, MAX_POR_LOTE)) {
    if (!bruto || typeof bruto !== "object") continue;
    const e = bruto as Record<string, unknown>;
    const tipo = texto(e.tipo, 20);
    if (!TIPOS.has(tipo)) continue;
    // Hora do servidor, descontado há quanto tempo o evento aconteceu no aparelho.
    const atraso =
      Number.isFinite(relogioCliente) && Number.isFinite(Number(e.em))
        ? Math.min(Math.max(relogioCliente - Number(e.em), 0), SEIS_HORAS)
        : 0;
    const origem = texto(e.origem, 40);
    const etapa = texto(e.etapa, 20);
    const livre =
      tipo === "busca"
        ? semNumerosLongos(texto(e.texto, 60))
        : tipo === "erro"
          ? semNumerosLongos(texto(e.texto, 200))
          : tipo === "visita"
            ? texto(e.texto, 80).split("?")[0]
            : "";
    linhas.push({
      em: new Date(servidor - atraso).toISOString(),
      visitante,
      sessao,
      tipo,
      produto: idProduto(e.produto),
      origem: ORIGEM.test(origem) ? origem : null,
      etapa: ETAPAS.has(etapa) ? etapa : null,
      valor: numero(e.valor, 1_000_000),
      qtd: numero(e.qtd, 100_000),
      ms: numero(e.ms, 86_400_000),
      texto: livre || null,
      dados: limparDados(tipo, e.dados),
      equipe,
    });
  }
  if (!linhas.length) return vazio;

  const { error } = await db.from("eventos").insert(linhas);
  if (error && /does not exist|Could not find|schema cache/i.test(error.message))
    semTabelaAte = Date.now() + 10 * 60 * 1000;

  // De vez em quando, apaga o que tem mais de 13 meses.
  if (!error && Math.random() < 0.002)
    await db.from("eventos").delete().lt("em", new Date(servidor - TREZE_MESES).toISOString());

  return vazio;
}
