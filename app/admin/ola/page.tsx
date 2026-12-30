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
type Auto = {
  ligada: boolean;
  ultima: string | null;
  resultado: { quando: string; produtos: number; feitos: Record<Grupo, number>; reposicionados?: number; categorias?: boolean } | null;
  erro: string | null;
};
type Diferencas = {
  conferidoEm: string;
  noOla: number;
  noNosso: number;
  criadosNoPainel: number;
  alerta?: string;
  auto?: Auto;
  // Ordem do cardápio: produtos fora do lugar e se a ordem das categorias difere.
  ordem?: { produtos: number; categorias: boolean };
  // "Esgotado" diferente daqui para lá que a conferência não mexe (marcado no painel).
  divergem?: { soAqui: LinhaLado[]; soLa: LinhaLado[] };
} & Record<Grupo, Linha[]>;
type LinhaLado = { id: string; nome: string; categoria: string; detalhe?: string; link?: string };

// O pedido pronto para colar no Claude que controla o navegador (já logado no
// painel do ola.click): marca como esgotado lá o que está esgotado só aqui.
const pedidoParaOla = (linhas: LinhaLado[]) =>
  [
    'Você está no meu navegador, com o painel de administração do ola.click da loja "Armazém do Queijo" aberto e já logado. Se não estiver logado, pare e me avise. Não tente entrar e não peça a minha senha.',
    "",
    'Tarefa: marcar como ESGOTADO, no cardápio do ola.click, cada produto da lista no fim desta mensagem. É só mudar a disponibilidade do produto para "Esgotado": ele continua aparecendo no cardápio, mas não pode ser pedido.',
    "",
    "Regras:",
    "- Não exclua, não oculte e não arquive nenhum produto.",
    "- Não mude nome, preço, foto, descrição, categoria nem ordem.",
    "- Ache cada produto pelo nome e confira a categoria e o preço antes de mexer. Se houver mais de um com nome parecido, ou se o preço não bater, não mexa nele e anote.",
    "- Se o produto tiver variações (tamanhos), marque todas como esgotadas.",
    '- Se o produto já estiver esgotado, deixe como está e anote "já estava".',
    '- Depois de cada produto, confira na tela que ele ficou como "Esgotado" antes de ir para o próximo.',
    "- Não mexa em nenhum produto fora da lista.",
    "- Se o painel pedir alguma confirmação que não seja a de marcar como esgotado, pare e me pergunte.",
    "",
    "No fim, me mostre uma tabela com: produto e o que foi feito (marcado, já estava, não encontrado, ou não mexi e por quê).",
    "",
    "Lista (categoria | nome | preço | página pública, para conferir):",
    ...linhas.map((l, i) => `${i + 1}. ${[l.categoria, l.nome, l.detalhe, l.link].filter(Boolean).join(" | ")}`),
  ].join("\n");

const quando = (iso: string) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const hoje = d.toDateString() === new Date().toDateString();
  const hora = d.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return hoje ? `hoje às ${hora}` : `${d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })} às ${hora}`;
};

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
  const [ordemMarcada, setOrdemMarcada] = useState(true);
  const [carregando, setCarregando] = useState(true);
  const [aplicando, setAplicando] = useState(false);
  const [erro, setErro] = useState("");
  const [feito, setFeito] = useState("");
  const [trocandoAuto, setTrocandoAuto] = useState(false);
  const [copiado, setCopiado] = useState(false);

  async function copiarPedido(linhas: LinhaLado[]) {
    try {
      await navigator.clipboard.writeText(pedidoParaOla(linhas));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch {
      setErro("Não consegui copiar. Selecione a lista e copie à mão.");
    }
  }

  const conferir = useCallback(async () => {
    setCarregando(true);
    setErro("");
    try {
      const r = await fetch("/api/ola", { cache: "no-store" });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
      setDif(j as Diferencas);
      setMarcados(padrao(j as Diferencas));
      setOrdemMarcada(true);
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

  // A ordem do cardápio conta como UMA mudança (não uma por produto).
  const ordemDif = Boolean(dif?.ordem && (dif.ordem.produtos > 0 || dif.ordem.categorias));
  const ordemVai = ordemDif && ordemMarcada;
  const total = GRUPOS.reduce((n, g) => n + marcados[g].size, 0) + (ordemVai ? 1 : 0);
  const diferencas = (dif ? GRUPOS.reduce((n, g) => n + dif[g].length, 0) : 0) + (ordemDif ? 1 : 0);
  const soAqui = dif?.divergem?.soAqui ?? [];
  const soLa = dif?.divergem?.soLa ?? [];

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

  async function alternarAuto() {
    if (!dif?.auto) return;
    const ligar = !dif.auto.ligada;
    if (!ligar) {
      const sim = await confirmar({
        titulo: "Desligar a atualização automática?",
        mensagem: "O catálogo daqui deixa de acompanhar o ola.click sozinho. Você continua podendo conferir e aplicar por esta tela.",
        okLabel: "Desligar",
      });
      if (!sim) return;
    }
    setTrocandoAuto(true);
    setErro("");
    try {
      const r = await fetch("/api/ola", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ auto: ligar }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
      setDif((d) => (d ? { ...d, auto: j.auto as Auto } : d));
    } catch (e) {
      setErro((e as Error).message || "Não foi possível mudar a atualização automática.");
    } finally {
      setTrocandoAuto(false);
    }
  }

  async function aplicar() {
    if (!dif || !total) return;
    const partes = GRUPOS.filter((g) => marcados[g].size).map((g) => `${TEXTO[g].titulo.toLowerCase()}: ${marcados[g].size}`);
    if (ordemVai) partes.push("ordem do cardápio igual à do ola.click");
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
        body: JSON.stringify({ selecao: { ...Object.fromEntries(GRUPOS.map((g) => [g, [...marcados[g]]])), ordem: ordemVai } }),
      });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) throw new Error(j.error || `Erro ${r.status}`);
      setFeito(
        `Pronto: ${j.produtos} ${j.produtos === 1 ? "produto atualizado" : "produtos atualizados"} no catálogo.` +
          (j.reposicionados || j.categorias ? " A ordem do cardápio ficou igual à do ola.click." : "")
      );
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
            que saiu, preços e produtos novos.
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

          {dif.auto && (
            <div data-ola-auto={dif.auto.ligada ? "ligada" : "desligada"} className="mb-md flex items-start gap-3 rounded-2xl border border-outline-variant/60 bg-surface p-4">
              <span className={`material-symbols-outlined mt-0.5 ${dif.auto.ligada ? "text-tertiary" : "text-on-surface-variant"}`}>
                {dif.auto.ligada ? "autorenew" : "sync_disabled"}
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-title-md font-semibold text-on-surface">
                  Atualização automática {dif.auto.ligada ? "ligada" : "desligada"}
                </p>
                <p className="text-body-md text-on-surface-variant">
                  {dif.auto.ligada
                    ? "O catálogo daqui acompanha o ola.click sozinho, a cada meia hora: esgotados, o que saiu ou voltou, preços, produtos novos e a ordem das categorias e dos produtos. O que vale é o que está lá. Desligue quando o catálogo novo passar a ser o oficial."
                    : "Nada muda sozinho. Use os grupos abaixo para conferir e aplicar quando quiser."}
                </p>
                {dif.auto.ligada && (dif.auto.resultado || dif.auto.ultima) && (
                  <p className="mt-1 text-caption text-on-surface-variant" data-ola-auto-ultima>
                    {dif.auto.ultima && <>Última conferência: {quando(dif.auto.ultima)}. </>}
                    {dif.auto.resultado && (
                      <>
                        Última mudança: {quando(dif.auto.resultado.quando)} ({dif.auto.resultado.produtos}{" "}
                        {dif.auto.resultado.produtos === 1 ? "produto" : "produtos"}).
                      </>
                    )}
                  </p>
                )}
                {dif.auto.ligada && dif.auto.erro && (
                  <p className="mt-1 text-caption text-error" data-ola-auto-erro>
                    Na última tentativa não deu para aplicar: {dif.auto.erro}
                  </p>
                )}
              </div>
              <button
                onClick={alternarAuto}
                disabled={trocandoAuto}
                role="switch"
                aria-checked={dif.auto.ligada}
                aria-label="Atualização automática"
                className={`relative mt-1 h-7 w-12 flex-shrink-0 rounded-full transition-colors disabled:opacity-50 ${dif.auto.ligada ? "bg-tertiary" : "bg-outline-variant"}`}
              >
                <span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${dif.auto.ligada ? "left-[1.375rem]" : "left-0.5"}`} />
              </button>
            </div>
          )}

          {dif.alerta && (
            <p role="alert" data-ola-alerta className="mb-md rounded-xl border border-error/40 bg-error-container/30 px-4 py-3 text-body-md text-on-surface">
              {dif.alerta}
            </p>
          )}

          {/* O que foi marcado à mão no painel e o ola.click não acompanha: a
              conferência não mexe (a marcação daqui vale). Só informa. */}
          {soAqui.length > 0 && (
            <div data-ola-so-aqui className="mb-md rounded-2xl border border-warning-amber/50 bg-secondary-container/40 p-4">
              <div className="flex flex-wrap items-start gap-3">
                <span className="material-symbols-outlined mt-0.5 text-on-secondary-container">inventory</span>
                <div className="min-w-0 flex-1">
                  <p className="text-title-md font-semibold text-on-surface">
                    Esgotado só aqui ({soAqui.length})
                  </p>
                  <p className="text-body-md text-on-surface-variant">
                    Você marcou como esgotado no painel, mas o ola.click continua vendendo. Aqui{" "}
                    {soAqui.length === 1 ? "ele fica esgotado" : "eles ficam esgotados"} até você desmarcar; falta marcar lá.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copiarPedido(soAqui)}
                  data-ola-copiar
                  className="flex items-center gap-1.5 rounded-full bg-primary px-4 py-2 text-label-md text-on-primary active:scale-95"
                >
                  <span className="material-symbols-outlined text-[18px]">{copiado ? "check" : "content_copy"}</span>
                  {copiado ? "Copiado" : "Copiar pedido para o Claude"}
                </button>
              </div>
              <ul className="mt-3 space-y-1 text-body-md text-on-surface">
                {soAqui.map((l) => (
                  <li key={l.id} data-ola-so-aqui-item className="flex flex-wrap items-baseline gap-x-2">
                    <span className="font-medium">{l.nome}</span>
                    <span className="text-on-surface-variant">
                      {l.categoria}
                      {l.detalhe ? ` · ${l.detalhe}` : ""}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {soLa.length > 0 && (
            <div data-ola-so-la className="mb-md rounded-2xl border border-outline-variant/60 bg-surface p-4">
              <p className="text-title-md font-semibold text-on-surface">À venda só aqui ({soLa.length})</p>
              <p className="text-body-md text-on-surface-variant">
                No ola.click {soLa.length === 1 ? "está esgotado" : "estão esgotados"}, mas aqui você deixou à venda. A conferência
                não mexe: {soLa.map((l) => l.nome).join(", ")}.
              </p>
            </div>
          )}

          {diferencas === 0 ? (
            <p data-ola-igual className="flex items-center gap-2 rounded-xl bg-surface px-4 py-5 text-body-lg text-tertiary">
              <span className="material-symbols-outlined">check_circle</span>
              {soAqui.length + soLa.length > 0
                ? "Nada para aplicar: fora o que você marcou à mão, o catálogo daqui está de acordo com o ola.click."
                : "Tudo igual: o catálogo daqui está de acordo com o ola.click."}
            </p>
          ) : (
            <div className="space-y-3">
              {ordemDif && dif.ordem && (
                <label data-ola-ordem className="flex cursor-pointer items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface p-4">
                  <input
                    type="checkbox"
                    checked={ordemMarcada}
                    onChange={(e) => setOrdemMarcada(e.target.checked)}
                    aria-label="Deixar a ordem do cardápio igual à do ola.click"
                    className="h-5 w-5 flex-shrink-0 accent-primary"
                  />
                  <span className="material-symbols-outlined text-on-surface">swap_vert</span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-title-md font-semibold text-on-surface">Ordem do cardápio</span>
                    <span className="block text-body-md text-on-surface-variant">
                      {[
                        dif.ordem.categorias ? "A ordem das categorias está diferente da do ola.click" : "",
                        dif.ordem.produtos > 0
                          ? `${dif.ordem.produtos} ${dif.ordem.produtos === 1 ? "produto está" : "produtos estão"} em outra posição ou categoria`
                          : "",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      . Categorias e produtos passam a aparecer na mesma ordem de lá.
                    </span>
                  </span>
                </label>
              )}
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
