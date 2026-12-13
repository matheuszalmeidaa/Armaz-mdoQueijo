-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 8 de 8
--
-- Carrega os produtos 204 a 232 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 232 (rodando as partes na ordem).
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

-- Produtos 204 a 232: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-de-doce-de-leite-400g', 'Bala de Doce de Leite 400g', 'Doces', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/bala-de-doce-de-leite-400g.webp',
       '{"id":"bala-de-doce-de-leite-400g","nome":"Bala de Doce de Leite 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-de-doce-de-leite-400g.webp","tipo":"unidade","preco":36,"descricao":"Com casquinha crocante por fora e cremosa por dentro, a Bala de Doce de Leite Puxa-Puxa é daquelas que fazem a gente voltar no tempo. Tem sabor de infância, de casa de vó, de mimo guardado na latinha da cozinha.\n\nFeita com somente leite e açúcar, ingredientes de qualidade, essa bala encanta logo na primeira mordida. E o mais curioso: ela matura com o tempo. Recém-feita, é cremosa e macia. Depois de alguns dias, fica mais firme e cristalizada por fora – e as duas versões são deliciosas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-de-doce-de-leite-400g.webp"},{"url":"/produtos/ola/bala-de-doce-de-leite-400g-2.webp"}]}'::jsonb,
       203, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-vimilk-lata-800g', 'Doce de Leite Vimilk Lata 800g', 'Doces', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-vimilk-lata-800g.webp',
       '{"id":"doce-de-leite-vimilk-lata-800g","nome":"Doce de Leite Vimilk Lata 800g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-vimilk-lata-800g.webp","tipo":"unidade","preco":45,"descricao":"O Doce de Leite Vimilk é um produto tradicional e saboroso, fabricado com leite de qualidade e seguindo rigorosos processos de produção. Esse doce de leite possui uma textura cremosa e um sabor delicado, ideal para acompanhar pães, torradas, bolos e diversas sobremesas. Com um peso de 800g, o Doce de Leite Vimilk é perfeito para quem deseja uma opção de qualidade e sabor para suas receitas ou simplesmente para consumir puro."}'::jsonb,
       '{}'::jsonb,
       204, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-dom-pastoso-420g', 'Doce leite DOM pastoso 420g', 'Doces', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-leite-dom-pastoso-420g.webp',
       '{"id":"doce-leite-dom-pastoso-420g","nome":"Doce leite DOM pastoso 420g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-dom-pastoso-420g.webp","tipo":"unidade","preco":45,"descricao":"Experimente o sabor autêntico da tradição mineira com o nosso doce de leite DOM! Feito com leite fresco, logo após a ordenha da manhã, esse doce é o resultado da combinação de ingredientes de alta qualidade, sem aditivos ou conservantes, que são cuidadosamente selecionados e processados em uma fazenda local na região do Campo das Vertentes. O doce de leite DOM é um produto artesanal, pasteurizado e com pouca adição de açúcar, o que resulta em um sabor suave, mas incrivelmente saboroso."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-dom-pastoso-420g.webp"},{"url":"/produtos/ola/doce-leite-dom-pastoso-420g-2.webp"}]}'::jsonb,
       205, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'fondant-de-leite-em-tablete500g', 'Fondant de Leite em Tablete/500g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/fondant-de-leite-em-tablete500g.webp',
       '{"id":"fondant-de-leite-em-tablete500g","nome":"Fondant de Leite em Tablete/500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/fondant-de-leite-em-tablete500g.webp","tipo":"unidade","preco":25}'::jsonb,
       '{}'::jsonb,
       206, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-fazenda-generosa-500g', 'Doce leite Fazenda Generosa 500g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/doce-leite-fazenda-generosa-500g.webp',
       '{"id":"doce-leite-fazenda-generosa-500g","nome":"Doce leite Fazenda Generosa 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-fazenda-generosa-500g.webp","tipo":"unidade","preco":38,"descricao":"O verdadeiro sabor do clássico doce de leite mineiro para deixar cafés da manhã, lanches e sobremesas ainda mais especiais. O Doce de Leite Tradicional Fazenda Generosa é produzido em Andrelândia, Minas Gerais, por uma marca que destaca sua tradição familiar desde 1945. Com apresentação cremosa e sabor característico, é uma opção versátil para consumir puro, passar no pão ou utilizar em diferentes receitas."}'::jsonb,
       '{}'::jsonb,
       207, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-500g', 'Goiabada Cascão 500g', 'Doces', 'unidade'::tipo_preco, 16::numeric, '/produtos/ola/goiabada-cascao-500g.webp',
       '{"id":"goiabada-cascao-500g","nome":"Goiabada Cascão 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-500g.webp","tipo":"unidade","preco":16,"descricao":"feita na Serra da Canastra em Minas Gerais com ingredientes selecionados e cuidadosamente preparada para garantir o sabor único e autêntico da goiaba. Composto apenas de goiaba e uma pitada de açúcar, esse doce tradicional é a opção perfeita para quem busca uma experiência gastronômica autêntica e saudável.\né um produto artesanal, produzido com muito carinho e dedicação pelos produtores locais, o que garante uma qualidade superior e um sabor inigualável"}'::jsonb,
       '{}'::jsonb,
       208, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-1kg', 'Goiabada Cascão 1kg', 'Doces', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/goiabada-cascao-1kg.webp',
       '{"id":"goiabada-cascao-1kg","nome":"Goiabada Cascão 1kg","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-1kg.webp","tipo":"unidade","preco":32,"descricao":"feita na Serra da Canastra em Minas Gerais com ingredientes selecionados e cuidadosamente preparada para garantir o sabor único e autêntico da goiaba. Composto apenas de goiaba e uma pitada de açúcar, esse doce tradicional é a opção perfeita para quem busca uma experiência gastronômica autêntica e saudável.\né um produto artesanal, produzido com muito carinho e dedicação pelos produtores locais, o que garante uma qualidade superior e um sabor inigualável"}'::jsonb,
       '{}'::jsonb,
       209, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-tradicional-em-cubos', 'Doce De Leite Tradicional Em Cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-de-leite-tradicional-em-cubos.webp',
       '{"id":"doce-de-leite-tradicional-em-cubos","nome":"Doce De Leite Tradicional Em Cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-tradicional-em-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, situada ao sul do estado de Minas Gerais. Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave e um sabor marcante,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-de-leite-tradicional-em-cubos.webp"},{"url":"/produtos/ola/doce-de-leite-tradicional-em-cubos-2.webp"}]}'::jsonb,
       210, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-em-pedacos-leite-cafe-em-cubos', 'Doce em pedaços leite café em cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp',
       '{"id":"doce-em-pedacos-leite-cafe-em-cubos","nome":"Doce em pedaços leite café em cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, situada ao sul do estado de Minas Gerais. Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave e um sabor marcante,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos.webp"},{"url":"/produtos/ola/doce-em-pedacos-leite-cafe-em-cubos-2.webp"}]}'::jsonb,
       211, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-pedacos-leite-nozes-cubos', 'Doce pedaços leite nozes cubos', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-pedacos-leite-nozes-cubos.webp',
       '{"id":"doce-pedacos-leite-nozes-cubos","nome":"Doce pedaços leite nozes cubos","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-pedacos-leite-nozes-cubos.webp","tipo":"unidade","preco":28,"descricao":"Nosso delicioso Doce de Leite Tropical está localizado na cidade de Alterosa - MG, Cada cubo desse doce é cuidadosamente produzido, garantindo a excelência e a qualidade que caracterizam essa especialidade. Feito de forma artesanal, esse doce de leite é elaborado com ingredientes selecionados e com todo o carinho que só um processo manual pode oferecer. Cada cubo é resultado de uma produção cuidadosa, proporcionando uma textura suave com sabor nozes"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-pedacos-leite-nozes-cubos.webp"},{"url":"/produtos/ola/doce-pedacos-leite-nozes-cubos-2.webp"}]}'::jsonb,
       212, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-na-palha-tradicional-250g-e4cl', 'Bala na Palha tradicional 250g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp',
       '{"id":"bala-na-palha-tradicional-250g-e4cl","nome":"Bala na Palha tradicional 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp","tipo":"unidade","preco":25,"descricao":"com aproximadamente 25 und.\nDescubra a deliciosa Bala na palha Pingo de Leite uma iguaria tradicional que traz toda a riqueza da culinária mineira e de outras regiões do Brasil para a sua mesa. Feita com amor e carinho, essa bala é uma verdadeira viagem no tempo, repleta de sabor e nostalgia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl.webp"},{"url":"/produtos/ola/bala-na-palha-tradicional-250g-e4cl-2.webp"}]}'::jsonb,
       213, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bala-na-palha-cafe-250g-ooxa', 'Bala na Palha café 250g', 'Doces', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp',
       '{"id":"bala-na-palha-cafe-250g-ooxa","nome":"Bala na Palha café 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp","tipo":"unidade","preco":25,"descricao":"com aproximadamente 25 und.\nDescubra a deliciosa Bala na palha Pingo de Leite uma iguaria tradicional que traz toda a riqueza da culinária mineira e de outras regiões do Brasil para a sua mesa. Feita com amor e carinho, essa bala é uma verdadeira viagem no tempo, repleta de sabor e nostalgia.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/bala-na-palha-cafe-250g-ooxa.webp"},{"url":"/produtos/ola/bala-na-palha-cafe-250g-ooxa-2.webp"}]}'::jsonb,
       214, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-cremoso-300g', 'Mel Cremoso 300g', 'Mel', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/mel-cremoso-300g.webp',
       '{"id":"mel-cremoso-300g","nome":"Mel Cremoso 300g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-cremoso-300g.webp","tipo":"unidade","preco":54,"descricao":"Um mel extremamente raro, único no Brasil, de textura cremosa (não cristalizada), atingida através de um tratamento térmico que o deixa com uma consistência mais firme.\nÓtimo sobre queijos, pois sua textura impede que ele escorra, mantendo o mel inteiramente sobre a fatia, com o dulçor característico, mas muito bem equilibrado com notas levemente cítricas e florais. Perfeito com queijos de mofo azul, como Gorgonzola, ou mesmo com queijos Brie e Camembert"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/mel-cremoso-300g.webp"},{"url":"/produtos/ola/mel-cremoso-300g-2.webp"}]}'::jsonb,
       215, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'favo-de-mel-500g', 'Favo de Mel 500g', 'Mel', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/favo-de-mel-500g.webp',
       '{"id":"favo-de-mel-500g","nome":"Favo de Mel 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/favo-de-mel-500g.webp","tipo":"unidade","preco":50,"descricao":"O Favo de Mel é um produto produzido pelas abelhas a partir do néctar das flores e é considerado um dos alimentos mais nutritivos e saudáveis que existem. Além de ser rico em vitaminas, minerais e antioxidantes, o Favo de Mel é também uma fonte natural de energia, que ajuda a manter o corpo saudável e equilibrado.\n\nCom uma textura única e um sabor doce e suave, o Favo de Mel é ideal para ser consumido puro, como sobremesa ou como ingrediente em receitas culinárias."}'::jsonb,
       '{}'::jsonb,
       216, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pote-de-mel-silvestre-800g', 'Pote de Mel Silvestre. 800g', 'Mel', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/pote-de-mel-silvestre-800g.webp',
       '{"id":"pote-de-mel-silvestre-800g","nome":"Pote de Mel Silvestre. 800g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/pote-de-mel-silvestre-800g.webp","tipo":"unidade","preco":54,"descricao":"O mel é produzidos pelas abelhas a partir do néctar recolhido de flores e processado pelas enzimas desses insetos, sendo armazenado em favos em suas colmeias para servir-lhes de alimento. É o único produto doce que contém proteínas e diversos sais minerais e vitaminas essenciais à nossa saúde. Além do alto valor energético, possui conhecidas propriedades medicinais, sendo um alimento de reconhecida ação antibacteriana.\n\nProduzido com carinho na região da Canastra!"}'::jsonb,
       '{}'::jsonb,
       217, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-mel-florad-reserva-imperador-500g', 'Mel Mel Florad Reserva Imperador 500g', 'Mel', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/mel-mel-florad-reserva-imperador-500g.webp',
       '{"id":"mel-mel-florad-reserva-imperador-500g","nome":"Mel Mel Florad Reserva Imperador 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-mel-florad-reserva-imperador-500g.webp","tipo":"unidade","preco":48,"descricao":"Mel Florada Silvestre Reserva do Imperador – 500g\nO mel florada silvestre Reserva do Imperador é um produto artesanal de alta qualidade, produzido na cidade de Capitólio (MG), região conhecida por sua rica biodiversidade e flora variada. Extraído diretamente do apiário, esse mel é resultado do néctar coletado de diversas flores silvestres, o que garante um perfil sensorial único, com sabor marcante, aroma complexo e coloração que varia conforme a florada."}'::jsonb,
       '{}'::jsonb,
       218, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bisnaga-de-mel-silvestre-500g', 'Bisnaga de Mel Silvestre 500g', 'Mel', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/bisnaga-de-mel-silvestre-500g.webp',
       '{"id":"bisnaga-de-mel-silvestre-500g","nome":"Bisnaga de Mel Silvestre 500g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/bisnaga-de-mel-silvestre-500g.webp","tipo":"unidade","preco":38,"descricao":"O mel é produzidos pelas abelhas a partir do néctar recolhido de flores e processado pelas enzimas desses insetos, sendo armazenado em favos em suas colmeias para servir-lhes de alimento. É o único produto doce que contém proteínas e diversos sais minerais e vitaminas essenciais à nossa saúde. Além do alto valor energético, possui conhecidas propriedades medicinais, sendo um alimento de reconhecida ação antibacteriana.\n\nProduzido com carinho na região da Canastra!"}'::jsonb,
       '{}'::jsonb,
       219, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-mel-florad-reserva-imperador-280', 'Mel Mel Florad Reserva Imperador 280', 'Mel', 'unidade'::tipo_preco, 26::numeric, '/produtos/ola/mel-mel-florad-reserva-imperador-280.webp',
       '{"id":"mel-mel-florad-reserva-imperador-280","nome":"Mel Mel Florad Reserva Imperador 280","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-mel-florad-reserva-imperador-280.webp","tipo":"unidade","preco":26,"descricao":"Mel Florada Silvestre Reserva do Imperador – 280g\nO mel florada silvestre Reserva do Imperador é um produto artesanal de alta qualidade, produzido na cidade de Capitólio (MG), região conhecida por sua rica biodiversidade e flora variada. Extraído diretamente do apiário, esse mel é resultado do néctar coletado de diversas flores silvestres, o que garante um perfil sensorial único, com sabor marcante, aroma complexo e coloração que varia conforme a florada."}'::jsonb,
       '{}'::jsonb,
       220, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mel-favo-apiario-santa-rita-250g', 'Mel favo Apiário Santa Rita 250g', 'Mel', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/mel-favo-apiario-santa-rita-250g.webp',
       '{"id":"mel-favo-apiario-santa-rita-250g","nome":"Mel favo Apiário Santa Rita 250g","categoria":"Mel","icone":"water_drop","img":"/produtos/ola/mel-favo-apiario-santa-rita-250g.webp","tipo":"unidade","preco":28,"descricao":"mel silvestre puro, extraído de floradas nativas da Serra da Canatra como assa-peixe, cipó-uva e aroeira.\nA marca conquistou prêmios importantes de qualidade no setor apícola, incluindo o título de melhor mel da Serra da Canastra e do Sudeste Mineiro em 2025. Além disso, conta com certificação do Instituto Mineiro de Agropecuária (IMA)\ncristalização. Isso não significa que o mel estragou ou tem adição de açúcar, mas sim que ele é puro e reagiu às variações de temperatura"}'::jsonb,
       '{}'::jsonb,
       221, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'serra-do-alvelhe', 'SERRA DO ALVELHE', 'Queijo de ovelha', 'unidade'::tipo_preco, 64::numeric, '/produtos/ola/serra-do-alvelhe.webp',
       '{"id":"serra-do-alvelhe","nome":"SERRA DO ALVELHE","categoria":"Queijo de ovelha","icone":"nutrition","img":"/produtos/ola/serra-do-alvelhe.webp","tipo":"unidade","preco":64,"descricao":"Queijo Serra Alvelhe é queijo produzido por leite de ovelha e cabra\namanteigado, curado, com pasta mole de cor branca e casca maleável e de cor amarelada. Sua fabricação é realizada pontualmente ao longo do ano, sendo por isso considerados edições limitadas e numeradas. Pequenas peças individuais embaladas à vácuo. Acompanha uma linda e delicada cestinha de palha como embalagem. Possui selo de inspeção SIF."}'::jsonb,
       '{}'::jsonb,
       222, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-de-ovelha-com-mofo-branco', 'Queijo de Ovelha com Mofo Branco', 'Queijo de ovelha', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/queijo-de-ovelha-com-mofo-branco.webp',
       '{"id":"queijo-de-ovelha-com-mofo-branco","nome":"Queijo de Ovelha com Mofo Branco","categoria":"Queijo de ovelha","icone":"nutrition","img":"/produtos/ola/queijo-de-ovelha-com-mofo-branco.webp","tipo":"unidade","preco":44,"descricao":"Produzido pelo Laticínio Alvorada, em Soledade de Minas (MG), este queijo artesanal é elaborado com leite pasteurizado de ovelha e pertence à tradicional família dos queijos de massa mole com casca florida. Maturado por 21 dias, desenvolve uma textura extremamente cremosa e um perfil sensorial elegante, no qual a riqueza natural do leite de ovelha encontra o delicado trabalho dos mofos brancos.\nSeu paladar combina notas lácteas e amanteigadas, delicados aromas fermentados e um leve dulçor natur","esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-de-ovelha-com-mofo-branco-v1","nome":"210 g","preco":44},{"id":"queijo-de-ovelha-com-mofo-branco-v2","nome":"260 g","preco":54}]}'::jsonb,
       223, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-biquinho-pote-430g', 'Pimenta biquinho pote 430g', 'Pimentas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pimenta-biquinho-pote-430g.webp',
       '{"id":"pimenta-biquinho-pote-430g","nome":"Pimenta biquinho pote 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-biquinho-pote-430g.webp","tipo":"unidade","preco":30,"descricao":"peso drenado 230g\npeso líquido 430g\nA Pimenta Biquinho é conhecida por seu sabor suave e levemente adocicado, com baixa ardência.\nÉ ideal para ser consumida como aperitivo, em saladas, ou para acompanhar pratos principais, adicionando um toque de sabor e cor."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimenta-biquinho-pote-430g.webp"},{"url":"/produtos/ola/pimenta-biquinho-pote-430g-2.webp"}]}'::jsonb,
       224, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-bode-vermelha-430g', 'Pimenta Bode Vermelha 430g', 'Pimentas', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/pimenta-bode-vermelha-430g.webp',
       '{"id":"pimenta-bode-vermelha-430g","nome":"Pimenta Bode Vermelha 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-bode-vermelha-430g.webp","tipo":"unidade","preco":30,"descricao":"peso drenado 230g\npeso líquido 430g\nA pimenta bode vermelha é uma variedade brasileira da espécie Capsicum chinense, conhecida por seu sabor marcante e picância moderada a alta, ideal para molhos, conservas e temperos.\nÉ especialmente popular na culinária do Centro-Oeste e Nordeste do Brasil, usada em pratos como galinhada, feijoada e tutu de feijão."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimenta-bode-vermelha-430g.webp"},{"url":"/produtos/ola/pimenta-bode-vermelha-430g-2.webp"}]}'::jsonb,
       225, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-malagueta-vermelha-430g', 'Pimenta Malagueta Vermelha 430g', 'Pimentas', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/pimenta-malagueta-vermelha-430g.webp',
       '{"id":"pimenta-malagueta-vermelha-430g","nome":"Pimenta Malagueta Vermelha 430g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-malagueta-vermelha-430g.webp","tipo":"unidade","preco":35,"descricao":"Peso Drenado 230g\nPeso Líquido 430g\n Pimenta malagueta é uma variedade de pimenta (Capsicum frutescens) muito popular no Brasil, conhecida por seu alto nível de ardência\nÉ rica em vitaminas A, E e C, que possuem propriedades antioxidantes e auxiliam no fortalecimento do sistema imunológico"}'::jsonb,
       '{}'::jsonb,
       226, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-dedo-de-moca-400g', 'Pimenta Dedo de Moça 400g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-dedo-de-moca-400g.webp',
       '{"id":"pimenta-dedo-de-moca-400g","nome":"Pimenta Dedo de Moça 400g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-dedo-de-moca-400g.webp","tipo":"unidade","preco":32,"descricao":"Peso drenado 150g\nPeso líquido 400g\nÉ uma das pimentas mais populares na culinária brasileira, conhecida por seu sabor frutado e picância moderada. Ela é usada em molhos, pratos com frutos do mar, carnes e saladas.\nBenefícios: A pimenta Dedo de Moça contém capsaicina, que é responsável pela ardência e tem propriedades anti-inflamatórias e antioxidantes. Ela também é fonte de vitaminas A, C e E, e pode contribuir para a saúde cardiovascular."}'::jsonb,
       '{}'::jsonb,
       227, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-mista-300g', 'Pimenta Mista 300g', 'Pimentas', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/pimenta-mista-300g.webp',
       '{"id":"pimenta-mista-300g","nome":"Pimenta Mista 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-mista-300g.webp","tipo":"unidade","preco":34,"descricao":"Peso Líquido 300g\nPeso drenado 180g\n: Pimenta Malagueta, Pimenta Biquinho, Pimenta Bodinho."}'::jsonb,
       '{}'::jsonb,
       228, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-habanero-300g', 'Pimenta Habanero 300g', 'Pimentas', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/pimenta-habanero-300g.webp',
       '{"id":"pimenta-habanero-300g","nome":"Pimenta Habanero 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-habanero-300g.webp","tipo":"unidade","preco":24,"descricao":"Peso Líquido 300g\nPeso drenado 110g\n pimenta Habanero, da marca \"Foguin do Chicão\". A pimenta Habanero é conhecida por ser uma das mais picantes do mundo, com um sabor frutado e aroma marcante"}'::jsonb,
       '{}'::jsonb,
       229, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-cumari-verde-300g', 'Pimenta Cumari Verde 300g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-cumari-verde-300g.webp',
       '{"id":"pimenta-cumari-verde-300g","nome":"Pimenta Cumari Verde 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-cumari-verde-300g.webp","tipo":"unidade","preco":32,"descricao":"Peso líquido 300g\nPesos drenado 180g\nA pimenta cumari é uma variedade nativa do Brasil, valorizada pelo seu sabor frutado e ardência moderada."}'::jsonb,
       '{}'::jsonb,
       230, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimenta-cumari-vermelha-300g', 'Pimenta Cumari Vermelha 300g', 'Pimentas', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/pimenta-cumari-vermelha-300g.webp',
       '{"id":"pimenta-cumari-vermelha-300g","nome":"Pimenta Cumari Vermelha 300g","categoria":"Pimentas","icone":"local_fire_department","img":"/produtos/ola/pimenta-cumari-vermelha-300g.webp","tipo":"unidade","preco":32,"descricao":"Peso líquido 300g\nPesos drenado 180g\nA pimenta cumari é uma variedade nativa do Brasil, valorizada pelo seu sabor frutado e ardência moderada."}'::jsonb,
       '{}'::jsonb,
       231, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
