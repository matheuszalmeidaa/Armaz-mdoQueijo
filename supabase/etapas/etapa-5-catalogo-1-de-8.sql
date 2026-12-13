-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 1 de 8
--
-- Carrega os produtos 1 a 29 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 29 (rodando as partes na ordem).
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

-- Produtos 1 a 29: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cafe-gourmet-torrado-e-moido-250g', 'CAFÉ GOURMET TORRADO E MOÍDO 250g', 'Café gourmet', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp',
       '{"id":"cafe-gourmet-torrado-e-moido-250g","nome":"CAFÉ GOURMET TORRADO E MOÍDO 250g","categoria":"Café gourmet","icone":"coffee","img":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp","tipo":"unidade","preco":42,"descricao":"café Gourmet Fenêtre torrado e moído – 250 gramas\nO café gourmet Fenêtre torrado é a escolha ideal para quem busca uma experiência sensorial superior na xícara. Produzido com grãos selecionados da espécie arábica , esse café apresenta qualidade elevada torra média e perfil equilibrado, características que definem a categoria gourmet .\nproduzido na Fazenda Lagoa de Boa Esperança -MG"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g.webp"},{"url":"/produtos/ola/cafe-gourmet-torrado-e-moido-250g-2.webp"}]}'::jsonb,
       0, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-figueira-fazenda-atalaia', 'Queijo figueira Fazenda Atalaia', 'Novidades', 'unidade'::tipo_preco, 49::numeric, '/produtos/ola/queijo-figueira-fazenda-atalaia.webp',
       '{"id":"queijo-figueira-fazenda-atalaia","nome":"Queijo figueira Fazenda Atalaia","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/queijo-figueira-fazenda-atalaia.webp","tipo":"unidade","preco":49,"descricao":"Produzido pela premiada Fazenda Atalaia em Amparo, São Paulo, o Queijo Figueira é uma verdadeira obra-prima artesanal. Maturado por aproximadamente 120 dias, sua cor alaranjada vibrante é resultado do acréscimo de urucum natural na massa. Este queijo, que parece ter saído de um desenho animado, encanta com sua textura cremosa, fermentação propiônica suave e sabor levemente adocicado, que envolve o paladar.","novidade":true,"esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-figueira-fazenda-atalaia-v1","nome":"200 g","preco":49},{"id":"queijo-figueira-fazenda-atalaia-v2","nome":"500 g","preco":123}]}'::jsonb,
       1, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-emmental-fracionado', 'Queijo Emmental fracionado', 'Novidades', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-emmental-fracionado.webp',
       '{"id":"queijo-emmental-fracionado","nome":"Queijo Emmental fracionado","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/queijo-emmental-fracionado.webp","tipo":"unidade","preco":78,"descricao":"m queijo artesanal brasileiro, inspirado no clássico suíço, produzido em Soledade de Minas (MG) com leite de vaca, conhecido por suas características textura firme, olhaduras (buracos) marcantes e sabor suave, levemente adocicado, com notas de nozes","novidade":true,"esgotado":true}'::jsonb,
       '{"variantes":[{"id":"queijo-emmental-fracionado-v1","nome":"500 g","preco":78},{"id":"queijo-emmental-fracionado-v2","nome":"1 kg","preco":156}],"fotos":[{"url":"/produtos/ola/queijo-emmental-fracionado.webp"},{"url":"/produtos/ola/queijo-emmental-fracionado-2.webp"}]}'::jsonb,
       2, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-3-sabores-com-cafe-400g', 'Kit 3 sabores com café 400g', 'Novidades', 'unidade'::tipo_preco, 52::numeric, '/produtos/ola/kit-3-sabores-com-cafe-400g.webp',
       '{"id":"kit-3-sabores-com-cafe-400g","nome":"Kit 3 sabores com café 400g","categoria":"Novidades","icone":"new_releases","img":"/produtos/ola/kit-3-sabores-com-cafe-400g.webp","tipo":"unidade","preco":52,"descricao":"Produzido em Sacramento (MG), na microregião de Araxá, o Queijo J.M. é um verdadeiro queijo artesanal mineiro. 🏆 Ganhador de medalha de ouro no Prêmio do Fromage – França (2021).\n• Meia cura\n• Defumado\n• Grão de café\nUma combinação unida de sabores para quem aprecia queijo artesanal de verdade.","novidade":true}'::jsonb,
       '{}'::jsonb,
       3, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-e-marrom-glace-em-lata-jugu', 'Goiabada e marrom glacê em lata', 'Promoção', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp',
       '{"id":"goiabada-e-marrom-glace-em-lata-jugu","nome":"Goiabada e marrom glacê em lata","categoria":"Promoção","icone":"sell","img":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp","tipo":"unidade","preco":25,"descricao":"Os Doces de Goiaba e Marrom Glace do David são produzidos de forma artesanal, com a melhor matéria prima.\nEssa combinação segue com dois deliciosos doces tradicionais e típicos do interior paulista. Leve um pouco da infância e do sabor da culinária da roça para sua casa.\nRecomendamos o consumo puro, ou na composição de diversos pratos.\nO doce de Marrom Glace é produzido com batata doce, açúcar, agar-agar, e aroma natural de baunilha. O doce de Goiaba somente a Goiaba e açúcar.","esgotado":true,"precoAntigo":37}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu.webp"},{"url":"/produtos/ola/goiabada-e-marrom-glace-em-lata-jugu-2.webp"}]}'::jsonb,
       4, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-coalho-430g', 'Queijo Coalho 430g', 'Coalho', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/queijo-coalho-430g.webp',
       '{"id":"queijo-coalho-430g","nome":"Queijo Coalho 430g","categoria":"Coalho","icone":"nutrition","img":"/produtos/ola/queijo-coalho-430g.webp","tipo":"unidade","preco":30}'::jsonb,
       '{}'::jsonb,
       5, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-coalho-possamai-ate-590gcopy', 'Queijo Coalho Possamai até 590g', 'Coalho', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/queijo-coalho-possamai-ate-590gcopy.webp',
       '{"id":"queijo-coalho-possamai-ate-590gcopy","nome":"Queijo Coalho Possamai até 590g","categoria":"Coalho","icone":"nutrition","img":"/produtos/ola/queijo-coalho-possamai-ate-590gcopy.webp","tipo":"unidade","preco":38,"descricao":"O Queijo Coalho Possamai é famoso por sua capacidade de não derreter como a maioria dos queijos, tornando-se a escolha perfeita para seu churrasco. Você pode assá-lo de diversas formas: - Na air fryer - Na churrasqueira - No forno - Em uma frigideira\n\nCaracterísticas do Produto:\n\nOrigem: Nordeste do Brasil\nConsistência: Semidura e elástica\nCor: Branca amarelada uniforme\nSabor: Ligeiramente ácido e salgad"}'::jsonb,
       '{"variantes":[{"id":"queijo-coalho-possamai-ate-590gcopy-v1","nome":"400 g","preco":38},{"id":"queijo-coalho-possamai-ate-590gcopy-v2","nome":"440 g","preco":42},{"id":"queijo-coalho-possamai-ate-590gcopy-v3","nome":"460 g","preco":45},{"id":"queijo-coalho-possamai-ate-590gcopy-v4","nome":"500 g","preco":48}]}'::jsonb,
       6, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-esmeralda-peso-aprox-430g', 'Queijo Esmeralda peso aprox. 430g', 'Tábua de frios', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp',
       '{"id":"queijo-esmeralda-peso-aprox-430g","nome":"Queijo Esmeralda peso aprox. 430g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp","tipo":"unidade","preco":68,"descricao":"O Queijo Esmeralda é uma criação autoral da Queijaria Velho Pitta, produzida artesanalmente em Itamonte, na Serra da Mantiqueira (MG). Elaborado com leite cru de vaca e molho pesto incorporado à massa, destaca-se pela sua marcante coloração esverdeada, aroma intenso e sabor sofisticado, unindo a tradição dos queijos artesanais mineiros à criatividade da alta gastronomia.\nProduzido com leite cru, pingo (fermento natural), coalho, salmoura e molho pesto, passa por um cuidadoso processo de maturaçã"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-esmeralda-peso-aprox-430g.webp"},{"url":"/produtos/ola/queijo-esmeralda-peso-aprox-430g-2.webp"}]}'::jsonb,
       7, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tetra-c-parmesao-capa-preta-muny', 'Queijo Tetra c/ Parmesão Capa Preta', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-tetra-c-parmesao-capa-preta-muny.webp',
       '{"id":"queijo-tetra-c-parmesao-capa-preta-muny","nome":"Queijo Tetra c/ Parmesão Capa Preta","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-tetra-c-parmesao-capa-preta-muny.webp","tipo":"unidade","preco":50,"descricao":"Contendo 4 Queijos sendo •Parmesão tradicional\n•Queijo Prato,\n•Parmesão capa preta\n•rockfort\nTetra acaba sendo excelente pra quem aprecia comer vários queijos e fanático/amante por fazer petiscos com amigos e familia\n\nPesando em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       8, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tetra', 'Queijo Tetra', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-tetra.webp',
       '{"id":"queijo-tetra","nome":"Queijo Tetra","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-tetra.webp","tipo":"unidade","preco":50,"descricao":"Contendo 4 Queijos sendo eles Reino(Cuia), Queijo Prato, Parmesão Fresco e Tilsit Mineiro\n\nTetra acaba sendo excelente pra quem aprecia comer vários queijos e fanático/amante por fazer petiscos com amigos e familia\n\nPesando em torno de 500 a 550 gramas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-tetra.webp"},{"url":"/produtos/ola/queijo-tetra-2.webp"},{"url":"/produtos/ola/queijo-tetra-3.webp"},{"url":"/produtos/ola/queijo-tetra-4.webp"}]}'::jsonb,
       9, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-provolone-s-lombo-defumado', 'Kit Provolone s/ Lombo Defumado', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/kit-provolone-s-lombo-defumado.webp',
       '{"id":"kit-provolone-s-lombo-defumado","nome":"Kit Provolone s/ Lombo Defumado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/kit-provolone-s-lombo-defumado.webp","tipo":"unidade","preco":45,"descricao":"kit contendo 3 Provolones\nsendo eles 1 Defumado, 1 Gouda e 1 Temperado com Chimichurri, Oregano e Pimenta Calabresa\n\nkit sendo excelente para quem aprecia e gosta de fazer petiscos em casa\nacabando se tornando um kit coringa na sua geladeira\ncada unidade do kit veem embalado a vácuo"}'::jsonb,
       '{}'::jsonb,
       10, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-reino-cuia', 'Queijo Reino (Cuia)', 'Tábua de frios', 'unidade'::tipo_preco, 50::numeric, '/produtos/ola/queijo-reino-cuia.webp',
       '{"id":"queijo-reino-cuia","nome":"Queijo Reino (Cuia)","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-reino-cuia.webp","tipo":"unidade","preco":50,"descricao":"O queijo do reino é uma variedade de queijo semiduro e maturado brasileiro, sendo considerado o primeiro queijo curado industrializado do Brasil. Seu nome surge da relação com os queijos importados da europa no século XIX, que assim como a pimenta-do-reino e farinha-do-reino eram considerados artigos de luxo\nEsse queijo é bem versátil. Podendo ser utilizado de várias maneiras: churrasco, petisco, tábua de frios.\nFeito na Serra da Canastra /MG\n\nPeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       11, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'gouda-vila-caipira-aprox-370g', 'Gouda Vila Caipira aprox 370g', 'Tábua de frios', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/gouda-vila-caipira-aprox-370g.webp',
       '{"id":"gouda-vila-caipira-aprox-370g","nome":"Gouda Vila Caipira aprox 370g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/gouda-vila-caipira-aprox-370g.webp","tipo":"unidade","preco":44,"descricao":"Um queijo de massa firme e prensada, textura lisa, pequenas brechas regulares e sabor tendendo à avelã.\nFeito com leite de vaca integral e produzido na região da Serra da Canastra.\nCom maturação de 4 meses, agrada apreciadores de produtos nobres pelo sabor intenso adocicado e suas olhaduras, os “buraquinhos” dão um charme a mais a essa delícia.\nPermite excelentes combinações com frutas, vinho tinto, cervejas e até mesmo doces e compotas\n\nPesando +- 370 gramas"}'::jsonb,
       '{}'::jsonb,
       12, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-defumado-com-mel-calamel', 'Meia cura defumado com mel Calamel', 'Tábua de frios', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/meia-cura-defumado-com-mel-calamel.webp',
       '{"id":"meia-cura-defumado-com-mel-calamel","nome":"Meia cura defumado com mel Calamel","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/meia-cura-defumado-com-mel-calamel.webp","tipo":"unidade","preco":48,"descricao":"Queijo Minas Meia Cura Defumado com Mel – aprox. 270g\nO Calamel é um Queijo Minas Meia Cura de sabor inconfundível, resultado da combinação entre a defumação artesanal e a maturação no mel das montanhas de Calambau e região. Sua textura macia e paladar agridoce equilibram o leve picante e salgado do queijo com o aroma defumado e a doçura natural do mel. Uma experiência única e sofisticada.\n🏅 Premiado com medalha de ouro na Expolac 2023.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel.webp"},{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel-2.webp"},{"url":"/produtos/ola/meia-cura-defumado-com-mel-calamel-3.webp"}]}'::jsonb,
       13, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pimentinha-peso-aprox-290', 'Pimentinha peso aprox 290', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/pimentinha-peso-aprox-290.webp',
       '{"id":"pimentinha-peso-aprox-290","nome":"Pimentinha peso aprox 290","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/pimentinha-peso-aprox-290.webp","tipo":"unidade","preco":45,"descricao":"Queijo Artesanal Pimentinha - eleito o 3º melhor do mundo na Expoqueijo Araxá Internacional Cheese Awards 2021. Este queijo minas meia cura é perfeito para quem aprecia a combinação de picância e maciez. Feito artesanalmente com pimenta malagueta e corante natural de urucum, promete uma experiência única.\nIdeal para degustar em ocasiões especiais ou presentear."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pimentinha-peso-aprox-290.webp"},{"url":"/produtos/ola/pimentinha-peso-aprox-290-2.webp"},{"url":"/produtos/ola/pimentinha-peso-aprox-290-3.webp"}]}'::jsonb,
       14, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'reino-coracaopeso-aprox380g', 'Reino coração/Peso aprox.380g', 'Tábua de frios', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/reino-coracaopeso-aprox380g.webp',
       '{"id":"reino-coracaopeso-aprox380g","nome":"Reino coração/Peso aprox.380g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/reino-coracaopeso-aprox380g.webp","tipo":"unidade","preco":38,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       15, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-temperado', 'Palito Temperado', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/palito-temperado.webp',
       '{"id":"palito-temperado","nome":"Palito Temperado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-temperado.webp","tipo":"unidade","preco":42,"descricao":"Queijo em formato de palitos de mussarela de vaca\ndestacáveis e que desfiam muito\ntemperados com uma mistura de Chimichurri, Oregano e Pimenta Calabresa\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       16, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-puro', 'Palito Puro', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/palito-puro.webp',
       '{"id":"palito-puro","nome":"Palito Puro","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-puro.webp","tipo":"unidade","preco":42,"descricao":"Queijo em formato de palitos de mussarela de vaca\ndestacáveis e que desfiam muito\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       17, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bolinha-defumada-temperada', 'Bolinha Defumada Temperada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/bolinha-defumada-temperada.webp',
       '{"id":"bolinha-defumada-temperada","nome":"Bolinha Defumada Temperada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/bolinha-defumada-temperada.webp","tipo":"unidade","preco":45,"descricao":"Bolinhas de queijo musssarela de vaca defumadas e temperadas com Chimichurri, Orégano e Pimenta Calabresa\ntrazendo um sabor a mais a essa belezura !\ndifícil comer somente uma\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       18, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bolinha-defumada', 'Bolinha Defumada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/bolinha-defumada.webp',
       '{"id":"bolinha-defumada","nome":"Bolinha Defumada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/bolinha-defumada.webp","tipo":"unidade","preco":45,"descricao":"Bolinhas de queijo musssarela de vaca defumadas\ntrazendo um sabor a mais a essa belezura !\ndifícil comer somente uma\n\nPor ser um produto artesanal\ntende a variar de peso\n\nem torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       19, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-defumada', 'Trança Defumada', 'Tábua de frios', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/tranca-defumada.webp',
       '{"id":"tranca-defumada","nome":"Trança Defumada","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-defumada.webp","tipo":"unidade","preco":45,"descricao":"Queijo Trança de Mussarela de vaca\ntrançadas manualmente uma a uma sendo um trabalho artesanal\nsendo defumada por um certo tempo trazendo um aroma e sabor característico do defumado\ncoberta por uma pastinha de alho\n\nPeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       20, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-defumado', 'Provolone Defumado', 'Tábua de frios', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/provolone-defumado.webp',
       '{"id":"provolone-defumado","nome":"Provolone Defumado","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/provolone-defumado.webp","tipo":"unidade","preco":42,"descricao":"Defumado por um certo tempo trazendo um aroma e sabor característico do defumado\nÉ o tradicional queijo de massa filada por dentro e firme e com sabor mais apurado\nO Queijo provolone é massa filada com boa textura para o corte e derretimento. Possui um sabor mais apurado, massa branca e consistente e casca amarela\nCom uma quantidade de sal a mais que outros queijos\n\nPeso em torno de 500 a 550 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       21, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-temperado-sagrado-queijo', 'Palito Temperado Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/palito-temperado-sagrado-queijo.webp',
       '{"id":"palito-temperado-sagrado-queijo","nome":"Palito Temperado Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-temperado-sagrado-queijo.webp","tipo":"unidade","preco":28,"descricao":"Peso 250g\n Queijo Mussarela Palito Temperado (com especiarias e ervas)","esgotado":true}'::jsonb,
       '{}'::jsonb,
       22, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palito-puro-sagrado-queijo', 'Palito Puro Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/palito-puro-sagrado-queijo.webp',
       '{"id":"palito-puro-sagrado-queijo","nome":"Palito Puro Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/palito-puro-sagrado-queijo.webp","tipo":"unidade","preco":28,"descricao":"Peso 250g\n Queijo Mussarela Palito tradicional."}'::jsonb,
       '{}'::jsonb,
       23, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'grana-padano-granparma', 'Grana Padano GranParma', 'Tábua de frios', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/grana-padano-granparma.webp',
       '{"id":"grana-padano-granparma","nome":"Grana Padano GranParma","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/grana-padano-granparma.webp","tipo":"unidade","preco":40,"descricao":"Proveniente de Piemonte, Lombardia, Emilia Romagna, Veneto e Trentino, mundialmente conhecido como o “Rei dos Queijos”, o Queijo Tipo Grana Granparma segue rigidamente a fórmula ancestral italiana, produzida a muitas gerações. Elaborado com leite cru de vaca, apresenta em seu exterior, casca muito dura, de cor amarelo forte, de textura lisa e normalmente oleosa\nO Granparma passa por um período de maturação até gerarem as propriedades típicas destes produtos, como sabor, aroma e granulação"}'::jsonb,
       '{}'::jsonb,
       24, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-defumado-sagrado-queijo', 'Provolone defumado Sagrado Queijo', 'Tábua de frios', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/provolone-defumado-sagrado-queijo.webp',
       '{"id":"provolone-defumado-sagrado-queijo","nome":"Provolone defumado Sagrado Queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/provolone-defumado-sagrado-queijo.webp","tipo":"unidade","preco":55,"descricao":"Queijo Provolone que é de origem italiana que se popularizou no Brasil .\nEle apresenta uma consistência mais firme, possui coloração amarelada, aroma agradável e um sabor levemente acentuado muito saboroso, o que favorece seu uso de diversas formas .","esgotado":true}'::jsonb,
       '{}'::jsonb,
       25, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-c-tomate-seco-e-ervas-finas', 'Trança c/ tomate seco e ervas finas', 'Tábua de frios', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp',
       '{"id":"tranca-c-tomate-seco-e-ervas-finas","nome":"Trança c/ tomate seco e ervas finas","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp","tipo":"unidade","preco":58,"descricao":"Massa branca, fresca, uniforme e de aspecto filado, textura macia, sabor condimentado com especiarias, complementado pelo sabor do tomate seco.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas.webp"},{"url":"/produtos/ola/tranca-c-tomate-seco-e-ervas-finas-2.webp"}]}'::jsonb,
       26, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tranca-c-alho-ervas-sagrado-queijo', 'Trança c/ alho ervas Sagrado queijo', 'Tábua de frios', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp',
       '{"id":"tranca-c-alho-ervas-sagrado-queijo","nome":"Trança c/ alho ervas Sagrado queijo","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp","tipo":"unidade","preco":55,"descricao":"Massa branca, fresca, uniforme e de aspecto filado, textura macia, sabor condimentado com especiarias, complementado pelo sabor do alho ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo.webp"},{"url":"/produtos/ola/tranca-c-alho-ervas-sagrado-queijo-2.webp"}]}'::jsonb,
       27, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-a-tal-chica-tipo-gouda-550g', 'Queijo A tal chica tipo gouda 550g', 'Tábua de frios', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp',
       '{"id":"queijo-a-tal-chica-tipo-gouda-550g","nome":"Queijo A tal chica tipo gouda 550g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp","tipo":"unidade","preco":78,"descricao":"Direto de Aiuruoca, nas montanhas da Serra da Mantiqueira, nasce um queijo que carrega história, afeto e tradição. A Tal da Chica é um queijo tipo Gouda que homenageia sua criadora, a Francisca — carinhosamente chamada de Chica —, conhecida na região por suas receitas autorais e pelo uso de um fermento natural centenário.\n\nCom casca amarela, como os Goudas holandeses clássicos, esse queijo se destaca pelo sabor levemente adocicado, massa macia e presença de olhaduras bem distribuídas. Na boca,"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g.webp"},{"url":"/produtos/ola/queijo-a-tal-chica-tipo-gouda-550g-2.webp"}]}'::jsonb,
       28, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
