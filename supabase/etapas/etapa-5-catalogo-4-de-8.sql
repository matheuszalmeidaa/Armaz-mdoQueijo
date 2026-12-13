-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 4 de 8
--
-- Carrega os produtos 88 a 116 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 116 (rodando as partes na ordem).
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

-- Produtos 88 a 116: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mini-geleia-deli-chat-40g', 'Mini geleia. Deli Chat 40g', 'Geleias', 'unidade'::tipo_preco, 14::numeric, '/produtos/ola/mini-geleia-deli-chat-40g.webp',
       '{"id":"mini-geleia-deli-chat-40g","nome":"Mini geleia. Deli Chat 40g","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/mini-geleia-deli-chat-40g.webp","tipo":"unidade","preco":14,"descricao":"Independente de suas escolhas ou preferências, é consenso que uma alimentação naturalmente colorida é sinônimo de boa saúde. Essa é a nossa proposta: entregar alimentos que, com suas cores, contribuam para uma vida mais saudável e, por que não, mais divertida?bh"}'::jsonb,
       '{"variantes":[{"id":"mini-geleia-deli-chat-40g-v1","nome":"Amora sem açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v2","nome":"Damasco com Laranja sem açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v3","nome":"Morango maçã e canela s/ açúcar","preco":14},{"id":"mini-geleia-deli-chat-40g-v4","nome":"Amora","preco":14},{"id":"mini-geleia-deli-chat-40g-v5","nome":"Figo Turco","preco":14},{"id":"mini-geleia-deli-chat-40g-v6","nome":"Morango","preco":14},{"id":"mini-geleia-deli-chat-40g-v7","nome":"Damasco","preco":14}]}'::jsonb,
       87, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-abacaxi-vermont', 'Geleia pimenta abacaxi Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-pimenta-abacaxi-vermont.webp',
       '{"id":"geleia-pimenta-abacaxi-vermont","nome":"Geleia pimenta abacaxi Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-abacaxi-vermont.webp","tipo":"unidade","preco":35,"descricao":"Geleia de Pimenta 230g A Geleia de Pimenta da Pomerode Alimentos é ideal para harmonizar com queijos de mofo branco, geralmente suaves, amanteigados e moderadamente salgados. Delicioso sabor e com picância moderada da pimenta brasileira dedo-de-moça, possui toque cítrico."}'::jsonb,
       '{}'::jsonb,
       88, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-frutas-vermelhas-vermont', 'Geleia Frutas Vermelhas Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-frutas-vermelhas-vermont.webp',
       '{"id":"geleia-frutas-vermelhas-vermont","nome":"Geleia Frutas Vermelhas Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-frutas-vermelhas-vermont.webp","tipo":"unidade","preco":35,"descricao":"Uma geleia que alia os deliciosos sabores dessas frutas super especiais: morango, mirtilo, amora e framboesa. Combinação ótima com queijos de mofo branco.\n230 gramas"}'::jsonb,
       '{}'::jsonb,
       89, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-cebola-vermont', 'Geleia de Cebola Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-de-cebola-vermont.webp',
       '{"id":"geleia-de-cebola-vermont","nome":"Geleia de Cebola Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-de-cebola-vermont.webp","tipo":"unidade","preco":35,"descricao":"Oferece combinações perfeitas com queijos de mais sabor e em especial os semiduros.\nÉ uma geleia preferida acompanhada com o Vale do Testo. Tem o sabor bem agridoce, aliando acidez com dourado"}'::jsonb,
       '{}'::jsonb,
       90, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-amora-vermont', 'Geleia de Amora Vermont', 'Geleias', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/geleia-de-amora-vermont.webp',
       '{"id":"geleia-de-amora-vermont","nome":"Geleia de Amora Vermont","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-de-amora-vermont.webp","tipo":"unidade","preco":35,"descricao":"Produzida com amoras do Rio Grande do Sul, tem o perfeito equilíbrio do doce com o ácido da amora. Presença de frutas inteiras em sua textura. Harmoniza com queijos de mofo branco\n230 gramas"}'::jsonb,
       '{}'::jsonb,
       91, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-cereja-uai', 'Geleia Pimenta c/ Cereja UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-cereja-uai.webp',
       '{"id":"geleia-pimenta-c-cereja-uai","nome":"Geleia Pimenta c/ Cereja UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-cereja-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Cereja é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       92, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-maracuja-uai', 'Geleia Pimenta c/ Maracujá UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-maracuja-uai.webp',
       '{"id":"geleia-pimenta-c-maracuja-uai","nome":"Geleia Pimenta c/ Maracujá UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-maracuja-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Maracujá é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       93, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-damasco-uai', 'Geleia Pimenta c/ Damasco UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-damasco-uai.webp',
       '{"id":"geleia-pimenta-c-damasco-uai","nome":"Geleia Pimenta c/ Damasco UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-damasco-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Damasco é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       94, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-amora-uai', 'Geleia Pimenta c/ Amora UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-amora-uai.webp',
       '{"id":"geleia-pimenta-c-amora-uai","nome":"Geleia Pimenta c/ Amora UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-amora-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Amora é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       95, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-morango-uai', 'Geleia Pimenta c/ Morango UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-morango-uai.webp',
       '{"id":"geleia-pimenta-c-morango-uai","nome":"Geleia Pimenta c/ Morango UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-morango-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Morango é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       96, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-abacaxi-uai', 'Geleia Pimenta c/ Abacaxi UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-abacaxi-uai.webp',
       '{"id":"geleia-pimenta-c-abacaxi-uai","nome":"Geleia Pimenta c/ Abacaxi UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-abacaxi-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Abacaxi é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       97, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-extra-forte-uai', 'Geleia Pimenta Extra Forte UAI', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-extra-forte-uai.webp',
       '{"id":"geleia-pimenta-extra-forte-uai","nome":"Geleia Pimenta Extra Forte UAI","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-extra-forte-uai.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta Extra Forte é uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       98, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-agr-pimenta-e-alho-carameliza', 'Molho Agr. Pimenta e Alho Carameliza', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/molho-agr-pimenta-e-alho-carameliza.webp',
       '{"id":"molho-agr-pimenta-e-alho-carameliza","nome":"Molho Agr. Pimenta e Alho Carameliza","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/molho-agr-pimenta-e-alho-carameliza.webp","tipo":"unidade","preco":25,"descricao":"Com Toque Picante e Agridoce com alho caramelizado é uma verdadeira explosão de sabores! Com sua mistura de picante e agridoce e com o sabor caramelizado do alho, ele é perfeito para acompanhar torradas, carnes, queijos, canapés e patês.\nCom um sabor agridoce único,além disso, a embalagem é prática e fácil de usar. Ela permite a extração do molho de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       99, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-agridoce-pimenta-defumada', 'Molho Agridoce Pimenta Defumada', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/molho-agridoce-pimenta-defumada.webp',
       '{"id":"molho-agridoce-pimenta-defumada","nome":"Molho Agridoce Pimenta Defumada","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/molho-agridoce-pimenta-defumada.webp","tipo":"unidade","preco":25,"descricao":"Com Toque Picante e Agridoce Defumado de Pimenta é uma verdadeira explosão de sabores! Com sua mistura de picante e agridoce, ele é perfeito para acompanhar torradas, carnes, queijos, canapés e patês.\nCom um sabor defumado único,além disso, a embalagem é prática e fácil de usar. Ela permite a extração do molho de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       100, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-pimenta-c-frutas-ver', 'Geleia Pimenta c/ Frutas Ver', 'Geleias', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/geleia-pimenta-c-frutas-ver.webp',
       '{"id":"geleia-pimenta-c-frutas-ver","nome":"Geleia Pimenta c/ Frutas Ver","categoria":"Geleias","icone":"kitchen","img":"/produtos/ola/geleia-pimenta-c-frutas-ver.webp","tipo":"unidade","preco":25,"descricao":"A Geleia Uai de Pimenta com Frutas Veré uma combinação deliciosa de sabores que vai surpreender o seu paladar! Ideal para quem gosta de um toque de pimenta, ela pode ser usada para acompanhar queijos, carnes, torradas e até mesmo em receitas culinárias.\n\nA embalagem foi pensada para facilitar a sua vida. Com um design moderno e prático, ela permite a extração da geleia de forma simples e rápida, sem desperdício ou sujeira."}'::jsonb,
       '{}'::jsonb,
       101, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-frescal-potinho', 'Queijo Minas Frescal Potinho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/queijo-minas-frescal-potinho.webp',
       '{"id":"queijo-minas-frescal-potinho","nome":"Queijo Minas Frescal Potinho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-frescal-potinho.webp","tipo":"unidade","preco":30,"descricao":"Ingredientes: leite pasteurizado integral, cloreto de sódio, cloreto de cálcio, coagulante e regulador de acidez ácido láctico.\nLevinho ,fresco e cheio de sabor, não é a toa que ele é um dos mais vendidos da loja .Perfeito pra comer puro,no pão quentinho ou naquela receita do dia a dia.\nALÉRGICOS: CONTÉM LEITE. CONTÉM LACTOSE. NÃO CONTÉM GLÚTEN."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-frescal-potinho.webp"},{"url":"/produtos/ola/queijo-minas-frescal-potinho-2.webp"}]}'::jsonb,
       102, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-manteiga-com-raspa', 'Requeijão Manteiga com Raspa', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/requeijao-manteiga-com-raspa.webp',
       '{"id":"requeijao-manteiga-com-raspa","nome":"Requeijão Manteiga com Raspa","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/requeijao-manteiga-com-raspa.webp","tipo":"unidade","preco":40,"descricao":"O Requeijão manteiga com raspa traz todo o sabor e a tradição da culinária típica para a sua mesa. Com consistência firme e produzido com a raspa do tacho , é a escolha ideal para cafezinho."}'::jsonb,
       '{}'::jsonb,
       103, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tradicional-lininho', 'Queijo tradicional Lininho', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-tradicional-lininho.webp',
       '{"id":"queijo-tradicional-lininho","nome":"Queijo tradicional Lininho","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-tradicional-lininho.webp","tipo":"unidade","preco":55,"descricao":"A Queijaria Lininho produz apenas leite A2.\no leite A2 é oriundo de animais que produzem apenas B~caseína A2 (principal proteína do leite )o que depende totalmente da genética do animal;e resulta num leite de melhor digestibilidade.\nvale ressaltar que não é um leite ausente de lactose.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-tradicional-lininho.webp"},{"url":"/produtos/ola/queijo-tradicional-lininho-2.webp"}]}'::jsonb,
       104, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-puro-leite', 'Minas Padrão Puro Leite', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/minas-padrao-puro-leite.webp',
       '{"id":"minas-padrao-puro-leite","nome":"Minas Padrão Puro Leite","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/minas-padrao-puro-leite.webp","tipo":"unidade","preco":58,"descricao":"Um dos queijos mais tradicionais do Brasil, nascido em Minas Gerais e preservado com o sabor de suas origens. 🧀 Com textura macia, porém mais seca e firme, ele é perfeito para acompanhar um cafezinho fresquinho e transformar seu dia em um momento especial.\nUm clássico que combina simplicidade e sabor inigualável!\n\nPeso: 500 a 550 g."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/minas-padrao-puro-leite.webp"},{"url":"/produtos/ola/minas-padrao-puro-leite-2.webp"},{"url":"/produtos/ola/minas-padrao-puro-leite-3.webp"}]}'::jsonb,
       105, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-padrao-ze-luiz', 'Queijo Minas Padrão Zé Luiz', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/queijo-minas-padrao-ze-luiz.webp',
       '{"id":"queijo-minas-padrao-ze-luiz","nome":"Queijo Minas Padrão Zé Luiz","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-padrao-ze-luiz.webp","tipo":"unidade","preco":58,"descricao":"O Queijo Minas padrão Zé Luiz, da Fazenda Generosa em Andrelândia/MG, possui maturação média de aproximadamente 15 dias e é elaborado com leite cru. Com sabor suave e derretimento delicioso, é ideal para harmonizar com sobremesas, lanches e vinho. Esta versão aprimorada do típico queijo minas padrão é produzida por um laticínio premiado em concursos de queijos, oferecendo qualidade excepcional."}'::jsonb,
       '{}'::jsonb,
       106, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-colonial-peso-aprox600g', 'Queijo Colonial Peso aprox.600g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 68::numeric, '/produtos/ola/queijo-colonial-peso-aprox600g.webp',
       '{"id":"queijo-colonial-peso-aprox600g","nome":"Queijo Colonial Peso aprox.600g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-colonial-peso-aprox600g.webp","tipo":"unidade","preco":68,"descricao":"O queijo colonial e mais cremoso com maior tempo de maturação, . É Versátil e de sabor marcante, excelente para acompanhamentos e tira-gostos. Passa por um processo de cura, responsável por sua característica mais marcante: um interior macio, de sabor suave, bem aromatizado."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-colonial-peso-aprox600g.webp"},{"url":"/produtos/ola/queijo-colonial-peso-aprox600g-2.webp"}]}'::jsonb,
       107, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-tradicional-400g', 'Cabacinha tradicional 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/cabacinha-tradicional-400g.webp',
       '{"id":"cabacinha-tradicional-400g","nome":"Cabacinha tradicional 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-tradicional-400g.webp","tipo":"unidade","preco":38,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cabacinha-tradicional-400g.webp"},{"url":"/produtos/ola/cabacinha-tradicional-400g-2.webp"}]}'::jsonb,
       108, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-manteiga', 'Queijo Manteiga', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/queijo-manteiga.webp',
       '{"id":"queijo-manteiga","nome":"Queijo Manteiga","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-manteiga.webp","tipo":"unidade","preco":38,"descricao":"O Requeijão Sabor Sertanejo traz todo o sabor e a tradição da culinária típica para a sua mesa. Com consistência firme e textura cremosa, é a escolha ideal tanto para fatiar quanto para utilizar em recheios e receitas que vão ao forno, garantindo um derretimento incrível e incomparável."}'::jsonb,
       '{}'::jsonb,
       109, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-com-goiabada-aprox-400g', 'Cabacinha com goiabada aprox 400g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cabacinha-com-goiabada-aprox-400g.webp',
       '{"id":"cabacinha-com-goiabada-aprox-400g","nome":"Cabacinha com goiabada aprox 400g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-com-goiabada-aprox-400g.webp","tipo":"unidade","preco":42,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.\nA combinação com goiabada é um clássico da culinária brasileira, conhecido como \"Romeu e Julieta\","}'::jsonb,
       '{}'::jsonb,
       110, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cabacinha-temperada-400g', 'Cabacinha temperada 400g)', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 42::numeric, '/produtos/ola/cabacinha-temperada-400g.webp',
       '{"id":"cabacinha-temperada-400g","nome":"Cabacinha temperada 400g)","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/cabacinha-temperada-400g.webp","tipo":"unidade","preco":42,"descricao":"O Queijo Cabacinha é um queijo artesanal mineiro, feito de leite cru e com massa filada, que lembra o sabor da mussarela.\nÉ tradicionalmente produzido no Vale do Jequitinhonha, em Minas Gerais, e é reconhecido como patrimônio cultural e imaterial da região.\nO nome \"cabacinha\" vem do formato que o queijo adquire durante o processo de secagem, quando é amarrado e pendurado, lembrando uma cabaça.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       111, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-minas-padrao', 'Queijo Minas Padrão', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/queijo-minas-padrao.webp',
       '{"id":"queijo-minas-padrao","nome":"Queijo Minas Padrão","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/queijo-minas-padrao.webp","tipo":"unidade","preco":48,"descricao":"Eleito o 2º Melhor do Brasil na Expolac 2013, o Queijo Minas Padrão Paladar de Minas, passando pelo processo de maturação, resultando em uma textura firme e sabor mais pronunciado. É um ingrediente coringa nas receitas de salgados e em recheios de massas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-minas-padrao.webp"},{"url":"/produtos/ola/queijo-minas-padrao-2.webp"}]}'::jsonb,
       112, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-peso-aprox500g', 'Ricota fresca peso aprox.500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-peso-aprox500g.webp',
       '{"id":"ricota-fresca-peso-aprox500g","nome":"Ricota fresca peso aprox.500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-peso-aprox500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/ricota-fresca-peso-aprox500g.webp"},{"url":"/produtos/ola/ricota-fresca-peso-aprox500g-2.webp"}]}'::jsonb,
       113, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-defumada-500g', 'Ricota fresca defumada 500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-defumada-500g.webp',
       '{"id":"ricota-fresca-defumada-500g","nome":"Ricota fresca defumada 500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-defumada-500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/ricota-fresca-defumada-500g.webp"},{"url":"/produtos/ola/ricota-fresca-defumada-500g-2.webp"}]}'::jsonb,
       114, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'ricota-fresca-temperada-500g', 'Ricota fresca temperada 500g', 'Queijos para o dia a dia', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/ricota-fresca-temperada-500g.webp',
       '{"id":"ricota-fresca-temperada-500g","nome":"Ricota fresca temperada 500g","categoria":"Queijos para o dia a dia","icone":"nutrition","img":"/produtos/ola/ricota-fresca-temperada-500g.webp","tipo":"unidade","preco":25,"descricao":"Nossa ricota é o produto que mais surpreende o paladar das pessoas, pois é um queijo super leve, saboroso e macio. Muitas pessoas acabam servindo até mesmo como aperitivo.\nPerfeito para acompanhar seu cafezinho, servir com um docinho e também no preparo de sanduiches.\nÉ aliado da dieta e recomendado por nutricionistass."}'::jsonb,
       '{}'::jsonb,
       115, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
