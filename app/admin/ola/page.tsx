"use client";

// Conferir com o ola.click: compara o cardápio que está vendendo hoje com o
// nosso catálogo e aplica o que o dono marcar (esgotados, ocultos, preços,
// produtos novos). Nada é gravado sem o toque em "Aplicar".

import { useCallback, useEffect, useState } from "react";
import { confirmar } from "@/components/Dialogo";
import { recarregarCatalogo } from "@/lib/catalogo-store";

const GRUPOS = ["esgotaram", "voltaram", "sairam", "reaparecem", "pesos", "precos", "novos"] as const;
type Grupo = (typeof GRUPOS)[number];
type Linha = { id: string; nome: string; categoria: string; detalhe?: string; marcar: boolean };
type Diferencas = {
  conferidoEm: string;
  noOla: number;
  noNosso: number;
  criadosNoPainel: number;
  alerta?: string;
} & Record<Grupo, Linha[]>;

const TEXTO: Record<Grupo, { titulo: string; acao: string; icone: string; cor: string }> = {
  esgotaram: { titulo: "Esgotaram", acao: "No ola.click estão esgotados. Aqui passam a aparecer como esgotados.", icone: "block", cor: "text-error" },
  voltaram: { titulo: "Voltaram a ter", acao: "Aqui estão como esgotados, mas lá estão à venda. O “esgotado” sai.", icone: "check_circle", cor: "text-tertiary" },
  sairam: { titulo: "Saíram do cardápio", acao: "Não aparecem mais no ola.click. Ficam ocultos na loja e continuam no painel.", icone: "visibility_off", cor: "text-error" },
  reaparecem: { titulo: "Voltaram ao cardápio", acao: "Tinham sido ocultados por esta conferência e estão de volta lá. Voltam a aparecer na loja.", icone: "visibility", cor: "text-tertiary" },
  pesos: { titulo: "Mesmo produto, outro peso", acao: "Só o peso mudou no nome. O produto que já existe aqui recebe o nome e o preço novos.", icone: "scale", cor: "text-on-surface" },
  precos: { titulo: "Preços e variações", acao: "O preço daqui passa a ser o do ola.click.", icone: "sell", cor: "text-on-surface" },
  novos: { titulo: "Novos no ola.click", acao: "Ainda não existem aqui. São cadastrados com nome, descrição, preço e foto.", icone: "add_circle", cor: "text-tertiary" },
};

type Marcados = Record<Grupo, Set<string>>;
const vazio = (): Marcados => Object.fromEntries(GRUPOS.map((g) => [g, new Set<string>()])) as Marcados;
const padrao = (d: Diferencas): Marcados =>
  Object.fromEntries(GRUPOS.map((g) => [g, new Set(d[g].filter((l) => l.marcar).map((l) => l.id))])) as Marcados;

export default function ConferirOla() {
  const [dif, setDif] = useState<Diferencas | null>(null);
  const [marcados, setMarcados] = useState<Marcados>(vazio);
  const [carregando, setCarregando] = useState(true);
  const [aplicando, setAplicando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");

  const conferir = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const r = await fetch("/api/ola", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
      setDif(j as Diferencas);
      setMarcados(padrao(j as Diferencas));
    } catch (e) {
      setErro((e as Error).message || "Não foi possível conferir agora.");
    } finally {
      setCarregando(false);
    }
  }, []);

  useEffect(() => {
    // A primeira conferência começa sozinha ao abrir a tela.
    const t = setTimeout(conferir, 0);
    return () => clearTimeout(t);
  }, [conferir]);

  const total = GRUPOS.reduce((n, g) => n + marcados[g].size, 0);
  const diferencas = dif ? GRUPOS.reduce((n, g) => n + dif[g].length, 0) : 0;

  function alternar(g: Grupo, id: string) {
    setMarcados((m) => {
      const s = new Set(m[g]);
      if (s.has(id)) s.delete(id);
      else s.add(id);
      return { ...m, [g]: s };
    });
  }
  function alternarGrupo(g: Grupo) {
    if (!dif) return;
    setMarcados((m) => ({ ...m, [g]: m[g].size === dif[g].length ? new Set() : new Set(dif[g].map((l) => l.id)) }));
  }

  async function aplicar() {
    if (!dif || !total) return;
    const partes = GRUPOS.filter((g) => marcados[g].size).map((g) => `${TEXTO[g].titulo.toLowerCase()}: ${marcados[g].size}`);
    const sim = await confirmar({
      titulo: `Aplicar ${total} ${total === 1 ? "mudança" : "mudanças"} no catálogo?`,
      mensagem: `${partes.join(" · ")}. Dá para desfazer depois em Produtos, um por um.`,
      okLabel: "Aplicar",
    });
    if (!sim) return;
    setAplicando(true);
    setErro("");
    setFeito("");
    try {
      const r = await fetch("/api/ola", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ selecao: Object.fromEntries(GRUPOS.map((g) => [g, [...marcados[g]]])) }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
      setFeito(`Pronto: ${j.produtos} ${j.produtos === 1 ? "produto atualizado" : "produtos atualizados"} no catálogo.`);
      await recarregarCatalogo();
      await conferir();
    } catch (e) {
      setErro((e as Error).message || "Não foi possível aplicar.");
    } finally {
      setAplicando(false);
    }
  }

  return (
    <div className="mx-auto max-w-[56rem] pb-28" data-ola>
      <div className="mb-md flex flex-wrap items-start justify-between gap-sm">
        <div>
          <h1 className="text-headline-md font-semibold text-on-surface">Conferir com o ola.click</h1>
          <p className="mt-1 max-w-[40rem] text-body-md text-on-surface-variant">
            Compara o cardápio que está vendendo hoje no ola.click com o catálogo daqui: o que esgotou, o que voltou, o
            que saiu, preços e produtos novos. Nada muda sem você tocar em Aplicar.
          </p>
        </div>
        <button
          onClick={conferir}
          disabled={carregando || aplicando}
          className="flex items-center gap-1.5 rounded-lg border border-outline-variant px-3 py-2 text-label-md text-on-surface disabled:opacity-50"
        >
          <span className={`material-symbols-outlined text-[20px] ${carregando ? "animate-spin" : ""}`}>sync</span>
          {carregando ? "Conferindo…" : "Conferir de novo"}
        </button>
      </div>

      {erro && (
        <p role="alert" data-ola-erro className="mb-md rounded-xl bg-error-container/40 px-4 py-3 text-body-md text-on-surface">
          {erro}
        </p>
      )}
      {feito && (
        <p data-ola-feito className="mb-md rounded-xl bg-tertiary/10 px-4 py-3 text-body-md text-tertiary">
          {feito}
        </p>
      )}

      {carregando && !dif && <p className="text-body-md text-on-surface-variant">Lendo o cardápio do ola.click…</p>}

      {dif && (
        <>
          <p className="mb-md text-body-md text-on-surface-variant" data-ola-resumo>
            <b className="text-on-surface">{dif.noOla}</b> produtos no ola.click hoje ·{" "}
            <b className="text-on-surface">{dif.noNosso}</b> no nosso catálogo
            {dif.criadosNoPainel > 0 && (
              <> · {dif.criadosNoPainel} {dif.criadosNoPainel === 1 ? "criado" : "criados"} no painel (fora da conferência)</>
            )}
          </p>

          {dif.alerta && (
            <p role="alert" data-ola-alerta className="mb-md rounded-xl border border-error/40 bg-error-container/30 px-4 py-3 text-body-md text-on-surface">
              {dif.alerta}
            </p>
          )}

          {diferencas === 0 ? (
            <p data-ola-igual className="flex items-center gap-2 rounded-xl bg-surface px-4 py-5 text-body-lg text-tertiary">
              <span className="material-symbols-outlined">check_circle</span>
              Tudo igual: o catálogo daqui está de acordo com o ola.click.
            </p>
          ) : (
            <div className="space-y-3">
              {GRUPOS.filter((g) => dif[g].length).map((g) => {
                const t = TEXTO[g];
                const todos = marcados[g].size === dif[g].length;
                return (
                  <details key={g} data-ola-grupo={g} className="group rounded-2xl border border-outline-variant/60 bg-surface">
                    <summary className="flex cursor-pointer list-none items-center gap-3 p-4">
                      <input
                        type="checkbox"
                        aria-label={`Marcar todos de ${t.titulo}`}
                        checked={todos}
                        ref={(el) => {
                          if (el) el.indeterminate = marcados[g].size > 0 && !todos;
                        }}
                        onChange={() => alternarGrupo(g)}
                        onClick={(e) => e.stopPropagation()}
                        className="h-5 w-5 flex-shrink-0 accent-primary"
                      />
                      <span className={`material-symbols-outlined ${t.cor}`}>{t.icone}</span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-title-md font-semibold text-on-surface">
                          {t.titulo} <span className="font-normal text-on-surface-variant">({marcados[g].size} de {dif[g].length})</span>
                        </span>
                        <span className="block text-body-md text-on-surface-variant">{t.acao}</span>
                      </span>
                      <span className="material-symbols-outlined text-on-surface-variant transition-transform group-open:rotate-180">expand_more</span>
                    </summary>
                    <ul className="divide-y divide-outline-variant/30 border-t border-outline-variant/40">
                      {dif[g].map((l) => (
                        <li key={l.id}>
                          <label className="flex cursor-pointer items-start gap-3 px-4 py-2.5 hover:bg-surface-container/50">
                            <input
                              type="checkbox"
                              checked={marcados[g].has(l.id)}
                              onChange={() => alternar(g, l.id)}
                              className="mt-0.5 h-5 w-5 flex-shrink-0 accent-primary"
                            />
                            <span className="min-w-0">
                              <span className="block text-body-lg text-on-surface">{l.nome}</span>
                              <span className="block text-caption text-on-surface-variant">
                                {[l.categoria, l.detalhe].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </details>
                );
              })}
            </div>
          )}
        </>
      )}

      {dif && diferencas > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-outline-variant/60 bg-surface/95 p-3 backdrop-blur lg:left-[17rem]">
          <div className="mx-auto flex max-w-[56rem] items-center justify-between gap-3">
            <p className="text-body-md text-on-surface-variant">
              {total} de {diferencas} {diferencas === 1 ? "mudança marcada" : "mudanças marcadas"}
            </p>
            <button
              onClick={aplicar}
              disabled={!total || aplicando || carregando || Boolean(dif.alerta)}
              data-ola-aplicar
              className="flex items-center gap-2 rounded-xl bg-primary px-5 py-3 text-label-lg text-on-primary disabled:opacity-50"
            >
              <span className="material-symbols-outlined text-[20px]">done_all</span>
              {aplicando ? "Aplicando…" : "Aplicar o que está marcado"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
