import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { combinados } from "@/lib/combinados-servidor";

export const dynamic = "force-dynamic";

// GET /api/combinados — rota PÚBLICA e só-leitura. Devolve os pares de produtos
// que saem juntos nos pedidos (só ids de produto + nota, guardado 10 min).
// Alimenta o "Leve também" do carrinho. Nada de cliente, valor ou pedido.
export async function GET() {
  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ pares: {}, semBanco: true });
  const pares = await combinados(db);
  return NextResponse.json(
    { pares },
    { headers: { "Cache-Control": "public, max-age=300, s-maxage=600" } }
  );
}
