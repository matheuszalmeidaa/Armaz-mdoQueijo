"use client";

// Loja atribuída a ESTE aparelho (PDV). As vendas de balcão/entrega criadas
// aqui dão baixa no estoque desta loja. Guardado localmente (por aparelho).

import { useEffect, useState } from "react";

const KEY = "armazem-loja-aparelho";
const EVT = "loja-aparelho-change";

export function lojaDoAparelho(): string {
  if (typeof window === "undefined") return "";
  try {
    return localStorage.getItem(KEY) || "";
  } catch {
    return "";
  }
}

export function setLojaDoAparelho(id: string) {
  try {
    localStorage.setItem(KEY, id);
    window.dispatchEvent(new Event(EVT));
  } catch {}
}

export function useLojaAparelho(): [string, (id: string) => void] {
  const [loja, setLoja] = useState("");
  useEffect(() => {
    const ler = () => setLoja(lojaDoAparelho());
    ler();
    window.addEventListener(EVT, ler);
    window.addEventListener("storage", ler);
    return () => {
      window.removeEventListener(EVT, ler);
      window.removeEventListener("storage", ler);
    };
  }, []);
  return [loja, setLojaDoAparelho];
}
