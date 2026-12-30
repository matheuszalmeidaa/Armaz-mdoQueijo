"use client";

// Produtos de um pedido no painel, para LER: uma linha curta por produto, com a
// foto, a quantidade em destaque e de onde ele é. Tocar na linha abre a ficha
// do produto por cima do pedido (foto grande, quem faz, descrição, estoque) e
// "Voltar ao pedido" — ou o voltar do celular — fecha a ficha.

import { useState } from "react";
import { brl, type Produto } from "@/lib/catalogo";
import { useProdutoCfg } from "@/lib/catalogo-store";
import type { ItemLive } from "@/lib/pedidos-store";
import { leituraDoItem } from "@/lib/pedido-edicao";
import { veioDoCombina, ONDE_COMBINA } from "@/lib/pedido-ui";
import { ProdutoImagem } from "@/components/ProdutoImagem";
import { lotesDe, restanteLote, unidadeDe, fmtQtd } from "@/lib/estoque";

const semAcento = (t: string) =>
  t
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/** Produto do catálogo a que o item do pedido se refere (pelo código; sem ele, pelo nome). */
export function produtoDoItem(catalogo: Produto[], it: { produtoId?: string; nome: string }): Produto | undefined {
  if (it.produtoId) {
    const p = catalogo.find((x) => x.id === it.produtoId);
    if (p) return p;
  }
  const nome = semAcento(it.nome);
  return catalogo.find((x) => semAcento(x.nome) === nome);
}

// "Tábua de frios · Sagrado Queijo · Serra da Canastra (MG)". Sem quem faz nem
// origem no cadastro, entra o começo da descrição.
function deOndeE(p: Produto): string {
  const partes = [p.categoria, p.produtor, p.origem].filter(Boolean) as string[];
  if (!p.produtor && !p.origem && p.descricao) partes.push(p.descricao.split("\n")[0].trim());
  return partes.join(" · ");
}

function Foto({ produto, className, icone = 26 }: { produto?: Produto; className: string; icone?: number }) {
  if (!produto?.img)
    return (
      <span className={`flex items-center justify-center bg-surface-container ${className}`}>
        <span className="material-symbols-outlined text-on-surface-variant/50" style={{ fontSize: icone }}>
          {produto?.icone || "inventory_2"}
        </span>
      </span>
    );
  return <ProdutoImagem src={produto.img} alt="" icone={produto.icone} className={className} iconSize={icone} />;
}

export function ListaProdutosPedido({
  itens,
  catalogo,
  atacado,
  nomeDoCombina,
  onVer,
}: {
  itens: ItemLive[];
  catalogo: Produto[];
  atacado: boolean;
  nomeDoCombina: (id?: string) => string;
  onVer: (produtoId: string) => void;
}) {
  return (
    <ul className="space-y-2">
      {itens.map((it, i) => {
        const produto = produtoDoItem(catalogo, it);
        const l = leituraDoItem(it);
        const combina = veioDoCombina(it);
        // O preço de cada um só ajuda quando a linha tem mais de um (ou é por quilo).
        const mostraUnit = l.unidade === "kg" || l.qtdNum !== 1;
        const conteudo = (
          <>
            <Foto produto={produto} className="h-14 w-14 flex-shrink-0 rounded-lg" />
            <span className="min-w-0 flex-1">
              {combina && (
                <span
                  data-combina-item
                  className="mb-1 flex w-fit items-start gap-1 rounded-lg bg-primary px-2 py-0.5 text-[11px] font-semibold leading-snug text-on-primary"
                >
                  <span className="material-symbols-outlined text-[13px]">auto_awesome</span>
                  Sugestão do sistema
                  {nomeDoCombina(it.combinaDe) ? ` · combina com ${nomeDoCombina(it.combinaDe)}` : ""}
                  {ONDE_COMBINA[it.origem ?? ""] ? ` · aceita ${ONDE_COMBINA[it.origem ?? ""]}` : ""}
                </span>
              )}
              <span className="block font-medium leading-snug text-on-surface">{it.nome}</span>
              <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-label-md">
                <strong data-qtd className="num rounded-md bg-primary/10 px-1.5 py-0.5 font-bold text-primary">
                  {it.qtd}
                </strong>
                {mostraUnit && (
                  <span className="num text-on-surface-variant">
                    × {brl(l.precoUnit)}/{l.unidade}
                  </span>
                )}
                {l.desconto > 0 && <span className="num text-on-surface-variant">desconto {brl(l.desconto)}</span>}
              </span>
              {(it.adicionais ?? []).length > 0 && (
                <span className="mt-0.5 block text-label-sm text-on-surface-variant">
                  {(it.adicionais ?? []).map((a) => `+ ${a.nome}`).join(" · ")}
                </span>
              )}
              {atacado && it.pesoRealG ? (
                <span className="num mt-0.5 block text-label-sm text-on-surface-variant">
                  Peso real separado: {String(it.pesoRealG / 1000).replace(".", ",")} kg
                </span>
              ) : null}
              {produto && (
                <span data-de-onde className="mt-0.5 block truncate text-caption text-on-surface-variant">
                  {deOndeE(produto)}
                </span>
              )}
            </span>
            <span className="flex flex-shrink-0 flex-col items-end gap-1">
              <span className="num font-semibold text-on-surface">{brl(it.preco)}</span>
              {produto && (
                <span className="material-symbols-outlined text-[18px] text-on-surface-variant" aria-hidden>
                  chevron_right
                </span>
              )}
            </span>
          </>
        );
        const moldura = `flex w-full items-start gap-3 rounded-xl border p-2.5 text-left ${
          combina ? "border-primary/60 bg-primary/5" : "border-outline-variant/40 bg-surface-container-lowest"
        }`;
        return (
          <li key={i} data-item-pedido>
            {produto ? (
              <button
                type="button"
                onClick={() => onVer(produto.id)}
                aria-label={`Ver o produto ${it.nome}`}
                className={`${moldura} transition-colors active:bg-surface-container`}
              >
                {conteudo}
              </button>
            ) : (
              <div className={moldura}>{conteudo}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Ficha do produto, por cima do pedido. */
export function FichaProdutoPedido({
  produto,
  linhas,
  numero,
  lojas,
  onVoltar,
}: {
  produto: Produto;
  linhas: ItemLive[]; // as linhas deste pedido com este produto
  numero: string;
  lojas: { id: string; nome: string }[];
  onVoltar: () => void;
}) {
  const cfg = useProdutoCfg(produto.id);
  const fotos = [produto.img, ...(cfg.fotos ?? []).map((f) => f.url)].filter(
    (u, i, todas) => !!u && todas.indexOf(u) === i
  );
  const [fotoIdx, setFotoIdx] = useState(0);
  const foto = fotos[Math.min(fotoIdx, fotos.length - 1)];

  // Estoque por loja — só quando o produto tem estoque lançado no painel.
  const unidade = unidadeDe(produto.id);
  const lotes = lotesDe(produto.id);
  const porLoja = lojas
    .map((l) => ({
      nome: l.nome,
      tem: lotes.some((x) => (x.lojaId ?? "") === l.id),
      saldo: lotes.filter((x) => (x.lojaId ?? "") === l.id).reduce((s, x) => s + restanteLote(x), 0),
    }))
    .filter((l) => l.tem);

  const preco =
    produto.tipo === "unidade"
      ? `${brl(produto.preco)} a unidade`
      : `${brl(produto.faixas[0]?.kg ?? 0)} o quilo`;
  const infos = [
    produto.produtor && { rotulo: "Quem faz", valor: produto.produtor },
    produto.origem && { rotulo: "De onde vem", valor: produto.origem },
    produto.premio && { rotulo: "Prêmio", valor: produto.premio },
    produto.intensidade && { rotulo: "Intensidade", valor: produto.intensidade },
    { rotulo: "Categoria", valor: produto.categoria },
    { rotulo: "Preço no catálogo", valor: preco },
    produto.codigoBarras && { rotulo: "Código de barras", valor: produto.codigoBarras },
  ].filter(Boolean) as { rotulo: string; valor: string }[];

  return (
    <div
      role="dialog"
      aria-label={`Produto ${produto.nome}`}
      data-ficha-produto
      className="absolute right-0 top-0 z-20 flex h-full w-full max-w-[32rem] flex-col overflow-y-auto bg-surface shadow-2xl"
    >
      <div className="sticky top-0 z-10 flex items-center gap-1 border-b border-outline-variant/20 bg-surface px-2 py-2">
        <button
          type="button"
          onClick={onVoltar}
          data-ficha-voltar
          className="flex items-center gap-1 rounded-full py-2 pl-2 pr-4 text-label-md font-semibold text-primary hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[20px]">arrow_back</span>
          Voltar ao pedido #{numero}
        </button>
      </div>

      {foto ? (
        <ProdutoImagem
          key={foto}
          src={foto}
          alt={produto.nome}
          icone={produto.icone}
          className="aspect-[4/3] w-full flex-shrink-0 bg-surface-container"
        />
      ) : (
        <Foto produto={undefined} className="aspect-[4/3] w-full flex-shrink-0" icone={56} />
      )}
      {fotos.length > 1 && (
        <div className="flex gap-2 overflow-x-auto px-md pt-sm">
          {fotos.map((u, i) => (
            <button
              key={u}
              type="button"
              onClick={() => setFotoIdx(i)}
              aria-label={`Foto ${i + 1} de ${fotos.length}`}
              className={`h-14 w-14 flex-shrink-0 overflow-hidden rounded-lg border-2 ${
                i === fotoIdx ? "border-primary" : "border-transparent"
              }`}
            >
              <ProdutoImagem src={u} alt="" icone={produto.icone} className="h-full w-full" iconSize={20} />
            </button>
          ))}
        </div>
      )}

      <div className="space-y-md p-md">
        <div>
          <h3 data-ficha-nome className="font-headline-md text-headline-md leading-tight text-primary">
            {produto.nome}
          </h3>
          {produto.esgotado && (
            <span className="mt-1 inline-block rounded-md bg-error-container px-2 py-0.5 text-label-sm font-semibold text-on-error-container">
              Marcado como esgotado no catálogo
            </span>
          )}
          {cfg.oculto && (
            <span className="ml-1 mt-1 inline-block rounded-md bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">
              Oculto na loja
            </span>
          )}
        </div>

        <div data-ficha-no-pedido className="rounded-xl bg-primary/10 p-sm">
          <p className="text-label-sm font-semibold uppercase tracking-wide text-primary">Neste pedido</p>
          {linhas.map((it, i) => (
            <p key={i} className="mt-1 flex items-baseline justify-between gap-2 text-body-md text-on-surface">
              <span>
                <strong className="num font-bold">{it.qtd}</strong>
                {it.nome !== produto.nome ? ` · ${it.nome}` : ""}
                {(it.adicionais ?? []).length > 0 ? ` (${(it.adicionais ?? []).map((a) => `+ ${a.nome}`).join(", ")})` : ""}
              </span>
              <span className="num font-semibold">{brl(it.preco)}</span>
            </p>
          ))}
        </div>

        {porLoja.length > 0 && (
          <div data-ficha-estoque className="rounded-xl border border-outline-variant/40 p-sm">
            <p className="text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">
              Estoque lançado
            </p>
            {porLoja.map((l) => (
              <p key={l.nome} className="mt-1 flex justify-between text-body-md text-on-surface">
                <span>{l.nome}</span>
                <span className="num font-semibold">{fmtQtd(Math.round(l.saldo * 1000) / 1000, unidade)}</span>
              </p>
            ))}
          </div>
        )}

        <dl className="grid grid-cols-2 gap-x-sm gap-y-2">
          {infos.map((x) => (
            <div key={x.rotulo}>
              <dt className="text-label-sm text-on-surface-variant">{x.rotulo}</dt>
              <dd className="text-body-md text-on-surface">{x.valor}</dd>
            </div>
          ))}
        </dl>

        {produto.descricao && (
          <div>
            <p className="text-label-sm font-semibold uppercase tracking-wide text-on-surface-variant">Descrição</p>
            <p data-ficha-descricao className="mt-1 whitespace-pre-line text-body-md leading-relaxed text-on-surface">
              {produto.descricao}
            </p>
          </div>
        )}
        {produto.nota && (
          <p className="rounded-lg bg-warning-amber/10 px-3 py-2 text-label-md text-on-surface">{produto.nota}</p>
        )}

        <button
          type="button"
          onClick={onVoltar}
          className="w-full rounded-lg border border-primary py-3 text-body-md font-semibold text-primary"
        >
          Voltar ao pedido
        </button>
      </div>
    </div>
  );
}
