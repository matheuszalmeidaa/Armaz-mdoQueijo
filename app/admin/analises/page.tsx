"use client";

// Análises: como os clientes usam a loja. Funil da visita ao pedido, carrinhos
// que ficaram pelo caminho, ticket médio comparado, o que o "Combina com"
// vendeu, quanto tempo o cliente leva e os erros que ele encontrou.
// Tudo vem de /api/analises (só o Administrador abre).

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { brl } from "@/lib/catalogo";
import { useConfig } from "@/lib/config-store";

type Canal = { pedidos: number; faturamento: number; ticket: number | null; itens: number | null };
type Parado = {
  visitante: string;
  inicio: string;
  fim: string;
  agora: boolean;
  valor: number;
  itens: { p: string; n: string; q: number; v: number }[];
  parou_em: string;
  origem: string | null;
  cliente: string | null;
  telefone: string | null;
  compras: number;
};
type Resumo = {
  de: string;
  ate: string;
  desde: string | null;
  funil: {
    visitas: number;
    visitantes: number;
    viram_produto: number;
    adicionaram: number;
    carrinho: number;
    identificacao: number;
    revisao: number;
    pediram: number;
  };
  dias: { dia: string; visitas: number; carrinhos: number; pedidos: number }[];
  origens: { origem: string; visitas: number; carrinhos: number; pedidos: number }[];
  parados: { total: number; valor: number; agora: number; voltaram: number; lista: Parado[] };
  ticket: { atual: Record<string, Canal>; anterior: Record<string, Canal> };
  combina: {
    ofertas: number;
    adicoes: number;
    adicoes_oferta: number;
    adicoes_produto: number;
    adicoes_carrinho: number;
    pedidos_com: number;
    pedidos_sem: number;
    ticket_com: number | null;
    ticket_sem: number | null;
    itens_vendidos: number;
    valor_vendido: number;
    pares: { de: string; de_nome: string | null; produto: string; nome: string | null; vezes: number }[];
  };
  juntos: { a: string; a_nome: string | null; b: string; b_nome: string | null; vezes: number }[];
  tempos: Record<string, number | null>;
  erros: { onde: string; texto: string | null; vezes: number; pessoas: number; ultimo: string }[];
  buscas: { termo: string; vezes: number; sem_resultado: number }[];
  produtos: { produto: string; nome: string | null; esgotado: boolean; viram: number; adicionaram: number }[];
};

const PERIODOS = [
  { id: "hoje", rotulo: "Hoje", anterior: "ontem até esta hora" },
  { id: "7", rotulo: "7 dias", anterior: "os 7 dias anteriores" },
  { id: "30", rotulo: "30 dias", anterior: "os 30 dias anteriores" },
  { id: "mes", rotulo: "Este mês", anterior: "os mesmos dias do período anterior" },
] as const;

const ETAPA: Record<string, string> = {
  vitrine: "na vitrine",
  carrinho: "no carrinho",
  identificacao: "no nome e telefone",
  endereco: "no endereço",
  revisao: "na revisão do pedido",
};
const CANAIS = [
  { id: "Delivery", nome: "Loja online" },
  { id: "PDV", nome: "Balcão (PDV)" },
  { id: "Atacado", nome: "Atacado" },
];
const ONDE_ERRO: Record<string, string> = { pagina: "Na tela", pedido: "Ao enviar o pedido", cep: "No CEP" };

const pct = (parte: number, todo: number) => (todo > 0 ? Math.round((parte / todo) * 100) : 0);

function duracao(seg: number | null | undefined): string {
  if (seg === null || seg === undefined) return "—";
  const s = Math.round(seg);
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min${s % 60 ? ` ${s % 60} s` : ""}`;
  const h = Math.floor(m / 60);
  return `${h} h${m % 60 ? ` ${m % 60} min` : ""}`;
}

function haQuanto(iso: string, agora: number): string {
  const min = Math.max(0, Math.round((agora - new Date(iso).getTime()) / 60000));
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.round(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.round(h / 24);
  return `há ${d} dia${d === 1 ? "" : "s"}`;
}

const dataCurta = (iso: string) =>
  new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });

function linkWhats(telefone: string, nome: string | null): string {
  const d = telefone.replace(/\D/g, "");
  const numero = d.length <= 11 ? `55${d}` : d;
  const texto = `Oi${nome ? `, ${nome.split(" ")[0]}` : ""}! Aqui é do Armazém do Queijo. Posso ajudar com o seu pedido?`;
  return `https://wa.me/${numero}?text=${encodeURIComponent(texto)}`;
}

export default function AdminAnalises() {
  const cfg = useConfig();
  const [periodo, setPeriodo] = useState<(typeof PERIODOS)[number]["id"]>("7");
  const [comEquipe, setComEquipe] = useState(false);
  const [resumo, setResumo] = useState<Resumo | null>(null);
  const [estado, setEstado] = useState<"carregando" | "ok" | "faltaEtapa" | "semBanco" | "erro">("carregando");
  const [agora, setAgora] = useState(0);

  const carregar = useCallback(async () => {
    try {
      const res = await fetch(`/api/analises?periodo=${periodo}${comEquipe ? "&equipe=1" : ""}`, {
        cache: "no-store",
      });
      const j = await res.json().catch(() => ({}));
      setAgora(Date.now());
      if (j.faltaEtapa) return setEstado("faltaEtapa");
      if (j.semBanco) return setEstado("semBanco");
      if (!res.ok || !j.resumo) return setEstado("erro");
      setResumo(j.resumo as Resumo);
      setEstado("ok");
    } catch {
      setEstado("erro");
    }
  }, [periodo, comEquipe]);

  useEffect(() => {
    const primeiro = setTimeout(carregar, 0);
    const t = setInterval(carregar, 60_000);
    return () => {
      clearTimeout(primeiro);
      clearInterval(t);
    };
  }, [carregar]);

  const anterior = PERIODOS.find((p) => p.id === periodo)?.anterior ?? "o período anterior";

  return (
    <div className="space-y-lg pb-xl" data-analises>
      <header className="flex flex-wrap items-end justify-between gap-md">
        <div>
          <h1 className="font-headline-lg text-headline-lg text-primary">Análises</h1>
          <p className="max-w-[60ch] text-body-md text-on-surface-variant">
            Como os clientes usam a loja: onde param, o que levam junto e quanto gastam.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-sm">
          <div className="flex rounded-full bg-surface-container p-0.5 text-label-md" role="tablist" aria-label="Período">
            {PERIODOS.map((p) => (
              <button
                key={p.id}
                role="tab"
                aria-selected={periodo === p.id}
                onClick={() => {
                  setEstado("carregando");
                  setPeriodo(p.id);
                }}
                className={`rounded-full px-3.5 py-1.5 ${periodo === p.id ? "bg-surface-container-lowest text-on-surface shadow-sm" : "text-on-surface-variant"}`}
              >
                {p.rotulo}
              </button>
            ))}
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-label-md text-on-surface-variant">
            <input
              type="checkbox"
              checked={comEquipe}
              onChange={(e) => {
                setEstado("carregando");
                setComEquipe(e.target.checked);
              }}
              className="h-4 w-4 accent-primary"
            />
            Contar os testes da equipe
          </label>
        </div>
      </header>

      {estado === "faltaEtapa" && (
        <Aviso icone="database" titulo="Falta um passo no banco para a medição começar">
          Rode o arquivo <b>etapa-9-analises.sql</b> no SQL Editor do Supabase (pasta{" "}
          <code>supabase/etapas</code>). Ele cria a tabela que guarda a jornada dos clientes. Até lá a
          loja funciona normalmente, só não mede.
        </Aviso>
      )}
      {estado === "semBanco" && (
        <Aviso icone="cloud_off" titulo="Sem ligação com o banco">
          As análises precisam do banco. Veja Configurações → Conexão.
        </Aviso>
      )}
      {estado === "erro" && (
        <Aviso icone="error" titulo="Não foi possível carregar agora">
          Tente de novo em instantes.
        </Aviso>
      )}
      {estado === "carregando" && (
        <p className="text-body-md text-on-surface-variant" role="status">Carregando…</p>
      )}

      {resumo && estado === "ok" && (
        <Painel r={resumo} agora={agora} anterior={anterior} ticketAntes={cfg.ticketAntes ?? 0} comEquipe={comEquipe} />
      )}
    </div>
  );
}

function Painel({
  r,
  agora,
  anterior,
  ticketAntes,
  comEquipe,
}: {
  r: Resumo;
  agora: number;
  anterior: string;
  ticketAntes: number;
  comEquipe: boolean;
}) {
  const f = r.funil;
  const semVisitas = f.visitas === 0;
  const passos = [
    { rotulo: "Entraram na loja", n: f.visitas },
    { rotulo: "Abriram um produto", n: f.viram_produto },
    { rotulo: "Puseram no carrinho", n: f.adicionaram },
    { rotulo: "Abriram o carrinho", n: f.carrinho },
    { rotulo: "Deram nome e telefone", n: f.identificacao },
    { rotulo: "Chegaram à revisão", n: f.revisao },
    { rotulo: "Fizeram o pedido", n: f.pediram },
  ];
  const maxDia = Math.max(1, ...r.dias.map((d) => d.visitas));
  const c = r.combina;

  return (
    <>
      {!r.desde ? (
        <Aviso icone="hourglass_empty" titulo="A medição está ligada, esperando as primeiras visitas">
          Assim que os clientes entrarem na loja nova, os números aparecem aqui.{" "}
          {!comEquipe && "As visitas de quem está logado no painel não contam: para ver os seus testes, marque “Contar os testes da equipe”."}
        </Aviso>
      ) : (
        <p className="text-label-md text-on-surface-variant">
          Medindo desde {dataCurta(r.desde)}.{" "}
          {!comEquipe && "Visitas de quem está logado no painel ficam de fora."}
        </p>
      )}

      {/* Ticket médio */}
      <Bloco titulo="Ticket médio" sub={`Valor médio por pedido, comparado com ${anterior}. Pedido cancelado não conta.`}>
        <div className="grid gap-md sm:grid-cols-2 xl:grid-cols-3">
          {CANAIS.map(({ id, nome }) => {
            const a = r.ticket.atual[id];
            const b = r.ticket.anterior[id];
            if (!a && !b) return null;
            const delta = a?.ticket && b?.ticket ? Math.round(((a.ticket - b.ticket) / b.ticket) * 100) : null;
            return (
              <div key={id} className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-md" data-ticket={id}>
                <p className="text-label-md text-on-surface-variant">{nome}</p>
                <p className="num mt-1 text-[30px] font-semibold leading-none text-on-surface">
                  {a?.ticket ? brl(a.ticket) : "—"}
                </p>
                <p className="mt-2 text-label-md">
                  {delta === null ? (
                    <span className="text-on-surface-variant">
                      {b?.ticket ? `Antes: ${brl(b.ticket)}` : "Sem pedidos no período anterior para comparar"}
                    </span>
                  ) : (
                    <span className={delta >= 0 ? "text-tertiary" : "text-danger-red"}>
                      {delta >= 0 ? "▲" : "▼"} {Math.abs(delta)}% · antes {brl(b!.ticket!)}
                    </span>
                  )}
                </p>
                <p className="mt-2 text-label-sm text-on-surface-variant">
                  {a?.pedidos ?? 0} pedido{a?.pedidos === 1 ? "" : "s"} · {brl(a?.faturamento ?? 0)}
                  {a?.itens ? ` · ${String(a.itens).replace(".", ",")} itens por pedido` : ""}
                </p>
                {id === "Delivery" && ticketAntes > 0 && a?.ticket ? (
                  <p className="mt-2 rounded-lg bg-surface-container-low px-2.5 py-1.5 text-label-sm text-on-surface">
                    Antes da loja nova (informado por você): {brl(ticketAntes)} ·{" "}
                    <b className={a.ticket >= ticketAntes ? "text-tertiary" : "text-danger-red"}>
                      {a.ticket >= ticketAntes ? "+" : "−"}
                      {Math.abs(Math.round(((a.ticket - ticketAntes) / ticketAntes) * 100))}%
                    </b>
                  </p>
                ) : null}
              </div>
            );
          })}
          {!CANAIS.some(({ id }) => r.ticket.atual[id] || r.ticket.anterior[id]) && (
            <Vazio>Nenhum pedido neste período.</Vazio>
          )}
        </div>
        {ticketAntes <= 0 && (
          <p className="mt-sm text-label-sm text-on-surface-variant">
            Para comparar com o ticket de antes da loja nova (o do ola.click), informe o valor em{" "}
            <Link href="/admin/configuracoes#meta" className="text-primary underline underline-offset-2">
              Configurações → Meta de vendas
            </Link>
            .
          </p>
        )}
      </Bloco>

      {/* Funil */}
      <Bloco titulo="Da visita ao pedido" sub="De cada 100 visitas, quantas chegam a cada passo. O maior degrau mostra onde o cliente desiste.">
        {semVisitas ? (
          <Vazio>Nenhuma visita medida neste período.</Vazio>
        ) : (
          <ol className="space-y-2" data-funil>
            {passos.map((p, i) => {
              const antes = i > 0 ? passos[i - 1].n : p.n;
              const perda = i > 0 && antes > 0 ? 100 - pct(p.n, antes) : 0;
              return (
                <li key={p.rotulo} className="grid grid-cols-[minmax(9rem,13rem)_1fr_auto] items-center gap-sm">
                  <span className="text-label-md text-on-surface">{p.rotulo}</span>
                  <div className="h-7 overflow-hidden rounded-lg bg-surface-container">
                    <div
                      className="h-full rounded-lg bg-primary/85"
                      style={{ width: `${Math.max(pct(p.n, f.visitas), p.n > 0 ? 2 : 0)}%` }}
                    />
                  </div>
                  <span className="num w-[8.5rem] text-right text-label-md text-on-surface">
                    {p.n} <span className="text-on-surface-variant">· {pct(p.n, f.visitas)}%</span>
                    {i > 0 && perda >= 40 && p.n < antes && (
                      <span className="ml-1 text-danger-red">−{perda}%</span>
                    )}
                  </span>
                </li>
              );
            })}
          </ol>
        )}
        {!semVisitas && (
          <p className="mt-sm text-label-sm text-on-surface-variant">
            {f.visitas} visita{f.visitas === 1 ? "" : "s"} de {f.visitantes} aparelho{f.visitantes === 1 ? "" : "s"}.
          </p>
        )}
        {r.dias.length > 1 && (
          <div className="mt-md">
            <p className="mb-2 text-label-sm text-on-surface-variant">Visitas por dia (a parte escura são pedidos)</p>
            <div className="flex h-24 items-end gap-1" aria-hidden>
              {r.dias.map((d) => (
                <div key={d.dia} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                  <div className="flex w-full flex-1 items-end">
                    <div
                      className="relative w-full overflow-hidden rounded-t bg-primary/25"
                      style={{ height: `${Math.max((d.visitas / maxDia) * 100, 4)}%` }}
                      title={`${dataCurta(d.dia + "T12:00:00")}: ${d.visitas} visitas, ${d.pedidos} pedidos`}
                    >
                      <div
                        className="absolute inset-x-0 bottom-0 bg-primary"
                        style={{ height: `${d.visitas ? (d.pedidos / d.visitas) * 100 : 0}%` }}
                      />
                    </div>
                  </div>
                  <span className="text-[10px] text-on-surface-variant">{d.dia.slice(8, 10)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Bloco>

      {/* Carrinhos parados */}
      <Bloco
        titulo="Carrinhos que ficaram pelo caminho"
        sub="Quem pôs produto no carrinho e não pediu. O contato só aparece quando aquele aparelho já fez um pedido antes."
      >
        <div className="grid grid-cols-2 gap-sm lg:grid-cols-4">
          <Numero rotulo="Carrinhos parados" valor={String(r.parados.total)} />
          <Numero rotulo="Valor parado" valor={brl(r.parados.valor)} />
          <Numero rotulo="Com carrinho agora" valor={String(r.parados.agora)} destaque={r.parados.agora > 0} />
          <Numero rotulo="Voltaram e compraram" valor={String(r.parados.voltaram)} />
        </div>
        {r.parados.lista.length === 0 ? (
          <Vazio>Nenhum carrinho parado neste período.</Vazio>
        ) : (
          <ul className="mt-md grid gap-sm lg:grid-cols-2" data-parados>
            {r.parados.lista.map((p) => (
              <li key={p.visitante} className="rounded-2xl border border-outline-variant/50 bg-surface-container-lowest p-md">
                <div className="flex items-start justify-between gap-sm">
                  <div>
                    <p className="num text-body-lg font-semibold text-on-surface">{brl(p.valor)}</p>
                    <p className="text-label-sm text-on-surface-variant">
                      {p.agora ? (
                        <span className="font-semibold text-tertiary">comprando agora</span>
                      ) : (
                        haQuanto(p.fim, agora)
                      )}{" "}
                      · parou {ETAPA[p.parou_em] ?? p.parou_em} · ficou {duracao((new Date(p.fim).getTime() - new Date(p.inicio).getTime()) / 1000)}
                    </p>
                  </div>
                  {p.origem && p.origem !== "direto" && (
                    <span className="shrink-0 rounded-full bg-surface-container px-2 py-0.5 text-label-sm text-on-surface-variant">
                      {p.origem.replace("anuncio:", "anúncio ")}
                    </span>
                  )}
                </div>
                <ul className="mt-2 space-y-0.5 text-label-md text-on-surface">
                  {p.itens.slice(0, 6).map((i, k) => (
                    <li key={k} className="flex justify-between gap-sm">
                      <span className="min-w-0 truncate">
                        {i.q > 1 ? `${i.q}× ` : ""}
                        {i.n || i.p}
                      </span>
                      <span className="num shrink-0 text-on-surface-variant">{brl(i.v)}</span>
                    </li>
                  ))}
                  {p.itens.length > 6 && (
                    <li className="text-label-sm text-on-surface-variant">e mais {p.itens.length - 6}</li>
                  )}
                </ul>
                <div className="mt-sm border-t border-outline-variant/40 pt-sm text-label-md">
                  {p.cliente ? (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-on-surface">
                        {p.cliente}
                        <span className="text-on-surface-variant">
                          {" "}
                          · {p.compras > 0 ? `já comprou ${p.compras}×` : "só tem pedido cancelado"}
                        </span>
                      </span>
                      {p.telefone && !p.agora && (
                        <a
                          href={linkWhats(p.telefone, p.cliente)}
                          target="_blank"
                          rel="noreferrer"
                          className="flex items-center gap-1 rounded-full border border-outline-variant px-3 py-1.5 text-label-sm text-on-surface"
                        >
                          <span className="material-symbols-outlined text-[16px]">chat</span>
                          Chamar no WhatsApp
                        </a>
                      )}
                    </div>
                  ) : (
                    <span className="text-on-surface-variant">Visitante novo: ainda não temos o contato.</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Bloco>

      {/* Combina com */}
      <Bloco titulo="O que o “Combina com” vendeu" sub="As sugestões que aparecem na página do produto e no carrinho.">
        <div className={`grid grid-cols-2 gap-sm ${c.ofertas > 0 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
          {/* A janela que abria ao adicionar saiu da loja; os números dela só
              aparecem em períodos em que ela ainda existia. */}
          {c.ofertas > 0 && <Numero rotulo="Janelas de sugestão mostradas" valor={String(c.ofertas)} />}
          <Numero
            rotulo="Itens postos no carrinho por sugestão"
            valor={String(c.adicoes)}
            nota={
              c.adicoes
                ? [
                    `${c.adicoes_produto} na página do produto`,
                    `${c.adicoes_carrinho} no carrinho`,
                    c.adicoes_oferta ? `${c.adicoes_oferta} na janela antiga` : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")
                : undefined
            }
          />
          <Numero rotulo="Vendido por sugestão" valor={brl(c.valor_vendido)} nota={`${c.itens_vendidos} ite${c.itens_vendidos === 1 ? "m" : "ns"} em pedidos`} />
          <Numero
            rotulo="Ticket com sugestão × sem"
            valor={c.ticket_com ? brl(c.ticket_com) : "—"}
            nota={c.ticket_sem ? `sem sugestão: ${brl(c.ticket_sem)} (${c.pedidos_sem} pedidos)` : undefined}
          />
        </div>
        {c.ofertas > 0 && (
          <p className="mt-sm text-label-md text-on-surface-variant">
            De cada 100 janelas de sugestão mostradas, {pct(c.adicoes_oferta, c.ofertas)} viraram um item a mais no carrinho.
          </p>
        )}
        {c.pares.length > 0 && (
          <Tabela
            cabecalho={["Quem levou…", "também levou", "Vezes"]}
            linhas={c.pares.map((p) => [p.de_nome ?? p.de, p.nome ?? p.produto, String(p.vezes)])}
          />
        )}
      </Bloco>

      {/* Saem juntos */}
      <Bloco titulo="Saem juntos no mesmo pedido" sub="Pedidos dos últimos 90 dias (loja e balcão). Bom para decidir o que pôr no “Combina com” de cada produto.">
        {r.juntos.length === 0 ? (
          <Vazio>Ainda não há pedidos suficientes com dois produtos que se repetem (precisa sair junto pelo menos 2 vezes).</Vazio>
        ) : (
          <Tabela
            cabecalho={["Produto", "Sai junto com", "Pedidos"]}
            linhas={r.juntos.map((j) => [j.a_nome ?? j.a, j.b_nome ?? j.b, String(j.vezes)])}
          />
        )}
      </Bloco>

      {/* Tempo */}
      <Bloco titulo="Quanto tempo o cliente leva" sub="Tempo típico (metade dos clientes leva menos que isso). Tempo alto num passo é sinal de dúvida.">
        <div className="grid grid-cols-2 gap-sm lg:grid-cols-3">
          <Numero rotulo="Do primeiro ao último item" valor={duracao(r.tempos.primeiro_ao_ultimo_item)} />
          <Numero rotulo="Do primeiro item ao pedido" valor={duracao(r.tempos.ate_pedir)} nota={r.tempos.ate_pedir_lento ? `os mais demorados: ${duracao(r.tempos.ate_pedir_lento)}` : undefined} />
          <Numero rotulo="No carrinho" valor={duracao(r.tempos.no_carrinho)} />
          <Numero rotulo="No nome e telefone" valor={duracao(r.tempos.na_identificacao)} />
          <Numero rotulo="No endereço" valor={duracao(r.tempos.no_endereco)} />
          <Numero rotulo="Na revisão" valor={duracao(r.tempos.na_revisao)} />
        </div>
      </Bloco>

      <div className="grid gap-lg xl:grid-cols-2">
        {/* Produtos */}
        <Bloco titulo="Produtos mais vistos" sub="Quantas visitas abriram o produto e quantas puseram no carrinho.">
          {r.produtos.length === 0 ? (
            <Vazio>Nenhum produto aberto neste período.</Vazio>
          ) : (
            <Tabela
              cabecalho={["Produto", "Viram", "Carrinho"]}
              linhas={r.produtos.map((p) => [
                `${p.nome ?? p.produto}${p.esgotado ? " (esgotado)" : ""}`,
                String(p.viram),
                `${p.adicionaram}${p.viram ? ` · ${pct(p.adicionaram, p.viram)}%` : ""}`,
              ])}
            />
          )}
        </Bloco>

        {/* Buscas */}
        <Bloco titulo="O que buscaram" sub="Busca sem resultado é produto que o cliente queria e não achou.">
          {r.buscas.length === 0 ? (
            <Vazio>Nenhuma busca neste período.</Vazio>
          ) : (
            <Tabela
              cabecalho={["Busca", "Vezes", "Sem resultado"]}
              linhas={r.buscas.map((b) => [b.termo, String(b.vezes), b.sem_resultado ? String(b.sem_resultado) : "—"])}
            />
          )}
        </Bloco>

        {/* Origens */}
        <Bloco titulo="De onde vieram" sub="Anúncio (o código ?a= do link), bio, Instagram, WhatsApp ou direto.">
          {r.origens.length === 0 ? (
            <Vazio>Nenhuma visita neste período.</Vazio>
          ) : (
            <Tabela
              cabecalho={["Origem", "Visitas", "Carrinhos", "Pedidos"]}
              linhas={r.origens.map((o) => [
                o.origem.replace("anuncio:", "anúncio "),
                String(o.visitas),
                String(o.carrinhos),
                String(o.pedidos),
              ])}
            />
          )}
        </Bloco>

        {/* Erros */}
        <Bloco titulo="Erros que o cliente encontrou" sub="Falhas na tela ou ao enviar o pedido. Se algum se repetir, vale corrigir.">
          {r.erros.length === 0 ? (
            <Vazio>Nenhum erro registrado neste período.</Vazio>
          ) : (
            <Tabela
              cabecalho={["Onde", "O que aconteceu", "Vezes", "Último"]}
              linhas={r.erros.map((e) => [
                ONDE_ERRO[e.onde] ?? e.onde,
                e.texto ?? "—",
                `${e.vezes} (${e.pessoas} visita${e.pessoas === 1 ? "" : "s"})`,
                haQuanto(e.ultimo, agora),
              ])}
            />
          )}
        </Bloco>
      </div>

      <p className="max-w-[80ch] text-label-sm text-on-surface-variant">
        A medição é anônima: guarda o que foi visto e posto no carrinho, sem nome, telefone ou endereço, e
        fica só no banco da loja. O cliente pode desligar no rodapé da loja. O nome em “carrinhos parados”
        vem dos pedidos que aquele aparelho já fez.
      </p>
    </>
  );
}

function Bloco({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-3xl border border-outline-variant/40 bg-surface-container-low/60 p-md lg:p-lg">
      <h2 className="font-headline-md text-headline-md text-on-surface">{titulo}</h2>
      {sub && <p className="mb-md mt-0.5 max-w-[75ch] text-label-md text-on-surface-variant">{sub}</p>}
      {children}
    </section>
  );
}

function Numero({ rotulo, valor, nota, destaque }: { rotulo: string; valor: string; nota?: string; destaque?: boolean }) {
  return (
    <div className={`rounded-2xl border bg-surface-container-lowest p-md ${destaque ? "border-tertiary/60" : "border-outline-variant/50"}`}>
      <p className="text-label-sm text-on-surface-variant">{rotulo}</p>
      <p className="num mt-1 text-[24px] font-semibold leading-tight text-on-surface">{valor}</p>
      {nota && <p className="mt-1 text-label-sm text-on-surface-variant">{nota}</p>}
    </div>
  );
}

function Tabela({ cabecalho, linhas }: { cabecalho: string[]; linhas: string[][] }) {
  return (
    <div className="mt-sm overflow-x-auto rounded-2xl border border-outline-variant/50 bg-surface-container-lowest">
      <table className="w-full text-left text-label-md">
        <thead>
          <tr className="border-b border-outline-variant/50 text-label-sm text-on-surface-variant">
            {cabecalho.map((c, i) => (
              <th key={c} className={`px-md py-2 font-medium ${i > 0 && i === cabecalho.length - 1 ? "text-right" : ""}`}>
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {linhas.map((l, k) => (
            <tr key={k} className="border-b border-outline-variant/30 last:border-0">
              {l.map((c, i) => (
                <td key={i} className={`px-md py-2 align-top text-on-surface ${i > 0 && i === l.length - 1 ? "num whitespace-nowrap text-right" : ""}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Vazio({ children }: { children: React.ReactNode }) {
  return (
    <p className="rounded-2xl border border-dashed border-outline-variant bg-surface-container-lowest p-md text-body-md text-on-surface-variant">
      {children}
    </p>
  );
}

function Aviso({ icone, titulo, children }: { icone: string; titulo: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-sm rounded-2xl border border-warning-amber/50 bg-warning-amber/10 p-md">
      <span className="material-symbols-outlined shrink-0 text-[22px] text-on-surface">{icone}</span>
      <div>
        <p className="text-body-lg font-semibold text-on-surface">{titulo}</p>
        <p className="mt-0.5 text-body-md text-on-surface-variant">{children}</p>
      </div>
    </div>
  );
}
