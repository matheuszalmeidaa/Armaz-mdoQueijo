import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, ipDe, limitar, muitasTentativas, SEM_CACHE } from "@/lib/guarda";
import { aplicarConferencia, conferirComOla, GRUPOS, type Selecao } from "@/lib/ola-servidor";

// Conferência do catálogo com o cardápio de hoje do ola.click. Só o
// administrador (o vendedor não chega aqui: a rota não está na lista dele).

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const falhou = (e: unknown) =>
  NextResponse.json({ error: e instanceof Error ? e.message : "Não foi possível conferir." }, { status: 502, headers: SEM_CACHE });

// GET /api/ola — só compara e mostra as diferenças; não grava nada.
export async function GET(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  const l = limitar(`ola:${ipDe(request)}`, 30, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "O banco de dados está fora do ar." }, { status: 503 });
  try {
    return NextResponse.json((await conferirComOla(db)).dif, { headers: SEM_CACHE });
  } catch (e) {
    return falhou(e);
  }
}

// POST /api/ola — aplica o que foi marcado: { selecao: { esgotaram: [ids], ... } }.
// O servidor confere tudo de novo antes de gravar; o que já não vale é ignorado.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  const l = limitar(`ola-aplicar:${ipDe(request)}`, 12, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "O banco de dados está fora do ar." }, { status: 503 });

  const b = (await request.json().catch(() => null)) as { selecao?: Record<string, unknown> } | null;
  const selecao: Selecao = {};
  let total = 0;
  for (const grupo of GRUPOS) {
    const ids = b?.selecao?.[grupo];
    if (!Array.isArray(ids)) continue;
    selecao[grupo] = ids.filter((x): x is string => typeof x === "string" && x.length > 0 && x.length <= 160).slice(0, 2000);
    total += selecao[grupo]!.length;
  }
  if (!total) return NextResponse.json({ error: "Nada marcado para aplicar." }, { status: 400 });
  try {
    const r = await aplicarConferencia(db, selecao);
    if (r.alerta) return NextResponse.json({ error: r.alerta }, { status: 409, headers: SEM_CACHE });
    return NextResponse.json({ ok: true, ...r }, { headers: SEM_CACHE });
  } catch (e) {
    return falhou(e);
  }
}
