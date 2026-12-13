"use client";

import { useEffect, useRef, useState } from "react";
import { limparCodigo } from "@/lib/codigo-barras";

// Leitor de código de barras pela câmera do aparelho (celular, tablet ou
// notebook). A leitura é feita no próprio aparelho — nenhuma imagem sai dele.
// Funciona no Android e no iPhone; se a câmera não puder ser usada, o código
// pode ser digitado.

type Props = {
  titulo?: string;
  /** Continua aberto depois de cada leitura (para passar vários produtos). */
  continuo?: boolean;
  /** Resultado da última leitura, mostrado sobre a imagem. */
  aviso?: { ok: boolean; texto: string } | null;
  onLer: (codigo: string) => void;
  onFechar: () => void;
};

// A mesma etiqueta fica na frente da câmera por um tempo: não conta de novo.
const PAUSA_MESMO_CODIGO_MS = 2000;

function mensagemDeErro(e: unknown): string {
  const nome = e instanceof Error ? e.name : "";
  if (nome === "NotAllowedError" || nome === "SecurityError")
    return "A câmera está bloqueada para este site. Libere o uso da câmera nas permissões do navegador e tente de novo — ou digite o código abaixo.";
  if (nome === "NotFoundError" || nome === "OverconstrainedError")
    return "Não achamos câmera neste aparelho. Digite o código abaixo.";
  if (nome === "NotReadableError")
    return "A câmera está em uso por outro aplicativo. Feche o outro aplicativo e tente de novo — ou digite o código abaixo.";
  return "Não foi possível abrir a câmera. Digite o código abaixo.";
}

export function LeitorCodigo({
  titulo = "Ler código de barras",
  continuo = false,
  aviso,
  onLer,
  onFechar,
}: Props) {
  const video = useRef<HTMLVideoElement>(null);
  const [estado, setEstado] = useState<"abrindo" | "lendo" | "erro">("abrindo");
  const [erro, setErro] = useState("");
  const [manual, setManual] = useState("");

  // Sempre chama a versão mais recente das funções de quem abriu o leitor.
  const aoLer = useRef(onLer);
  const aoFechar = useRef(onFechar);
  useEffect(() => {
    aoLer.current = onLer;
    aoFechar.current = onFechar;
  });

  useEffect(() => {
    let vivo = true;
    let parar: (() => void) | null = null;
    let ultimo = "";
    let ultimoEm = 0;

    (async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw Object.assign(new Error("sem câmera"), { name: "NotFoundError" });
        }
        const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] =
          await Promise.all([import("@zxing/browser"), import("@zxing/library")]);
        const dicas = new Map();
        dicas.set(DecodeHintType.POSSIBLE_FORMATS, [
          BarcodeFormat.EAN_13,
          BarcodeFormat.EAN_8,
          BarcodeFormat.UPC_A,
          BarcodeFormat.UPC_E,
          BarcodeFormat.CODE_128,
          BarcodeFormat.CODE_39,
          BarcodeFormat.ITF,
        ]);
        const leitor = new BrowserMultiFormatReader(dicas, {
          delayBetweenScanAttempts: 80,
          delayBetweenScanSuccess: 400,
        });
        if (!vivo || !video.current) return;
        const controles = await leitor.decodeFromConstraints(
          {
            audio: false,
            video: {
              facingMode: { ideal: "environment" }, // câmera de trás
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
          },
          video.current,
          (resultado) => {
            if (!resultado || !vivo) return;
            const codigo = limparCodigo(resultado.getText());
            if (!codigo) return;
            const agora = Date.now();
            if (codigo === ultimo && agora - ultimoEm < PAUSA_MESMO_CODIGO_MS) return;
            ultimo = codigo;
            ultimoEm = agora;
            try {
              navigator.vibrate?.(60);
            } catch {}
            aoLer.current(codigo);
          }
        );
        if (!vivo) {
          controles.stop();
          return;
        }
        parar = () => controles.stop();
        setEstado("lendo");
      } catch (e) {
        if (!vivo) return;
        setErro(mensagemDeErro(e));
        setEstado("erro");
      }
    })();

    const tecla = (ev: KeyboardEvent) => {
      if (ev.key === "Escape") aoFechar.current();
    };
    window.addEventListener("keydown", tecla);
    return () => {
      vivo = false;
      window.removeEventListener("keydown", tecla);
      parar?.();
    };
  }, []);

  function enviarManual(ev: React.FormEvent) {
    ev.preventDefault();
    const codigo = limparCodigo(manual);
    if (!codigo) return;
    setManual("");
    onLer(codigo);
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      className="fixed inset-0 z-[80] flex items-end justify-center bg-black/70 p-0 sm:items-center sm:p-4"
    >
      <div className="flex max-h-full w-full max-w-[30rem] flex-col overflow-hidden rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:rounded-3xl">
        <div className="flex items-center justify-between gap-3 border-b border-outline-variant/40 px-5 py-3">
          <h2 className="flex items-center gap-2 text-title-lg font-semibold text-on-surface">
            <span className="material-symbols-outlined text-[22px]">barcode_scanner</span>
            {titulo}
          </h2>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar leitor"
            className="grid h-9 w-9 place-items-center rounded-full text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined">close</span>
          </button>
        </div>

        <div className="relative aspect-[4/3] w-full bg-black">
          {/* playsInline: no iPhone, o vídeo fica dentro da página em vez de abrir em tela cheia */}
          <video ref={video} playsInline muted autoPlay className="h-full w-full object-cover" />
          {estado === "lendo" && (
            <div aria-hidden className="pointer-events-none absolute inset-x-[10%] top-1/2 -translate-y-1/2">
              <div className="h-24 rounded-xl border-2 border-white/80 shadow-[0_0_0_999px_rgba(0,0,0,0.35)]" />
              <div className="absolute inset-x-2 top-1/2 h-0.5 -translate-y-1/2 bg-red-500/90" />
            </div>
          )}
          {estado === "abrindo" && (
            <p className="absolute inset-0 grid place-items-center text-body-md text-white/80" role="status">
              Abrindo a câmera…
            </p>
          )}
          {estado === "erro" && (
            <p className="absolute inset-0 grid place-items-center p-6 text-center text-body-md text-white" role="alert">
              {erro}
            </p>
          )}
          {aviso && (
            <p
              role="status"
              className={`absolute inset-x-3 bottom-3 rounded-xl px-3 py-2 text-center text-label-lg font-semibold shadow-lg ${
                aviso.ok ? "bg-green-600 text-white" : "bg-amber-400 text-black"
              }`}
            >
              {aviso.texto}
            </p>
          )}
        </div>

        <div className="space-y-3 p-5">
          {estado === "lendo" && (
            <p className="text-body-md text-on-surface-variant">
              Aponte para o código de barras da embalagem, dentro da faixa.
              {continuo ? " Pode passar um produto depois do outro." : ""}
            </p>
          )}
          <form onSubmit={enviarManual} className="flex gap-2">
            <input
              value={manual}
              onChange={(e) => setManual(e.target.value)}
              inputMode="numeric"
              autoComplete="off"
              placeholder="Ou digite o código"
              aria-label="Digitar o código de barras"
              className="min-w-0 flex-1 rounded-xl border border-outline-variant bg-surface px-3 py-2.5 text-body-lg outline-none focus:border-primary"
            />
            <button
              type="submit"
              disabled={!limparCodigo(manual)}
              className="rounded-xl bg-primary px-4 py-2.5 text-label-lg font-semibold text-on-primary disabled:opacity-40"
            >
              Usar
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
