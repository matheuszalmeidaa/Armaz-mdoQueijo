"use client";

// Resumo do estoque no Dashboard: o que está acabando, o que vence esta semana
// e se a conferência semanal de cada loja está em dia. Tudo do estoque real.

import Link from "next/link";
import { useState } from "react";
import { useEstoque } from "@/lib/estoque-store";
import { useLojas } from "@/lib/lojas-store";
import { diasParaVencer, lotesVencendo, minimoDe, nomeDe, restanteLote, saldoDe, unidadeDe, fmtQtd } from "@/lib/estoque";
import { diasDesdeConferencia } from "@/lib/conferencia";

export function AlertasEstoque() {
  const estoque = useEstoque();
  const { lojas } = useLojas();
  const [agora] = useState(() => Date.now());

  const produtos = Array.from(new Set(estoque.lotes.map((l) => l.produtoId)));
  const acabando = produtos
    .map((id) => ({ id, saldo: saldoDe(id), min: minimoDe(id) }))
    .filter((p) => p.min > 0 && p.saldo <= p.min)
    .sort((a, b) => a.saldo - b.saldo);
  const vencendo = lotesVencendo(7);
  const atrasadas = lojas.filter((l) => {
    const d = diasDesdeConferencia(estoque, l.id, agora);
    return d === null || d >= 7;
  });
  const semEstoque = estoque.lotes.length === 0;

  if (!semEstoque && !acabando.length && !vencendo.length && !atrasadas.length) return null;

  return (
    <section className="rounded-2xl border border-outline-variant/40 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.05)]">
      <div className="mb-sm flex items-center justify-between gap-sm">
        <h2 className="flex items-center gap-2 font-headline-md text-headline-md text-on-surface">
          <span className="material-symbols-outlined text-secondary">inventory_2</span>
          Estoque
        </h2>
        <Link href="/admin/conferencia" className="flex items-center gap-1 text-label-md text-primary">
          Conferência <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
        </Link>
      </div>

      {semEstoque ? (
        <p className="text-body-md text-on-surface-variant">
          O estoque ainda não foi lançado. Faça a primeira <b>conferência</b> de cada loja: conte o que
          tem na prateleira e o sistema passa a avisar o que está acabando e vencendo.
        </p>
      ) : (
        <div className="grid gap-md md:grid-cols-3">
          <div>
            <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">Acabando</p>
            {acabando.length === 0 ? (
              <p className="mt-1 text-body-md text-on-surface-variant">Nada abaixo do mínimo.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {acabando.slice(0, 5).map((p) => (
                  <li key={p.id} className="flex justify-between gap-2 text-body-md">
                    <span className="truncate text-on-surface">{nomeDe(p.id)}</span>
                    <span className={`shrink-0 font-medium ${p.saldo <= 0 ? "text-danger-red" : "text-warning-amber"}`}>
                      {p.saldo <= 0 ? "zerado" : `restam ${fmtQtd(Math.round(p.saldo * 1000) / 1000, unidadeDe(p.id))}`}
                    </span>
                  </li>
                ))}
                {acabando.length > 5 && (
                  <li className="text-caption text-on-surface-variant">e mais {acabando.length - 5}</li>
                )}
              </ul>
            )}
          </div>
          <div>
            <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">Vencidos e vencendo (7 dias)</p>
            {vencendo.length === 0 ? (
              <p className="mt-1 text-body-md text-on-surface-variant">Nenhum lote.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {vencendo.slice(0, 5).map((l) => (
                  <li key={l.id} className="flex justify-between gap-2 text-body-md">
                    <span className="truncate text-on-surface">{nomeDe(l.produtoId)}</span>
                    <span className={`shrink-0 ${(diasParaVencer(l.validade) ?? 0) < 0 ? "font-medium text-danger-red" : "text-warning-amber"}`}>
                      {fmtQtd(restanteLote(l), unidadeDe(l.produtoId))} ·{" "}
                      {(diasParaVencer(l.validade) ?? 0) < 0 ? "vencido " : ""}
                      {l.validade?.split("-").reverse().slice(0, 2).join("/")}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <div>
            <p className="text-label-sm uppercase tracking-wide text-on-surface-variant">Conferência semanal</p>
            {atrasadas.length === 0 ? (
              <p className="mt-1 text-body-md text-tertiary">Em dia nas lojas.</p>
            ) : (
              <ul className="mt-1 space-y-1">
                {atrasadas.map((l) => {
                  const d = diasDesdeConferencia(estoque, l.id, agora);
                  return (
                    <li key={l.id} className="text-body-md text-on-surface">
                      {l.nome}:{" "}
                      <span className="text-warning-amber">{d === null ? "nunca conferida" : `há ${d} dias`}</span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
