// Leitura e gravação do catálogo no banco (tabela `produtos`), usadas pelas
// rotas do servidor. NUNCA importar em componente de cliente.

import { getSupabaseAdmin } from "./supabase-admin";

const ID = "principal";
export type Db = NonNullable<ReturnType<typeof getSupabaseAdmin>>;
export type ProdutoBanco = { id: string; nome?: string; categoria?: string; tipo?: string; preco?: number };
export type LinhaCatalogo = { app_id: string; dados: ProdutoBanco; cfg: Record<string, unknown> | null; ordem: number };

// O PostgREST devolve no máximo 1000 linhas por consulta: lê em páginas para o
// catálogo nunca vir cortado, por maior que fique.
export async function lerLinhas(db: Db): Promise<LinhaCatalogo[]> {
  const linhas: LinhaCatalogo[] = [];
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
    const lote = (data as LinhaCatalogo[] | null) ?? [];
    linhas.push(...lote);
    if (lote.length < PAGINA) break;
  }
  return linhas;
}

export function linhaDe(p: ProdutoBanco, ordem: number) {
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
export async function espelhar(db: Db) {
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
