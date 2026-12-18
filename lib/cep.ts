// CEP: formato, máscara e a região de entrega de cada cidade (vale no
// navegador e no servidor).

export type EnderecoCep = {
  cep: string; // só dígitos
  rua: string; // vazio em CEP geral da cidade
  bairro: string;
  cidade: string;
  uf: string;
  faixa?: string; // ex.: "até 148/149" (o mesmo nome de rua pode ter mais de um CEP)
};

export const soDigitosCep = (v: string) => v.replace(/\D/g, "").slice(0, 8);

export function mascararCep(v: string): string {
  const d = soDigitosCep(v);
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d;
}

const semAcento = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

// Cidades atendidas e a região (ZONAS em lib/regras) de cada uma.
const CIDADES_ZONA: Record<string, string> = { itabuna: "itabuna", ilheus: "ilheus" };

/** Região de entrega da cidade; null quando a cidade não é atendida. */
export function zonaDaCidade(cidade: string, uf: string): string | null {
  if (semAcento(uf) !== "ba") return null;
  return CIDADES_ZONA[semAcento(cidade)] ?? null;
}

/** Cidade usada na busca por rua, conforme a região escolhida. */
export const cidadeDaZona = (zonaId?: string) => (zonaId === "ilheus" ? "Ilhéus" : "Itabuna");

// --- Rua + número → trecho certo (bairro e CEP) ---
// Os Correios dividem ruas longas em trechos ("até 829 - lado ímpar",
// "de 1800 a 2268 - lado par", "de 2481 ao fim"...), cada um com o seu CEP e,
// às vezes, bairro diferente. Com o número dá para achar o trecho.

const PREFIXOS = /^(rua|r|avenida|av|travessa|trav|tv|praca|pc|alameda|al|estrada|est|rodovia|rod|loteamento|lot|ladeira|ld)\.?\s+/;

/** Nome da rua sem "Rua/Av./Travessa", sem acento e sem pontuação. */
export function nomeBaseRua(rua: string): string {
  let s = semAcento(rua).replace(/[^a-z0-9ªº ]/g, " ").replace(/\s+/g, " ").trim();
  s = s.replace(PREFIXOS, "");
  return s;
}

export type Faixa = { min: number; max: number; par?: 0 | 1 };

/** Lê a faixa de números de um trecho; null quando o trecho não tem faixa. */
export function lerFaixa(faixa?: string): Faixa | null {
  const t = semAcento(faixa ?? "");
  if (!t) return null;
  const par = /lado par/.test(t) ? 0 : /lado impar/.test(t) ? 1 : undefined;
  let m = t.match(/^de (\d+)(?:\/(\d+))? a (\d+)(?:\/(\d+))?/);
  if (m) return { min: +m[1], max: +(m[4] ?? m[3]), par };
  m = t.match(/^de (\d+)(?:\/(\d+))? ao fim/);
  if (m) return { min: +m[1], max: Infinity, par };
  m = t.match(/^ate (\d+)(?:\/(\d+))?/);
  if (m) return { min: 0, max: +(m[2] ?? m[1]), par };
  m = t.match(/^(\d+)$/);
  if (m) return { min: +m[1], max: +m[1], par };
  if (par !== undefined) return { min: 0, max: Infinity, par };
  return null;
}

export const numeroNaFaixa = (f: Faixa, n: number) =>
  n >= f.min && n <= f.max && (f.par === undefined || n % 2 === f.par);

export type Escolha =
  | { tipo: "um"; trecho: EnderecoCep }
  | { tipo: "varios"; opcoes: EnderecoCep[] }
  | { tipo: "nada" };

const umPorBairro = (l: EnderecoCep[]) => {
  const vistos = new Set<string>();
  return l.filter((e) => {
    const k = `${semAcento(e.cidade)}|${semAcento(e.bairro)}`;
    if (vistos.has(k)) return false;
    vistos.add(k);
    return true;
  });
};

/**
 * Escolhe o trecho da rua pelo número. Só considera ruas com o mesmo nome
 * (sem chutar parecidas). Na dúvida entre bairros, devolve as opções.
 */
export function escolherTrecho(
  lista: EnderecoCep[],
  rua: string,
  numero: number | null,
  cidadePreferida?: string
): Escolha {
  const alvo = nomeBaseRua(rua);
  if (alvo.length < 3) return { tipo: "nada" };
  let mesmas = lista.filter((e) => e.rua && nomeBaseRua(e.rua) === alvo);
  if (!mesmas.length) return { tipo: "nada" };
  if (cidadePreferida && new Set(mesmas.map((e) => semAcento(e.cidade))).size > 1) {
    const naCidade = mesmas.filter((e) => semAcento(e.cidade) === semAcento(cidadePreferida));
    if (naCidade.length) mesmas = naCidade;
  }
  if (numero !== null && Number.isFinite(numero) && numero > 0) {
    const certos = mesmas.filter((e) => {
      const f = lerFaixa(e.faixa);
      return f !== null && numeroNaFaixa(f, numero);
    });
    if (certos.length) {
      const bairros = umPorBairro(certos);
      return bairros.length === 1 ? { tipo: "um", trecho: certos[0] } : { tipo: "varios", opcoes: bairros };
    }
  }
  // Sem número (ou nenhum trecho serve): só decide se a rua toda é de um bairro.
  const bairros = umPorBairro(mesmas);
  if (bairros.length === 1)
    return { tipo: "um", trecho: mesmas.find((e) => lerFaixa(e.faixa) === null) ?? mesmas[0] };
  return { tipo: "varios", opcoes: bairros };
}
