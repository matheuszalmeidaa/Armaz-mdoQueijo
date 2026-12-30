// Padronização e conferência do que o cliente digita (nome, telefone, endereço).
// O objetivo é o cadastro ficar sempre do mesmo jeito: "Camila Souza", nunca
// "cAMILA souza" nem "camila@"; "Rua das Flores", nunca "rua DAS flores"; e o
// mesmo endereço escrito de dois jeitos contar como um só.
// Funções puras: valem no navegador e no servidor.

const PARTICULAS = new Set(["de", "da", "do", "das", "dos", "e"]);
// Algarismos romanos comuns em nomes de rua e de pessoa (Pio XII, Paulo VI, João XXIII).
const ROMANO = /^(?=.{2,})x{0,3}(ix|iv|v?i{0,3})$/i;

const semAcento = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const umEspaco = (s: string) => s.replace(/\s+/g, " ");
const maiuscula = (s: string) => s.toLocaleUpperCase("pt-BR");
const minuscula = (s: string) => s.toLocaleLowerCase("pt-BR");

// "ana-maria" → "Ana-Maria"; "d'ávila" → "D'Ávila".
function capitalizar(palavra: string): string {
  return palavra.replace(/(^|[-'’])(\p{L})/gu, (_m, antes: string, letra: string) => antes + maiuscula(letra));
}

// Iniciais maiúsculas, com "de/da/do/das/dos/e" minúsculos no meio.
function iniciaisMaiusculas(texto: string, opcoes: { endereco?: boolean } = {}): string {
  const palavras = umEspaco(texto).trim().split(" ").filter(Boolean);
  return palavras
    .map((bruta, i) => {
      const p = minuscula(bruta);
      const seguinte = palavras[i + 1] ?? "";
      if (i > 0 && PARTICULAS.has(p)) return p;
      if (i > 0 && ROMANO.test(p)) return maiuscula(p);
      if (opcoes.endereco) {
        // "br-101", "101a", "2ª": o que tem número fica em maiúsculas.
        if (/\d/.test(p)) return maiuscula(p);
        // Rodovias: "BR 101", "BA 262".
        if ((p === "br" || p === "ba") && /^\d/.test(seguinte)) return maiuscula(p);
      }
      return capitalizar(p);
    })
    .join(" ");
}

// ---------------------------------------------------------------------------
// Nome de pessoa
// ---------------------------------------------------------------------------

// Enquanto digita: só letras, espaço, hífen, apóstrofo e ponto (nada de @, números ou emoji).
export function limparNome(v: string): string {
  return umEspaco(v.replace(/[^\p{L}\s'’.-]/gu, "")).replace(/^\s+/, "").slice(0, 80);
}

// Como o nome é guardado: "cAMILA  de sOUZA" → "Camila de Souza".
export function padronizarNome(v: string): string {
  return iniciaisMaiusculas(limparNome(v));
}

// Devolve o que há de errado com o nome (ou null se está bom).
export function problemaNome(v: string): string | null {
  const letras = semAcento(limparNome(v)).toLowerCase().replace(/[^a-z]/g, "");
  if (letras.length < 3) return "Digite seu nome.";
  if (!/[aeiouy]/.test(letras) || new Set(letras).size < 2) return "Confira o nome digitado.";
  return null;
}

// Nome de cliente ou de empresa (atacado): mantém números e "&", só arruma espaços e maiúsculas.
export function padronizarNomeLivre(v: string): string {
  const limpo = umEspaco(v.replace(/[^\p{L}\p{N}\s'’.&/-]/gu, "")).trim().slice(0, 120);
  return iniciaisMaiusculas(limpo, { endereco: true });
}

// ---------------------------------------------------------------------------
// Telefone
// ---------------------------------------------------------------------------

const DDDS = new Set(
  "11 12 13 14 15 16 17 18 19 21 22 24 27 28 31 32 33 34 35 37 38 41 42 43 44 45 46 47 48 49 51 53 54 55 61 62 63 64 65 66 67 68 69 71 73 74 75 77 79 81 82 83 84 85 86 87 88 89 91 92 93 94 95 96 97 98 99".split(
    " ",
  ),
);

// Dígitos do telefone sem o +55 do país e sem o 0 da operadora.
export function digitosTelefone(v: string): string {
  let d = (v ?? "").replace(/\D/g, "").replace(/^0+/, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  return d;
}

// Devolve o que há de errado com o telefone (ou null se está bom).
// Regras do Brasil: DDD que existe; celular com 9 dígitos começando em 9;
// fixo com 8 dígitos começando em 2, 3, 4 ou 5.
export function problemaTelefone(v: string): string | null {
  const d = digitosTelefone(v);
  if (d.length < 10) return "Digite o telefone com o DDD.";
  if (d.length > 11) return "Telefone com dígitos a mais. Confira o número.";
  const ddd = d.slice(0, 2);
  const numero = d.slice(2);
  if (!DDDS.has(ddd)) return `O DDD ${ddd} não existe. Confira o número.`;
  if (d.length === 11 && numero[0] !== "9") return "Celular começa com 9 depois do DDD. Confira o número.";
  if (d.length === 10 && !"2345".includes(numero[0]))
    return `Falta um dígito: celular tem 9 números depois do DDD, como (${ddd}) 9${numero.slice(0, 4)}-${numero.slice(4)}.`;
  if (new Set(numero.slice(-8)).size === 1) return "Confira o número de telefone.";
  return null;
}

// "(73) 99814-1510" ou "(73) 3613-1234"; se não tiver 10 ou 11 dígitos, devolve como veio.
export function formatarTelefone(v: string): string {
  const d = digitosTelefone(v);
  if (d.length === 11) return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
  if (d.length === 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return (v ?? "").trim();
}

// ---------------------------------------------------------------------------
// Endereço
// ---------------------------------------------------------------------------

// Enquanto digita rua, bairro, complemento e referência: letras, números e
// pontuação simples (nada de @, #, emoji).
export function limparEndereco(v: string, max = 120): string {
  return umEspaco(v.replace(/[^\p{L}\p{N}\s.,'’ºª°/()-]/gu, "")).replace(/^\s+/, "").slice(0, max);
}

// Rua e bairro: "rua DAS flores" → "Rua das Flores"; "av. pio xii" → "Av. Pio XII".
export function padronizarLogradouro(v: string): string {
  return iniciaisMaiusculas(limparEndereco(v).replace(/\s+([.,])/g, "$1"), { endereco: true });
}

// Complemento: "apto 201 bloco b" → "Apto 201 Bloco B".
export function padronizarComplemento(v: string): string {
  return iniciaisMaiusculas(limparEndereco(v, 80), { endereco: true });
}

// Ponto de referência: frase com a primeira letra maiúscula; se veio toda em
// maiúsculas, volta para minúsculas.
export function padronizarReferencia(v: string): string {
  let t = limparEndereco(v, 140).trim();
  const letras = t.replace(/[^\p{L}]/gu, "");
  if (letras.length > 3 && letras === maiuscula(letras)) t = minuscula(t);
  return t.replace(/^\p{L}/u, (l) => maiuscula(l));
}

// Número da casa: "123 a" → "123A"; "nº 45" → "45"; "sn", "s/n", "sem número" → "S/N".
export function padronizarNumero(v: string): string {
  const t = minuscula(umEspaco(v ?? "").trim());
  if (/^(s\s*\/?\s*n\.?|sem\s*n[uú]mero)$/.test(semAcentoMin(t))) return "S/N";
  return maiuscula(t.replace(/^n[ºo°.]*\s*(?=\d)/, "").replace(/[^\p{L}\p{N}/-]/gu, "")).slice(0, 10);
}
function semAcentoMin(s: string) {
  return semAcento(s).toLowerCase();
}

// --- Comparar dois endereços escritos de jeitos diferentes ---

// Abreviações que valem a palavra inteira na comparação ("R. Alm. Barroso" = "Rua Almirante Barroso").
const ABREVIACOES: Record<string, string> = {
  r: "rua", av: "avenida", avn: "avenida", tv: "travessa", trav: "travessa", pc: "praca", pca: "praca",
  al: "alameda", rod: "rodovia", est: "estrada", estr: "estrada", lot: "loteamento", cond: "condominio",
  cj: "conjunto", conj: "conjunto", lg: "largo", ld: "ladeira", bc: "beco", vl: "vila", jd: "jardim",
  res: "residencial", dr: "doutor", dra: "doutora", prof: "professor", profa: "professora", pe: "padre",
  sta: "santa", sto: "santo", cel: "coronel", gov: "governador", pres: "presidente", alm: "almirante",
  mal: "marechal", gal: "general", gen: "general", cap: "capitao", ten: "tenente", eng: "engenheiro",
  dep: "deputado", sen: "senador", ver: "vereador", des: "desembargador", min: "ministro",
  apto: "ap", apt: "ap", apartamento: "ap", bl: "bloco", cs: "casa", ed: "edificio", edif: "edificio",
  qd: "quadra", lt: "lote",
};

function chaveTexto(v: string | undefined): string {
  return semAcentoMin(v ?? "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .split(" ")
    .map((p) => (p in ABREVIACOES ? ABREVIACOES[p] : p))
    .filter(Boolean)
    .join(" ");
}
function chaveNumero(v: string | undefined): string {
  const n = semAcentoMin(padronizarNumero(v ?? "")).replace(/[^a-z0-9]/g, "");
  return n === "sn" ? "sn" : n;
}
const chaveCompacta = (v: string | undefined) => chaveTexto(v).replace(/ /g, "");
// CEP "geral" (cidade inteira, termina em 000) não identifica a rua.
const cepDaRua = (cep: string | undefined) => {
  const d = (cep ?? "").replace(/\D/g, "");
  return d.length === 8 && !d.endsWith("000") ? d : "";
};

export type EnderecoComparavel = {
  rua: string;
  numero: string;
  bairro: string;
  complemento?: string;
  cep?: string;
};

// É o mesmo endereço, mesmo escrito diferente? Mesmo número e complemento
// (ou um deles sem complemento) e: o mesmo CEP de rua, ou a mesma rua no mesmo bairro.
export function mesmoEndereco(a: EnderecoComparavel, b: EnderecoComparavel): boolean {
  if (chaveNumero(a.numero) !== chaveNumero(b.numero)) return false;
  const ca = chaveCompacta(a.complemento);
  const cb = chaveCompacta(b.complemento);
  if (ca && cb && ca !== cb) return false;
  const cepA = cepDaRua(a.cep);
  if (cepA && cepA === cepDaRua(b.cep)) return true;
  if (chaveTexto(a.rua) !== chaveTexto(b.rua)) return false;
  const ba = chaveTexto(a.bairro);
  const bb = chaveTexto(b.bairro);
  return !ba || !bb || ba === bb;
}
