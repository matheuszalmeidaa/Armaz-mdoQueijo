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
