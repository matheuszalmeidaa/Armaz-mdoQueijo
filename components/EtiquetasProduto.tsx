// Etiquetas do produto na loja ("carimbo"), em duas famílias que não se misturam:
//
// 1) ESTADO (Esgotado, Esgotando, Últimas N un, Promoção, Mais pedido,
//    Novidade): um carimbo sobre a foto. "Esgotado" vai grande, no meio;
//    os outros, pequenos, no canto de cima.
// 2) SELOS (Zero açúcar, Zero lactose, Premiado...): o que o produto É. Um
//    selo redondo com ícone no canto de baixo da foto e o nome escrito junto
//    do nome do produto (o ícone nunca fica sozinho para explicar).

import { Fragment } from "react";
import type { Badge } from "@/lib/badges";

export type TomCarimbo = Badge["tipo"] | "info";
export type EstadoFoto = { tipo: TomCarimbo; label: string };
type Tamanho = "mini" | "card" | "grande";

const PAPEL = "bg-[rgba(255,253,249,0.94)]";
const TINTA: Record<Exclude<TomCarimbo, "esgotado">, string> = {
  // estoque acabando: tinta terracota
  poucos: `border-primary-container text-primary-container ${PAPEL}`,
  // promoção: carimbo cheio, para não se confundir com o de estoque
  promo: "border-primary-container bg-primary-container text-[#fffdf9]",
  novidade: `border-on-tertiary-fixed-variant text-on-tertiary-fixed-variant ${PAPEL}`,
  alta: `border-primary text-primary ${PAPEL}`,
  info: `border-primary text-primary ${PAPEL}`,
};

const PEQUENO: Record<Tamanho, string> = {
  mini: "rounded-[4px] border px-[5px] py-[3px] text-[7.5px]",
  card: "rounded-[5px] border-[1.5px] px-[7px] py-1 text-[9.5px]",
  grande: "rounded-md border-2 px-2.5 py-1.5 text-[11.5px]",
};

const MEIO: Record<Tamanho, string> = {
  mini: "rounded-[4px] border-[1.5px] px-2 py-1 text-[9px] outline-offset-1",
  card: "rounded-md border-2 px-3 py-1.5 outline-offset-2",
  grande: "rounded-lg border-[2.5px] px-[18px] py-[9px] text-[18px] outline-offset-[3px]",
};

const CANTO: Record<Tamanho, string> = {
  mini: "left-1.5 top-1.5 gap-1",
  card: "left-[9px] top-2.5 gap-1.5",
  grande: "left-4 top-4 gap-2",
};

/**
 * Carimbos de estado sobre a foto. O pai precisa ser `relative`.
 * Com "Esgotado" na lista, só ele aparece (grande, no meio da foto).
 */
export function CarimbosFoto({
  estados,
  tamanho = "card",
}: {
  estados: EstadoFoto[];
  tamanho?: Tamanho;
}) {
  if (estados.length === 0) return null;
  const esgotado = estados.find((e) => e.tipo === "esgotado");
  if (esgotado) {
    return (
      <div className="pointer-events-none absolute inset-0 z-[6] grid place-items-center">
        <span
          data-badge="esgotado"
          // No card a letra acompanha a largura da tela: cabe em celular estreito.
          style={{
            transform: "rotate(-8deg)",
            ...(tamanho === "card" ? { fontSize: "clamp(11px, 3.3vw, 13px)" } : {}),
          }}
          className={`whitespace-nowrap border-primary bg-[rgba(255,253,249,0.86)] font-extrabold uppercase leading-none tracking-[0.14em] text-primary outline-1 outline-primary ${MEIO[tamanho]}`}
        >
          {esgotado.label}
        </span>
      </div>
    );
  }
  return (
    <div className={`pointer-events-none absolute z-[6] flex flex-col items-start ${CANTO[tamanho]}`}>
      {estados.map((e) => (
        <span
          key={e.label}
          data-badge={e.tipo}
          style={{ transform: "rotate(-4deg)" }}
          className={`whitespace-nowrap font-extrabold uppercase leading-none tracking-[0.1em] ${PEQUENO[tamanho]} ${
            TINTA[e.tipo as Exclude<TomCarimbo, "esgotado">]
          }`}
        >
          {e.label}
        </span>
      ))}
    </div>
  );
}

// ---------- selos ----------

function semAcento(t: string): string {
  return t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
}

type Forma = "acucar" | "lactose" | "zero" | "premio" | "visto";

// Que desenho vai no selo. "Zero ..." e "Sem ..." levam o corte na diagonal.
function desenhoDoSelo(etiqueta: string): { forma: Forma; cortado: boolean } {
  const n = semAcento(etiqueta);
  const nega = /^(zero|sem|0)\b/.test(n);
  if (n.includes("acucar")) return { forma: "acucar", cortado: nega };
  if (n.includes("lactose")) return { forma: "lactose", cortado: nega };
  if (nega) return { forma: "zero", cortado: true };
  if (/premi|medalh|ouro|campe/.test(n)) return { forma: "premio", cortado: false };
  return { forma: "visto", cortado: false };
}

function IconeSelo({ etiqueta, lado }: { etiqueta: string; lado: number }) {
  const { forma, cortado } = desenhoDoSelo(etiqueta);
  return (
    <svg
      viewBox="0 0 16 16"
      width={lado}
      height={lado}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {forma === "acucar" && <rect x="3.2" y="3.2" width="9.6" height="9.6" rx="2.2" />}
      {forma === "lactose" && (
        <path d="M6.3 1.8h3.4v2.1l1.7 2.3v6.5a1.2 1.2 0 0 1-1.2 1.2H5.8a1.2 1.2 0 0 1-1.2-1.2V6.2l1.7-2.3z" />
      )}
      {forma === "zero" && <circle cx="8" cy="8" r="4.6" />}
      {forma === "premio" && (
        <path d="m8 2.3 1.7 3.6 3.9.5-2.9 2.7.8 3.9L8 11.1 4.5 13l.8-3.9L2.4 6.4l3.9-.5z" />
      )}
      {forma === "visto" && <path d="m4.2 8.4 2.5 2.5 5.1-5.6" />}
      {cortado && <path d="M2.2 13.8 13.8 2.2" />}
    </svg>
  );
}

const SELO: Record<Tamanho, { caixa: string; icone: number }> = {
  mini: { caixa: "h-[18px] w-[18px]", icone: 10 },
  card: { caixa: "h-7 w-7", icone: 14 },
  grande: { caixa: "h-[26px] w-[26px]", icone: 14 },
};

function Selo({ etiqueta, tamanho }: { etiqueta: string; tamanho: Tamanho }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full bg-cream-surface text-on-tertiary-fixed-variant shadow-[inset_0_0_0_1.5px_#145c38,0_1px_3px_rgba(31,26,22,0.18)] ${SELO[tamanho].caixa}`}
    >
      <IconeSelo etiqueta={etiqueta} lado={SELO[tamanho].icone} />
    </span>
  );
}

/** Selos redondos no canto de baixo da foto. O pai precisa ser `relative`. */
export function SelosFoto({
  etiquetas,
  tamanho = "card",
}: {
  etiquetas: string[];
  tamanho?: Tamanho;
}) {
  if (etiquetas.length === 0) return null;
  return (
    <div
      data-selos-foto
      className={`pointer-events-none absolute z-[6] flex ${
        tamanho === "mini" ? "bottom-1.5 left-1.5 gap-[3px]" : "bottom-2 left-2 gap-[5px]"
      }`}
    >
      {etiquetas.map((t) => (
        <span key={t} role="img" aria-label={t} data-selo>
          <Selo etiqueta={t} tamanho={tamanho} />
        </span>
      ))}
    </div>
  );
}

/** Os nomes dos selos, em linha discreta junto do nome do produto. */
export function SelosTexto({
  etiquetas,
  mini,
  className = "",
}: {
  etiquetas: string[];
  mini?: boolean;
  className?: string;
}) {
  if (etiquetas.length === 0) return null;
  return (
    <p
      data-selos
      className={`line-clamp-2 font-medium leading-tight text-on-surface-variant ${
        mini ? "text-[8px]" : "text-[11px]"
      } ${className}`}
    >
      {etiquetas.map((t, i) => (
        <Fragment key={t}>
          {i > 0 && <span aria-hidden> · </span>}
          <span data-badge="etiqueta">{t}</span>
        </Fragment>
      ))}
    </p>
  );
}

/** Página do produto: cada selo com o nome ao lado, abaixo do título. */
export function SelosComNome({
  etiquetas,
  className = "",
}: {
  etiquetas: string[];
  className?: string;
}) {
  if (etiquetas.length === 0) return null;
  return (
    <ul data-selos className={`flex flex-wrap gap-x-4 gap-y-2 ${className}`}>
      {etiquetas.map((t) => (
        <li key={t} className="flex items-center gap-1.5 text-[13.5px] font-medium text-on-surface">
          <Selo etiqueta={t} tamanho="grande" />
          <span data-badge="etiqueta">{t}</span>
        </li>
      ))}
    </ul>
  );
}
