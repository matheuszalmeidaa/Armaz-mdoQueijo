// Ajustes na CONFIGURAÇÃO da loja pedidos pelo dono e aplicados pelo servidor.
// Cada um roda UMA vez (fica anotado no banco); depois disso vale o que o dono
// escolher em Configurações — o ajuste não volta a mexer.
//
// NUNCA importar em componente de cliente.

import type { Db } from "./catalogo-servidor";

type Obj = Record<string, unknown>;
type Ajuste = { id: string; aplicar: (dados: Obj) => boolean };

const AJUSTES: Ajuste[] = [
  // 30/12/2026 — o dono pediu a retirada na loja desligada no site novo, como
  // está no ola.click. Para religar: Configurações → "Retirada na loja".
  {
    id: "2026-12-30-retirada-desligada",
    aplicar: (dados) => {
      if (dados.retiradaAtiva === false) return false;
      dados.retiradaAtiva = false;
      return true;
    },
  },
];

const LINHA_AJUSTES = "ajustes";
const LINHA_CONFIG = "principal";
let conferido = false; // por instância do servidor: depois de aplicado, não consulta mais

export async function aplicarAjustesPendentes(db: Db): Promise<number> {
  if (conferido) return 0;
  const anotados = await db.from("config_app").select("dados").eq("id", LINHA_AJUSTES).maybeSingle();
  if (anotados.error) return 0; // tenta de novo na próxima visita
  const lista = (anotados.data?.dados as Obj | undefined)?.feitos;
  const feitos = Array.isArray(lista) ? lista.filter((x): x is string => typeof x === "string") : [];
  const pendentes = AJUSTES.filter((a) => !feitos.includes(a.id));
  if (!pendentes.length) {
    conferido = true;
    return 0;
  }

  const cfg = await db.from("config_app").select("dados").eq("id", LINHA_CONFIG).maybeSingle();
  if (cfg.error) return 0;
  let mudou = 0;
  // Loja que ainda não salvou a configuração: não há o que ajustar (e nada de
  // criar uma configuração pela metade).
  if (cfg.data?.dados && typeof cfg.data.dados === "object") {
    const dados = { ...(cfg.data.dados as Obj) };
    for (const a of pendentes) if (a.aplicar(dados)) mudou += 1;
    if (mudou) {
      const { error } = await db.from("config_app").upsert({ id: LINHA_CONFIG, dados, atualizado_em: new Date().toISOString() });
      if (error) return 0;
    }
  }
  const { error } = await db
    .from("config_app")
    .upsert({ id: LINHA_AJUSTES, dados: { feitos: [...feitos, ...pendentes.map((a) => a.id)] }, atualizado_em: new Date().toISOString() });
  if (!error) conferido = true;
  if (mudou) console.info(`configuração: ${mudou} ajuste(s) pedido(s) pelo dono aplicado(s)`);
  return mudou;
}
