"use client";

// Escuta o sinal "mudou" de um canal do Realtime do Supabase (ver
// lib/ao-vivo-servidor.ts). O sinal não traz dados: quem escuta busca de novo.
// A biblioteca só é carregada quando alguém escuta, para não pesar na loja.
export function escutar(
  topico: string,
  aoMudar: () => void,
  aoConectar?: (conectado: boolean) => void
): () => void {
  let parado = false;
  let parar = () => {};
  import("@/lib/supabase")
    .then(({ supabase }) => {
      if (parado) return;
      if (!supabase) return aoConectar?.(false);
      const canal = supabase
        .channel(topico)
        .on("broadcast", { event: "mudou" }, () => aoMudar())
        .subscribe((status) => aoConectar?.(status === "SUBSCRIBED"));
      parar = () => {
        supabase.removeChannel(canal).catch(() => {});
      };
    })
    .catch(() => aoConectar?.(false));
  return () => {
    parado = true;
    parar();
  };
}
