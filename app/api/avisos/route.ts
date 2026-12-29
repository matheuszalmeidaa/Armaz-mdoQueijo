import { NextResponse } from "next/server";
import { exigirAdmin, ipDe, limitar, muitasTentativas, SEM_CACHE, texto } from "@/lib/guarda";
import { ehAdministrador } from "@/lib/permissoes";
import {
  chavePublicaDosAvisos,
  enderecoValido,
  guardarAparelho,
  idDoEndereco,
  listarAparelhos,
  tirarAparelhos,
} from "@/lib/avisos-servidor";

// Avisos de pedido no celular da equipe. Só quem entrou no painel chega aqui
// (portão em proxy.ts + conferência da sessão em cada função).

export const runtime = "nodejs";

const B64URL = /^[A-Za-z0-9_-]+$/;

// GET /api/avisos — chave para o aparelho se inscrever e quem já recebe avisos.
// O endereço de aviso de cada aparelho nunca é devolvido.
export async function GET(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  try {
    const chave = await chavePublicaDosAvisos();
    if (!chave) return NextResponse.json({ semBanco: true }, { headers: SEM_CACHE });
    const aparelhos = await listarAparelhos();
    return NextResponse.json(
      // O vendedor vê só quantos aparelhos recebem; a lista com nomes é do administrador.
      ehAdministrador(g.sessao.perfil) ? { chave, aparelhos } : { chave, total: aparelhos.length },
      { headers: SEM_CACHE }
    );
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}

// POST /api/avisos — liga (ou renova) os avisos deste aparelho.
export async function POST(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  const l = limitar(`avisos:${ipDe(request)}`, 40, 10 * 60 * 1000);
  if (!l.ok) return muitasTentativas(l.esperaSeg);

  const b = (await request.json().catch(() => null)) as {
    assinatura?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    plataforma?: unknown;
  } | null;
  const endpoint = b?.assinatura?.endpoint;
  const p256dh = texto(b?.assinatura?.keys?.p256dh, 120);
  const auth = texto(b?.assinatura?.keys?.auth, 40);
  if (!enderecoValido(endpoint))
    return NextResponse.json({ error: "Este navegador usa um serviço de avisos que o sistema não conhece." }, { status: 400 });
  if (!B64URL.test(p256dh) || p256dh.length < 80 || !B64URL.test(auth) || auth.length < 16)
    return NextResponse.json({ error: "inscrição incompleta" }, { status: 400 });

  try {
    const r = await guardarAparelho(g.sessao, { endpoint, p256dh, auth }, texto(b?.plataforma, 40) || "Aparelho");
    return NextResponse.json({ ok: true, ...r }, { headers: SEM_CACHE });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}

// DELETE /api/avisos — desliga os avisos. Cada um desliga o próprio aparelho
// (mandando o endereço dele); o administrador também desliga qualquer um pelo id.
export async function DELETE(request: Request) {
  const g = await exigirAdmin(request);
  if (!g.ok) return g.resposta;
  const b = (await request.json().catch(() => null)) as { endpoint?: unknown; id?: unknown } | null;
  let id = "";
  if (typeof b?.endpoint === "string" && b.endpoint.length <= 1000) id = idDoEndereco(b.endpoint);
  else if (ehAdministrador(g.sessao.perfil)) id = texto(b?.id, 32);
  if (!/^[0-9a-f]{16}$/.test(id)) return NextResponse.json({ error: "aparelho não informado" }, { status: 400 });
  try {
    return NextResponse.json({ ok: true, removidos: await tirarAparelhos([id]) }, { headers: SEM_CACHE });
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 503 });
  }
}
