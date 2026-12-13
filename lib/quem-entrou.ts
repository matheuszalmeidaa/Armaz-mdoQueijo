"use client";

// Quem está no painel, para o MENU mostrar as telas certas. Só lê os cookies
// visíveis gravados no login (nome e perfil); não dá acesso a nada — quem
// decide o acesso é o servidor (proxy.ts e guarda.ts).

import { useSyncExternalStore } from "react";
import { COOKIE_PERFIL } from "./permissoes";

function ler(nome: string): string {
  const m = document.cookie.match(new RegExp(`(?:^|; )${nome}=([^;]*)`));
  if (!m) return "";
  // Logins antigos gravaram o nome codificado duas vezes: decodifica até limpar.
  let v = m[1];
  for (let i = 0; i < 2 && /%[0-9a-f]{2}/i.test(v); i++) {
    try {
      v = decodeURIComponent(v);
    } catch {
      break;
    }
  }
  return v;
}

const nada = () => () => {};
const snapshot = () => `${ler("armazem_user")}\u0001${ler(COOKIE_PERFIL)}`;
// No servidor ainda não se sabe: o menu começa com o acesso menor (Vendedor).
const snapshotServidor = () => "\u0001";

export function useQuemEntrou(): { nome: string; perfil: string } {
  const v = useSyncExternalStore(nada, snapshot, snapshotServidor);
  const [nome, perfil] = v.split("\u0001");
  return { nome, perfil };
}
