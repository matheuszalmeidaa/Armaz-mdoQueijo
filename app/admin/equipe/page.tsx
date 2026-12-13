"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { confirmar } from "@/components/Dialogo";
import { MIN_SENHA_EQUIPE, problemaDaSenha } from "@/lib/senhas";

type Perfil = "Administrador" | "Vendedor";
type Pessoa = { id: string; nome: string; email: string; ativo: boolean; criado_em: string; perfil: Perfil };

const SOBRE_PERFIL: Record<Perfil, { icone: string; texto: string }> = {
  Administrador: { icone: "admin_panel_settings", texto: "Tudo: pedidos, clientes, números, produtos, equipe e configurações." },
  Vendedor: { icone: "storefront", texto: "Dia a dia da loja: PDV, receber pedidos, estoque e conferência. Não vê clientes, relatórios nem configurações." },
};

type Estado = {
  carregando: boolean;
  equipe: Pessoa[];
  eu: string;
  etapa8: boolean;
  aviso: string;
};

// Senha fácil de ditar e difícil de adivinhar: 3 blocos de 4 (sem 0/o, 1/l/i).
function gerarSenha(): string {
  const letras = "abcdefghjkmnpqrstuvwxyz23456789";
  const n = new Uint32Array(12);
  crypto.getRandomValues(n);
  const c = Array.from(n, (x) => letras[x % letras.length]).join("");
  return `${c.slice(0, 4)}-${c.slice(4, 8)}-${c.slice(8, 12)}`;
}

async function chamar(url: string, metodo: string, corpo?: unknown) {
  const r = await fetch(url, {
    method: metodo,
    headers: corpo ? { "Content-Type": "application/json" } : undefined,
    body: corpo ? JSON.stringify(corpo) : undefined,
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  return { ok: r.ok, status: r.status, j };
}

export default function AdminEquipe() {
  const router = useRouter();
  const [e, setE] = useState<Estado>({ carregando: true, equipe: [], eu: "", etapa8: true, aviso: "" });
  const [vez, setVez] = useState(0);
  const recarregar = useCallback(() => setVez((v) => v + 1), []);

  useEffect(() => {
    let vivo = true;
    chamar("/api/equipe", "GET").then(({ ok, status, j }) => {
      if (!vivo) return;
      if (status === 401) {
        router.replace("/entrar?next=%2Fadmin%2Fequipe");
        return;
      }
      setE({
      carregando: false,
      equipe: Array.isArray(j.equipe) ? j.equipe : [],
      eu: j.eu ?? "",
      etapa8: ok ? Boolean(j.etapa8) : j.motivo !== "sem_etapa_8",
      aviso: ok
        ? ""
        : j.semBanco
          ? "O banco está fora do ar agora. Tente de novo em instantes."
          : j.error || "Não deu para carregar a equipe.",
      });
    });
    return () => {
      vivo = false;
    };
  }, [vez, router]);

  const entrouComSenhaMestra = e.eu === "dono";

  return (
    <div className="mx-auto max-w-[46rem] space-y-lg">
      <div>
        <h1 className="font-headline-lg text-headline-lg text-primary">Equipe</h1>
        <p className="mt-1 text-body-md text-on-surface-variant">
          Quem pode entrar no painel. Cada pessoa entra com o próprio email e senha, e você
          pode tirar o acesso de alguém a qualquer momento.
        </p>
      </div>

      {!e.etapa8 && (
        <Aviso cor="amber" icone="database">
          Para criar pessoas por aqui, rode antes a <b>etapa 8 (equipe)</b> no SQL Editor do
          Supabase: o arquivo <code>etapa-8-equipe.sql</code>. Depois recarregue esta página.
        </Aviso>
      )}
      {e.aviso && (
        <Aviso cor="red" icone="error">
          {e.aviso}
        </Aviso>
      )}

      <NovaPessoa desabilitado={!e.etapa8 || Boolean(e.aviso)} onCriou={recarregar} />

      <section className="space-y-sm">
        <h2 className="text-label-md uppercase tracking-wide text-on-surface-variant">
          Pessoas com acesso
        </h2>
        {e.carregando ? (
          <p className="text-body-md text-on-surface-variant">Carregando…</p>
        ) : e.equipe.length === 0 ? (
          <div className="rounded-xl border border-dashed border-outline-variant bg-surface-container-lowest p-lg text-center text-body-md text-on-surface-variant">
            Ninguém cadastrado ainda. Adicione a primeira pessoa acima — pode ser você mesmo,
            para deixar de usar a senha mestra no dia a dia.
          </div>
        ) : (
          e.equipe.map((p) => (
            <LinhaPessoa
              key={p.id}
              pessoa={p}
              souEu={p.id === e.eu}
              podeMexer={e.etapa8}
              onMudou={recarregar}
            />
          ))
        )}
      </section>

      <div className="space-y-2 rounded-xl bg-surface-container-low p-md text-caption text-on-surface-variant">
        <p className="flex gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">info</span>
          <span>
            <b>Administrador</b> vê tudo. <b>Vendedor</b> fica com o dia a dia da loja (PDV,
            receber pedidos, estoque e conferência) e não vê clientes, relatórios, preços nem
            configurações.
          </span>
        </p>
        <p className="flex gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">key</span>
          <span>
            {entrouComSenhaMestra ? "Você entrou com a senha mestra. " : ""}A senha mestra
            (ADMIN_SENHA, nas variáveis da Vercel) continua valendo para emergências. Se alguém
            souber dela, troque lá e faça o Redeploy.
          </span>
        </p>
        <p className="flex gap-2">
          <span className="material-symbols-outlined text-[18px] text-secondary">lock_reset</span>
          <span>
            Trocar a senha ou o perfil, ou desativar alguém, encerra as sessões abertas dessa
            pessoa (em até 30 segundos).
          </span>
        </p>
      </div>
    </div>
  );
}

function Aviso({ cor, icone, children }: { cor: "amber" | "red"; icone: string; children: React.ReactNode }) {
  const estilo =
    cor === "amber"
      ? "border-warning-amber/50 bg-warning-amber/10"
      : "border-danger-red/40 bg-error-container/40";
  return (
    <div role="status" className={`flex gap-sm rounded-xl border p-md text-body-md text-on-surface-variant ${estilo}`}>
      <span className="material-symbols-outlined text-[20px]">{icone}</span>
      <div>{children}</div>
    </div>
  );
}

function CampoSenha({
  valor,
  onChange,
  id,
  email,
  autoFocus,
}: {
  valor: string;
  onChange: (v: string) => void;
  id: string;
  email?: string;
  autoFocus?: boolean;
}) {
  const [ver, setVer] = useState(false);
  const problema = valor ? problemaDaSenha(valor, email) : null;
  return (
    <div>
      <div className="flex gap-2">
        <div className="relative flex-grow">
          <input
            id={id}
            type={ver ? "text" : "password"}
            value={valor}
            autoFocus={autoFocus}
            autoComplete="new-password"
            onChange={(ev) => onChange(ev.target.value)}
            placeholder={`Pelo menos ${MIN_SENHA_EQUIPE} caracteres`}
            className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-2.5 pl-md pr-11 font-mono text-body-lg outline-none focus:border-primary"
          />
          <button
            type="button"
            onClick={() => setVer((v) => !v)}
            aria-label={ver ? "Esconder senha" : "Mostrar senha"}
            className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md p-1.5 text-on-surface-variant hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[20px]">{ver ? "visibility_off" : "visibility"}</span>
          </button>
        </div>
        <button
          type="button"
          onClick={() => {
            onChange(gerarSenha());
            setVer(true);
          }}
          className="flex shrink-0 items-center gap-1 rounded-lg border border-outline-variant px-sm text-label-md text-primary hover:bg-surface-container"
        >
          <span className="material-symbols-outlined text-[18px]">casino</span>
          Gerar
        </button>
      </div>
      {problema && <p className="mt-1 text-caption text-danger-red">{problema}</p>}
    </div>
  );
}

function NovaPessoa({ desabilitado, onCriou }: { desabilitado: boolean; onCriou: () => void }) {
  const [nome, setNome] = useState("");
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [perfil, setPerfil] = useState<Perfil>("Vendedor");
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [criada, setCriada] = useState<{ nome: string; email: string; senha: string; perfil: Perfil } | null>(null);
  const [copiado, setCopiado] = useState(false);

  const pronto =
    nome.trim() && /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email.trim()) && !problemaDaSenha(senha, email);

  async function salvar(ev: React.FormEvent) {
    ev.preventDefault();
    if (!pronto || salvando) return;
    setSalvando(true);
    setErro("");
    const { ok, j } = await chamar("/api/equipe", "POST", { nome, email, senha, perfil });
    setSalvando(false);
    if (!ok) {
      setErro(j.error || "Não deu para salvar agora.");
      return;
    }
    setCriada({ nome: nome.trim(), email: email.trim().toLowerCase(), senha, perfil });
    setNome("");
    setEmail("");
    setSenha("");
    setPerfil("Vendedor");
    onCriou();
  }

  return (
    <form
      onSubmit={salvar}
      className="space-y-md rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]"
    >
      <h2 className="flex items-center gap-2 font-headline-md text-headline-md text-on-surface">
        <span className="material-symbols-outlined text-secondary">person_add</span>
        Adicionar pessoa
      </h2>
      <div className="grid gap-md sm:grid-cols-2">
        <label className="block space-y-1">
          <span className="text-label-md text-on-surface-variant">Nome</span>
          <input
            value={nome}
            onChange={(ev) => setNome(ev.target.value)}
            maxLength={80}
            placeholder="Como aparece no painel"
            className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2.5 text-body-lg outline-none focus:border-primary"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-label-md text-on-surface-variant">Email (é o login)</span>
          <input
            type="email"
            value={email}
            onChange={(ev) => setEmail(ev.target.value)}
            maxLength={200}
            autoComplete="off"
            placeholder="pessoa@email.com"
            className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2.5 text-body-lg outline-none focus:border-primary"
          />
        </label>
      </div>
      <label className="block space-y-1" htmlFor="senha-nova-pessoa">
        <span className="text-label-md text-on-surface-variant">Senha</span>
      </label>
      <CampoSenha id="senha-nova-pessoa" valor={senha} onChange={setSenha} email={email} />

      <fieldset className="space-y-1">
        <legend className="text-label-md text-on-surface-variant">Perfil</legend>
        <div className="grid gap-sm sm:grid-cols-2">
          {(["Vendedor", "Administrador"] as Perfil[]).map((op) => (
            <label
              key={op}
              className={`flex cursor-pointer gap-sm rounded-lg border p-sm ${
                perfil === op ? "border-primary bg-primary/5" : "border-outline-variant"
              }`}
            >
              <input
                type="radio"
                name="perfil-nova-pessoa"
                value={op}
                checked={perfil === op}
                onChange={() => setPerfil(op)}
                className="mt-1 accent-primary"
              />
              <span>
                <span className="flex items-center gap-1 text-label-md text-on-surface">
                  <span className="material-symbols-outlined text-[18px] text-secondary">{SOBRE_PERFIL[op].icone}</span>
                  {op}
                </span>
                <span className="block text-caption text-on-surface-variant">{SOBRE_PERFIL[op].texto}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {erro && <p className="text-body-md text-danger-red">{erro}</p>}

      <button
        type="submit"
        disabled={desabilitado || !pronto || salvando}
        className="flex w-full items-center justify-center gap-1 rounded-lg bg-primary px-md py-3 text-label-md text-on-primary active:scale-[0.99] disabled:opacity-40 sm:w-auto"
      >
        <span className="material-symbols-outlined text-[20px]">add</span>
        {salvando ? "Salvando…" : "Adicionar à equipe"}
      </button>

      {criada && (
        <div className="space-y-2 rounded-lg border border-tertiary/30 bg-tertiary-container/30 p-md text-body-md text-on-surface">
          <p>
            <b>{criada.nome}</b> ({criada.perfil}) já pode entrar em{" "}
            <b>armazemdoqueijo.com/entrar</b> com o email <b>{criada.email}</b>.
          </p>
          <p className="text-on-surface-variant">
            Passe a senha pessoalmente (ou por ligação). Ela não aparece de novo depois que você
            sair desta tela.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="rounded-md bg-surface-container-lowest px-2 py-1 font-mono text-body-lg">
              {criada.senha}
            </code>
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard?.writeText(criada.senha).catch(() => {});
                setCopiado(true);
                setTimeout(() => setCopiado(false), 1500);
              }}
              className="flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1 text-label-md text-primary"
            >
              <span className="material-symbols-outlined text-[18px]">{copiado ? "check" : "content_copy"}</span>
              {copiado ? "Copiada" : "Copiar senha"}
            </button>
            <button
              type="button"
              onClick={() => setCriada(null)}
              className="ml-auto text-label-md text-on-surface-variant underline"
            >
              Pronto, esconder
            </button>
          </div>
        </div>
      )}
    </form>
  );
}

function iniciais(nome: string) {
  const partes = nome.trim().split(/\s+/);
  return ((partes[0]?.[0] ?? "") + (partes.length > 1 ? partes[partes.length - 1][0] : "")).toUpperCase();
}

function LinhaPessoa({
  pessoa,
  souEu,
  podeMexer,
  onMudou,
}: {
  pessoa: Pessoa;
  souEu: boolean;
  podeMexer: boolean;
  onMudou: () => void;
}) {
  const [trocando, setTrocando] = useState(false);
  const [senha, setSenha] = useState("");
  const [msg, setMsg] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const router = useRouter();

  async function salvarSenha() {
    if (problemaDaSenha(senha, pessoa.email) || ocupado) return;
    setOcupado(true);
    const { ok, j } = await chamar(`/api/equipe/${pessoa.id}`, "PATCH", { senha });
    setOcupado(false);
    if (!ok) {
      setMsg(j.error || "Não deu para trocar agora.");
      return;
    }
    if (j.voceSaiu) {
      setMsg("Senha trocada. Entre de novo com a senha nova.");
      setTimeout(() => router.replace("/entrar?next=%2Fadmin%2Fequipe"), 1500);
      return;
    }
    setMsg(`Senha trocada. Passe a senha nova para ${pessoa.nome.split(" ")[0]} pessoalmente.`);
    setTrocando(false);
    setSenha("");
    onMudou();
  }

  async function mudarPerfil() {
    const novo: Perfil = pessoa.perfil === "Administrador" ? "Vendedor" : "Administrador";
    if (
      !(await confirmar({
        titulo: `Tornar ${novo}`,
        mensagem: `${pessoa.nome} passa a ter o acesso de ${novo}: ${SOBRE_PERFIL[novo].texto} Se estiver com o painel aberto, vai precisar entrar de novo.`,
        okLabel: `Tornar ${novo}`,
      }))
    )
      return;
    setOcupado(true);
    const { ok, j } = await chamar(`/api/equipe/${pessoa.id}`, "PATCH", { perfil: novo });
    setOcupado(false);
    setMsg(ok ? "" : j.error || "Não deu para mudar agora.");
    onMudou();
  }

  async function alternarAtivo() {
    const desativar = pessoa.ativo;
    if (
      desativar &&
      !(await confirmar({
        titulo: "Tirar o acesso",
        mensagem: `${pessoa.nome} não vai mais conseguir entrar no painel, e quem estiver aberto é desconectado. Dá para reativar depois.`,
        okLabel: "Desativar",
        perigo: true,
      }))
    )
      return;
    setOcupado(true);
    const { ok, j } = await chamar(`/api/equipe/${pessoa.id}`, "PATCH", { ativo: !desativar });
    setOcupado(false);
    setMsg(ok ? "" : j.error || "Não deu para mudar agora.");
    onMudou();
  }

  return (
    <div
      className={`rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-[0_1px_4px_rgba(0,0,0,0.05)] ${
        pessoa.ativo ? "" : "opacity-70"
      }`}
    >
      <div className="flex flex-wrap items-center gap-md">
        <span
          aria-hidden
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-secondary-container text-label-md text-on-secondary-container"
        >
          {iniciais(pessoa.nome) || "?"}
        </span>
        <div className="min-w-0 flex-grow">
          <p className="truncate text-body-lg text-on-surface">
            {pessoa.nome}
            {souEu && <span className="ml-2 text-label-sm text-on-surface-variant">(você)</span>}
          </p>
          <p className="truncate text-caption text-on-surface-variant">{pessoa.email}</p>
        </div>
        <span className="flex items-center gap-1 rounded-full bg-surface-container px-3 py-1 text-label-sm text-on-surface">
          <span className="material-symbols-outlined text-[16px]">{SOBRE_PERFIL[pessoa.perfil]?.icone ?? "person"}</span>
          {pessoa.perfil}
        </span>
        <span
          className={`rounded-full px-3 py-1 text-label-sm ${
            pessoa.ativo ? "bg-tertiary-container/40 text-tertiary" : "bg-error-container text-on-error-container"
          }`}
        >
          {pessoa.ativo ? "Ativo" : "Desativado"}
        </span>
      </div>

      {podeMexer && (
        <div className="mt-sm flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => {
              setTrocando((t) => !t);
              setMsg("");
            }}
            className="flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1.5 text-label-md text-primary hover:bg-surface-container"
          >
            <span className="material-symbols-outlined text-[18px]">password</span>
            Trocar senha
          </button>
          {!souEu && (
            <button
              type="button"
              disabled={ocupado}
              onClick={mudarPerfil}
              className="flex items-center gap-1 rounded-lg border border-outline-variant px-sm py-1.5 text-label-md text-primary hover:bg-surface-container disabled:opacity-40"
            >
              <span className="material-symbols-outlined text-[18px]">swap_horiz</span>
              Tornar {pessoa.perfil === "Administrador" ? "Vendedor" : "Administrador"}
            </button>
          )}
          {!souEu && (
            <button
              type="button"
              disabled={ocupado}
              onClick={alternarAtivo}
              className={`flex items-center gap-1 rounded-lg border px-sm py-1.5 text-label-md disabled:opacity-40 ${
                pessoa.ativo
                  ? "border-danger-red/40 text-danger-red hover:bg-error-container/40"
                  : "border-outline-variant text-primary hover:bg-surface-container"
              }`}
            >
              <span className="material-symbols-outlined text-[18px]">
                {pessoa.ativo ? "person_off" : "person_check"}
              </span>
              {pessoa.ativo ? "Desativar" : "Reativar"}
            </button>
          )}
        </div>
      )}

      {trocando && (
        <div className="mt-sm space-y-2">
          <CampoSenha
            id={`senha-${pessoa.id}`}
            valor={senha}
            onChange={setSenha}
            email={pessoa.email}
            autoFocus
          />
          <div className="flex gap-2">
            <button
              type="button"
              disabled={ocupado || !senha || Boolean(problemaDaSenha(senha, pessoa.email))}
              onClick={salvarSenha}
              className="rounded-lg bg-primary px-md py-2 text-label-md text-on-primary disabled:opacity-40"
            >
              {ocupado ? "Salvando…" : "Salvar senha nova"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTrocando(false);
                setSenha("");
              }}
              className="rounded-lg px-md py-2 text-label-md text-on-surface-variant"
            >
              Cancelar
            </button>
          </div>
          {souEu && (
            <p className="text-caption text-on-surface-variant">
              Depois de trocar a sua senha você vai precisar entrar de novo.
            </p>
          )}
        </div>
      )}

      {msg && <p className="mt-sm text-body-md text-on-surface-variant">{msg}</p>}
    </div>
  );
}
