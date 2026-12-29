"use client";

import { useState } from "react";
import { AppDoPainel } from "@/components/AvisosDePedido";
import { useRouter } from "next/navigation";

export default function EntrarPage() {
  const router = useRouter();
  const [login, setLogin] = useState(""); // nome e sobrenome, conferido na tabela usuarios
  const [senha, setSenha] = useState("");
  const [verSenha, setVerSenha] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [lembrar, setLembrar] = useState(false);
  const [erro, setErro] = useState("");
  const [enviando, setEnviando] = useState(false);

  // Para onde ir depois de entrar: ?next= (sem useSearchParams, que exigiria
  // Suspense no build). Só caminhos internos ("/admin/..."), nunca outro site.
  function destino(): string {
    const p = new URLSearchParams(window.location.search).get("next");
    return p && /^\/(?![\/\\])/.test(p) ? p : "/admin";
  }

  function conferirCaps(e: React.KeyboardEvent<HTMLInputElement>) {
    setCapsLock(Boolean(e.getModifierState?.("CapsLock")));
  }

  async function entrar(e: React.FormEvent) {
    e.preventDefault();
    if (!senha || enviando) return;
    setEnviando(true);
    setErro("");
    let r: Response;
    try {
      r = await fetch("/api/entrar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ login, senha, lembrar }),
      });
    } catch {
      setEnviando(false);
      setErro("Sem conexão. Confira a internet e tente de novo.");
      return;
    }
    if (r.ok) {
      router.replace(destino());
      return;
    }
    setEnviando(false);
    const j = await r.json().catch(() => null);
    setSenha("");
    if (r.status === 429) {
      const min = Math.max(1, Math.ceil((j?.esperaSeg ?? 60) / 60));
      setErro(`Muitas tentativas seguidas. Aguarde ${min} min e tente de novo.`);
    } else if (j?.motivo === "senha_padrao") {
      setErro(
        "Essa senha não é mais aceita: senhas fáceis (como “armazem” ou “admin”) foram desligadas por segurança. Use a sua senha da equipe ou a senha mestra definida na Vercel."
      );
    } else if (j?.motivo === "sem_senha") {
      setErro(
        "O painel ainda não tem senha mestra. Crie a variável ADMIN_SENHA (12 caracteres ou mais) na Vercel e faça o Redeploy."
      );
    } else if (j?.motivo === "senha_curta") {
      setErro(
        "A senha mestra configurada na Vercel é curta demais. Use uma ADMIN_SENHA com 12 caracteres ou mais e faça o Redeploy."
      );
    } else if (j?.motivo === "banco_fora") {
      setErro(
        "Não deu para conferir seu nome agora: o site não está conseguindo falar com o banco de dados. Enquanto isso, só a senha mestra entra (deixe o nome em branco)."
      );
    } else if (j?.motivo === "indisponivel") {
      setErro("Login indisponível: o servidor ainda não está configurado.");
    } else {
      setErro("Nome ou senha incorretos. Escreva o nome e o sobrenome como foram cadastrados na Equipe.");
    }
  }

  return (
    <main className="grid min-h-dvh bg-surface-container-low lg:grid-cols-[1.1fr_1fr]">
      <AppDoPainel />
      {/* Esquerda (computador): foto real da loja */}
      <aside className="relative hidden overflow-hidden lg:block">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/marca/capa.jpg"
          alt=""
          className="absolute inset-0 h-full w-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#211a15] via-[#211a15]/70 to-[#211a15]/30" />
        <div className="relative z-10 flex h-full flex-col justify-between p-xl text-cream-surface">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/marca/logo.svg" alt="Armazém do Queijo" className="h-auto w-[180px]" />
          <div className="max-w-[30rem]">
            <p className="text-label-md uppercase tracking-[0.12em] text-[#FFA92E]">Painel da equipe</p>
            <h1 className="mt-2 font-display text-[2.5rem] font-bold leading-[1.08]">
              Pedidos, estoque e catálogo das duas lojas.
            </h1>
            <p className="mt-md text-body-lg text-cream-surface/80">
              Centro e São Caetano, Itabuna. Acesso só para quem trabalha no Armazém.
            </p>
          </div>
        </div>
      </aside>

      {/* Direita: cartão de entrada */}
      <section className="flex items-center justify-center px-md py-xl">
        <div className="w-full max-w-[25rem]">
          <div className="rounded-2xl border border-outline-variant/15 bg-surface-container-lowest p-lg shadow-[0_8px_30px_rgba(0,0,0,0.08)] sm:p-xl">
            <div className="flex flex-col items-center text-center">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src="/marca/icone.svg" alt="" className="h-14 w-14" />
              <h2 className="mt-md font-headline-md text-headline-md text-on-surface">Painel da equipe</h2>
              <p className="mt-1 text-body-md text-on-surface-variant">Entre com seu nome e sobrenome e a sua senha.</p>
            </div>

            <form onSubmit={entrar} className="mt-lg space-y-md" noValidate>
              <div>
                <label htmlFor="login" className="block text-label-md text-on-surface">
                  Nome e sobrenome
                </label>
                <input
                  id="login"
                  type="text"
                  value={login}
                  onChange={(e) => setLogin(e.target.value)}
                  placeholder="Ex.: Maria Silva"
                  autoComplete="username"
                  autoCapitalize="words"
                  spellCheck={false}
                  className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-3 text-body-lg outline-none placeholder:text-on-surface-variant/50 focus:border-primary focus:ring-2 focus:ring-primary/15"
                />
              </div>

              <div>
                <label htmlFor="senha" className="block text-label-md text-on-surface">
                  Senha
                </label>
                <div className="relative mt-1">
                  <input
                    id="senha"
                    type={verSenha ? "text" : "password"}
                    value={senha}
                    onChange={(e) => setSenha(e.target.value)}
                    onKeyUp={conferirCaps}
                    onKeyDown={conferirCaps}
                    placeholder="Sua senha"
                    autoComplete="current-password"
                    className="w-full rounded-lg border border-outline-variant bg-surface-container-lowest py-3 pl-md pr-12 text-body-lg outline-none placeholder:text-on-surface-variant/50 focus:border-primary focus:ring-2 focus:ring-primary/15"
                  />
                  <button
                    type="button"
                    onClick={() => setVerSenha((v) => !v)}
                    aria-label={verSenha ? "Esconder senha" : "Mostrar senha"}
                    aria-pressed={verSenha}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-md p-2 text-on-surface-variant hover:bg-surface-container"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      {verSenha ? "visibility_off" : "visibility"}
                    </span>
                  </button>
                </div>
                {capsLock && (
                  <p className="mt-1 flex items-center gap-1 text-caption text-warning-amber">
                    <span className="material-symbols-outlined text-[16px]">keyboard_capslock</span>
                    Caps Lock ligado
                  </p>
                )}
              </div>

              <label className="flex cursor-pointer items-center gap-2 text-label-md text-on-surface">
                <input
                  type="checkbox"
                  checked={lembrar}
                  onChange={(e) => setLembrar(e.target.checked)}
                  className="h-4 w-4 accent-primary"
                />
                Manter conectado neste aparelho
              </label>

              {erro && (
                <p
                  role="alert"
                  className="flex items-start gap-2 rounded-lg bg-error-container/50 p-sm text-label-md text-on-error-container"
                >
                  <span className="material-symbols-outlined text-[18px]">error</span>
                  <span>{erro}</span>
                </p>
              )}

              <button
                type="submit"
                disabled={!senha || enviando}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-primary py-3 text-label-md font-semibold uppercase tracking-wide text-on-primary shadow-md transition active:scale-[0.99] disabled:opacity-40"
              >
                {enviando && (
                  <span className="h-4 w-4 animate-spin rounded-full border-2 border-on-primary/40 border-t-on-primary" />
                )}
                {enviando ? "Entrando…" : "Entrar"}
              </button>
            </form>

            <div className="mt-lg space-y-2 border-t border-outline-variant/30 pt-md text-caption text-on-surface-variant">
              <p className="flex gap-2">
                <span className="material-symbols-outlined text-[16px]">help</span>
                <span>
                  Esqueceu a senha? Peça para quem cuida da equipe trocar em <b>Painel → Equipe</b>.
                </span>
              </p>
              <p className="flex gap-2">
                <span className="material-symbols-outlined text-[16px]">key</span>
                <span>Usando a senha mestra? O nome pode ficar em branco.</span>
              </p>
            </div>
          </div>

          <a
            href="/loja"
            className="mt-md flex items-center justify-center gap-1 text-label-md text-on-surface-variant hover:text-primary"
          >
            <span className="material-symbols-outlined text-[18px]">arrow_back</span>
            Voltar à loja
          </a>
        </div>
      </section>
    </main>
  );
}
