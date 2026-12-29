import { NextResponse } from "next/server";
import { exigirAdmin, ipDe, limitar, muitasTentativas, SEM_CACHE } from "@/lib/guarda";
import { enviarAviso, idDoEndereco } from "@/lib/avisos-servidor";

export const runtime = "nodejs";

// POST /api/avisos/teste — manda um aviso de teste só para o aparelho que pediu.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  const l = limitar(`avisos-teste:${ipDe(request)}`, 12, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  const b = (await request.json().catch(() => null)) as { endpoint?: unknown } | null;
  if (typeof b?.endpoint !== "string" || b.endpoint.length > 1000)
    return NextResponse.json({ error: "aparelho não informado" }, { status: 400 });
  try {
    const r = await enviarAviso(
      {
        titulo: "Aviso de teste",
        corpo: "Deu certo: este aparelho vai tocar quando entrar pedido.",
        tag: "armazem-teste",
      },
      idDoEndereco(b.endpoint)
    );
    if (!r.aparelhos)
      return NextResponse.json(
        { error: "Este aparelho não está na lista de avisos. Ligue os avisos de novo." },
        { status: 404 }
      );
    return NextResponse.json({ ok: r.enviados > 0, ...r }, { headers: SEM_CACHE });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}
