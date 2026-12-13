-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 3 de 8
--
-- Carrega os produtos 59 a 87 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 87 (rodando as partes na ordem).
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

-- Produtos 59 a 87: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-artesanal-real', 'Manteiga artesanal Real', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/manteiga-artesanal-real.webp',
       '{"id":"manteiga-artesanal-real","nome":"Manteiga artesanal Real","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-artesanal-real.webp","tipo":"unidade","preco":28,"descricao":"Manteiga Artesanal Real – Sabor autêntico desde 1925\nCremosa, rica e naturalmente deliciosa\nSinta o verdadeiro sabor da manteiga com a tradicional Manteiga Artesanal Real. Produzida desde 1925, ela mantém viva a essência do preparo artesanal, aliando qualidade incomparável e ingredientes naturais, sem nenhum aditivo artificial. Com textura cremosa, cor amarelinha natural e um sabor marcante.\n🔸 Ingredientes: Creme de leite sal e fermento láctico\n🔸 sem corante artificiais"}'::jsonb,
       '{"variantes":[{"id":"manteiga-artesanal-real-v1","nome":"200 g","preco":28},{"id":"manteiga-artesanal-real-v2","nome":"500 g","preco":58}],"fotos":[{"url":"/produtos/ola/manteiga-artesanal-real.webp"},{"url":"/produtos/ola/manteiga-artesanal-real-2.webp"}]}'::jsonb,
       58, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-artesanal-patricia-500g', 'Manteiga artesanal Patricia 500g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/manteiga-artesanal-patricia-500g.webp',
       '{"id":"manteiga-artesanal-patricia-500g","nome":"Manteiga artesanal Patricia 500g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-artesanal-patricia-500g.webp","tipo":"unidade","preco":58,"descricao":"Manteiga Artesanal Patricia – Sabor autêntico desde 1925\nCremosa, rica e naturalmente deliciosa\nSinta o verdadeiro sabor da manteiga com a tradicional Manteiga Artesanal Patricia Produzida desde 1925, ela mantém viva a essência do preparo artesanal, aliando qualidade incomparável e ingredientes naturais, sem nenhum aditivo artificial. Com textura cremosa, cor amarelinha natural e um sabor marcante.\n🔸 Ingredientes: Creme de leite sal e fermento láctico\n🔸 sem corante artificiais"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-artesanal-patricia-500g.webp"},{"url":"/produtos/ola/manteiga-artesanal-patricia-500g-2.webp"}]}'::jsonb,
       59, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-garrafa-500ml', 'Manteiga garrafa 500ml', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/manteiga-garrafa-500ml.webp',
       '{"id":"manteiga-garrafa-500ml","nome":"Manteiga garrafa 500ml","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-garrafa-500ml.webp","tipo":"unidade","preco":36,"descricao":"MANTEIGA DE GARRAFA PURA 350 ML (A MELHOR DO NORTE DE MINAS)\n\nDESCRIÇÃO DO PRODUTO:\nA manteiga de garrafa é um tipo de manteiga que se mantém líquida em temperatura ambiente. Como o próprio nome deixa entender, é comercializada em garrafas e é um produto típico e muito consumido no Nordeste do Brasil.\nÉ muito utilizada como ingrediente de diversos pratos regionais, ou mesmo como um acompanhamento na carne de sol com macaxeira e feijão-verde ou feijão fradinho, no bode na brasa, no baião de dois,","esgotado":true}'::jsonb,
       '{}'::jsonb,
       60, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-premiada-generosa-500g', 'MANTEIGA PREMIADA GENEROSA 500G', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/manteiga-premiada-generosa-500g.webp',
       '{"id":"manteiga-premiada-generosa-500g","nome":"MANTEIGA PREMIADA GENEROSA 500G","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/manteiga-premiada-generosa-500g.webp","tipo":"unidade","preco":35,"descricao":"Manteiga Generosa de Andrelândia – Sabor, tradição e carinho em cada colherada\n\nA Manteiga Generosa de Andrelândia é daquelas que encantam só de abrir o pote. Feita de forma artesanal, com leite fresco das vacas da região, ela traz a verdadeira essência da roça mineira. Sua cor naturalmente dourada e o aroma suave revelam todo o cuidado na produção, mantendo a pureza e o sabor de antigamente.\nPerfeita para passar no pão quentinho, acompanhar um café passado na hora ou dar aquele toque especial n"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-premiada-generosa-500g.webp"},{"url":"/produtos/ola/manteiga-premiada-generosa-500g-2.webp"}]}'::jsonb,
       61, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pate-de-gorgonzola-220g', 'Patê de Gorgonzola 220g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pate-de-gorgonzola-220g.webp',
       '{"id":"pate-de-gorgonzola-220g","nome":"Patê de Gorgonzola 220g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/pate-de-gorgonzola-220g.webp","tipo":"unidade","preco":30,"descricao":"Queijo muito conhecido por seu rico sabor\nde mofo azul acabdnod trazendo todo seu sabor\nagora em pate para facilitar e trazer harmonia e um sabor surpeendente"}'::jsonb,
       '{}'::jsonb,
       62, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'fondue-queijo-400g-hz78', 'Fondue Queijo 400g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/fondue-queijo-400g-hz78.webp',
       '{"id":"fondue-queijo-400g-hz78","nome":"Fondue Queijo 400g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/fondue-queijo-400g-hz78.webp","tipo":"unidade","preco":54,"categoriasExtras":["Promoção"],"descricao":"Fondue com 400g pronto para consumo, apenas aquecer.\n\nTambém pode ser usado como molho para massas e carnes.\n\nProduzido em Pomerode SC\n\nServe de 3 a 4 pessoas","precoAntigo":62}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/fondue-queijo-400g-hz78.webp"},{"url":"/produtos/ola/fondue-queijo-400g-hz78-2.webp"},{"url":"/produtos/ola/fondue-queijo-400g-hz78-3.webp"}]}'::jsonb,
       63, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pate-de-gorgonzola-c-damasco-220g', 'Patê de Gorgonzola c/ Damasco 220g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pate-de-gorgonzola-c-damasco-220g.webp',
       '{"id":"pate-de-gorgonzola-c-damasco-220g","nome":"Patê de Gorgonzola c/ Damasco 220g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/pate-de-gorgonzola-c-damasco-220g.webp","tipo":"unidade","preco":30,"descricao":"Queijo muito conhecido por seu rico sabor e ainda mais com damasco em cima !\nde mofo azul acabando trazendo todo seu sabor\nagora em patê para facilitar e trazer harmonia e um sabor surpreendente"}'::jsonb,
       '{}'::jsonb,
       64, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'recheado-c-requeijao-vertente-350g', 'Recheado c/ Requeijão Vertente 350g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/recheado-c-requeijao-vertente-350g.webp',
       '{"id":"recheado-c-requeijao-vertente-350g","nome":"Recheado c/ Requeijão Vertente 350g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/recheado-c-requeijao-vertente-350g.webp","tipo":"unidade","preco":42,"descricao":"Trufado de Requeijao por dentro e uma camada de musssarela por fora\nSua capa é firme de mussarela por fora e com recheio de um requeijão muito cremoso , com uma consistência única e sabor irresistível e agradável\n\npeso em torno de 340 a 380 gramas"}'::jsonb,
       '{}'::jsonb,
       65, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'metade-recheado-damasco-e-avela', 'Metade recheado/ Damasco e Avelã', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/metade-recheado-damasco-e-avela.webp',
       '{"id":"metade-recheado-damasco-e-avela","nome":"Metade recheado/ Damasco e Avelã","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/metade-recheado-damasco-e-avela.webp","tipo":"unidade","preco":38,"descricao":"Queijo Muçarela recheado com requeijão, damasco e avelã. Capa firme de muçarela e recheio cremoso com pedaços de damasco e avelã. Combinação perfeita de ingredientes deliciosos, ideal para comer de pedaço ou como fondue. Receita prática para fondue na embalagem, que pode ser aquecida no micro-ondas. Recheio fica ainda mais cremoso e saboroso. Acompanhe com torradas ou outros aperitivos.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       66, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'metade-recheado-c-carne-seca', 'Metade recheado c/ Carne Seca', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/metade-recheado-c-carne-seca.webp',
       '{"id":"metade-recheado-c-carne-seca","nome":"Metade recheado c/ Carne Seca","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/metade-recheado-c-carne-seca.webp","tipo":"unidade","preco":38,"descricao":"O queijo Trufado com Requeijão e Carne Seca Bom da Fazenda: é o queijo Mussarela com recheio de requeijão cremoso com pedacinhos de Carne Seca. Sua capa é firme de mussarela por fora e com recheio de um requeijão muito cremoso com carne seca, com uma consistência única e sabor irresistível e agradável. A combinação perfeita de sabores do queijo mussarela e a carne seca deixa este queijo recheado muito delicioso, bem cremoso lembrando um fondue em temperatura ambiente. A mistura do sabor Requeija","esgotado":true}'::jsonb,
       '{}'::jsonb,
       67, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-gorgonzola-bisnaga-90g', 'Creme de Gorgonzola bisnaga 90g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/creme-de-gorgonzola-bisnaga-90g.webp',
       '{"id":"creme-de-gorgonzola-bisnaga-90g","nome":"Creme de Gorgonzola bisnaga 90g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/creme-de-gorgonzola-bisnaga-90g.webp","tipo":"unidade","preco":24,"categoriasExtras":["Promoção","Zero lactose"],"descricao":"O sabor marcante e inconfundível do gorgonzola agora em uma versão cremosa e prática para espalhar. Produzido apenas com queijo gorgonzola de qualidade, sem amido ou espessantes, esse creme mantém toda a intensidade e o perfil aromático característico dos queijos azuis.\n\nEnvasado em bisnaga de alumínio para garantir frescor e praticidade, é perfeito para acompanhar pães, torradas, hambúrgueres, massas e até carnes grelhadas.","precoAntigo":28}'::jsonb,
       '{}'::jsonb,
       68, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-brie-bisnaga-90g', 'Creme de Brie bisnaga 90g', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/creme-de-brie-bisnaga-90g.webp',
       '{"id":"creme-de-brie-bisnaga-90g","nome":"Creme de Brie bisnaga 90g","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/creme-de-brie-bisnaga-90g.webp","tipo":"unidade","preco":24,"categoriasExtras":["Promoção","Zero lactose"],"descricao":"O sabor marcante e inconfundível do gorgonzola agora em uma versão cremosa e prática para espalhar. Produzido apenas com queijo gorgonzola de qualidade, sem amido ou espessantes, esse creme mantém toda a intensidade e o perfil aromático característico dos queijos azuis.\n\nEnvasado em bisnaga de alumínio para garantir frescor e praticidade, é perfeito para acompanhar pães, torradas, hambúrgueres, massas e até carnes grelhadas.","precoAntigo":28}'::jsonb,
       '{}'::jsonb,
       69, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'guanciale-fracionado-270g', 'Guanciale fracionado 270g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/guanciale-fracionado-270g.webp',
       '{"id":"guanciale-fracionado-270g","nome":"Guanciale fracionado 270g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/guanciale-fracionado-270g.webp","tipo":"unidade","preco":36,"descricao":"Guanciale é uma iguaria italiana, preparado com as bochechas do porco, de onde deriva seu nome (Guancia di Maiale). Jamais cozida, jamais defumada, aqui fazemos como o processo italiano demanda, apenas curada e maturada em nossas câmaras com processo semelhante ao Prosciutto ou Copa.\nDiferentemente do bacon que possui a sua gordura em camadas, esta peça possui gordura entremeada, semelhante a uma carne de Wagyu. Sua gordura além de saborosa, derrete na boca quando fatiada fininha."}'::jsonb,
       '{"variantes":[{"id":"guanciale-fracionado-270g-v1","nome":"250 g","preco":36},{"id":"guanciale-fracionado-270g-v2","nome":"280 g","preco":40},{"id":"guanciale-fracionado-270g-v3","nome":"300 g","preco":43},{"id":"guanciale-fracionado-270g-v4","nome":"340 g","preco":52}]}'::jsonb,
       70, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-italiano-redinha', 'Salame Italiano redinha', 'Charcutaria e defumados', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/salame-italiano-redinha.webp',
       '{"id":"salame-italiano-redinha","nome":"Salame Italiano redinha","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-italiano-redinha.webp","tipo":"unidade","preco":35,"descricao":"O legítimo Italiano na sua mesa\nProduzido com carne suína selecionada (lombo pernil e toucinho) maturado naturalmente e com o sabor marcante inconfundível e irresistível\nSó fatiar e degustar dessa maravilha"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/salame-italiano-redinha.webp"},{"url":"/produtos/ola/salame-italiano-redinha-2.webp"}]}'::jsonb,
       71, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-de-frango-def-provolone', 'Salame de frango def. provolone', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/salame-de-frango-def-provolone.webp',
       '{"id":"salame-de-frango-def-provolone","nome":"Salame de frango def. provolone","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-de-frango-def-provolone.webp","tipo":"unidade","preco":30,"descricao":"salame defumado de frango com provolone."}'::jsonb,
       '{}'::jsonb,
       72, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-nobre-defumado-c-biquinho', 'Salame Nobre Defumado c/ Biquinho', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/salame-nobre-defumado-c-biquinho.webp',
       '{"id":"salame-nobre-defumado-c-biquinho","nome":"Salame Nobre Defumado c/ Biquinho","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-nobre-defumado-c-biquinho.webp","tipo":"unidade","preco":30,"descricao":"Salame produzido com carnes nobres, suínas e bovinas combinado com pimenta biquinho na massa trazendo um sabor a mais sem ardência\nDefumado naturalmente a lenha de eucalipto reflorestado, com sabor e textura acentuados, ideal para mesas de frios, tira gostos e o seu Happy Hour."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/salame-nobre-defumado-c-biquinho.webp"},{"url":"/produtos/ola/salame-nobre-defumado-c-biquinho-2.webp"}]}'::jsonb,
       73, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'salame-italiano-fatiado-100g', 'Salame Italiano fatiado 100g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/salame-italiano-fatiado-100g.webp',
       '{"id":"salame-italiano-fatiado-100g","nome":"Salame Italiano fatiado 100g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/salame-italiano-fatiado-100g.webp","tipo":"unidade","preco":15,"descricao":"O legítimo Italiano na sua mesa\nProduzido com carne suína selecionada (lombo pernil e toucinho) maturado naturalmente e com o sabor marcante inconfundível e irresistível\nSó degustar dessa maravilha"}'::jsonb,
       '{}'::jsonb,
       74, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-de-cordeiro-apimentada-300g', 'Linguiça de Cordeiro apimentada 300g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp',
       '{"id":"linguica-de-cordeiro-apimentada-300g","nome":"Linguiça de Cordeiro apimentada 300g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp","tipo":"unidade","preco":30,"descricao":"Produzida a partir de cortes premium de cordeiro selecionados, esta linguiça é cuidadosamente temperada com um blend exclusivo de especiarias e ervas aromáticas, realçando a natural riqueza da carne com um toque apimentado equilibrado. A composição e a proporção ideal de gordura garantem suculência e textura macia, características essenciais para um preparo perfeito na grelha ou churrasqueira."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/linguica-de-cordeiro-apimentada-300g.webp"},{"url":"/produtos/ola/linguica-de-cordeiro-apimentada-300g-2.webp"}]}'::jsonb,
       75, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-de-costela-apimentada-300g', 'Linguiça de Costela apimentada 300g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/linguica-de-costela-apimentada-300g.webp',
       '{"id":"linguica-de-costela-apimentada-300g","nome":"Linguiça de Costela apimentada 300g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-de-costela-apimentada-300g.webp","tipo":"unidade","preco":25,"descricao":"Linguiça com Costela Apimentada – Sabor Marcante com Toque de Pimenta\nNossa Linguiça de Costela Apimentada une o sabor suculento da costela, com sua gordura entremeada que garante maciez, a um tempero apimentado na medida certa. O resultado é uma linguiça saborosa, com aquele toque picante que realça ainda mais o sabor natural da carne.\nIdeal para preparar na brasa ou na chapa,"}'::jsonb,
       '{}'::jsonb,
       76, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torresmao-premium-1kg', 'Torresmão Premium 1kg', 'Charcutaria e defumados', 'unidade'::tipo_preco, 92::numeric, '/produtos/ola/torresmao-premium-1kg.webp',
       '{"id":"torresmao-premium-1kg","nome":"Torresmão Premium 1kg","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/torresmao-premium-1kg.webp","tipo":"unidade","preco":92,"descricao":"Corte suino suculento temperado\ncom especiarias, preparado em\nlongo processo de defumação,\nnecessita de finalização"}'::jsonb,
       '{}'::jsonb,
       77, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-fatiado-450g', 'Kit fatiado 450g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 56::numeric, '/produtos/ola/kit-fatiado-450g.webp',
       '{"id":"kit-fatiado-450g","nome":"Kit fatiado 450g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/kit-fatiado-450g.webp","tipo":"unidade","preco":56,"descricao":"Composto por\n150grs de copa lombo defumada,\n150grs de peito de frango e 150grs de lombo suíno, pronto para o consumo."}'::jsonb,
       '{}'::jsonb,
       78, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torresmo-de-rolo-defumado-500g', 'Torresmo de rolo defumado 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/torresmo-de-rolo-defumado-500g.webp',
       '{"id":"torresmo-de-rolo-defumado-500g","nome":"Torresmo de rolo defumado 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/torresmo-de-rolo-defumado-500g.webp","tipo":"unidade","preco":48,"descricao":"Corte suino suculento temperado\ncom especiarias, preparado em\nlongo processo de defumação,\nnecessita de finalização"}'::jsonb,
       '{}'::jsonb,
       79, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-frango-dfumo-da-serra-500g', 'Linguiça frango Dfumo da Serra 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/linguica-frango-dfumo-da-serra-500g.webp',
       '{"id":"linguica-frango-dfumo-da-serra-500g","nome":"Linguiça frango Dfumo da Serra 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-frango-dfumo-da-serra-500g.webp","tipo":"unidade","preco":35,"descricao":"linguiça de filé de peito de frango com tomate seco artesanal e queijo canastra ."}'::jsonb,
       '{}'::jsonb,
       80, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'costela-suina-defumada-500g', 'Costela suína defumada 500g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/costela-suina-defumada-500g.webp',
       '{"id":"costela-suina-defumada-500g","nome":"Costela suína defumada 500g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/costela-suina-defumada-500g.webp","tipo":"unidade","preco":48,"descricao":"Corte suíno selecionado costela com alta densidade de carne conferindo suculência e sabor, preparado em Longo processo de defumação. Necessita de finalização."}'::jsonb,
       '{}'::jsonb,
       81, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bacon-panceta-defumada-250g', 'BACON PANCETA DEFUMADA 250g', 'Charcutaria e defumados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/bacon-panceta-defumada-250g.webp',
       '{"id":"bacon-panceta-defumada-250g","nome":"BACON PANCETA DEFUMADA 250g","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/bacon-panceta-defumada-250g.webp","tipo":"unidade","preco":34,"descricao":"Corte suíno selecionado, macio e equilibrado, preparado em longo processo de defumação. Pode ser consumido in natura ou usado em receitas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bacon-panceta-defumada-250g.webp"},{"url":"/produtos/ola/bacon-panceta-defumada-250g-2.webp"}]}'::jsonb,
       82, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'linguica-pernil-tradicional', 'LINGUICA PERNIL TRADICIONAL', 'Charcutaria e defumados', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/linguica-pernil-tradicional.webp',
       '{"id":"linguica-pernil-tradicional","nome":"LINGUICA PERNIL TRADICIONAL","categoria":"Charcutaria e defumados","icone":"kebab_dining","img":"/produtos/ola/linguica-pernil-tradicional.webp","tipo":"unidade","preco":32,"descricao":"linguiça de"}'::jsonb,
       '{}'::jsonb,
       83, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-mexerica-do-rancho-280g', 'Geleia Mexerica Do Rancho 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-mexerica-do-rancho-280g.webp',
       '{"id":"geleia-mexerica-do-rancho-280g","nome":"Geleia Mexerica Do Rancho 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-mexerica-do-rancho-280g.webp","tipo":"unidade","preco":39,"descricao":"Redescubra o sabor nostálgico e aconchegante da nossa Geleia de Mexerica, feita com carinho e atenção aos detalhes. Produzida com as cascas da mexerica filetadas manualmente, essa geleia captura o sabor intenso e autêntico da fruta, trazendo à tona aquela lembrança gostosa do doce feito em casa pela avó.\nCada pote é uma explosão de sabor cítrico, com a doçura equilibrada que só a mexerica proporciona. A presença das cascas, cuidadosamente preparadas, confere uma textura única e um aroma irresist"}'::jsonb,
       '{}'::jsonb,
       84, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-abacaxi-com-pimenta-280g', 'Geleia abacaxi com pimenta 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp',
       '{"id":"geleia-abacaxi-com-pimenta-280g","nome":"Geleia abacaxi com pimenta 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp","tipo":"unidade","preco":39,"descricao":"Geleia de Abacaxi com Pimenta\nEleita como a MELHOR GELEIA DO BRASIL, na categoria geleia mista do Concurso Nacional de Geleias Artesanais realizado pela CNA (Confederação da Agricultura e Pecuária do Brasil)\nExperimente a nossa Geleia de Abacaxi com Pimenta, Combinando o doce irresistível do abacaxi com o toque picante da pimenta dedo de moça.\nProduzida de forma artesanal, essa geleia contém pedaços da fruta\nAlém disso, harmoniza queijos como brie, provolone e queijo de cabra churrasco"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/geleia-abacaxi-com-pimenta-280g.webp"},{"url":"/produtos/ola/geleia-abacaxi-com-pimenta-280g-2.webp"}]}'::jsonb,
       85, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-defumada-280g', 'Geleia pimenta defumada 280g', 'Geleias', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-pimenta-defumada-280g.webp',
       '{"id":"geleia-pimenta-defumada-280g","nome":"Geleia pimenta defumada 280g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-defumada-280g.webp","tipo":"unidade","preco":39,"descricao":"Feita com pimenta dedo de moça, pimenta biquinho e pimenta calabresa, ela tem ainda um toque de temperos e especiarias que a torna extremamente saborosa. O teor de picância dela é alto, por isso é ideal para os amantes de pimenta que amam uma experiência saborosa!\n\nEla pode ser servida como acompanhamento para queijos e embutidos, utilizada em marinadas, ou até como um molho para carnes grelhadas. Também é uma excelente opção para dar um toque especial a sanduíches e burgers."}'::jsonb,
       '{}'::jsonb,
       86, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
