// Máscara de telefone BR para os campos do cliente, limitada a 11 dígitos
// (DDD + número). `anterior` é o que estava no campo: se entraram vários
// dígitos de uma vez (colado ou preenchido pelo aparelho), o número pode vir
// com o +55 do país — aí o 55 sai, senão o DDD viraria "55" e o resto ficaria
// cortado. Digitando tecla a tecla, um DDD 55 de verdade é respeitado.
export function mascararTelefone(v: string, anterior = ""): string {
  let d = v.replace(/\D/g, "").replace(/^0+/, ""); // sem o 0 da operadora (073...)
  const deUmaVez = d.length - anterior.replace(/\D/g, "").length > 1;
  if (deUmaVez && d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  d = d.slice(0, 11);
  if (d.length <= 2) return d;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`;
}
