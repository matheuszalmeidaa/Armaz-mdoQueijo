"use client";

import Link from "next/link";
import { useConfig, DIAS_SEMANA, type DiaHorario } from "@/lib/config-store";
import { LOJAS_RETIRADA } from "@/lib/regras";
import { linksRedes } from "@/lib/redes";
import { PreferenciasCookies } from "@/components/MetaPixel";
import { PreferenciaMedicao } from "@/components/Jornada";

// Agrupa dias seguidos com o mesmo horário (começando na segunda):
// "Seg a Sex · 08:00–18:00", "Sáb · 08:00–12:00", "Dom · fechado".
function gruposDeHorario(horarios: DiaHorario[]) {
  const ordem = [1, 2, 3, 4, 5, 6, 0]; // seg..dom
  const curto = (i: number) => DIAS_SEMANA[i].slice(0, 3);
  const chave = (d?: DiaHorario) =>
    d && d.aberto ? `${d.abre}–${d.fecha}` : "fechado";
  const grupos: { de: number; ate: number; texto: string }[] = [];
  for (const i of ordem) {
    const texto = chave(horarios[i]);
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.texto === texto) ultimo.ate = i;
    else grupos.push({ de: i, ate: i, texto });
  }
  return grupos.map((g) => ({
    dias: g.de === g.ate ? curto(g.de) : `${curto(g.de)} a ${curto(g.ate)}`,
    texto: g.texto,
  }));
}

// Rodapé da loja do cliente: lojas, horário de atendimento online, contatos e
// navegação — fechando com a marca em destaque.
export function RodapeLoja() {
  const cfg = useConfig();
  const redes = linksRedes(cfg.redes, cfg.whatsapp);
  const horarios = gruposDeHorario(cfg.horarios ?? []);

  return (
    <footer className="mt-xl px-md pb-md">
      <div className="relative mx-auto max-w-6xl overflow-hidden rounded-3xl bg-primary text-on-primary">
        <div className="pointer-events-none absolute -right-24 -top-24 h-64 w-64 rounded-full bg-primary-container/40 blur-3xl" />

        <div className="relative grid gap-lg p-lg sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr_1fr] lg:p-xl">
          <div>
            <p className="font-titulo text-[26px] font-bold leading-tight text-cream-surface">
              Armazém do Queijo
            </p>
            <p className="mt-2 max-w-[28ch] text-body-md text-on-primary/70">
              Queijos artesanais e iguarias selecionadas, em Itabuna-BA.
            </p>
            {redes.length > 0 && (
              <div className="mt-md flex flex-wrap gap-2">
                {redes.map((l) => (
                  <a
                    key={l.rotulo}
                    href={l.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center gap-1.5 rounded-full border border-on-primary/20 bg-on-primary/10 px-3.5 py-2 text-label-md text-on-primary transition-colors hover:bg-on-primary/20"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {l.icone}
                    </span>
                    {l.rotulo}
                  </a>
                ))}
              </div>
            )}
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-on-primary/50">
              Nossas lojas
            </p>
            <ul className="mt-3 space-y-3">
              {LOJAS_RETIRADA.map((l) => (
                <li key={l.id} className="text-body-md">
                  <p className="font-semibold text-cream-surface">{l.nome}</p>
                  <p className="text-on-primary/70">{l.endereco}</p>
                  {l.maps && (
                    <a
                      href={l.maps}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-0.5 inline-flex items-center gap-1 text-label-sm text-secondary-fixed-dim hover:underline"
                    >
                      Como chegar
                      <span className="material-symbols-outlined text-[14px]">
                        north_east
                      </span>
                    </a>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-on-primary/50">
              Pedidos online
            </p>
            <ul className="mt-3 space-y-1.5 text-body-md">
              {horarios.map((h) => (
                <li key={h.dias} className="flex justify-between gap-3">
                  <span className="text-on-primary/70">{h.dias}</span>
                  <span className="num font-medium text-cream-surface">
                    {h.texto}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-on-primary/50">
              Navegue
            </p>
            <ul className="mt-3 space-y-2 text-body-md">
              <li>
                <Link href="/loja" className="text-on-primary/80 hover:text-cream-surface">
                  Catálogo
                </Link>
              </li>
              <li>
                <Link href="/pedidos-atacado" className="text-on-primary/80 hover:text-cream-surface">
                  Comprar no atacado
                </Link>
              </li>
              <li>
                <Link href="/pedido" className="text-on-primary/80 hover:text-cream-surface">
                  Acompanhar pedido
                </Link>
              </li>
            </ul>
          </div>
        </div>

        <div className="relative flex flex-wrap items-center justify-between gap-2 border-t border-on-primary/10 px-lg py-4 text-label-sm text-on-primary/50 lg:px-xl">
          <span suppressHydrationWarning>
            © {new Date().getFullYear()} Armazém do Queijo
          </span>
          <PreferenciasCookies />
          <PreferenciaMedicao />
          <span>Itabuna · Bahia</span>
        </div>

        {/* Marca gigante, cortada na base (assinatura do rodapé) */}
        <p
          aria-hidden
          className="pointer-events-none relative -mb-[0.28em] select-none whitespace-nowrap px-lg font-titulo text-[19vw] font-bold leading-none tracking-tight text-on-primary/[0.07] lg:px-xl lg:text-[112px]"
        >
          Armazém do Queijo
        </p>
      </div>
    </footer>
  );
}
