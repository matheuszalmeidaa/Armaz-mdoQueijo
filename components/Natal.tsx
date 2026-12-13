// Enfeites do Catálogo de Natal: bolinhas penduradas, brilhos e o selo dourado.
// Tudo desenhado em SVG/CSS (leve, sem imagem). As animações param sozinhas
// para quem pediu "reduzir movimento" no aparelho (regra em globals.css).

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

/** Três bolinhas de Natal penduradas (vermelha, dourada e verde). */
export function BolinhasNatal({ className = "" }: { className?: string }) {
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

/** Indicador do painel com cara de Natal (bolinhas, brilho, dourado). */
export function KpiNatal({
  rotulo = "Catálogo de Natal",
  valor,
  detalhe,
  children,
}: {
  rotulo?: string;
  valor: string;
  detalhe: string;
  children?: React.ReactNode;
}) {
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
        {rotulo}
      </span>
      <p className="num relative mt-3 font-display text-headline-lg text-[#3d2204]">{valor}</p>
      <span className="relative mt-2 inline-flex items-center rounded-full bg-white/75 px-2 py-0.5 text-label-sm text-[#7a3d06]">
        {detalhe}
      </span>
      {children && <div className="relative mt-2">{children}</div>}
    </div>
  );
}

/** Selo dourado com o texto do lojista (ou "Natal"). */
export function SeloNatal({
  texto,
  grande = false,
  className = "",
}: {
  texto?: string;
  grande?: boolean;
  className?: string;
}) {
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
      <span className="truncate">{texto?.trim() || "Natal"}</span>
    </span>
  );
}

/** Bolinha pequena para botões e títulos. */
export function BolinhaIcone({ cor = "#c8322b", className = "h-4 w-4" }: { cor?: string; className?: string }) {
  return (
    <svg viewBox="0 0 16 18" className={className} aria-hidden="true" focusable="false">
      <rect x={6} y={0.5} width={4} height={3} rx={1} fill="#c99a2e" />
      <circle cx={8} cy={10.5} r={6.6} fill={cor} />
      <ellipse cx={5.6} cy={8} rx={1.4} ry={2.4} fill="#fff" opacity={0.55} transform="rotate(-28 5.6 8)" />
    </svg>
  );
}
