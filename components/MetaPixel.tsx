"use client";

// Liga o Pixel da Meta na loja do cliente quando há um ID em Configurações.
// Pede permissão antes (LGPD), a menos que o lojista desligue esse aviso.

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { useConfig } from "@/lib/config-store";
import {
  PIXEL_ID_RE,
  carregarPixel,
  definirEnvio,
  descartarFila,
  enviarFila,
  guardarFila,
  gravarConsentimento,
  rastrear,
  useConsentimento,
} from "@/lib/pixel";

const INTERNO = /^\/(admin|pdv|entrar|api)(\/|$)/;

export function MetaPixel() {
  const caminho = usePathname() ?? "";
  const cfg = useConfig();
  const consentimento = useConsentimento();
  const id = (cfg.metaPixelId ?? "").trim();
  const valido = PIXEL_ID_RE.test(id);
  const interno = INTERNO.test(caminho);
  const pedir = cfg.pixelPedirConsentimento !== false;
  const liberado = valido && !interno && (!pedir || consentimento === "sim");

  const recusou = interno || (pedir && consentimento === "nao");

  // Uma visita (PageView) a cada página da loja, e depois o que ficou esperando.
  useEffect(() => {
    if (!liberado) {
      definirEnvio(false);
      if (recusou) descartarFila();
      else guardarFila();
      return;
    }
    carregarPixel(id);
    definirEnvio(true);
    guardarFila();
    rastrear("PageView");
    enviarFila();
  }, [liberado, recusou, id, caminho]);

  if (!valido || interno || !pedir || consentimento !== null) return null;
  return (
    <div
      role="dialog"
      aria-label="Cookies de anúncios"
      className="fixed inset-x-2 bottom-2 z-[80] mx-auto max-w-[34rem] rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-md shadow-2xl sm:bottom-4"
    >
      <p className="text-body-md text-on-surface">
        Usamos cookies do Facebook e do Instagram para medir nossos anúncios e mostrar ofertas do
        Armazém para você. Nenhum dado pessoal seu (nome, telefone ou endereço) é enviado.
      </p>
      <div className="mt-sm flex gap-2">
        <button
          onClick={() => gravarConsentimento("sim")}
          className="flex-1 rounded-lg bg-primary py-2.5 text-label-md text-on-primary"
        >
          Aceitar
        </button>
        <button
          onClick={() => gravarConsentimento("nao")}
          className="flex-1 rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface"
        >
          Agora não
        </button>
      </div>
    </div>
  );
}

/** Link do rodapé para mudar a escolha (LGPD: dá para voltar atrás). */
export function PreferenciasCookies() {
  const cfg = useConfig();
  const consentimento = useConsentimento();
  if (!PIXEL_ID_RE.test((cfg.metaPixelId ?? "").trim()) || cfg.pixelPedirConsentimento === false || consentimento === null)
    return null;
  return (
    <button onClick={() => gravarConsentimento(null)} className="underline underline-offset-2 hover:opacity-80">
      Cookies de anúncios: {consentimento === "sim" ? "aceitos" : "recusados"} (mudar)
    </button>
  );
}
