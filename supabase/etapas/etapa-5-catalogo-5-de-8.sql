-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 5 de 8
--
-- Carrega os produtos 117 a 145 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 145 (rodando as partes na ordem).
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- Precisa da etapa 2 (a coluna app_id tem de existir).
do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

-- Catálogo antigo (fotos puxadas do ola.click): guarda uma cópia...
insert into config_app (id, dados)
select 'catalogo-anterior',
       jsonb_build_object('guardadoEm', now(), 'produtos',
         jsonb_agg(jsonb_build_object('app_id', app_id, 'dados', dados, 'cfg', cfg) order by ordem))
  from produtos
 where app_id is not null
having count(*) filter (where dados->>'img' like '%olaclick%') > 0
on conflict (id) do nothing;

-- ...e tira esses produtos da loja, sem apagar.
update produtos
   set app_id = null, ativo = false, arquivado_em = coalesce(arquivado_em, now())
 where app_id is not null and dados->>'img' like '%olaclick%';

-- Produtos 117 a 145: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-potinho-prox-450g', 'Minas Frescal potinho prox 450g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-potinho-prox-450g.webp',
       '{"id":"minas-frescal-potinho-prox-450g","nome":"Minas Frescal potinho prox 450g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-potinho-prox-450g.webp","tipo":"unidade","preco":25,"descricao":"Queijo fresco de leite de soro\nQueijo com baixas calorias, sal e muito sabor. Perfeito para dietas, o Minas Frescal Light é indicado para seu café da manhã. Peso aproximado da peça:"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-potinho-prox-450g.webp"},{"url":"/produtos/ola/minas-frescal-potinho-prox-450g-2.webp"}]}'::jsonb,
       116, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-puropeso-aprox500g', 'Minas Frescal Puro/Peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-puropeso-aprox500g.webp',
       '{"id":"minas-frescal-puropeso-aprox500g","nome":"Minas Frescal Puro/Peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-puropeso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"O minas frescal é indicado para quem procura um queijo com menos gordura e com quantidade de sal pequena porem com sal pra dar um sabor a mais\nmuito indicado para quem esta fazendo dieta e restrição de gordura\nConhecido tambem pela sobremesa \"Romeu e Julieta\"\ncomposto por Queijo e Goiabada","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-puropeso-aprox500g.webp"},{"url":"/produtos/ola/minas-frescal-puropeso-aprox500g-2.webp"}]}'::jsonb,
       117, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-frescal-temppeso-aprox500g', 'Minas Frescal Temp/Peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/minas-frescal-temppeso-aprox500g.webp',
       '{"id":"minas-frescal-temppeso-aprox500g","nome":"Minas Frescal Temp/Peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-frescal-temppeso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"tempero somente por fora sendo eles Chimichurri, Orégano e Pimenta Calabresa\nO minas frescal é indicado para quem procura um queijo com menos gordura e com quantidade de sal pequena porem com sal pra dar um sabor a mais\nmuito indicado para quem esta fazendo dieta e restrição"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-frescal-temppeso-aprox500g.webp"},{"url":"/produtos/ola/minas-frescal-temppeso-aprox500g-2.webp"}]}'::jsonb,
       118, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-barra-puro-leite', 'Requeijão Barra Puro Leite', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/requeijao-barra-puro-leite.webp',
       '{"id":"requeijao-barra-puro-leite","nome":"Requeijão Barra Puro Leite","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-barra-puro-leite.webp","tipo":"unidade","preco":40,"descricao":"Requeijão em barra muito saboroso e textura macia ao paladar\npode ser acompanhado com uma goiabada ou ele sozinho\n\nPeso em torno de 400 a 450 gramas"}'::jsonb,
       '{}'::jsonb,
       119, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-barra-c-raspa-do-tacho', 'Requeijão Barra c/ Raspa do Tacho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/requeijao-barra-c-raspa-do-tacho.webp',
       '{"id":"requeijao-barra-c-raspa-do-tacho","nome":"Requeijão Barra c/ Raspa do Tacho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-barra-c-raspa-do-tacho.webp","tipo":"unidade","preco":42,"descricao":"Requeijão em barra muito saboroso e textura macia ao paladar\nem sua massa contendo a raspa do tacho\ntrazendo um saborzinho a mais e a lembrança da fazenda\n\nPeso em torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       120, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-ricota-bom-da-fazenda', 'Creme de Ricota Bom da Fazenda', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 10::numeric, '/produtos/ola/creme-de-ricota-bom-da-fazenda.webp',
       '{"id":"creme-de-ricota-bom-da-fazenda","nome":"Creme de Ricota Bom da Fazenda","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/creme-de-ricota-bom-da-fazenda.webp","tipo":"unidade","preco":10,"descricao":"O Creme de Ricota Bom da Fazenda é uma ótima opção para quem gosta de acrescentar cremosidade ao seu lanche de forma mais saudável.\nCom o sabor suave, cremoso e saboroso, o creme de ricota é ideal para passar em pães, bolachas e torradas, no café da manhã ou em lanches"}'::jsonb,
       '{}'::jsonb,
       121, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-cremoso-400g', 'Requeijão Cremoso 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/requeijao-cremoso-400g.webp',
       '{"id":"requeijao-cremoso-400g","nome":"Requeijão Cremoso 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-cremoso-400g.webp","tipo":"unidade","preco":30,"descricao":"Requeijao muito gostoso sendo assim sem amido nenhum em sua composição\ncom uma cremosidade absurdamente\nnao tem coisa mió\nacompanhado de uma torradinha ainda e um cafezin"}'::jsonb,
       '{}'::jsonb,
       122, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-ricota-sabor-peito-de-peru', 'Creme de Ricota sabor Peito de Peru', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 10::numeric, '/produtos/ola/creme-de-ricota-sabor-peito-de-peru.webp',
       '{"id":"creme-de-ricota-sabor-peito-de-peru","nome":"Creme de Ricota sabor Peito de Peru","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/creme-de-ricota-sabor-peito-de-peru.webp","tipo":"unidade","preco":10,"descricao":"200 gramas\n\nO Creme de Ricota sabor peito de peru Bom da Fazenda é uma ótima opção para quem gosta de acrescentar cremosidade ao seu lanche de forma mais saudável.\nCom o sabor suave de peito de peru cremoso e saboroso, o creme de ricota é ideal para passar em pães, bolachas e torradas, no café da manhã ou em lanches","esgotado":true}'::jsonb,
       '{}'::jsonb,
       123, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-fresco-do-serro', 'Queijo minas fresco do Serro', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/queijo-minas-fresco-do-serro.webp',
       '{"id":"queijo-minas-fresco-do-serro","nome":"Queijo minas fresco do Serro","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-fresco-do-serro.webp","tipo":"unidade","preco":40,"descricao":"Queijo minas fresco Quilombo, o tradicional queijinho mineiro branquinho e fresquinho. Queijo frescal de Minas Gerais. Queijo Minas artesanal produzido na região do Serro-MG. Também conhecido como Queijo Quilombo do Ivacy. Dentre as várias premiações do laticínio Quilombo, as que mais se destacam são as duas Medalhas de Ouro recebidas por dois anos consecutivos (2018 e 2019) no Concurso Queijo do Serro e a Medalha de Bronze no Mondial du Fromage de 2019, realizado na França.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-fresco-do-serro.webp"},{"url":"/produtos/ola/queijo-minas-fresco-do-serro-2.webp"}]}'::jsonb,
       124, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cream-cheese-200g', 'Cream Cheese 200g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 18::numeric, '/produtos/ola/cream-cheese-200g.webp',
       '{"id":"cream-cheese-200g","nome":"Cream Cheese 200g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cream-cheese-200g.webp","tipo":"unidade","preco":18,"descricao":"textura macia e cremosa , sabor delicado com notas lácteas."}'::jsonb,
       '{}'::jsonb,
       125, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-peso-980g', 'Canastra Capão Grande peso 980g', 'Queijo Canastra', 'unidade'::tipo_preco, 138::numeric, '/produtos/ola/canastra-capao-grande-peso-980g.webp',
       '{"id":"canastra-capao-grande-peso-980g","nome":"Canastra Capão Grande peso 980g","categoria":"Queijo Canastra","icone":"nutrition","img":"/produtos/ola/canastra-capao-grande-peso-980g.webp","tipo":"unidade","preco":138,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-peso-980g.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-980g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-980g-3.webp"}]}'::jsonb,
       126, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lqueijo-feta-130g', 'lQueijo feta. 130g', 'Queijo de cabra', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/lqueijo-feta-130g.webp',
       '{"id":"lqueijo-feta-130g","nome":"lQueijo feta. 130g","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/lqueijo-feta-130g.webp","tipo":"unidade","preco":30,"descricao":"O queijo feta Minas Cabra é uma releitura artesanal de um dos queijos mais tradicionais da Grécia, elaborado com leite de cabra selecionado e produzido em Minas Gerais, na cidade de São Gotardo. Reconhecido por sua coloração branca, textura macia e levemente quebradiça, este queijo oferece um sabor marcante, equilibrando notas salgadas, ácidas e delicadamente picantes. Medalha de Ouro no Prêmio Queijo Brasil 2024.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       127, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-carota-190g', 'Queijo Carota 190g', 'Queijo de cabra', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-carota-190g.webp',
       '{"id":"queijo-carota-190g","nome":"Queijo Carota 190g","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/queijo-carota-190g.webp","tipo":"unidade","preco":44,"descricao":"O Queijo Carota é um queijo de cabra artesanal inspirado no estilo Gouda, mas com identidade totalmente brasileira. Produzido em Minas Gerais, ele traduz bem aquilo que a Sassá acredita: tradição reinterpretada com personalidade.\n\nSua massa firme e levemente quebradiça revela uma textura granulada, macia e amanteigada ao paladar. A coloração naturalmente alaranjada vem do urucum, um ingrediente que faz referência direta a São Gotardo (MG) — conhecida nacionalmente como a capital da cenoura."}'::jsonb,
       '{}'::jsonb,
       128, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-tradicional', 'Boursin Cabra tradicional', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-tradicional.webp',
       '{"id":"boursin-cabra-tradicional","nome":"Boursin Cabra tradicional","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-tradicional.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       129, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-pimenta', 'Boursin Cabra Pimenta', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-pimenta.webp',
       '{"id":"boursin-cabra-pimenta","nome":"Boursin Cabra Pimenta","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-pimenta.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional com ervas pimenta é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       130, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'boursin-cabra-ervas-finas', 'Boursin Cabra ervas finas', 'Queijo de cabra', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/boursin-cabra-ervas-finas.webp',
       '{"id":"boursin-cabra-ervas-finas","nome":"Boursin Cabra ervas finas","categoria":"Queijo de cabra","icone":"nutrition","img":"/produtos/ola/boursin-cabra-ervas-finas.webp","tipo":"unidade","preco":50,"descricao":"O Boursin de cabra tradicional com ervas finas é a escolha perfeita para quem aprecia a pureza e a suavidade do queijo de cabra.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       131, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lendario-meia-cura-fazgenerosa', 'Lendário | Meia Cura Faz.Generosa', 'Queijo meia cura', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/lendario-meia-cura-fazgenerosa.webp',
       '{"id":"lendario-meia-cura-fazgenerosa","nome":"Lendário | Meia Cura Faz.Generosa","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/lendario-meia-cura-fazgenerosa.webp","tipo":"unidade","preco":68,"descricao":"Lendário da Generosa é um queijo autoral, produzido na Fazenda Generosa desde os anos 80, de média maturação, ficando descansando por 40 dias, sendo virado diariamente. Um queijo com notas tas frutadas, textura macia, sabor suave, mas presente.\nO Lendário da Generosa ganhou medalha de Ouro nos dois concursos que disputou, Mundial de 2021 e no concurso Brasil CNA em 2022 e medalha de Bronze no Mundial do Queijo 2022. No Pais de Gales em 2022"}'::jsonb,
       '{}'::jsonb,
       132, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-fazenda-do-padre-360g', 'Queijo Fazenda do Padre 360g', 'Queijo meia cura', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-fazenda-do-padre-360g.webp',
       '{"id":"queijo-fazenda-do-padre-360g","nome":"Queijo Fazenda do Padre 360g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/queijo-fazenda-do-padre-360g.webp","tipo":"unidade","preco":44,"descricao":"Diretamente de Barbacena, Minas Gerais, o Queijo do Padre é um Minas padrão artesanal, produzido com todo cuidado desde 2001.\n\nCremoso e delicado, tem textura macia e sabor marcante, com notas lácteas e uma acidez frutada que conquista no primeiro pedaço.\n\nUm queijo com alma mineira e reconhecimento nacional\n\nMedalhista no concurso de 2024."}'::jsonb,
       '{}'::jsonb,
       133, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-peso-aprox-790g', 'Meia Cura peso aprox 790g', 'Queijo meia cura', 'unidade'::tipo_preco, 84::numeric, '/produtos/ola/meia-cura-peso-aprox-790g.webp',
       '{"id":"meia-cura-peso-aprox-790g","nome":"Meia Cura peso aprox 790g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/meia-cura-peso-aprox-790g.webp","tipo":"unidade","preco":84,"descricao":"Autêntico da Serra da Canastra, o Minas Vila Caipira segue uma receita centenária e muito conceituada. São só 3 ingredientes: leite integral, coalho e sal, nada mais! Maturado em câmaras especiais e de cor dourado brilhante, possui massa consistente, com uma casquinha por fora e cremoso por dentro. Uma delícia! Combina perfeitamente com um cafezinho."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-peso-aprox-790g.webp"},{"url":"/produtos/ola/meia-cura-peso-aprox-790g-2.webp"}]}'::jsonb,
       134, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-meia-cura-aprox-400g', 'Minas Meia Cura aprox 400g', 'Queijo meia cura', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/minas-meia-cura-aprox-400g.webp',
       '{"id":"minas-meia-cura-aprox-400g","nome":"Minas Meia Cura aprox 400g","categoria":"Queijo meia cura","icone":"nutrition","img":"/produtos/ola/minas-meia-cura-aprox-400g.webp","tipo":"unidade","preco":48,"descricao":"o Receita que veio do avô do nosso diretor, o Queijo Fazenda Real é uma homenagem da nossa família para a sua. É um queijo minas meia cura, produzido com leite de vaca a pasto, sem conservantes e sem corantes artificiais, 100% puro e natural."}'::jsonb,
       '{}'::jsonb,
       135, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cremosinho-de-bufala-500g', 'Cremosinho de Búfala 500g', 'Queijo de búfala', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/cremosinho-de-bufala-500g.webp',
       '{"id":"cremosinho-de-bufala-500g","nome":"Cremosinho de Búfala 500g","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/cremosinho-de-bufala-500g.webp","tipo":"unidade","preco":55,"descricao":": O delicioso queijem sua versão cremosa de búfala."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cremosinho-de-bufala-500g.webp"},{"url":"/produtos/ola/cremosinho-de-bufala-500g-2.webp"}]}'::jsonb,
       136, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-de-bufala-ynah', 'Doce de Leite de Búfala', 'Queijo de búfala', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-de-bufala-ynah.webp',
       '{"id":"doce-de-leite-de-bufala-ynah","nome":"Doce de Leite de Búfala","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/doce-de-leite-de-bufala-ynah.webp","tipo":"unidade","preco":45,"categoriasExtras":["Doces"],"descricao":"Doce de leite búfala feito por processo artesanal garante um produto cremoso e irresistível que leva o sabor da fazenda para sua mesa ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-de-leite-de-bufala-ynah.webp"},{"url":"/produtos/ola/doce-de-leite-de-bufala-ynah-2.webp"}]}'::jsonb,
       137, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-de-bufala-zero-acucar', 'Doce de Leite de Búfala zero açúcar', 'Queijo de búfala', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/doce-de-leite-de-bufala-zero-acucar.webp',
       '{"id":"doce-de-leite-de-bufala-zero-acucar","nome":"Doce de Leite de Búfala zero açúcar","categoria":"Queijo de búfala","icone":"nutrition","img":"/produtos/ola/doce-de-leite-de-bufala-zero-acucar.webp","tipo":"unidade","preco":40,"descricao":"zero adição de acucares\n280g\nDoce de leite búfala feito por processo artesanal garante um produto cremoso e irresistível que leva o sabor da fazenda para sua mesa ."}'::jsonb,
       '{}'::jsonb,
       138, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'parmesao-tradicional-500g', 'Parmesão tradicional 500g', 'Parmesão', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/parmesao-tradicional-500g.webp',
       '{"id":"parmesao-tradicional-500g","nome":"Parmesão tradicional 500g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/parmesao-tradicional-500g.webp","tipo":"unidade","preco":55,"descricao":"O Queijo Parmesão Artesanal da Família Silva. A tradição começou de forma simples, em Alagoa – Minas Gerais, cidade conhecida por produzir alguns dos melhores queijos parmesão do Brasil. O Queijo Silva é feito com leite cru, com as mãos e com paciência.O resultado é um parmesão de textura firme, sabor intenso e levemente picante, com cristais naturais que surgem da longa cura – como se a própria serra deixasse sua marca ali."}'::jsonb,
       '{}'::jsonb,
       139, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'parmesao-defumado-metade', 'Parmesão defumado metade', 'Parmesão', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/parmesao-defumado-metade.webp',
       '{"id":"parmesao-defumado-metade","nome":"Parmesão defumado metade","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/parmesao-defumado-metade.webp","tipo":"unidade","preco":58,"categoriasExtras":["Promoção"],"descricao":"Parmesão defumado com podas de laranjeiras.\nA defumação a frio da a cor e aroma semelhante ao provolone.\nQueijo com diversas premiações e reconhecimento de um legítimo parmesão defumado produzido artesanalmente pela Família Fonseca que passa de geração a geração."}'::jsonb,
       '{}'::jsonb,
       140, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-quincas-terroir-370g', 'Queijo Quincas Terroir 370g', 'Parmesão', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-quincas-terroir-370g.webp',
       '{"id":"queijo-quincas-terroir-370g","nome":"Queijo Quincas Terroir 370g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/queijo-quincas-terroir-370g.webp","tipo":"unidade","preco":55,"descricao":"sabor e tradição em cada pedaço! O Queijo Parmesão Quincas Terroir é maturado por 40 dias com uma textura e um sabor únicos para os amantes de queijos especiais. Perfeito para harmonizar com vinhos ou dar aquele toque especial nas suas receitas!\n\nA Fazenda Generosa fica na região montanhosa do sul de Minas, fazendo parte do circuito da Serra de Ibitipoca, a 905 metros acima do nível do mar.\n\nCom receitas autorais Joaquim é responsável por produzir diversos queijos","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-quincas-terroir-370g.webp"},{"url":"/produtos/ola/queijo-quincas-terroir-370g-2.webp"}]}'::jsonb,
       141, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'grana-padano-granparma-210g', 'Grana Padano GranParma 210g', 'Parmesão', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/grana-padano-granparma-210g.webp',
       '{"id":"grana-padano-granparma-210g","nome":"Grana Padano GranParma 210g","categoria":"Parmesão","icone":"nutrition","img":"/produtos/ola/grana-padano-granparma-210g.webp","tipo":"unidade","preco":40,"descricao":"Proveniente de Piemonte, Lombardia, Emilia Romagna, Veneto e Trentino, mundialmente conhecido como o “Rei dos Queijos”, o Queijo Tipo Grana Granparma segue rigidamente a fórmula ancestral italiana, produzida a muitas gerações. Elaborado com leite cru de vaca, apresenta em seu exterior, casca muito dura, de cor amarelo forte, de textura lisa e normalmente oleosa\nO Granparma passa por um período de maturação até gerarem as propriedades típicas destes produtos, como sabor, aroma e granulação"}'::jsonb,
       '{}'::jsonb,
       142, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goa-120-dias', 'Goa 120 dias', 'Zero lactose', 'unidade'::tipo_preco, 120::numeric, '/produtos/ola/goa-120-dias.webp',
       '{"id":"goa-120-dias","nome":"Goa 120 dias","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/goa-120-dias.webp","tipo":"unidade","preco":120,"descricao":"GOA 120 dias, um queijo de cor amarronzada, casca lisa e massa compacta e lisa, não apresenta furos, tem textura de corte macia, que derrete e se funde na boca com o calor do corpo liberando sua complexidade de sabores e aromas.\n\nNotas amendoadas que lembram castanha e avelã. Na boca um dulçor inicial e amendoado, trazendo além de castanha e avelã um toque de funghi e manteiga,\nIngredientes: Leite Cru integral de vaca, Fermento Natural (Pingo), Sal, Coagulante.\n Produtor: Artesanal GOA","esgotado":true}'::jsonb,
       '{}'::jsonb,
       143, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-goa-9-peso-aprox-520g', 'Queijo Goa #9. peso aprox. 520g', 'Zero lactose', 'unidade'::tipo_preco, 95::numeric, '/produtos/ola/queijo-goa-9-peso-aprox-520g.webp',
       '{"id":"queijo-goa-9-peso-aprox-520g","nome":"Queijo Goa #9. peso aprox. 520g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/queijo-goa-9-peso-aprox-520g.webp","tipo":"unidade","preco":95,"descricao":"O queijo GOA é produzido na Fazenda da Lage, em Aiuruoca, região da Mantiqueira, sul de Minas, a partir de leite cru. Sua massa semi-cozida passa por um processo laborioso de fabricação, salga, secagem e cura para obter sua textura firme e sabor marcante. Pode ser servido puro ou derretido, em massas, pratos quentes, saladas, sanduíches e acompanhado por vinhos, cervejas e cafés.\nPeso em torno de 550 a 650 gramas"}'::jsonb,
       '{}'::jsonb,
       144, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
