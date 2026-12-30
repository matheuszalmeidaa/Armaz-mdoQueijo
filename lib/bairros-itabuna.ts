// Bairros de Itabuna (nomes dos Correios — os mesmos que o CEP devolve no
// checkout) que ficam DENTRO das áreas de entrega de R$ 7,00 desenhadas no
// ola.click (vermelha, amarela e azul), levantados em 30/12/2026.
//
// Como foi feito: as ruas de cada bairro (busca pública de CEP) foram
// localizadas no mapa (OpenStreetMap) e conferidas contra os polígonos das
// áreas. Os cinco últimos não foram achados no mapa; entram pela numeração do
// CEP, que os põe entre bairros que estão dentro.
//
// Ficaram FORA de todas as áreas (não entram na tabela; o pedido chega marcado
// "conferir taxa"): Centro Industrial, Fernando Gomes, Ferradas, Jorge Amado,
// Nova Esperança, Nova Ferradas, Nova Itabuna, Parque Santa Clara, Sinval
// Palmeira, Top Park e Urbis IV.
export const TAXA_AREAS_ITABUNA = 7;

export const BAIRROS_ITABUNA_NAS_AREAS: string[] = [
  "Alto Maron",
  "Banco Raso",
  "Califórnia",
  "Carlos Silva Andaraí",
  "Castália",
  "Centro",
  "Corbiniano Freire",
  "Fonseca",
  "Góes Calmon",
  "Jaçanã",
  "Jardim Grapiúna",
  "Jardim Primavera",
  "Jardim Vitória",
  "João Soares",
  "Lomanto Júnior",
  "Mangabinha",
  "Manoel Leão",
  "Maria Pinheiro",
  "Monte Cristo",
  "Nossa Senhora da Conceição",
  "Nossa Senhora das Graças",
  "Nossa Senhora de Fátima",
  "Nova Califórnia",
  "Novo Horizonte",
  "Novo São Caetano",
  "Parque Boa Vista",
  "Parque Verde",
  "Pedro Gerônimo",
  "Pontalzinho",
  "Santa Inês",
  "Santo Antônio",
  "São Caetano",
  "São Judas Tadeu",
  "São Lourenço",
  "São Pedro",
  "São Roque",
  "Sarinha Alcântara",
  "Vila Anália",
  "Vila das Dores",
  "Zildolândia",
  "Zizo",
  // Pela numeração do CEP (não achados no mapa):
  "Antique",
  "Centro Comercial",
  "Daniel Gomes",
  "Paraíso",
  "Taveirolândia",
];
