"use client";

// O que está aberto por cima da tela (um pedido, a ficha de um produto) fica
// na URL: ?pedido=<id>&produto=<id>. Assim o "voltar" do celular fecha só o
// que está por cima — da ficha do produto volta para o pedido, do pedido volta
// para a lista — e o endereço da tela leva de novo ao mesmo pedido.

import { useCallback, useSyncExternalStore } from "react";

const EVT = "armazem-url-aberto";
// Marca na entrada do histórico: foi esta tela que abriu (então fechar = voltar).
const MARCA = "armazemAberto";

function assinar(avisar: () => void) {
  window.addEventListener("popstate", avisar);
  window.addEventListener(EVT, avisar);
  return () => {
    window.removeEventListener("popstate", avisar);
    window.removeEventListener(EVT, avisar);
  };
}

// `limpa`: outro parâmetro que só faz sentido dentro deste (a ficha do produto
// dentro do pedido) e sai da URL junto, para não sobrar de um pedido para outro.
export function useAbertoNaUrl(nome: string, limpa?: string): [string | null, (id: string | null) => void] {
  const valor = useSyncExternalStore(
    assinar,
    () => new URLSearchParams(window.location.search).get(nome),
    () => null
  );

  const definir = useCallback(
    (id: string | null) => {
      const url = new URL(window.location.href);
      if (id) {
        if (url.searchParams.get(nome) === id) return;
        url.searchParams.set(nome, id);
        if (limpa) url.searchParams.delete(limpa);
        window.history.pushState({ [MARCA]: nome }, "", url);
      } else {
        if (!url.searchParams.has(nome)) return;
        // Aberto por esta tela: voltar desfaz a entrada (o popstate avisa).
        if (window.history.state?.[MARCA] === nome) {
          window.history.back();
          return;
        }
        // Chegou pelo endereço pronto: só tira da URL.
        url.searchParams.delete(nome);
        if (limpa) url.searchParams.delete(limpa);
        window.history.replaceState(null, "", url);
      }
      window.dispatchEvent(new Event(EVT));
    },
    [nome, limpa]
  );

  return [valor, definir];
}
