"use client";

// Aplicativo do painel no celular + avisos de pedido novo.
//
// - <AppDoPainel />: as marcas que deixam o navegador instalar o painel como
//   aplicativo (só nas telas da equipe; a loja do cliente não é instalável).
// - useAvisosEmDia(): mantém a inscrição do aparelho em dia enquanto alguém usa
//   o painel, sem perguntar nada.
// - <BotaoAvisos />: botão + janela para instalar, ligar, testar e desligar.

import { useEffect, useState, useSyncExternalStore } from "react";
import { useQuemEntrou } from "@/lib/quem-entrou";
import { ehAdministrador } from "@/lib/permissoes";

const CHAVE_ID = "armazem-aviso-id"; // id deste aparelho na lista do servidor
const CHAVE_SINC = "armazem-aviso-sinc"; // quando a inscrição foi conferida pela última vez
const SINC_A_CADA_MS = 12 * 60 * 60 * 1000;

// ---------- o que este aparelho consegue fazer ----------

function ehIos() {
  return (
    /iPad|iPhone|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1)
  );
}
function instalado() {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as unknown as { standalone?: boolean }).standalone === true
  );
}
function temSuporte() {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}
function plataforma() {
  const ua = navigator.userAgent;
  const aparelho = /iPhone|iPod/.test(ua)
    ? "iPhone"
    : ehIos()
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac/.test(ua)
            ? "Mac"
            : "Computador";
  return instalado() ? `${aparelho} (aplicativo)` : `${aparelho} (navegador)`;
}

const b64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

function chaveParaBytes(chave: string) {
  const base = (chave + "=".repeat((4 - (chave.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const cru = atob(base);
  const bytes = new Uint8Array(cru.length);
  for (let i = 0; i < cru.length; i++) bytes[i] = cru.charCodeAt(i);
  return bytes;
}

/** A inscrição que o aparelho já tem foi feita com a chave atual do servidor? */
function mesmaChave(sub: PushSubscription, chave: string) {
  const k = sub.options?.applicationServerKey;
  return !k || b64url(new Uint8Array(k)) === chave;
}

function idDesteAparelho() {
  try {
    return localStorage.getItem(CHAVE_ID) ?? "";
  } catch {
    return "";
  }
}
function guardarLocal(chave: string, valor: string | null) {
  try {
    if (valor === null) localStorage.removeItem(chave);
    else localStorage.setItem(chave, valor);
  } catch {
    // navegação privada: segue sem lembrar
  }
  ouvintesId.forEach((f) => f());
}
const ouvintesId = new Set<() => void>();

/** Id deste aparelho na lista de avisos ("" se os avisos não estão ligados aqui). */
export function useIdDoAparelho() {
  return useSyncExternalStore(
    (f) => {
      ouvintesId.add(f);
      return () => ouvintesId.delete(f);
    },
    idDesteAparelho,
    () => ""
  );
}

async function inscricaoAtual(): Promise<PushSubscription | null> {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Inscreve o aparelho (ou renova a inscrição) e entrega o endereço ao servidor. */
async function inscrever(): Promise<PushSubscription> {
  const reg = await navigator.serviceWorker.register("/sw.js", { scope: "/", updateViaCache: "none" });
  await navigator.serviceWorker.ready;
  const r = await fetch("/api/avisos", { cache: "no-store" });
  const j = (await r.json().catch(() => ({}))) as { chave?: string; semBanco?: boolean; error?: string };
  if (!r.ok || !j.chave)
    throw new Error(j.semBanco ? "O banco de dados está fora do ar. Tente de novo em instantes." : j.error || "Não foi possível preparar os avisos.");
  let sub = await reg.pushManager.getSubscription();
  if (sub && !mesmaChave(sub, j.chave)) {
    await sub.unsubscribe();
    sub = null;
  }
  if (!sub)
    sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: chaveParaBytes(j.chave) });
  const g = await fetch("/api/avisos", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ assinatura: sub.toJSON(), plataforma: plataforma() }),
  });
  const gj = (await g.json().catch(() => ({}))) as { id?: string; error?: string };
  if (!g.ok || !gj.id) throw new Error(gj.error || "Não foi possível guardar este aparelho.");
  guardarLocal(CHAVE_ID, gj.id);
  guardarLocal(CHAVE_SINC, String(Date.now()));
  return sub;
}

async function desinscrever() {
  const sub = await inscricaoAtual();
  if (sub) {
    await fetch("/api/avisos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ endpoint: sub.endpoint }),
    }).catch(() => null);
    await sub.unsubscribe().catch(() => null);
  }
  guardarLocal(CHAVE_ID, null);
  guardarLocal(CHAVE_SINC, null);
}

/**
 * Com os avisos já ligados neste aparelho, confere de tempos em tempos se o
 * servidor ainda tem o endereço dele (e renova se a chave mudou). Não pede
 * permissão nem mostra nada.
 */
export function useAvisosEmDia() {
  useEffect(() => {
    if (!temSuporte() || Notification.permission !== "granted") return;
    let ultima = 0;
    try {
      ultima = Number(localStorage.getItem(CHAVE_SINC) ?? 0);
    } catch {
      ultima = 0;
    }
    if (idDesteAparelho() && Date.now() - ultima < SINC_A_CADA_MS) return;
    inscricaoAtual()
      .then((sub) => (sub ? inscrever() : null))
      .catch(() => null);
  }, []);
}

/** Ao sair do painel: no próximo acesso a inscrição deste aparelho é conferida de novo. */
export function avisosAoSair() {
  guardarLocal(CHAVE_SINC, null);
}

// ---------- instalar como aplicativo ----------

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
let eventoInstalar: EventoInstalar | null = null;
const ouvintesInstalar = new Set<() => void>();
if (typeof window !== "undefined") {
  // O navegador avisa quando o painel pode ser instalado; guardamos o convite
  // para oferecer no nosso botão (em vez da faixa automática dele).
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    eventoInstalar = e as EventoInstalar;
    ouvintesInstalar.forEach((f) => f());
  });
  window.addEventListener("appinstalled", () => {
    eventoInstalar = null;
    ouvintesInstalar.forEach((f) => f());
  });
}
function usePodeInstalar() {
  return useSyncExternalStore(
    (f) => {
      ouvintesInstalar.add(f);
      return () => ouvintesInstalar.delete(f);
    },
    () => eventoInstalar !== null,
    () => false
  );
}

/** Marcas que tornam o painel instalável. Vão para o <head> sozinhas. */
export function AppDoPainel() {
  return (
    <>
      <link rel="manifest" href="/painel.webmanifest" />
      <link rel="apple-touch-icon" href="/app/icone-apple-180.png" />
      <meta name="mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-capable" content="yes" />
      <meta name="apple-mobile-web-app-title" content="Armazém" />
      <meta name="apple-mobile-web-app-status-bar-style" content="default" />
      <meta name="theme-color" content="#faf8f4" />
    </>
  );
}

// ---------- a janela ----------

type Situacao = "conferindo" | "sem-suporte" | "instalar-ios" | "desligado" | "bloqueado" | "ligado";
type AparelhoListado = { id: string; quem: string; perfil: string; plataforma: string; desde: string };

async function conferir(): Promise<Situacao> {
  if (!temSuporte()) return ehIos() && !instalado() ? "instalar-ios" : "sem-suporte";
  if (Notification.permission === "denied") return "bloqueado";
  const sub = await inscricaoAtual().catch(() => null);
  return sub && Notification.permission === "granted" ? "ligado" : "desligado";
}

const diaCurto = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
};

function Janela({ fechar }: { fechar: () => void }) {
  const { perfil } = useQuemEntrou();
  const admin = ehAdministrador(perfil);
  const podeInstalar = usePodeInstalar();
  const meuId = useIdDoAparelho();
  const [situacao, setSituacao] = useState<Situacao>("conferindo");
  const [ambiente, setAmbiente] = useState({ ios: false, instalado: false });
  const [ocupado, setOcupado] = useState(false);
  const [recado, setRecado] = useState<{ tipo: "ok" | "erro"; texto: string } | null>(null);
  const [aparelhos, setAparelhos] = useState<AparelhoListado[] | null>(null);

  async function carregarAparelhos() {
    const r = await fetch("/api/avisos", { cache: "no-store" }).catch(() => null);
    const j = r?.ok ? ((await r.json().catch(() => ({}))) as { aparelhos?: AparelhoListado[] }) : {};
    setAparelhos(j.aparelhos ?? null);
  }

  useEffect(() => {
    let vivo = true;
    conferir().then((s) => {
      if (!vivo) return;
      setSituacao(s);
      setAmbiente({ ios: ehIos(), instalado: instalado() });
    });
    fetch("/api/avisos", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : {}))
      .then((j: { aparelhos?: AparelhoListado[] }) => {
        if (vivo) setAparelhos(j.aparelhos ?? null);
      })
      .catch(() => null);
    return () => {
      vivo = false;
    };
  }, []);

  async function instalar() {
    if (!eventoInstalar) return;
    await eventoInstalar.prompt();
    const { outcome } = await eventoInstalar.userChoice.catch(() => ({ outcome: "dismissed" }));
    if (outcome === "accepted") setAmbiente((a) => ({ ...a, instalado: true }));
  }

  async function ligar() {
    setOcupado(true);
    setRecado(null);
    try {
      // A permissão é pedida logo no toque (o iPhone exige que seja assim).
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") {
        setSituacao(permissao === "denied" ? "bloqueado" : "desligado");
        if (permissao !== "denied") setRecado({ tipo: "erro", texto: "A permissão de notificações não foi dada. Toque em “Ligar avisos” de novo e escolha Permitir." });
        return;
      }
      await inscrever();
      setSituacao("ligado");
      setRecado({ tipo: "ok", texto: "Avisos ligados. Mande um aviso de teste para conferir o som." });
      await carregarAparelhos();
    } catch (e) {
      const m = (e as Error)?.message ?? "";
      setRecado({
        tipo: "erro",
        texto: /push service|Registration failed|AbortError/i.test(m)
          ? "O navegador não conseguiu falar com o serviço de avisos. Confira a internet do aparelho e tente de novo."
          : m || "Não foi possível ligar os avisos.",
      });
    } finally {
      setOcupado(false);
    }
  }

  async function testar() {
    setOcupado(true);
    setRecado(null);
    try {
      const sub = (await inscricaoAtual()) ?? (await inscrever());
      const r = await fetch("/api/avisos/teste", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint: sub.endpoint }),
      });
      const j = (await r.json().catch(() => ({}))) as { ok?: boolean; error?: string; removidos?: number };
      if (j.removidos) {
        // O serviço de avisos disse que a inscrição deste aparelho venceu: faz uma nova.
        await sub.unsubscribe().catch(() => null);
        await inscrever();
        await carregarAparelhos();
        setRecado({ tipo: "erro", texto: "A inscrição deste aparelho tinha vencido e foi refeita agora. Toque em “Enviar aviso de teste” mais uma vez." });
      } else if (r.status === 404) {
        // O servidor não tinha este aparelho: inscreve de novo e pede outro toque.
        await inscrever();
        setRecado({ tipo: "erro", texto: "Este aparelho tinha saído da lista e foi ligado de novo. Toque em “Enviar aviso de teste” mais uma vez." });
      } else if (j.ok)
        setRecado({ tipo: "ok", texto: "Aviso enviado. Ele deve tocar neste aparelho em alguns segundos." });
      else
        setRecado({ tipo: "erro", texto: j.error || "O serviço de avisos recusou o envio. Desligue e ligue os avisos neste aparelho e teste de novo." });
    } catch {
      setRecado({ tipo: "erro", texto: "Não foi possível enviar o teste. Confira a internet e tente de novo." });
    } finally {
      setOcupado(false);
    }
  }

  async function desligar() {
    setOcupado(true);
    setRecado(null);
    await desinscrever().catch(() => null);
    setSituacao(await conferir());
    await carregarAparelhos();
    setOcupado(false);
  }

  async function remover(id: string) {
    await fetch("/api/avisos", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    }).catch(() => null);
    await carregarAparelhos();
  }

  const botao =
    "flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-label-lg disabled:opacity-50";
  const cheio = `${botao} bg-primary text-on-primary`;
  const vazado = `${botao} border border-outline-variant text-on-surface`;

  return (
    <div
      className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
      onClick={fechar}
      role="dialog"
      aria-modal="true"
      aria-label="Aplicativo e avisos de pedido"
      data-avisos-janela
    >
      <div
        className="flex max-h-[90dvh] w-full max-w-[32rem] flex-col rounded-t-3xl bg-surface-container-lowest shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-outline-variant/40 p-5">
          <div>
            <h3 className="text-title-lg font-semibold text-on-surface">Avisos de pedido no celular</h3>
            <p className="mt-1 text-body-md text-on-surface-variant">
              O celular toca quando um cliente faz pedido, mesmo com o painel fechado.
            </p>
          </div>
          <button onClick={fechar} aria-label="Fechar" className="rounded-full p-1.5 text-on-surface-variant hover:bg-surface-container">
            <span className="material-symbols-outlined text-[22px]">close</span>
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
          {/* 1. aplicativo */}
          <section data-avisos-instalar>
            <h4 className="mb-2 flex items-center gap-2 text-label-lg font-semibold text-on-surface">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-container text-label-md">1</span>
              Instalar o painel como aplicativo
            </h4>
            {ambiente.instalado ? (
              <p className="flex items-center gap-2 text-body-md text-tertiary">
                <span className="material-symbols-outlined text-[20px]">check_circle</span>
                Você está usando o aplicativo instalado.
              </p>
            ) : podeInstalar ? (
              <button onClick={instalar} className={cheio}>
                <span className="material-symbols-outlined text-[20px]">install_mobile</span>
                Instalar aplicativo
              </button>
            ) : ambiente.ios ? (
              <ol className="list-decimal space-y-1 pl-5 text-body-md text-on-surface-variant">
                <li>Abra esta página no <b className="text-on-surface">Safari</b>.</li>
                <li>
                  Toque em <b className="text-on-surface">Compartilhar</b>{" "}
                  <span className="material-symbols-outlined align-middle text-[18px]">ios_share</span> e depois em{" "}
                  <b className="text-on-surface">Adicionar à Tela de Início</b>.
                </li>
                <li>Abra o Armazém pelo ícone novo e volte aqui para ligar os avisos.</li>
              </ol>
            ) : (
              <p className="text-body-md text-on-surface-variant">
                No menu do navegador <span className="material-symbols-outlined align-middle text-[18px]">more_vert</span>,
                toque em <b className="text-on-surface">Instalar aplicativo</b> ou{" "}
                <b className="text-on-surface">Adicionar à tela inicial</b>. O ícone do Armazém aparece junto dos outros
                aplicativos.
              </p>
            )}
          </section>

          {/* 2. avisos */}
          <section data-avisos-situacao={situacao}>
            <h4 className="mb-2 flex items-center gap-2 text-label-lg font-semibold text-on-surface">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-surface-container text-label-md">2</span>
              Ligar os avisos neste aparelho
            </h4>
            {situacao === "conferindo" && <p className="text-body-md text-on-surface-variant">Conferindo este aparelho…</p>}
            {situacao === "instalar-ios" && (
              <p className="text-body-md text-on-surface-variant">
                No iPhone, os avisos só funcionam pelo aplicativo instalado (passo 1) e com o iOS 16.4 ou mais novo.
              </p>
            )}
            {situacao === "sem-suporte" && (
              <p className="text-body-md text-on-surface-variant">
                Este navegador não recebe avisos. No Android use o Chrome; no iPhone, o aplicativo instalado pelo Safari.
              </p>
            )}
            {situacao === "bloqueado" && (
              <p className="text-body-md text-on-surface-variant">
                As notificações deste site estão bloqueadas neste aparelho. Libere nas configurações do navegador
                (Configurações do site → Notificações) ou, no aplicativo instalado, nas notificações do aplicativo
                Armazém, e abra esta janela de novo.
              </p>
            )}
            {situacao === "desligado" && (
              <button onClick={ligar} disabled={ocupado} className={cheio}>
                <span className="material-symbols-outlined text-[20px]">notifications_active</span>
                {ocupado ? "Ligando…" : "Ligar avisos neste aparelho"}
              </button>
            )}
            {situacao === "ligado" && (
              <div className="space-y-2">
                <p className="flex items-center gap-2 text-body-md text-tertiary">
                  <span className="material-symbols-outlined text-[20px]">check_circle</span>
                  Avisos ligados neste aparelho.
                </p>
                <button onClick={testar} disabled={ocupado} className={cheio}>
                  <span className="material-symbols-outlined text-[20px]">send</span>
                  {ocupado ? "Enviando…" : "Enviar aviso de teste"}
                </button>
                <button onClick={desligar} disabled={ocupado} className={vazado}>
                  Desligar neste aparelho
                </button>
              </div>
            )}
            {recado && (
              <p
                data-avisos-recado={recado.tipo}
                className={`mt-3 rounded-xl px-3 py-2 text-body-md ${
                  recado.tipo === "ok" ? "bg-tertiary/10 text-tertiary" : "bg-error-container/40 text-on-surface"
                }`}
              >
                {recado.texto}
              </p>
            )}
          </section>

          {/* 3. quem recebe (administrador) */}
          {admin && aparelhos && (
            <section data-avisos-aparelhos>
              <h4 className="mb-2 text-label-lg font-semibold text-on-surface">
                Aparelhos que recebem avisos ({aparelhos.length})
              </h4>
              {aparelhos.length === 0 ? (
                <p className="text-body-md text-on-surface-variant">Nenhum aparelho ligado ainda.</p>
              ) : (
                <ul className="divide-y divide-outline-variant/30 rounded-xl border border-outline-variant/50">
                  {aparelhos.map((a) => (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-3 py-2.5">
                      <div className="min-w-0">
                        <p className="truncate text-body-md text-on-surface">
                          {a.quem || "Equipe"}
                          {a.id === meuId && <span className="ml-2 rounded-full bg-surface-container px-2 py-0.5 text-caption">este aparelho</span>}
                        </p>
                        <p className="truncate text-caption text-on-surface-variant">
                          {[a.perfil, a.plataforma, diaCurto(a.desde) && `desde ${diaCurto(a.desde)}`].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      {a.id !== meuId && (
                        <button onClick={() => remover(a.id)} className="flex-shrink-0 rounded-lg px-2.5 py-1.5 text-label-md text-error hover:bg-error-container/30">
                          Remover
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          )}

          <ul className="space-y-1 border-t border-outline-variant/40 pt-4 text-caption text-on-surface-variant">
            <li>O som é o de notificação do próprio celular: deixe o volume de notificações ligado.</li>
            <li>O aviso mostra só o número do pedido, entrega ou retirada e o total. Nenhum dado do cliente.</li>
            <li>Cada celular da equipe liga os avisos uma vez. Vale para pedidos feitos pelo cliente no site.</li>
          </ul>
        </div>
      </div>
    </div>
  );
}

/** Botão que abre a janela de instalar o aplicativo e ligar os avisos. */
export function BotaoAvisos({ className = "" }: { className?: string }) {
  const [aberta, setAberta] = useState(false);
  const meuId = useIdDoAparelho();
  return (
    <>
      <button
        onClick={() => setAberta(true)}
        title="Instalar o painel no celular e receber aviso quando entra pedido"
        data-avisos-botao
        className={
          className ||
          `flex items-center gap-1 rounded-lg border px-3 py-2 text-label-md ${
            meuId ? "border-tertiary/40 text-tertiary" : "border-outline-variant text-on-surface-variant"
          }`
        }
      >
        <span className="material-symbols-outlined text-[20px]">{meuId ? "mobile_friendly" : "install_mobile"}</span>
        Avisos no celular
      </button>
      {aberta && <Janela fechar={() => setAberta(false)} />}
    </>
  );
}
