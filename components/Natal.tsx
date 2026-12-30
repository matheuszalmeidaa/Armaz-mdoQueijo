"use client";

// Enfeites da lista de destaque da época. Dois temas, escolhidos em
// Organizar catálogo: Ano Novo (fogos e brilhos dourados) e Natal (bolinhas
// penduradas). O selo dourado e os brilhos valem para os dois.
// Tudo desenhado em SVG/CSS (leve, sem imagem). As animações param sozinhas
// para quem pediu "reduzir movimento" no aparelho (regra em globals.css).

import { useConfig } from "@/lib/config-store";
import { epocaDe } from "@/lib/natal";

const ESTRELA =
  "M0,-6 C0.8,-1.5 1.5,-0.8 6,0 C1.5,0.8 0.8,1.5 0,6 C-0.8,1.5 -1.5,0.8 -6,0 C-1.5,-0.8 -0.8,-1.5 0,-6 Z";

function Bola({
  x,
  fio,
  r,
  cor,
  classe,
}: {
  x: number;
  fio: number;
  r: number;
  cor: string;
  classe: string;
}) {
  const cy = fio + 4 + r;
  return (
    <g className={`natal-bola ${classe}`}>
      <line x1={x} y1={0} x2={x} y2={fio} stroke="#b8862b" strokeWidth={1.2} />
      <rect x={x - 3} y={fio - 1} width={6} height={5} rx={1.2} fill="#c99a2e" />
      <circle cx={x} cy={cy} r={r} fill={cor} />
      <circle cx={x} cy={cy} r={r} fill="url(#natal-sombra)" />
      <ellipse
        cx={x - r * 0.35}
        cy={cy - r * 0.4}
        rx={r * 0.22}
        ry={r * 0.38}
        fill="#fff"
        opacity={0.55}
        transform={`rotate(-28 ${x - r * 0.35} ${cy - r * 0.4})`}
      />
    </g>
  );
}

// Um estouro de fogos: raios finos saindo do centro, com pontinhas.
function Estouro({ x, y, r, cor, classe, raios = 10 }: { x: number; y: number; r: number; cor: string; classe: string; raios?: number }) {
  return (
    // O lugar fica no grupo de fora: a animação mexe no "transform" do de dentro.
    <g transform={`translate(${x} ${y})`}>
    <g className={`natal-brilho ${classe}`}>
      {Array.from({ length: raios }, (_, i) => {
        const a = (i / raios) * Math.PI * 2;
        const cos = Math.cos(a);
        const sen = Math.sin(a);
        return (
          <g key={i}>
            <line x1={cos * r * 0.28} y1={sen * r * 0.28} x2={cos * r * 0.82} y2={sen * r * 0.82} stroke={cor} strokeWidth={1.5} strokeLinecap="round" />
            <circle cx={cos * r} cy={sen * r} r={1.25} fill={cor} />
          </g>
        );
      })}
      <circle r={1.6} fill="#fffbe8" />
    </g>
    </g>
  );
}

/** Fogos de Ano Novo: três estouros (dourado, claro e champanhe). */
export function FogosAnoNovo({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 92 66" className={className} aria-hidden="true" focusable="false">
      <Estouro x={22} y={26} r={15} cor="#f3c94f" classe="" raios={12} />
      <Estouro x={58} y={38} r={19} cor="#fff1c2" classe="natal-brilho-2" raios={14} />
      <Estouro x={78} y={14} r={10} cor="#e9a93a" classe="natal-brilho-3" raios={9} />
    </svg>
  );
}

/** Enfeite do canto: bolinhas penduradas no Natal, fogos no Ano Novo. */
export function BolinhasNatal({ className = "" }: { className?: string }) {
  const tema = epocaDe(useConfig()).id;
  if (tema === "ano-novo") return <FogosAnoNovo className={className} />;
  return (
    <svg viewBox="0 0 92 66" className={className} aria-hidden="true" focusable="false">
      <defs>
        <radialGradient id="natal-sombra" cx="35%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fff" stopOpacity="0.18" />
          <stop offset="60%" stopColor="#000" stopOpacity="0" />
          <stop offset="100%" stopColor="#000" stopOpacity="0.28" />
        </radialGradient>
      </defs>
      <Bola x={16} fio={16} r={9} cor="#c8322b" classe="natal-bola-1" />
      <Bola x={46} fio={30} r={11} cor="#e3aa2f" classe="natal-bola-2" />
      <Bola x={76} fio={10} r={8} cor="#1f7a4d" classe="natal-bola-3" />
    </svg>
  );
}

/** Brilhos que piscam sobre a foto. */
export function BrilhosNatal({ className = "", cor }: { className?: string; cor?: string }) {
  return (
    <svg viewBox="0 0 100 100" className={className} aria-hidden="true" focusable="false" preserveAspectRatio="none">
      <g transform="translate(13 20)">
        <path d={ESTRELA} fill={cor ?? "#fff6d6"} className="natal-brilho" />
      </g>
      <g transform="translate(88 58) scale(0.7)">
        <path d={ESTRELA} fill={cor ?? "#ffe9a8"} className="natal-brilho natal-brilho-2" />
      </g>
      <g transform="translate(24 80) scale(0.55)">
        <path d={ESTRELA} fill={cor ?? "#fff"} className="natal-brilho natal-brilho-3" />
      </g>
    </svg>
  );
}

/** Indicador do painel com cara de festa (enfeite da época, brilho, dourado). */
export function KpiNatal({
  rotulo,
  valor,
  detalhe,
  children,
}: {
  rotulo?: string;
  valor: string;
  detalhe: string;
  children?: React.ReactNode;
}) {
  const epoca = epocaDe(useConfig());
  return (
    <div
      data-kpi="natal"
      className="relative overflow-hidden rounded-2xl border border-[#e2b74e] p-md shadow-[0_10px_26px_-16px_rgba(160,100,0,0.85)]"
      style={{ background: "linear-gradient(150deg,#fffaf0 0%,#fdeec6 58%,#f6d996 100%)" }}
    >
      <BolinhasNatal className="pointer-events-none absolute -top-0.5 right-2 h-12 w-[4.25rem]" />
      <span className="relative flex items-center gap-1.5 pr-[4.5rem] text-label-md font-semibold text-[#7a3d06]">
        <svg viewBox="-7 -7 14 14" className="natal-brilho h-3.5 w-3.5" aria-hidden="true">
          <path d={ESTRELA} fill="#c98b1b" />
        </svg>
        {rotulo ?? epoca.titulo}
      </span>
      <p className="num relative mt-3 font-display text-headline-lg text-[#3d2204]">{valor}</p>
      <span className="relative mt-2 inline-flex items-center rounded-full bg-white/75 px-2 py-0.5 text-label-sm text-[#7a3d06]">
        {detalhe}
      </span>
      {children && <div className="relative mt-2">{children}</div>}
    </div>
  );
}

// Selo escrito para o Natal ("A Rainha do Natal") não aparece no tema de Ano
// Novo (e vice-versa): nesse caso vale o selo padrão do tema.
function seloDaEpoca(texto: string | undefined, tema: string): string {
  const t = texto?.trim() ?? "";
  if (tema === "ano-novo" && /natal/i.test(t)) return "";
  if (tema === "natal" && /ano novo|r[eé]veillon|virada/i.test(t)) return "";
  return t;
}

/** Selo dourado com o texto do lojista (ou o nome do tema: "Ano Novo" / "Natal"). */
export function SeloNatal({
  texto,
  grande = false,
  className = "",
}: {
  texto?: string;
  grande?: boolean;
  className?: string;
}) {
  const epoca = epocaDe(useConfig());
  return (
    <span
      className={`natal-selo inline-flex max-w-full items-center gap-1 rounded-full font-bold text-[#4a2c0a] shadow-[0_2px_8px_-2px_rgba(120,70,0,0.55)] ring-1 ring-[#fff3c4]/70 ${
        grande ? "px-3 py-1 text-[13px]" : "px-2 py-0.5 text-[10.5px]"
      } ${className}`}
      style={{ background: "linear-gradient(135deg,#f9e08f 0%,#e9b93f 52%,#cf9320 100%)" }}
    >
      <svg viewBox="-7 -7 14 14" className={grande ? "h-3.5 w-3.5" : "h-3 w-3"} aria-hidden="true">
        <path d={ESTRELA} fill="#7a4a06" />
      </svg>
      <span className="truncate">{seloDaEpoca(texto, epoca.id) || epoca.nome}</span>
    </span>
  );
}

/** Enfeite pequeno para botões e títulos: bolinha no Natal, estrela de fogos no Ano Novo. */
export function BolinhaIcone({ cor, className = "h-4 w-4" }: { cor?: string; className?: string }) {
  const epoca = epocaDe(useConfig());
  if (epoca.id === "ano-novo")
    return (
      <svg viewBox="-9 -9 18 18" className={className} aria-hidden="true" focusable="false">
        <path d={ESTRELA} fill={cor ?? epoca.cor.icone} transform="scale(1.35)" />
        <circle cx={5.6} cy={-5.4} r={1.2} fill={cor ?? epoca.cor.icone} />
        <circle cx={-6} cy={5.6} r={0.9} fill={cor ?? epoca.cor.icone} />
      </svg>
    );
  cor = cor ?? "#c8322b";
  return (
    <svg viewBox="0 0 16 18" className={className} aria-hidden="true" focusable="false">
      <rect x={6} y={0.5} width={4} height={3} rx={1} fill="#c99a2e" />
      <circle cx={8} cy={10.5} r={6.6} fill={cor} />
      <ellipse cx={5.6} cy={8} rx={1.4} ry={2.4} fill="#fff" opacity={0.55} transform="rotate(-28 5.6 8)" />
    </svg>
  );
}
