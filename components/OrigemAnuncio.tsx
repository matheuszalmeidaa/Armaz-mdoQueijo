"use client";

import { useEffect } from "react";
import { registrarOrigem } from "@/lib/origem";

// Guarda o código do anúncio (?a=) quando o cliente chega. Não desenha nada.
export function OrigemAnuncio() {
  useEffect(() => {
    registrarOrigem();
  }, []);
  return null;
}
