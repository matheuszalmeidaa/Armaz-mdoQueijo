"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useCart } from "@/lib/cart";
import { useConfig } from "@/lib/config-store";
import { ZONAS, acharBairro, bairrosDaZona } from "@/lib/regras";
import { cidadeDaZona, escolherTrecho, mascararCep, nomeBaseRua, soDigitosCep, zonaDaCidade, type EnderecoCep } from "@/lib/cep";
import { brl } from "@/lib/catalogo";
import { CheckoutStepper } from "@/components/CheckoutStepper";
import { ResumoPedidoMini } from "@/components/ResumoPedidoMini";
import {
  useEnderecos,
  salvarEndereco,
  removerEndereco,
  type EnderecoSalvo,
} from "@/lib/enderecos";
import {
  limparEndereco,
  mesmoEndereco,
  padronizarComplemento,
  padronizarLogradouro,
  padronizarNumero,
  padronizarReferencia,
} from "@/lib/padronizar";


export default function Endereco() {
  const router = useRouter();
  const { dados, setDados } = useCart();
  const [geoStatus, setGeoStatus] = useState<"" | "carregando" | "ok" | "erro">("");
  const [rua, setRua] = useState(dados.rua ?? "");
  const [numero, setNumero] = useState(dados.numero ?? "");
  const [complemento, setComplemento] = useState(dados.complemento ?? "");
  const [bairro, setBairro] = useState(dados.bairro ?? "");
  const [referencia, setReferencia] = useState(dados.referencia ?? "");
  // CEP: preenche rua, bairro e a região sozinho.
  const [cep, setCep] = useState(mascararCep(dados.cep ?? ""));
  const [cepStatus, setCepStatus] = useState<
    "" | "buscando" | "ok" | "geral" | "deduzido" | "fora" | "nao_encontrado" | "erro"
  >("");
  // CEP achado pela rua + número (pode ser refeito se a pessoa mudar o número).
  const cepDeduzido = useRef(false);
  // Bairro posto pelo sistema (pode ser trocado); falso quando a pessoa digitou.
  const bairroAuto = useRef(!dados.bairro);
  // A rua passa por mais de um bairro: a pessoa escolhe o seu.
  const [opcoesBairro, setOpcoesBairro] = useState<EnderecoCep[] | null>(null);
  // A pessoa escolheu a cidade à mão: a busca pela rua fica nela e não a troca.
  const cidadeManual = useRef(false);
  // Depois do CEP, pergunta uma vez se pode mandar a localização (só o mapa).
  const [perguntaLocal, setPerguntaLocal] = useState(false);
  const jaPerguntouLocal = useRef(false);
  const [cepAchado, setCepAchado] = useState<EnderecoCep | null>(null);
  const pedidoCep = useRef(0);
  // "Não sei meu CEP": busca pelo nome da rua em Itabuna e Ilhéus.
  const [buscaAberta, setBuscaAberta] = useState(false);
  const [buscaTermo, setBuscaTermo] = useState("");
  const [buscaLista, setBuscaLista] = useState<EnderecoCep[] | null>(null);
  const [buscaStatus, setBuscaStatus] = useState<"" | "buscando" | "erro">("");
  const [selId, setSelId] = useState<string | null>(null);
  // Com endereço salvo, ele já vem escolhido e o formulário fica recolhido: o
  // cliente só confirma. O formulário abre para um endereço novo ou para editar.
  const [formAberto, setFormAberto] = useState(false);
  const preEscolhido = useRef(false);
  // Cidade/região da entrega (define a taxa). Começa em Itabuna, onde fica a
  // loja; o CEP, a busca por rua ou a localização ajustam sozinhos.
  const [zonaId, setZonaId] = useState<string>(
    dados.zonaId ?? (ZONAS.find((z) => z.id === "itabuna") ?? ZONAS[0])?.id ?? ""
  );
  const cfg = useConfig();
  const enderecos = useEnderecos();

  // Entrega por bairro: bairros que o lojista cadastrou com taxa própria.
  const bairrosZona = bairrosDaZona(cfg.bairros, zonaId || undefined);
  const zonaAtual = ZONAS.find((z) => z.id === zonaId);
  const taxaRegiao = zonaAtual ? (zonaAtual.taxa ?? cfg.frete) : null;
  const bairroCadastrado = acharBairro(bairro, cfg.bairros, zonaId || undefined);
  const taxaAgora = bairroCadastrado ? bairroCadastrado.taxa : taxaRegiao;

  // O formulário aparece quando não há endereço salvo escolhido (ou ao editar).
  const mostrarForm = formAberto || selId === null || !enderecos.some((e) => e.id === selId);

  // Rua e bairro precisam ter letras de verdade (não só números ou pontuação).
  const letras = (t: string) => t.replace(/[^\p{L}]/gu, "").length;
  const valido =
    rua.trim().length > 2 &&
    letras(rua) >= 2 &&
    padronizarNumero(numero).length > 0 &&
    letras(bairro) >= 2 &&
    ZONAS.some((z) => z.id === zonaId);

  function focarNumero() {
    setTimeout(() => document.getElementById("end-numero")?.focus(), 50);
  }

  // Preenche com o que veio do CEP (ou da busca por rua) e escolhe a região.
  function aplicarCep(e: EnderecoCep) {
    // Outro endereço: número, complemento e referência do anterior não valem.
    if (!e.rua || nomeBaseRua(e.rua) !== nomeBaseRua(rua)) {
      setNumero("");
      setComplemento("");
      setReferencia("");
    }
    setCep(mascararCep(e.cep));
    setCepAchado(e);
    setSelId(null);
    setOpcoesBairro(null);
    cepDeduzido.current = false;
    cidadeManual.current = false; // o CEP manda na cidade
    const zona = zonaDaCidade(e.cidade, e.uf);
    if (!zona) {
      setCepStatus("fora");
      return;
    }
    if (ZONAS.some((z) => z.id === zona)) setZonaId(zona);
    if (e.bairro) {
      setBairro(e.bairro);
      bairroAuto.current = true;
    }
    if (e.rua) {
      setRua(e.rua);
      setCepStatus("ok");
      focarNumero();
    } else {
      setCepStatus("geral");
    }
    // Uma vez por compra: oferece mandar a localização junto (ajuda o entregador).
    if (!jaPerguntouLocal.current && !dados.geoLink && typeof navigator !== "undefined" && navigator.geolocation) {
      jaPerguntouLocal.current = true;
      setTimeout(() => setPerguntaLocal(true), 400);
    }
  }

  async function buscarCep(digitos: string) {
    const meu = ++pedidoCep.current;
    setCepStatus("buscando");
    setCepAchado(null);
    try {
      const r = await fetch(`/api/cep?cep=${digitos}`);
      const j = await r.json().catch(() => ({}));
      if (meu !== pedidoCep.current) return;
      if (j.ok && j.endereco) aplicarCep(j.endereco as EnderecoCep);
      else setCepStatus(j.motivo === "nao_encontrado" || j.motivo === "invalido" ? "nao_encontrado" : "erro");
    } catch {
      if (meu === pedidoCep.current) setCepStatus("erro");
    }
  }

  // Trecho achado pela rua + número: completa bairro e CEP sem mexer na rua.
  function aplicarTrecho(e: EnderecoCep) {
    const zona = zonaDaCidade(e.cidade, e.uf);
    if (!cidadeManual.current && zona && ZONAS.some((z) => z.id === zona)) setZonaId(zona);
    setCep(mascararCep(e.cep));
    setCepAchado(e);
    setCepStatus("deduzido");
    setOpcoesBairro(null);
    cepDeduzido.current = true;
    if (bairroAuto.current || !bairro.trim()) {
      setBairro(e.bairro);
      bairroAuto.current = true;
    }
  }

  // Rua + número sem CEP: procura o trecho certo (bairro e CEP) sozinho.
  useEffect(() => {
    if (selId) return;
    if (soDigitosCep(cep).length === 8 && !cepDeduzido.current) return;
    const n = parseInt(numero.replace(/\D/g, ""), 10);
    if (rua.trim().length < 4 || !Number.isFinite(n)) return;
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        const naCidade = cidadeManual.current
          ? `&cidade=${encodeURIComponent(cidadeDaZona(zonaId))}`
          : "";
        const r = await fetch(`/api/cep?rua=${encodeURIComponent(rua.trim())}${naCidade}`);
        const j = await r.json().catch(() => ({}));
        if (!vivo || !j.ok) return;
        const esc = escolherTrecho(j.lista as EnderecoCep[], rua, n, cidadeDaZona(zonaId));
        if (esc.tipo === "um") aplicarTrecho(esc.trecho);
        else if (esc.tipo === "varios" && (bairroAuto.current || !bairro.trim()))
          setOpcoesBairro(esc.opcoes);
      } catch {
        // sem busca: a pessoa preenche o bairro
      }
    }, 700);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
    // aplicarTrecho e bairro mudam a cada render; a busca só depende destes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rua, numero, cep, selId, zonaId]);

  function mudarCep(v: string) {
    cepDeduzido.current = false;
    setOpcoesBairro(null);
    const d = soDigitosCep(v);
    setCep(mascararCep(d));
    if (d.length === 8) buscarCep(d);
    else {
      pedidoCep.current++;
      setCepStatus("");
      setCepAchado(null);
    }
  }

  // Busca por rua com uma pausa curta enquanto a pessoa digita.
  useEffect(() => {
    const termo = buscaTermo.trim();
    if (!buscaAberta || termo.length < 3) return;
    let vivo = true;
    const t = setTimeout(async () => {
      setBuscaStatus("buscando");
      try {
        const r = await fetch(`/api/cep?rua=${encodeURIComponent(termo)}`);
        const j = await r.json().catch(() => ({}));
        if (!vivo) return;
        if (j.ok) {
          setBuscaLista(j.lista as EnderecoCep[]);
          setBuscaStatus("");
        } else setBuscaStatus("erro");
      } catch {
        if (vivo) setBuscaStatus("erro");
      }
    }, 450);
    return () => {
      vivo = false;
      clearTimeout(t);
    };
  }, [buscaTermo, buscaAberta]);

  function escolher(e: EnderecoSalvo) {
    setFormAberto(false);
    setSelId(e.id);
    setCep(mascararCep(e.cep ?? ""));
    setCepStatus("");
    setCepAchado(null);
    setOpcoesBairro(null);
    cepDeduzido.current = false;
    bairroAuto.current = false;
    setRua(e.rua);
    setNumero(e.numero);
    setComplemento(e.complemento ?? "");
    setBairro(e.bairro);
    setReferencia(e.referencia ?? "");
    if (e.zonaId && ZONAS.some((z) => z.id === e.zonaId)) setZonaId(e.zonaId);
    if (e.geoLink) setDados({ geoLink: e.geoLink });
  }
  // Ao abrir a tela: o endereço do último pedido (o que já está nos campos) ou,
  // sem ele, o mais recente dos salvos, já vem selecionado.
  useEffect(() => {
    if (preEscolhido.current || enderecos.length === 0) return;
    const t = setTimeout(() => {
      if (preEscolhido.current) return;
      preEscolhido.current = true;
      const nosCampos = { rua, numero, complemento, bairro, cep: soDigitosCep(cep) };
      escolher(enderecos.find((e) => rua.trim() && mesmoEndereco(e, nosCampos)) ?? enderecos[0]);
    }, 0);
    return () => clearTimeout(t);
    // só na chegada da lista de endereços salvos
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enderecos]);

  function novoEndereco() {
    setFormAberto(true);
    setSelId(null);
    setRua("");
    setNumero("");
    setComplemento("");
    setBairro("");
    setReferencia("");
    setCep("");
    setCepStatus("");
    setCepAchado(null);
    setOpcoesBairro(null);
    cepDeduzido.current = false;
    bairroAuto.current = true;
  }

  // preencher: com o endereço vindo do CEP, a localização só anexa o mapa e
  // não mexe em rua, bairro, número nem complemento.
  function usarLocalizacao(preencher = !cepAchado) {
    setPerguntaLocal(false);
    if (!navigator.geolocation) {
      setGeoStatus("erro");
      return;
    }
    setGeoStatus("carregando");
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude, longitude } = pos.coords;
        setDados({
          geoLink: `https://www.google.com/maps?q=${latitude},${longitude}`,
        });
        if (!preencher) {
          setGeoStatus("ok");
          return;
        }
        // Converte as coordenadas em endereço (rua/bairro) e preenche os campos,
        // deixando a pessoa revisar. O número continua manual (obrigatório).
        try {
          const res = await fetch(
            `https://nominatim.openstreetmap.org/reverse?format=json&addressdetails=1&accept-language=pt-BR&lat=${latitude}&lon=${longitude}`
          );
          const data = await res.json();
          const a = data?.address ?? {};
          const ruaGeo =
            a.road || a.pedestrian || a.footway || a.residential || a.path || "";
          const bairroGeo =
            a.suburb ||
            a.neighbourhood ||
            a.city_district ||
            a.quarter ||
            a.village ||
            a.town ||
            "";
          if (ruaGeo) setRua(ruaGeo);
          if (bairroGeo) {
            setBairro(bairroGeo);
            bairroAuto.current = true;
          }
          const zonaGeo = zonaDaCidade(
            a.city || a.town || a.municipality || "",
            /bahia/i.test(a.state ?? "") ? "BA" : ""
          );
          if (zonaGeo && ZONAS.some((z) => z.id === zonaGeo)) setZonaId(zonaGeo);
        } catch {
          // Sem internet/serviço: mantém só o link do mapa; a pessoa digita.
        }
        setGeoStatus("ok");
      },
      () => setGeoStatus("erro"),
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  function confirmar() {
    if (!valido) return;
    // Tudo sai padronizado: "Rua das Flores", "123A", "Apto 2", "Centro".
    const e = {
      rua: padronizarLogradouro(rua),
      numero: padronizarNumero(numero),
      complemento: padronizarComplemento(complemento),
      bairro: padronizarLogradouro(bairro),
      referencia: padronizarReferencia(referencia),
    };
    const enderecoStr =
      `${e.rua}, ${e.numero}` +
      (e.complemento ? ` — ${e.complemento}` : "") +
      ` — ${e.bairro}` +
      (e.referencia ? ` (ref: ${e.referencia})` : "");
    setDados({
      ...e,
      cep: soDigitosCep(cep).length === 8 ? soDigitosCep(cep) : undefined,
      endereco: enderecoStr,
      zonaId,
    });
    // Guarda/atualiza no catálogo de endereços deste aparelho (o mesmo endereço
    // escrito de outro jeito atualiza o que já existe, não cria outro).
    salvarEndereco({
      rua: e.rua,
      numero: e.numero,
      complemento: e.complemento || undefined,
      bairro: e.bairro,
      referencia: e.referencia || undefined,
      cep: soDigitosCep(cep).length === 8 ? soDigitosCep(cep) : undefined,
      geoLink: dados.geoLink,
      zonaId,
    });
    router.push("/checkout/revisao");
  }

  return (
    <main className="mx-auto min-h-full max-w-[28rem] pb-36">
      <header className="sticky top-0 z-50 flex items-center gap-md border-b border-outline-variant/30 bg-surface/90 px-md py-sm backdrop-blur-md">
        <Link
          href="/checkout/identificacao"
          className="flex h-9 w-9 items-center justify-center rounded-full text-primary active:scale-95"
        >
          <span className="material-symbols-outlined">arrow_back</span>
        </Link>
        <span className="font-headline-md text-headline-md text-primary">
          Adicione seu endereço
        </span>
      </header>

      <CheckoutStepper atual="endereco" modo="entrega" />

      <ResumoPedidoMini />

      <div className="px-md pt-sm">
        {/* Minhas informações (mascaradas) */}
        <h2 className="font-headline-md text-headline-md text-on-surface">
          Minhas informações
        </h2>
        <div className="mt-sm rounded-xl bg-surface-container-lowest p-md shadow-[0_2px_8px_rgba(0,0,0,0.06)]">
          <div className="flex items-start justify-between">
            <div className="flex flex-col gap-md">
              <InfoLinha icone="person" rotulo="Nome" valor={dados.nome ?? "—"} />
              <InfoLinha
                icone="call"
                rotulo="Telefone"
                valor={dados.telefone ?? "—"}
              />
            </div>
            <Link
              href="/checkout/identificacao"
              className="flex items-center gap-1 text-label-md text-tertiary"
            >
              <span className="material-symbols-outlined text-[18px]">edit</span>
              Mudar
            </Link>
          </div>
        </div>

        {/* Endereço de entrega */}
        <h2 className="mt-lg font-headline-md text-headline-md text-on-surface">
          Endereço de entrega
        </h2>

        {/* Endereços salvos — escolher um já cadastrado */}
        {enderecos.length > 0 && (
          <div className="mt-sm space-y-sm">
            <p className="text-label-sm text-on-surface-variant">
              Seus endereços
            </p>
            {enderecos.map((e) => {
              const ativo = selId === e.id;
              return (
                <div
                  key={e.id}
                  data-endereco-salvo={ativo ? "escolhido" : ""}
                  className={`flex items-start gap-sm rounded-xl border px-md py-3 transition-colors ${
                    ativo
                      ? "border-primary bg-primary-container/5"
                      : "border-outline-variant bg-surface-container-lowest"
                  }`}
                >
                  <button
                    onClick={() => escolher(e)}
                    className="flex min-w-0 flex-grow items-start gap-sm text-left"
                  >
                    <span
                      className={`mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 ${
                        ativo ? "border-primary" : "border-outline-variant"
                      }`}
                    >
                      {ativo && (
                        <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                      )}
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-label-md text-on-surface">
                        {e.rua}, {e.numero}
                        {e.complemento ? ` — ${e.complemento}` : ""}
                      </span>
                      <span className="block truncate text-caption text-on-surface-variant">
                        {e.bairro}
                        {e.referencia ? ` · ${e.referencia}` : ""}
                      </span>
                    </span>
                  </button>
                  {ativo && !formAberto && (
                    <button
                      onClick={() => setFormAberto(true)}
                      data-editar-endereco
                      className="flex-shrink-0 text-secondary active:scale-90"
                      aria-label="Editar este endereço"
                    >
                      <span className="material-symbols-outlined text-[20px]">edit</span>
                    </button>
                  )}
                  <button
                    onClick={() => {
                      removerEndereco(e.id);
                      if (selId === e.id) novoEndereco();
                    }}
                    className="flex-shrink-0 text-danger-red active:scale-90"
                    aria-label="Remover endereço"
                  >
                    <span className="material-symbols-outlined text-[20px]">
                      delete
                    </span>
                  </button>
                </div>
              );
            })}
            <button
              onClick={novoEndereco}
              className="flex items-center gap-1 text-label-md text-secondary"
            >
              <span className="material-symbols-outlined text-[18px]">
                add_location_alt
              </span>
              Usar um novo endereço
            </button>
            {/* Endereço salvo escolhido: o aviso da região fica à vista (a taxa
                está junto do botão, embaixo). */}
            {!mostrarForm && zonaAtual?.aviso && (
              <p className="flex items-start gap-1 rounded-lg bg-secondary-container/40 px-sm py-1.5 text-label-sm text-on-surface">
                <span className="material-symbols-outlined text-[16px]">event</span>
                {zonaAtual.aviso}
              </p>
            )}
          </div>
        )}

        {mostrarForm && (
          <div data-form-endereco>
        {/* CEP: o jeito mais rápido e certo de achar rua e bairro */}
        <div className="mt-sm rounded-xl border border-outline-variant bg-surface-container-lowest p-md">
          <label htmlFor="end-cep" className="block text-label-sm text-on-surface-variant">
            CEP
          </label>
          <div className="mt-1 flex items-center gap-sm">
            <input
              id="end-cep"
              value={cep}
              onChange={(e) => mudarCep(e.target.value)}
              inputMode="numeric"
              autoComplete="postal-code"
              placeholder="00000-000"
              maxLength={9}
              className="w-40 rounded-lg border border-outline bg-surface-container-lowest px-md py-2.5 text-body-lg outline-none placeholder:text-on-surface-variant/50 focus:border-primary"
            />
            {cepStatus === "buscando" && (
              <span className="flex items-center gap-1 text-label-sm text-on-surface-variant">
                <span className="material-symbols-outlined animate-spin text-[18px]">progress_activity</span>
                Buscando…
              </span>
            )}
            {(cepStatus === "ok" || cepStatus === "geral") && cepAchado && (
              <span className="flex min-w-0 items-center gap-1 text-label-sm text-tertiary">
                <span className="material-symbols-outlined text-[18px]">check_circle</span>
                <span className="truncate">
                  {cepAchado.cidade}/{cepAchado.uf}
                </span>
              </span>
            )}
          </div>
          {cepStatus === "ok" && cepAchado && (
            <p role="status" className="mt-sm text-label-sm text-on-surface">
              <strong>{cepAchado.rua}</strong>
              {cepAchado.bairro ? ` — ${cepAchado.bairro}` : ""}
              {cepAchado.faixa ? ` (${cepAchado.faixa})` : ""}. Confira abaixo e informe o{" "}
              <strong>número</strong>.
            </p>
          )}
          {cepStatus === "geral" && (
            <p role="status" className="mt-sm text-label-sm text-on-surface-variant">
              Esse é o CEP geral de {cepAchado?.cidade}: preencha a rua e o bairro abaixo.
            </p>
          )}
          {cepStatus === "deduzido" && cepAchado && (
            <p role="status" className="mt-sm text-label-sm text-on-surface">
              Achamos pelo número: bairro <strong>{cepAchado.bairro}</strong>, {cepAchado.cidade}
              {cepAchado.faixa ? ` (${cepAchado.faixa})` : ""}. Não é? Corrija o bairro abaixo.
            </p>
          )}
          {cepStatus === "fora" && cepAchado && (
            <p role="alert" className="mt-sm text-label-sm text-danger-red">
              Esse CEP é de {cepAchado.cidade}/{cepAchado.uf}. Entregamos em Itabuna e em Ilhéus
              e região.{" "}
              {cfg.retiradaAtiva
                ? "Você pode retirar na loja ou falar com a gente no WhatsApp."
                : "Para outra cidade, fale com a gente no WhatsApp."}
            </p>
          )}
          {cepStatus === "nao_encontrado" && (
            <p role="alert" className="mt-sm text-label-sm text-danger-red">
              Não achamos esse CEP. Confira os números ou preencha o endereço abaixo.
            </p>
          )}
          {cepStatus === "erro" && (
            <p role="alert" className="mt-sm text-label-sm text-on-surface-variant">
              Não deu para buscar o CEP agora. Preencha o endereço abaixo.
            </p>
          )}

          <button
            type="button"
            onClick={() => setBuscaAberta((v) => !v)}
            className="mt-sm text-label-md text-secondary underline underline-offset-2"
          >
            {buscaAberta ? "Fechar busca" : "Não sei meu CEP"}
          </button>
          {buscaAberta && (
            <div className="mt-sm space-y-sm">
              <input
                value={buscaTermo}
                onChange={(e) => setBuscaTermo(e.target.value)}
                placeholder="Digite o nome da sua rua"
                aria-label="Nome da rua para buscar o CEP"
                className="w-full rounded-lg border border-outline bg-surface-container-lowest px-md py-2.5 text-body-md outline-none focus:border-primary"
              />
              {buscaStatus === "buscando" && (
                <p className="text-label-sm text-on-surface-variant">Buscando…</p>
              )}
              {buscaStatus === "erro" && (
                <p className="text-label-sm text-on-surface-variant">
                  Não deu para buscar agora. Preencha o endereço abaixo.
                </p>
              )}
              {buscaLista && buscaTermo.trim().length >= 3 && buscaStatus === "" && (
                buscaLista.length === 0 ? (
                  <p className="text-label-sm text-on-surface-variant">
                    Nenhuma rua com esse nome em Itabuna ou Ilhéus. Tente só uma parte do nome.
                  </p>
                ) : (
                  <ul className="max-h-64 divide-y divide-outline-variant/30 overflow-y-auto rounded-lg border border-outline-variant/40">
                    {buscaLista.map((r) => (
                      <li key={r.cep + (r.faixa ?? "")}>
                        <button
                          type="button"
                          onClick={() => {
                            aplicarCep(r);
                            setBuscaAberta(false);
                          }}
                          className="w-full px-md py-2.5 text-left hover:bg-surface-container-low"
                        >
                          <span className="block text-label-md text-on-surface">{r.rua}</span>
                          <span className="block text-caption text-on-surface-variant">
                            {r.bairro} · {r.cidade}
                            {r.faixa ? ` · ${r.faixa}` : ""} · CEP {mascararCep(r.cep)}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )
              )}
            </div>
          )}
        </div>

        <button
          onClick={() => usarLocalizacao()}
          className="mt-sm flex w-full items-center justify-center gap-sm rounded-lg border border-primary/40 bg-primary-container/5 py-3 text-label-md font-medium text-primary active:scale-[0.99]"
        >
          <span className="material-symbols-outlined text-[20px]">
            {geoStatus === "ok" ? "check_circle" : "my_location"}
          </span>
          {geoStatus === "carregando"
            ? "Obtendo localização..."
            : geoStatus === "ok"
              ? "Localização anexada ✓"
              : "Usar minha localização"}
        </button>
        {geoStatus === "erro" && (
          <p className="mt-1 text-label-sm text-danger-red">
            Não foi possível obter a localização. Preencha o endereço abaixo.
          </p>
        )}
        {geoStatus === "ok" && cepAchado && (
          <p className="mt-1 text-label-sm text-on-surface-variant">
            Localização anexada para o entregador. O endereço continua o que você digitou.
          </p>
        )}
        {geoStatus === "ok" && !cepAchado && (
          <p className="mt-1 text-label-sm text-on-surface-variant">
            Preenchemos a rua e o bairro pela sua localização — confira e
            complete o <strong>número</strong> (obrigatório).
          </p>
        )}

        <div className="mt-sm space-y-sm">
          <div className="grid grid-cols-3 gap-sm">
            <CampoEnd
              className="col-span-2"
              rotulo="Rua"
              valor={rua}
              onChange={(v) => {
                setRua(limparEndereco(v, 100));
                setSelId(null);
                setOpcoesBairro(null);
              }}
              onBlur={() => setRua((r) => padronizarLogradouro(r))}
              autoComplete="address-line1"
              autoCapitalize="words"
              placeholder="Nome da rua"
            />
            <CampoEnd
              id="end-numero"
              inputMode="numeric"
              rotulo="Número"
              valor={numero}
              onChange={(v) => {
                setNumero(v.replace(/[^\p{L}\p{N}\s/-]/gu, "").slice(0, 10));
                setSelId(null);
                setOpcoesBairro(null);
              }}
              onBlur={() => setNumero((n) => padronizarNumero(n))}
              placeholder="123"
            />
          </div>
          <button
            type="button"
            data-sem-numero
            aria-pressed={padronizarNumero(numero) === "S/N"}
            onClick={() => {
              setNumero(padronizarNumero(numero) === "S/N" ? "" : "S/N");
              setSelId(null);
            }}
            className="-mt-1 w-fit text-label-sm text-primary underline underline-offset-2"
          >
            {padronizarNumero(numero) === "S/N" ? "Informar o número" : "Minha casa não tem número"}
          </button>
          {opcoesBairro && opcoesBairro.length > 1 && (
            <div role="group" aria-label="Escolha o bairro" className="rounded-lg bg-surface-container-low p-sm">
              <p className="text-label-sm text-on-surface">
                Essa rua passa por mais de um bairro. Qual é o seu?
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {opcoesBairro.map((o) => (
                  <button
                    key={o.cep + o.bairro}
                    type="button"
                    onClick={() => {
                      // Escolha da pessoa: vale o bairro dela e não perguntamos de novo.
                      aplicarTrecho(o);
                      setBairro(o.bairro);
                      bairroAuto.current = false;
                    }}
                    className="rounded-full border border-outline-variant bg-surface-container-lowest px-3 py-1 text-label-md text-on-surface active:scale-95"
                  >
                    {o.bairro}
                  </button>
                ))}
              </div>
            </div>
          )}
          <CampoEnd
            rotulo="Complemento (opcional)"
            valor={complemento}
            onChange={(v) => {
              setComplemento(limparEndereco(v, 80));
              setSelId(null);
            }}
            onBlur={() => setComplemento((c) => padronizarComplemento(c))}
            autoCapitalize="words"
            placeholder="Apto, bloco, casa..."
          />
          <CampoEnd
            rotulo="Bairro"
            lista="bairros-entrega"
            valor={bairro}
            onChange={(v) => {
              setBairro(limparEndereco(v, 60));
              setSelId(null);
              setOpcoesBairro(null);
              bairroAuto.current = false;
            }}
            onBlur={() => setBairro((b) => padronizarLogradouro(b))}
            autoCapitalize="words"
            placeholder="Seu bairro"
          />
          <datalist id="bairros-entrega">
            {bairrosZona.map((b) => (
              <option key={b.nome} value={b.nome} />
            ))}
          </datalist>
          {taxaRegiao !== null && bairro.trim().length > 1 && (
            <p
              className={`-mt-1 flex items-start gap-1 text-label-sm ${
                bairroCadastrado || bairrosZona.length === 0
                  ? "text-tertiary"
                  : "text-on-surface-variant"
              }`}
            >
              <span className="material-symbols-outlined text-[16px]">
                {bairroCadastrado || bairrosZona.length === 0 ? "local_shipping" : "info"}
              </span>
              {bairroCadastrado
                ? `Entrega em ${bairroCadastrado.nome} (${zonaAtual?.nome}): ${brl(bairroCadastrado.taxa)}`
                : bairrosZona.length === 0
                  ? `Entrega em ${zonaAtual?.nome}: ${brl(taxaRegiao)}`
                  : `Este bairro não está na nossa lista. Vale a taxa de ${zonaAtual?.nome}: ${brl(taxaRegiao)} — se for diferente, avisamos pelo WhatsApp antes de enviar.`}
            </p>
          )}
          {zonaAtual?.aviso && (
            <p className="-mt-1 flex items-start gap-1 rounded-lg bg-secondary-container/40 px-sm py-1.5 text-label-sm text-on-surface">
              <span className="material-symbols-outlined text-[16px]">event</span>
              {zonaAtual.aviso}
            </p>
          )}
          {!cepAchado && ZONAS.length > 1 && (
            <p className="-mt-1 text-label-sm text-on-surface-variant">
              {ZONAS.filter((z) => z.id !== zonaId).map((z) => (
                <button
                  key={z.id}
                  type="button"
                  onClick={() => {
                    setZonaId(z.id);
                    cidadeManual.current = true;
                  }}
                  className="underline underline-offset-2"
                >
                  Não é em {zonaAtual?.nome}? Entregar em {z.nome}
                </button>
              ))}
            </p>
          )}
          <CampoEnd
            rotulo="Ponto de referência (opcional)"
            valor={referencia}
            onChange={(v) => {
              setReferencia(limparEndereco(v, 140));
              setSelId(null);
            }}
            onBlur={() => setReferencia((r) => padronizarReferencia(r))}
            autoCapitalize="sentences"
            placeholder="Perto de..., portão azul..."
          />
        </div>
          </div>
        )}
      </div>

      {/* Botão */}
      <div className="glass-nav fixed bottom-0 left-1/2 z-50 w-full max-w-[28rem] -translate-x-1/2 border-t border-outline-variant/20 bg-surface/95 px-md py-sm backdrop-blur-md">
        {valido && taxaAgora !== null && (
          <p data-taxa-endereco className="mb-sm flex items-center justify-between gap-sm text-body-md text-on-surface-variant">
            <span className="flex min-w-0 items-center gap-1">
              <span className="material-symbols-outlined text-[18px] text-tertiary">local_shipping</span>
              <span className="truncate">
                Entrega em {bairroCadastrado ? `${bairroCadastrado.nome} (${zonaAtual?.nome})` : zonaAtual?.nome}
              </span>
            </span>
            <span className="num font-semibold text-on-surface">{brl(taxaAgora)}</span>
          </p>
        )}
        <button
          onClick={confirmar}
          disabled={!valido}
          className="w-full rounded-lg bg-primary px-lg py-4 text-body-lg font-semibold text-on-primary shadow-lg transition-transform active:scale-[0.98] disabled:opacity-40"
        >
          Confirmar o endereço
        </button>
      </div>
      {perguntaLocal && (
        <PerguntaLocalizacao
          aoUsar={() => usarLocalizacao(false)}
          aoRecusar={() => setPerguntaLocal(false)}
        />
      )}
    </main>
  );
}

function PerguntaLocalizacao({
  aoUsar,
  aoRecusar,
}: {
  aoUsar: () => void;
  aoRecusar: () => void;
}) {
  return (
    <div className="fixed inset-0 z-[70] flex items-end justify-center bg-black/40 p-md sm:items-center" onClick={aoRecusar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Usar sua localização"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[26rem] rounded-2xl bg-surface-container-lowest p-md shadow-2xl"
      >
        <div className="flex items-center gap-sm">
          <span className="material-symbols-outlined text-[28px] text-primary">my_location</span>
          <h2 className="font-headline-md text-headline-md text-on-surface">Mandar sua localização?</h2>
        </div>
        <p className="mt-sm text-body-md text-on-surface-variant">
          Ajuda o entregador a achar sua casa. Vai só o ponto no mapa: o endereço, o número e o
          complemento continuam os que você digitar.
        </p>
        <div className="mt-md flex gap-sm">
          <button
            type="button"
            onClick={aoUsar}
            className="flex-1 rounded-lg bg-primary py-2.5 text-label-md text-on-primary active:scale-[0.98]"
          >
            Usar minha localização
          </button>
          <button
            type="button"
            onClick={aoRecusar}
            className="flex-1 rounded-lg border border-outline-variant py-2.5 text-label-md text-on-surface active:scale-[0.98]"
          >
            Agora não
          </button>
        </div>
      </div>
    </div>
  );
}

function CampoEnd({
  rotulo,
  valor,
  onChange,
  placeholder,
  className,
  lista,
  id,
  inputMode,
  onBlur,
  autoComplete,
  autoCapitalize,
}: {
  id?: string;
  inputMode?: "numeric" | "text";
  onBlur?: () => void; // ao sair do campo: deixa o texto no padrão
  autoComplete?: string;
  autoCapitalize?: "words" | "sentences";
  rotulo: string;
  valor: string;
  onChange: (v: string) => void;
  placeholder?: string;
  className?: string;
  lista?: string; // id de um <datalist> com sugestões
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="block text-label-sm text-on-surface-variant">{rotulo}</label>
      <input
        id={id}
        inputMode={inputMode}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        onBlur={onBlur}
        placeholder={placeholder}
        list={lista}
        autoComplete={lista ? "off" : autoComplete}
        autoCapitalize={autoCapitalize}
        autoCorrect="off"
        spellCheck={false}
        className="mt-1 w-full rounded-lg border border-outline-variant bg-surface-container-lowest px-md py-2.5 text-body-lg outline-none placeholder:text-on-surface-variant/50 focus:border-primary"
      />
    </div>
  );
}

function InfoLinha({
  icone,
  rotulo,
  valor,
}: {
  icone: string;
  rotulo: string;
  valor: string;
}) {
  return (
    <div className="flex items-center gap-sm">
      <span className="material-symbols-outlined text-primary">{icone}</span>
      <div className="leading-tight">
        <span className="block text-label-sm text-on-surface-variant">
          {rotulo}
        </span>
        <span className="block text-body-lg text-on-surface">
          {valor || "—"}
        </span>
      </div>
    </div>
  );
}
