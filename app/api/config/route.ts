import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, SEM_CACHE } from "@/lib/guarda";

export const dynamic = "force-dynamic";

const ID = "principal";

// O que a loja do cliente NÃO recebe: a lista de cupons (com os códigos) — o
// cliente confere um cupom digitado em /api/cupom, um por vez — e os números
// de gestão da loja (meta de vendas e ticket médio), que só interessam ao painel.
function parteParaCliente(dados: Record<string, unknown>) {
  const { metaDiaria: _meta, ticketAntes: _ticket, ...resto } = dados;
  void _meta;
  void _ticket;
  // O cliente só fica sabendo SE há cupom ativo (para o campo aparecer ou não).
  const temCupom =
    Array.isArray(dados.cupons) &&
    dados.cupons.some((c) => c && typeof c === "object" && (c as { ativo?: unknown }).ativo === true);
  return { ...resto, cupons: [], temCupom };
}

// GET /api/config — regras da loja.
//   /api/config            → parte pública (horários, frete, redes, vitrine...)
//   /api/config?completo=1 → tudo, só para o painel (com login)
export async function GET(request: Request) {
  const completo = new URL(request.url).searchParams.get("completo") === "1";
  if (completo) {
    const g = await exigirAdmin(request);
    if (!g.ok) return g.resposta;
  }

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ dados: null, semBanco: true });

  const { data, error } = await db
    .from("config_app")
    .select("dados")
    .eq("id", ID)
    .maybeSingle();

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // Sem linha ainda → dados null (o app usa o padrão até o primeiro salvar).
  const dados = (data?.dados ?? null) as Record<string, unknown> | null;
  if (completo)
    return NextResponse.json({ dados, completo: true }, { headers: SEM_CACHE });
  return NextResponse.json({ dados: dados ? parteParaCliente(dados) : null });
}

// PUT /api/config — o painel salva a config. Upsert numa única linha.
export async function PUT(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b?.dados || typeof b.dados !== "object" || Array.isArray(b.dados))
    return NextResponse.json({ error: "dados ausentes" }, { status: 400 });

  const { error } = await db
    .from("config_app")
    .upsert({ id: ID, dados: b.dados, atualizado_em: new Date().toISOString() });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
