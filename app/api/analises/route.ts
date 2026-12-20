import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { exigirAdmin, SEM_CACHE } from "@/lib/guarda";

export const dynamic = "force-dynamic";

// GET /api/analises?periodo=hoje|7|30|mes[&equipe=1]
// Resumo da jornada dos clientes na loja (funil, carrinhos parados, ticket
// médio, o que o "Combina com" vendeu, tempos e erros). Só para o
// Administrador: a lista de carrinhos parados pode trazer o nome e o telefone
// de quem já comprou.

const DIA = 24 * 60 * 60 * 1000;
const FUSO_BAHIA = 3 * 60 * 60 * 1000; // UTC−3, sem horário de verão

function periodo(p: string | null): { de: Date; ate: Date; nome: string } {
  const agora = Date.now();
  const meiaNoite = Math.floor((agora - FUSO_BAHIA) / DIA) * DIA + FUSO_BAHIA;
  if (p === "hoje") return { de: new Date(meiaNoite), ate: new Date(agora), nome: "hoje" };
  if (p === "mes") {
    const local = new Date(agora - FUSO_BAHIA);
    const inicio = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), 1) + FUSO_BAHIA;
    return { de: new Date(inicio), ate: new Date(agora), nome: "mes" };
  }
  const dias = p === "30" ? 30 : p === "90" ? 90 : 7;
  return { de: new Date(agora - dias * DIA), ate: new Date(agora), nome: String(dias) };
}

export async function GET(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ semBanco: true }, { headers: SEM_CACHE });

  const q = new URL(request.url).searchParams;
  const { de, ate, nome } = periodo(q.get("periodo"));
  const { data, error } = await db.rpc("analise_loja", {
    p_de: de.toISOString(),
    p_ate: ate.toISOString(),
    p_equipe: q.get("equipe") === "1",
  });

  if (error) {
    // A etapa 9 do banco ainda não foi rodada.
    if (/analise_loja|does not exist|Could not find|schema cache/i.test(error.message))
      return NextResponse.json({ faltaEtapa: true }, { headers: SEM_CACHE });
    return NextResponse.json({ error: error.message }, { status: 500, headers: SEM_CACHE });
  }
  // A função devolve um objeto só; se vier embrulhado em lista, desembrulha.
  const linha = Array.isArray(data) ? data[0] : data;
  const resumo = linha && typeof linha === "object" && "analise_loja" in linha ? linha.analise_loja : linha;
  return NextResponse.json({ periodo: nome, resumo }, { headers: SEM_CACHE });
}
