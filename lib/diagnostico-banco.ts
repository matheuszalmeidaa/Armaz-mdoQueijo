// Diagnóstico da ligação com o Supabase, para o painel (só administrador).
// Mostra o ENDEREÇO configurado (que já é público) e o que deu errado, sem
// nunca devolver as chaves. NUNCA importar em componente de cliente.

type Chave = { presente: boolean; formato: "jwt" | "nova" | "desconhecido" | null; projeto?: string; papel?: string };
export type Ligacao = {
  endereco: string | null;
  problemaEndereco?: string;
  chavePublica: Chave;
  chaveServico: Chave;
  testePublico?: { ok: boolean; detalhe: string };
  testeServico?: { ok: boolean; detalhe: string };
  resumo: string;
};

function lerChave(valor: string | undefined): Chave {
  const v = (valor ?? "").trim();
  if (!v) return { presente: false, formato: null };
  if (/^sb_(publishable|secret)_/.test(v)) return { presente: true, formato: "nova" };
  const partes = v.split(".");
  if (partes.length === 3) {
    try {
      const corpo = JSON.parse(Buffer.from(partes[1].replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8"));
      return { presente: true, formato: "jwt", projeto: typeof corpo.ref === "string" ? corpo.ref : undefined, papel: typeof corpo.role === "string" ? corpo.role : undefined };
    } catch {
      return { presente: true, formato: "desconhecido" };
    }
  }
  return { presente: true, formato: "desconhecido" };
}

function explicarFalha(e: unknown): string {
  const err = e as { name?: string; message?: string; cause?: { code?: string; message?: string } };
  const codigo = err?.cause?.code ?? "";
  if (err?.name === "TimeoutError" || err?.name === "AbortError")
    return "o endereço não respondeu a tempo (o projeto do Supabase pode estar pausado)";
  if (codigo === "ENOTFOUND" || codigo === "EAI_AGAIN")
    return "esse endereço não existe — o projeto foi apagado ou o endereço foi copiado errado";
  if (codigo === "ECONNREFUSED" || codigo === "ECONNRESET") return "o servidor recusou a conexão";
  if (/CERT|SSL|TLS/i.test(codigo)) return "problema no certificado do endereço";
  return `falha de rede (${codigo || err?.cause?.message || err?.message || "desconhecida"})`;
}

async function testar(url: string, chave: string, caminho: string): Promise<{ ok: boolean; detalhe: string }> {
  try {
    const r = await fetch(url + caminho, {
      // Chaves novas (sb_publishable_/sb_secret_) vão só no apikey; as antigas
      // (JWT) também como Bearer — igual à biblioteca do Supabase.
      headers: /^sb_(publishable|secret)_/.test(chave)
        ? { apikey: chave }
        : { apikey: chave, Authorization: `Bearer ${chave}` },
      signal: AbortSignal.timeout(6000),
      cache: "no-store",
    });
    if (r.ok) return { ok: true, detalhe: "respondeu" };
    if (r.status === 401 || r.status === 403) {
      // "Invalid API key" = chave de outro projeto. Qualquer outro motivo
      // (ex.: sem permissão de ler direto) quer dizer que a chave é deste projeto.
      const corpo = await r.text().catch(() => "");
      if (/invalid api key|no api key|invalid jwt|jwt expired/i.test(corpo))
        return { ok: false, detalhe: "o endereço respondeu, mas recusou a chave (ela não é deste projeto)" };
      return { ok: true, detalhe: "chave aceita (sem acesso direto às tabelas, como deve ser)" };
    }
    if (r.status === 404) return { ok: true, detalhe: "respondeu" };
    if (r.status === 540 || r.status === 503) return { ok: false, detalhe: `o projeto do Supabase está pausado ou indisponível (código ${r.status})` };
    return { ok: false, detalhe: `o endereço respondeu com erro ${r.status}` };
  } catch (e) {
    return { ok: false, detalhe: explicarFalha(e) };
  }
}

export async function diagnosticarLigacao(): Promise<Ligacao> {
  const bruto = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
  const chavePublica = lerChave(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  const chaveServico = lerChave(process.env.SUPABASE_SERVICE_ROLE_KEY);
  const lig: Ligacao = { endereco: null, chavePublica, chaveServico, resumo: "" };

  if (!bruto.trim()) {
    lig.problemaEndereco = "a variável NEXT_PUBLIC_SUPABASE_URL está vazia";
  } else {
    if (bruto !== bruto.trim()) lig.problemaEndereco = "o endereço tem espaço ou quebra de linha no começo ou no fim";
    try {
      const u = new URL(bruto.trim());
      lig.endereco = `${u.protocol}//${u.host}`;
      if (u.protocol !== "https:") lig.problemaEndereco = "o endereço precisa começar com https://";
      else if (!/\.supabase\.(co|in)$/.test(u.host))
        lig.problemaEndereco = "não parece um endereço do Supabase (o certo termina em .supabase.co)";
      else if (u.pathname !== "/" && u.pathname !== "")
        lig.problemaEndereco = `o endereço tem um caminho a mais ("${u.pathname}"); use só https://xxxx.supabase.co`;
    } catch {
      lig.problemaEndereco = "o valor não é um endereço válido (copie a Project URL do Supabase)";
    }
  }

  const projetoDoEndereco = lig.endereco?.match(/^https:\/\/([a-z0-9]+)\.supabase\./)?.[1];
  for (const [nome, c] of [["pública (anon)", chavePublica], ["de serviço (service_role)", chaveServico]] as const) {
    if (c.projeto && projetoDoEndereco && c.projeto !== projetoDoEndereco && !lig.problemaEndereco)
      lig.problemaEndereco = `a chave ${nome} é do projeto "${c.projeto}", mas o endereço é do projeto "${projetoDoEndereco}"`;
  }
  if (chaveServico.papel && chaveServico.papel !== "service_role" && !lig.problemaEndereco)
    lig.problemaEndereco = "na SUPABASE_SERVICE_ROLE_KEY foi colada a chave pública (anon), não a service_role";
  const servicoBruta = (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim();
  if (servicoBruta.startsWith("sb_publishable_") && !lig.problemaEndereco)
    lig.problemaEndereco = "na SUPABASE_SERVICE_ROLE_KEY foi colada a Publishable key; ali vai a Secret key (sb_secret_...)";
  const publicaBruta = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
  if (publicaBruta.startsWith("sb_secret_") && !lig.problemaEndereco)
    lig.problemaEndereco = "na NEXT_PUBLIC_SUPABASE_ANON_KEY foi colada a Secret key — ela é secreta e não pode ir ali; use a Publishable key (sb_publishable_...) e troque a Secret no Supabase";

  if (lig.endereco) {
    if (chavePublica.presente)
      lig.testePublico = await testar(lig.endereco, (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim(), "/auth/v1/settings");
    if (chaveServico.presente)
      lig.testeServico = await testar(lig.endereco, (process.env.SUPABASE_SERVICE_ROLE_KEY ?? "").trim(), "/rest/v1/config_app?select=id&limit=1");
  }

  const falhou = [lig.testePublico, lig.testeServico].find((t) => t && !t.ok);
  lig.resumo = lig.problemaEndereco
    ? `Problema: ${lig.problemaEndereco}.`
    : !chaveServico.presente
      ? "Problema: falta a SUPABASE_SERVICE_ROLE_KEY na Vercel."
      : falhou
        ? `Problema: ${falhou.detalhe}.`
        : lig.testeServico?.ok
          ? "Ligação com o banco funcionando."
          : "Não deu para testar a ligação.";
  return lig;
}
