import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { ipDe, limitar, muitasTentativas, texto } from "@/lib/guarda";

export const dynamic = "force-dynamic";

const ID = "principal";

type Cupom = {
  codigo?: string;
  tipo?: string;
  valor?: number;
  minimo?: number;
  descricao?: string;
  ativo?: boolean;
};

// POST /api/cupom { codigo } — confere UM cupom digitado pelo cliente.
// A lista de cupons não sai do servidor; quem não sabe o código não descobre
// (e há limite de tentativas para não ficarem "chutando" códigos).
export async function POST(request: Request) {
  const l = limitar(`cupom:${ipDe(request)}`, 15, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  const b = await request.json().catch(() => null);
  const codigo = texto(b?.codigo, 40).toUpperCase();
  if (!codigo) return NextResponse.json({ cupom: null }, { status: 404 });

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ cupom: null, semBanco: true }, { status: 404 });

  const { data, error } = await db
    .from("config_app")
    .select("dados")
    .eq("id", ID)
    .maybeSingle();
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const cupons = ((data?.dados as { cupons?: Cupom[] } | null)?.cupons ?? []) as Cupom[];
  const c = cupons.find(
    (x) => x?.ativo && String(x.codigo ?? "").trim().toUpperCase() === codigo
  );
  if (!c) return NextResponse.json({ cupom: null }, { status: 404 });

  return NextResponse.json({
    cupom: {
      codigo: String(c.codigo).trim().toUpperCase(),
      tipo: c.tipo === "reais" ? "reais" : "percent",
      valor: Number(c.valor) || 0,
      minimo: Number(c.minimo) || 0,
      descricao: String(c.descricao ?? ""),
      ativo: true,
    },
  });
}
