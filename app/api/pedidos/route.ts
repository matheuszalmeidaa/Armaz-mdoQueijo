import { NextResponse } from "next/server";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import {
  ehAdmin,
  exigirAdmin,
  ipDe,
  limitar,
  muitasTentativas,
  SEM_CACHE,
} from "@/lib/guarda";
import { CAMPOS_JORNADA, montarPedido } from "@/lib/pedido-servidor";
import { avisarMudanca, canalPainel } from "@/lib/ao-vivo-servidor";
import { avisarEquipeDoPedido } from "@/lib/avisos-servidor";

export const dynamic = "force-dynamic";

// GET /api/pedidos — lista dos pedidos. SÓ o painel (com login).
// Não existe mais consulta por telefone: saber o número de alguém não dá
// acesso aos pedidos nem ao endereço dessa pessoa.
export async function GET(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ pedidos: [], semBanco: true });

  const { data, error } = await db
    .from("pedidos")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(300);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  // aoVivo: canal do Realtime em que o painel ouve "chegou/mudou pedido".
  return NextResponse.json({ pedidos: data, aoVivo: canalPainel() }, { headers: SEM_CACHE });
}

// POST /api/pedidos — cria um pedido (checkout da loja ou venda do PDV).
// Aberto ao cliente, por isso: limite por aparelho/rede, tamanho máximo e
// todos os campos limpos. Pedido de cliente sempre nasce "Novo" e não pago.
export async function POST(request: Request) {
  const admin = await ehAdmin(request);

  if (!admin) {
    const l = limitar(`pedido:${ipDe(request)}`, 10, 10 * 60 * 1000);
    if (!l.ok) return muitasTentativas(l.esperaSeg);
  }
  const tamanho = Number(request.headers.get("content-length") ?? 0);
  if (tamanho > 300_000)
    return NextResponse.json({ error: "pedido grande demais" }, { status: 413 });

  const db = getSupabaseAdmin();
  if (!db) return NextResponse.json({ error: "sem banco" }, { status: 503 });

  const b = await request.json().catch(() => null);
  if (!b || typeof b !== "object")
    return NextResponse.json({ error: "corpo inválido" }, { status: 400 });

  const montado = montarPedido(b as Record<string, unknown>, admin);
  if ("erro" in montado)
    return NextResponse.json({ error: montado.erro }, { status: 400 });
  const registro = montado.registro;

  let { data, error } = await db.from("pedidos").insert(registro).select().single();

  // Banco sem as colunas da medição (etapa 9 ainda não rodada): grava o pedido
  // completo, só sem elas.
  if (
    error &&
    /column .* does not exist|Could not find/i.test(error.message) &&
    CAMPOS_JORNADA.some((c) => c in registro)
  ) {
    for (const c of CAMPOS_JORNADA) delete registro[c];
    ({ data, error } = await db.from("pedidos").insert(registro).select().single());
  }

  // Resiliência: se alguma coluna nova ainda não existir no banco, remove os
  // campos opcionais e tenta de novo — o pedido NUNCA deixa de ser salvo por isso.
  if (error && /column .* does not exist|Could not find/i.test(error.message)) {
    const core: Record<string, unknown> = {
      numero: registro.numero,
      cliente: registro.cliente,
      telefone: registro.telefone,
      canal: registro.canal,
      modo: registro.modo,
      entrega: registro.entrega,
      pagamento: registro.pagamento,
      itens: registro.itens,
      total: registro.total,
      status: registro.status,
    };
    if (registro.id) core.id = registro.id;
    ({ data, error } = await db.from("pedidos").insert(core).select().single());
  }

  if (error) {
    // Mesmo id enviado duas vezes (reenvio do aparelho): não é erro do cliente.
    const duplicado = /duplicate key|already exists/i.test(error.message);
    return NextResponse.json(
      { error: duplicado ? "pedido já registrado" : error.message },
      { status: duplicado ? 409 : 500 }
    );
  }
  avisarMudanca(data?.id); // pedido novo aparece no painel na hora
  // Pedido feito pelo cliente: toca o aviso nos celulares da equipe. (Venda
  // lançada pela própria equipe, no PDV ou no painel, não avisa.)
  if (!admin) avisarEquipeDoPedido(data);
  // Quem não é do painel recebe só a confirmação (sem devolver os dados).
  return NextResponse.json(
    admin ? { pedido: data } : { ok: true, id: data?.id, numero: data?.numero },
    { headers: SEM_CACHE }
  );
}
