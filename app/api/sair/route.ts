import { NextResponse } from "next/server";
import { COOKIE_ADMIN, COOKIE_USER } from "@/lib/sessao";
import { COOKIE_PERFIL } from "@/lib/permissoes";

// Sair: apaga a sessão do painel e volta para a tela de login.
export async function POST(request: Request) {
  const res = NextResponse.redirect(new URL("/entrar", request.url), 303);
  res.cookies.delete(COOKIE_ADMIN);
  res.cookies.delete(COOKIE_USER);
  res.cookies.delete(COOKIE_PERFIL);
  return res;
}
