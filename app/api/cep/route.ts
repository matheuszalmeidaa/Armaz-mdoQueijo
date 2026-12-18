import { NextResponse } from "next/server";
import { ipDe, limitar, muitasTentativas } from "@/lib/guarda";
import type { EnderecoCep } from "@/lib/cep";

export const dynamic = "force-dynamic";

// GET /api/cep?cep=45600290          → o endereço daquele CEP
// GET /api/cep?rua=Almirante[&cidade=Itabuna] → trechos da rua com CEP e bairro
//   (sem cidade: Itabuna e Ilhéus juntas)
// A busca passa pelo nosso servidor: o celular do cliente não fala direto com
// serviço de fora, e as respostas ficam guardadas por um dia.
// Fontes: ViaCEP (com reserva na BrasilAPI para CEP). Só cidades atendidas na
// busca por rua.

const CIDADES_BUSCA = new Set(["Itabuna", "Ilhéus"]);
const PRAZO = 4000;
const UM_DIA = 24 * 60 * 60 * 1000;

type Guardado = { ate: number; valor: unknown };
const cache = new Map<string, Guardado>();
function lembrar(chave: string, valor: unknown, ms: number) {
  if (cache.size > 3000) cache.clear();
  cache.set(chave, { ate: Date.now() + ms, valor });
}
function lembrado(chave: string): unknown | undefined {
  const g = cache.get(chave);
  if (!g) return undefined;
  if (g.ate < Date.now()) {
    cache.delete(chave);
    return undefined;
  }
  return g.valor;
}

async function pegarJson(url: string): Promise<unknown> {
  const r = await fetch(url, {
    headers: { Accept: "application/json", "User-Agent": "ArmazemDoQueijo/1.0" },
    signal: AbortSignal.timeout(PRAZO),
    cache: "no-store",
  });
  if (r.status === 404 || r.status === 400) return null;
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

type ViaCep = { cep?: string; logradouro?: string; complemento?: string; bairro?: string; localidade?: string; uf?: string; erro?: unknown };
const deViaCep = (v: ViaCep): EnderecoCep => ({
  cep: String(v.cep ?? "").replace(/\D/g, ""),
  rua: String(v.logradouro ?? "").trim(),
  bairro: String(v.bairro ?? "").trim(),
  cidade: String(v.localidade ?? "").trim(),
  uf: String(v.uf ?? "").trim().toUpperCase(),
  faixa: String(v.complemento ?? "").trim() || undefined,
});

async function porCep(cep: string): Promise<EnderecoCep | null> {
  try {
    const v = (await pegarJson(`https://viacep.com.br/ws/${cep}/json/`)) as ViaCep | null;
    if (!v || v.erro) return null;
    return deViaCep(v);
  } catch {
    // ViaCEP fora: tenta a BrasilAPI (erro aqui = indisponível de verdade).
    const b = (await pegarJson(`https://brasilapi.com.br/api/cep/v1/${cep}`)) as {
      cep?: string; street?: string; neighborhood?: string; city?: string; state?: string;
    } | null;
    if (!b || !b.city) return null;
    return {
      cep: String(b.cep ?? cep).replace(/\D/g, ""),
      rua: String(b.street ?? "").trim(),
      bairro: String(b.neighborhood ?? "").trim(),
      cidade: String(b.city).trim(),
      uf: String(b.state ?? "").trim().toUpperCase(),
    };
  }
}

async function buscarRua(cidade: string, rua: string): Promise<EnderecoCep[]> {
  const chave = `r:${cidade}:${rua.toLowerCase()}`;
  const antes = lembrado(chave);
  if (antes !== undefined) return antes as EnderecoCep[];
  const v = (await pegarJson(
    `https://viacep.com.br/ws/BA/${encodeURIComponent(cidade)}/${encodeURIComponent(rua)}/json/`
  )) as ViaCep[] | null;
  const lista = (Array.isArray(v) ? v : []).slice(0, 30).map(deViaCep);
  lembrar(chave, lista, UM_DIA);
  return lista;
}

export async function GET(request: Request) {
  const lim = limitar(`cep:${ipDe(request)}`, 60, 60_000);
  if (!lim.ok) return muitasTentativas(lim.esperaSeg);

  const url = new URL(request.url);
  const cep = (url.searchParams.get("cep") ?? "").replace(/\D/g, "");
  const rua = (url.searchParams.get("rua") ?? "").replace(/[^\p{L}\p{N} .'-]/gu, "").trim().slice(0, 60);
  const cidade = url.searchParams.get("cidade") ?? "";

  if (cep) {
    if (cep.length !== 8) return NextResponse.json({ ok: false, motivo: "invalido" }, { status: 400 });
    const chave = `c:${cep}`;
    const antes = lembrado(chave);
    if (antes !== undefined)
      return NextResponse.json(antes ? { ok: true, endereco: antes } : { ok: false, motivo: "nao_encontrado" });
    try {
      const e = await porCep(cep);
      lembrar(chave, e, e ? UM_DIA : 10 * 60 * 1000);
      return NextResponse.json(e ? { ok: true, endereco: e } : { ok: false, motivo: "nao_encontrado" });
    } catch {
      return NextResponse.json({ ok: false, motivo: "indisponivel" }, { status: 503 });
    }
  }

  if (rua) {
    // Sem cidade: procura em todas as cidades atendidas (Itabuna e Ilhéus).
    const cidades = cidade ? [cidade] : [...CIDADES_BUSCA];
    if (rua.length < 3 || cidades.some((c) => !CIDADES_BUSCA.has(c)))
      return NextResponse.json({ ok: false, motivo: "invalido" }, { status: 400 });
    const partes = await Promise.allSettled(cidades.map((c) => buscarRua(c, rua)));
    const ok = partes.filter((r): r is PromiseFulfilledResult<EnderecoCep[]> => r.status === "fulfilled");
    if (!ok.length) return NextResponse.json({ ok: false, motivo: "indisponivel" }, { status: 503 });
    return NextResponse.json({ ok: true, lista: ok.flatMap((r) => r.value).slice(0, 40) });
  }

  return NextResponse.json({ ok: false, motivo: "invalido" }, { status: 400 });
}
