import { NextResponse } from "next/server";
import { COOKIE_ADMIN, COOKIE_USER, sessaoAdmin } from "@/lib/sessao";
import { COOKIE_PERFIL } from "@/lib/permissoes";
import { tirarAparelhos } from "@/lib/avisos-servidor";

// Sair: apaga a sessão do painel e volta para a tela de login.
// Se o aparelho recebia aviso de pedido, deixa de receber (o formulário do
// painel manda o id dele). Só vale com a sessão ainda válida.
export async function POST(request: Request) {
  try {
    const aviso = (await request.formData()).get("aviso");
    if (typeof aviso === "string" && /^[0-9a-f]{16}$/.test(aviso) && (await sessaoAdmin(request)))
      await tirarAparelhos([aviso]);
  } catch {
    // Sem formulário ou banco fora do ar: sai do mesmo jeito.
  }
  const res = NextResponse.redirect(new URL("/entrar", request.url), 303);
  res.cookies.delete(COOKIE_ADMIN);
  res.cookies.delete(COOKIE_USER);
  res.cookies.delete(COOKIE_PERFIL);
  return res;
}
