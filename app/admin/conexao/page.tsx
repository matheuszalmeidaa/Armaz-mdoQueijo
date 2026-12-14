"use client";

import { useEffect, useState } from "react";
import { supabase, supabaseConfigurado } from "@/lib/supabase";

// Tabelas conferidas no teste de proteção (com a chave PÚBLICA do navegador).
const TABELAS = [
  "pedidos",
  "clientes",
  "produtos",
  "lojas",
  "usuarios",
  "config_app",
  "estoque_app",
  "vendas",
];

type Resultado = { tabela: string; ok: boolean; detalhe: string };
type Contagem = { tabela: string; count: number; erro: string | null };

type Teste = { ok: boolean; detalhe: string };
type Ligacao = {
  endereco: string | null;
  problemaEndereco?: string;
  chavePublica: { presente: boolean; formato: string | null; projeto?: string };
  chaveServico: { presente: boolean; formato: string | null; projeto?: string; papel?: string };
  testePublico?: Teste;
  testeServico?: Teste;
  resumo: string;
};

function Item({ ok, titulo, detalhe }: { ok: boolean | null; titulo: string; detalhe: string }) {
  return (
    <li className="flex items-start gap-2">
      <span className={`material-symbols-outlined text-[20px] ${ok === null ? "text-on-surface-variant" : ok ? "text-tertiary" : "text-danger-red"}`}>
        {ok === null ? "help" : ok ? "check_circle" : "cancel"}
      </span>
      <span>
        <span className="block text-body-md text-on-surface">{titulo}</span>
        <span className="block text-label-sm text-on-surface-variant">{detalhe}</span>
      </span>
    </li>
  );
}

export default function Conexao() {
  const [ligacao, setLigacao] = useState<Ligacao | null>(null);
  const [resultados, setResultados] = useState<Resultado[]>([]);
  const [testando, setTestando] = useState(false);
  const [servidor, setServidor] = useState<string>("verificando...");
  const [emUso, setEmUso] = useState<Contagem[]>([]);
  const [aguardando, setAguardando] = useState<Contagem[]>([]);

  useEffect(() => {
    fetch("/api/pedidos")
      .then((r) => r.json())
      .then((j) => {
        if (j.semBanco)
          setServidor("service_role NÃO configurada (defina SUPABASE_SERVICE_ROLE_KEY)");
        else if (j.error) setServidor(`erro: ${j.error}`);
        else setServidor(`OK — ${(j.pedidos ?? []).length} pedido(s) no banco`);
      })
      .catch((e) => setServidor(`falha: ${String(e)}`));

    fetch("/api/diagnostico")
      .then((r) => r.json())
      .then((j) => {
        setLigacao(j.ligacao ?? null);
        setEmUso(j.emUso ?? []);
        setAguardando(j.aguardando ?? []);
      })
      .catch(() => {});
  }, []);

  async function testar() {
    if (!supabase) return;
    setTestando(true);
    const out: Resultado[] = [];
    // Aqui o CERTO é dar erro: a chave pública (a que qualquer visitante tem)
    // não pode ler tabela nenhuma direto. Todo acesso passa pelo servidor.
    for (const t of TABELAS) {
      const { data, error } = await supabase.from(t).select("*").limit(1);
      const negado = Boolean(error) && /permission denied|not authorized|42501/i.test(error?.message ?? "");
      const semLinhas = !error && Array.isArray(data) && data.length === 0;
      out.push({
        tabela: t,
        ok: negado,
        detalhe: negado
          ? "protegida"
          : semLinhas
            ? "não conclusivo (nenhuma linha visível) — rode o script de segurança"
            : error
              ? `não conferida: ${error.message}`
              : "EXPOSTA — a chave pública consegue ler",
      });
    }
    setResultados(out);
    setTestando(false);
  }

  useEffect(() => {
    if (supabaseConfigurado) testar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="mx-auto max-w-2xl space-y-lg">
      <div>
        <h1 className="font-headline-lg text-headline-lg text-primary">
          Conexão com o Supabase
        </h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          Diagnóstico da ligação com o banco de dados.
        </p>
      </div>

      {/* Ligação: endereço e chaves configurados na Vercel (as chaves nunca aparecem) */}
      <div className={`rounded-xl border p-md ${ligacao?.testeServico?.ok && !ligacao?.problemaEndereco ? "border-tertiary/40 bg-tertiary-container/20" : "border-danger-red/40 bg-error-container/30"}`}>
        <h2 className="font-headline-md text-headline-md text-on-surface">Ligação com o banco</h2>
        {!ligacao ? (
          <p className="mt-1 text-body-md text-on-surface-variant">Testando…</p>
        ) : (
          <>
            <p className="mt-1 text-body-lg font-semibold text-on-surface">{ligacao.resumo}</p>
            <ul className="mt-sm space-y-2">
              <Item
                ok={Boolean(ligacao.endereco) && !ligacao.problemaEndereco}
                titulo={`Endereço (NEXT_PUBLIC_SUPABASE_URL): ${ligacao.endereco ?? "não configurado"}`}
                detalhe={ligacao.problemaEndereco ?? "Tem que ser igual à Project URL do projeto onde as etapas foram rodadas (Supabase → Project Settings → API)."}
              />
              <Item
                ok={ligacao.chavePublica.presente ? (ligacao.testePublico ? ligacao.testePublico.ok : null) : false}
                titulo="Chave pública (NEXT_PUBLIC_SUPABASE_ANON_KEY)"
                detalhe={!ligacao.chavePublica.presente ? "não configurada" : ligacao.testePublico?.detalhe ?? "presente"}
              />
              <Item
                ok={ligacao.chaveServico.presente ? (ligacao.testeServico ? ligacao.testeServico.ok : null) : false}
                titulo="Chave de serviço (SUPABASE_SERVICE_ROLE_KEY)"
                detalhe={!ligacao.chaveServico.presente ? "não configurada" : ligacao.testeServico?.detalhe ?? "presente"}
              />
            </ul>
            <p className="mt-sm text-label-sm text-on-surface-variant">
              Depois de corrigir na Vercel (projeto armaz-mdo-queijo, ambiente Production), faça o
              Redeploy e abra esta tela de novo.
            </p>
          </>
        )}
      </div>

      <div
        className={`flex items-center gap-sm rounded-xl border p-md ${
          supabaseConfigurado
            ? "border-tertiary/40 bg-tertiary-container/20"
            : "border-warning-amber/50 bg-warning-amber/10"
        }`}
      >
        <span
          className={`material-symbols-outlined ${supabaseConfigurado ? "text-tertiary" : "text-warning-amber"}`}
        >
          {supabaseConfigurado ? "cloud_done" : "cloud_off"}
        </span>
        <div>
          <p className="text-body-lg text-on-surface">
            {supabaseConfigurado
              ? "Chaves configuradas"
              : "Chaves ainda não configuradas"}
          </p>
          <p className="text-label-sm text-on-surface-variant">
            {supabaseConfigurado
              ? "As variáveis NEXT_PUBLIC_SUPABASE_URL e ANON_KEY estão presentes."
              : "Defina NEXT_PUBLIC_SUPABASE_URL e NEXT_PUBLIC_SUPABASE_ANON_KEY na Vercel e faça o redeploy."}
          </p>
        </div>
      </div>

      <div className="flex items-center gap-sm rounded-xl border border-outline-variant/40 bg-surface-container-lowest p-md">
        <span className="material-symbols-outlined text-secondary">dns</span>
        <div>
          <p className="text-body-lg text-on-surface">
            Rotas do servidor (service_role)
          </p>
          <p className="text-label-sm text-on-surface-variant">{servidor}</p>
        </div>
      </div>

      {supabaseConfigurado && (
        <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="mb-sm flex items-center justify-between">
            <div>
              <h2 className="font-headline-md text-headline-md text-on-surface">
                Proteção do banco
              </h2>
              <p className="text-label-sm text-on-surface-variant">
                Teste com a chave pública: nenhuma tabela pode ser lida por fora
                do sistema. Se aparecer “EXPOSTA”, rode o arquivo{" "}
                <span className="font-mono">supabase/schema-seguranca.sql</span>{" "}
                no SQL Editor do Supabase.
              </p>
            </div>
            <button
              onClick={testar}
              disabled={testando}
              className="rounded-lg border border-outline-variant px-3 py-1.5 text-label-md text-primary active:scale-95 disabled:opacity-40"
            >
              {testando ? "Testando..." : "Testar de novo"}
            </button>
          </div>
          <ul className="divide-y divide-outline-variant/20">
            {resultados.map((r) => (
              <li key={r.tabela} className="flex items-center justify-between py-2.5">
                <span className="font-mono text-body-md text-on-surface">
                  {r.tabela}
                </span>
                <span
                  className={`flex items-center gap-1 text-label-md ${r.ok ? "text-tertiary" : "text-danger-red"}`}
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {r.ok ? "check_circle" : "error"}
                  </span>
                  {r.detalhe}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Contagem por tabela (via servidor) */}
      {(emUso.length > 0 || aguardando.length > 0) && (
        <div className="grid gap-md lg:grid-cols-2">
          <BlocoContagem
            titulo="Em uso agora"
            sub="Devem ter dados conforme você usa o sistema."
            itens={emUso}
            esperaVazio={false}
          />
          <BlocoContagem
            titulo="Aguardando migração relacional"
            sub="Vazias de propósito até ligarmos o modo relacional. Não é erro."
            itens={aguardando}
            esperaVazio
          />
        </div>
      )}
    </div>
  );
}

function BlocoContagem({
  titulo,
  sub,
  itens,
  esperaVazio,
}: {
  titulo: string;
  sub: string;
  itens: Contagem[];
  esperaVazio: boolean;
}) {
  return (
    <div className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
      <h2 className="font-headline-md text-headline-md text-on-surface">{titulo}</h2>
      <p className="mb-sm text-label-sm text-on-surface-variant">{sub}</p>
      <ul className="divide-y divide-outline-variant/20">
        {itens.map((c) => {
          const ok = esperaVazio ? true : c.count > 0;
          return (
            <li key={c.tabela} className="flex items-center justify-between py-2">
              <span className="font-mono text-body-md text-on-surface">{c.tabela}</span>
              <span
                className={`flex items-center gap-1 text-label-md ${
                  c.erro
                    ? "text-danger-red"
                    : ok
                      ? "text-tertiary"
                      : "text-warning-amber"
                }`}
              >
                {c.erro ? c.erro : `${c.count} linha(s)`}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
