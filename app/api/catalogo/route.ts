import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, texto } from "@/lib/guarda";
import { aplicarCuradoria } from "@/lib/curadoria";
import type { Produto as ProdutoCatalogo } from "@/lib/catalogo";

export const dynamic = "force-dynamic";

const ID = "principal";
type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
type Produto = { id: string; nome?: string; categoria?: string; tipo?: string; preco?: number };
type Row = { app_id: string; dados: Produto; cfg: Record<string, unknown> | null; ordem: number };

// O PostgREST devolve no máximo 1000 linhas por consulta: lê em páginas para o
// catálogo nunca vir cortado, por maior que fique.
async function lerLinhas(db: Db): Promise<Row[]> {
  const linhas: Row[] = [];
  const PAGINA = 1000;
  for (let de = 0; de < 20000; de += PAGINA) {
    const { data, error } = await db
      .from("produtos")
      .select("app_id, dados, cfg, ordem")
      .not("app_id", "is", null)
      .order("ordem", { ascending: true })
      .order("app_id", { ascending: true })
      .range(de, de + PAGINA - 1);
    if (error) throw new Error(error.message);
    const lote = (data as Row[] | null) ?? [];
    linhas.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return linhas;
}

function linhaDe(p: Produto, ordem: number) {
  return {
    app_id: p.id,
    nome: p.nome ?? "Produto",
    categoria: p.categoria ?? null,
    preco_venda: p.tipo === "unidade" ? Number(p.preco) || null : null,
    dados: p,
    ordem,
    ativo: true,
  };
}

// Cópia de reserva do catálogo inteiro (JSON) — refeita a partir da tabela.
async function espelhar(db: Db) {
  try {
    const linhas = await lerLinhas(db);
    const cfg: Record<string, unknown> = {};
    for (const r of linhas) if (r.cfg && r.app_id) cfg[r.app_id] = r.cfg;
    await db.from("catalogo_app").upsert({
      id: ID,
      produtos: linhas.map((r) => r.dados).filter(Boolean),
      cfg,
      atualizado_em: new Date().toISOString(),
    });
  } catch {
    // a reserva é um extra: falhar aqui não desfaz o que já foi salvo
  }
}

// GET /api/catalogo — lê os produtos (linhas da tabela `produtos`).
// Migra do catalogo_app (JSON) automaticamente na primeira vez.
export async function GET() {
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ produtos: null, cfg: {}, semBanco: true });

  let linhas: Row[];
  try {
    linhas = await lerLinhas(db);

    if (linhas.length === 0) {
      // Migração: copia o catálogo JSON antigo para a tabela relacional.
      const { data: app } = await db
        .from("catalogo_app")
        .select("produtos, cfg")
        .eq("id", ID)
        .maybeSingle();
      const produtos = (app?.produtos as Produto[] | null) ?? [];
      const cfg = (app?.cfg as Record<string, Record<string, unknown>>) ?? {};
      if (Array.isArray(produtos) && produtos.length) {
        await db.from("produtos").upsert(
          produtos.map((p, i) => ({ ...linhaDe(p, i), cfg: cfg[p.id] ?? {} })),
          { onConflict: "app_id" }
        );
        linhas = await lerLinhas(db);
      }
    }
  } catch (e) {
    // Erro de leitura NUNCA vira "catálogo vazio": a tela mantém o que já tinha.
    return NextResponse.json(
      { error: e instanceof Error ? e.message : "falha ao ler o catálogo" },
      { status: 500 }
    );
  }

  const produtos = linhas.map((r) => r.dados).filter(Boolean);
  const cfg: Record<string, unknown> = {};
  for (const r of linhas) if (r.cfg && r.app_id) cfg[r.app_id] = r.cfg;
  // O que o lojista ainda não preencheu vem da curadoria da casa (combina com,
  // fabricante, origem…). O que está no cadastro sempre ganha.
  return NextResponse.json(aplicarCuradoria(produtos as unknown as ProdutoCatalogo[], cfg));
}

// PUT /api/catalogo — o painel SALVA produtos: { produtos: [...], cfg: {id: {...}} }.
// Grava/atualiza SÓ os produtos enviados. Nunca apaga os outros — excluir é
// sempre um pedido explícito (DELETE), um produto por vez. Assim uma tela
// desatualizada ou uma falha de rede não consegue esvaziar o catálogo.
export async function PUT(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b || !Array.isArray(b.produtos) || b.produtos.length === 0)
    return NextResponse.json({ error: "produtos ausentes" }, { status: 400 });
  if (b.produtos.length > 2000)
    return NextResponse.json({ error: "muitos produtos de uma vez" }, { status: 413 });

  const produtos = (b.produtos as Produto[]).filter(
    (p) => p && typeof p.id === "string" && p.id.trim() && p.id.length <= 160
  );
  if (!produtos.length)
    return NextResponse.json({ error: "produtos sem id" }, { status: 400 });
  const cfg = (b.cfg && typeof b.cfg === "object" ? b.cfg : {}) as Record<
    string,
    Record<string, unknown>
  >;

  // Posição na vitrine: quem já existe mantém a sua; produto novo vai para o fim.
  const { data: atuais, error: erroLeitura } = await db
    .from("produtos")
    .select("app_id, ordem")
    .not("app_id", "is", null)
    .order("ordem", { ascending: false })
    .limit(20000);
  if (erroLeitura)
    return NextResponse.json({ error: erroLeitura.message }, { status: 500 });
  const ordemDe = new Map<string, number>();
  let maior = -1;
  for (const r of (atuais ?? []) as { app_id: string; ordem: number | null }[]) {
    const o = Number(r.ordem) || 0;
    ordemDe.set(r.app_id, o);
    if (o > maior) maior = o;
  }

  // Com config enviada: grava produto + config. Sem config: grava só o produto
  // e a config que já existe no banco fica intacta.
  const comCfg: Record<string, unknown>[] = [];
  const semCfg: Record<string, unknown>[] = [];
  for (const p of produtos) {
    const ordem = ordemDe.get(p.id) ?? ++maior;
    const linha = linhaDe(p, ordem);
    if (cfg[p.id] && typeof cfg[p.id] === "object") comCfg.push({ ...linha, cfg: cfg[p.id] });
    else semCfg.push(linha);
  }
  for (const grupo of [comCfg, semCfg]) {
    for (let i = 0; i < grupo.length; i += 200) {
      const { error } = await db
        .from("produtos")
        .upsert(grupo.slice(i, i + 200), { onConflict: "app_id" });
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    }
  }

  await espelhar(db);
  return NextResponse.json({ ok: true, salvos: produtos.length });
}

// DELETE /api/catalogo?id=<id do produto> — o painel exclui UM produto.
export async function DELETE(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const id = texto(new URL(request.url).searchParams.get("id"), 160);
  if (!id) return NextResponse.json({ error: "id ausente" }, { status: 400 });

  const { error } = await db.from("produtos").delete().eq("app_id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await espelhar(db);
  return NextResponse.json({ ok: true });
}
