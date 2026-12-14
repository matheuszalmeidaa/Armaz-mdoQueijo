"use client";

import { useSyncExternalStore } from "react";

const nada = () => () => {};

/**
 * false no servidor (e no primeiro desenho do navegador), true depois.
 * Use para o que depende do relógio ("hoje", "aberta agora"): as telas do
 * painel são montadas na publicação, e um texto de data feito lá não bate
 * com o do navegador no dia seguinte (o React acusa a diferença).
 */
export function useMontado(): boolean {
  return useSyncExternalStore(nada, () => true, () => false);
}
