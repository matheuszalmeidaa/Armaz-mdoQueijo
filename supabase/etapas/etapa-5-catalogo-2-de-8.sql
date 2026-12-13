-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 2 de 8
--
-- Carrega os produtos 30 a 58 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 58 (rodando as partes na ordem).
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

-- Produtos 30 a 58: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'kit-3-sabores-com-ao-vinho-400g', 'Kit 3 sabores com ao vinho 400g', 'Tábua de frios', 'unidade'::tipo_preco, 52::numeric, '/produtos/ola/kit-3-sabores-com-ao-vinho-400g.webp',
       '{"id":"kit-3-sabores-com-ao-vinho-400g","nome":"Kit 3 sabores com ao vinho 400g","categoria":"Tábua de frios","icone":"tapas","img":"/produtos/ola/kit-3-sabores-com-ao-vinho-400g.webp","tipo":"unidade","preco":52,"descricao":"Produzido em Sacramento (MG), na microregião de Araxá, o Queijo J.M. é um verdadeiro queijo artesanal mineiro. 🏆 Ganhador de medalha de ouro no Prêmio do Fromage – França (2021).\n• Meia cura\n• Defumado\n• ao vinho\nUma combinação única de sabores para quem aprecia queijo artesanal de verdade."}'::jsonb,
       '{}'::jsonb,
       29, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'escondidinho-de-carne-de-sol-600g', 'Escondidinho de carne de Sol 600g', 'Congelados', 'unidade'::tipo_preco, 54::numeric, '/produtos/ola/escondidinho-de-carne-de-sol-600g.webp',
       '{"id":"escondidinho-de-carne-de-sol-600g","nome":"Escondidinho de carne de Sol 600g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/escondidinho-de-carne-de-sol-600g.webp","tipo":"unidade","preco":54,"descricao":"ingredientes:\nAipim, carne de sol, cebola, leite , queijo, manteiga e sal\nModo de fazer:\n•Distribua o alimento uniformemente na bandeja.\n•coloque a bandeja no centro da assadeira e coloque para assar sem encostar nas paredes ou porta do forno ;E possível usar duas assadeiras de uma vez dentro da assadeira, sem encostar uma na outra.\nUse luvas térmicas,\nDeixe repousar por dois minutos antes de servir:\n•a tampa não deve ir ao forno\n•Não gratinas"}'::jsonb,
       '{}'::jsonb,
       30, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lasanha-de-frango-500g-zg3w', 'Lasanha de frango 500g', 'Congelados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/lasanha-de-frango-500g-zg3w.webp',
       '{"id":"lasanha-de-frango-500g-zg3w","nome":"Lasanha de frango 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/lasanha-de-frango-500g-zg3w.webp","tipo":"unidade","preco":34,"descricao":"Instruções de uso:\nPreaqueça o forno a 175° por 20 min.\n-Distribua o alimento uniformemente na bandeja;\n-coloque a bandeja no centro de uma assadeira e coloque assar sem encostar nas paredes ou porta do forno:E possível usar duas bandejas de uma vez dentro da assadeira , sem encostar uma na outra\n- Remova a assadeira do forno com a bandeja dentro.\nUse luvas térmicas;\n- Deixe repousar por 2 minutos antes de servir;\n- Tampa não deve ir ao forno;\n- Não gratinar"}'::jsonb,
       '{}'::jsonb,
       31, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'lasanha-de-carne-500g', 'Lasanha de carne 500g', 'Congelados', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/lasanha-de-carne-500g.webp',
       '{"id":"lasanha-de-carne-500g","nome":"Lasanha de carne 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/lasanha-de-carne-500g.webp","tipo":"unidade","preco":34,"descricao":"Instruções de uso:\nPreaqueça o forno a 175° por 20 min.\n-Distribua o alimento uniformemente na bandeja;\n-coloque a bandeja no centro de uma assadeira e coloque assar sem encostar nas paredes ou porta do forno:E possível usar duas bandejas de uma vez dentro da assadeira , sem encostar uma na outra\n- Remova a assadeira do forno com a bandeja dentro.\nUse luvas térmicas;\n- Deixe repousar por 2 minutos antes de servir;\n- Tampa não deve ir ao forno;\n- Não gratinar"}'::jsonb,
       '{}'::jsonb,
       32, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'catado-de-aratu', 'Catado de Aratú', 'Congelados', 'unidade'::tipo_preco, 95::numeric, '/produtos/ola/catado-de-aratu.webp',
       '{"id":"catado-de-aratu","nome":"Catado de Aratú","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/catado-de-aratu.webp","tipo":"unidade","preco":95,"descricao":"ingredientes:\ncatado de aratu\ncebola\ntomate\nleite de coco\ndendê\ncheiro verde e sal"}'::jsonb,
       '{}'::jsonb,
       33, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'quibe-para-airfryer-500g', 'Quibe para Airfryer 500g', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/quibe-para-airfryer-500g.webp',
       '{"id":"quibe-para-airfryer-500g","nome":"Quibe para Airfryer 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/quibe-para-airfryer-500g.webp","tipo":"unidade","preco":47,"descricao":"ingredientes:\nTriguilho, carne bovina, cebola, cheiro verde, azeite de oliva e sal\nPreparo:\nainda congelado colocar na airfryer com temperatura 200° por min.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/quibe-para-airfryer-500g.webp"},{"url":"/produtos/ola/quibe-para-airfryer-500g-2.webp"}]}'::jsonb,
       34, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-calabresa-c-limao-siciliano', 'Pizza calabresa c/ limão siciliano', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-calabresa-c-limao-siciliano.webp',
       '{"id":"pizza-calabresa-c-limao-siciliano","nome":"Pizza calabresa c/ limão siciliano","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-calabresa-c-limao-siciliano.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Calabresa com limão siciliano\n\ningredientes:\nfarinha de trigo, queijo artesanal, calabresa, cebola, raspa de limão siciliano, azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       35, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-carne-do-sol-com-banana-terra', 'Pizza .carne do sol com banana terra', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-carne-do-sol-com-banana-terra.webp',
       '{"id":"pizza-carne-do-sol-com-banana-terra","nome":"Pizza .carne do sol com banana terra","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-carne-do-sol-com-banana-terra.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: carne do sol com banana da terra\n\ningredientes:\nfarinha de trigo, queijo artesanal, carne do sol, banana da terra, cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       36, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-frango-com-gorgonzola', 'Pizza frango com gorgonzola', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-frango-com-gorgonzola.webp',
       '{"id":"pizza-frango-com-gorgonzola","nome":"Pizza frango com gorgonzola","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-frango-com-gorgonzola.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: frango com gorgonzola\n\ningredientes:\nfarinha de trigo, queijo artesanal, frango, milho, gorgonzola , cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       37, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pizza-peito-de-peru-com-alho-poro', 'Pizza peito de peru com alho poró', 'Congelados', 'unidade'::tipo_preco, 75::numeric, '/produtos/ola/pizza-peito-de-peru-com-alho-poro.webp',
       '{"id":"pizza-peito-de-peru-com-alho-poro","nome":"Pizza peito de peru com alho poró","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/pizza-peito-de-peru-com-alho-poro.webp","tipo":"unidade","preco":75,"descricao":"Pizza Napolitana com massa de longa fermentação\nsabor:\n😋Sabor: frango com gorgonzola\n\ningredientes:\nfarinha de trigo, queijo artesanal, feito de perú com alho porò e bacon, cebola, , azeite, molho de tomate e sal .\nModo de preparo:\n1- aguarde descongelar completamente\n2- pré aqueçer o forno com temperatura 200° por 10 min.\n3- retirar da embalagem e colocar mina forna de alumínio:\n-4- levar ao forno já aquecido até i queijo derreter ou gratinar."}'::jsonb,
       '{}'::jsonb,
       38, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caipim-camarao-com-cream-cheese-va8a', 'C.Aipim Camarão com cream cheese', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp',
       '{"id":"caipim-camarao-com-cream-cheese-va8a","nome":"C.Aipim Camarão com cream cheese","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp","tipo":"unidade","preco":47,"descricao":"Copinho de Aipim recheado Camarão com cream cheese\nAlém de prático e deliciosos, os copinhos são feitos de \"Puro \"aipim\"? é isso mesmo ,só leva aipim,manteiga e são na massa!!\ncontém 12 copinhos.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a.webp"},{"url":"/produtos/ola/caipim-camarao-com-cream-cheese-va8a-2.webp"}]}'::jsonb,
       39, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caipim-file-mignon-molho-gorgonzola-xk9o', 'C.Aipim filé mignon molho gorgonzola', 'Congelados', 'unidade'::tipo_preco, 47::numeric, '/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp',
       '{"id":"caipim-file-mignon-molho-gorgonzola-xk9o","nome":"C.Aipim filé mignon molho gorgonzola","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp","tipo":"unidade","preco":47,"descricao":"Copinho de Aipim recheado Filé Mignon com molho de Gorgonzola\nAlém de prático e deliciosos, os copinhos são feitos de \"Puro \"aipim\"? é isso mesmo ,só leva aipim,manteiga e são na massa!!\ncontém 12 copinhos."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o.webp"},{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o-2.webp"},{"url":"/produtos/ola/caipim-file-mignon-molho-gorgonzola-xk9o-3.webp"}]}'::jsonb,
       40, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'caldo-carne-do-sol-com-aipim-500g', 'Caldo carne do Sol com aipim 500g', 'Congelados', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/caldo-carne-do-sol-com-aipim-500g.webp',
       '{"id":"caldo-carne-do-sol-com-aipim-500g","nome":"Caldo carne do Sol com aipim 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/caldo-carne-do-sol-com-aipim-500g.webp","tipo":"unidade","preco":32,"descricao":"Ingredientes:\nAipim, carne, cebola, pimentão, alho, cheiro verde e sal."}'::jsonb,
       '{}'::jsonb,
       41, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'creme-de-cabotia-com-gengibre-500g', 'Creme de Cabotia com gengibre 500g', 'Congelados', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/creme-de-cabotia-com-gengibre-500g.webp',
       '{"id":"creme-de-cabotia-com-gengibre-500g","nome":"Creme de Cabotia com gengibre 500g","categoria":"Congelados","icone":"ac_unit","img":"/produtos/ola/creme-de-cabotia-com-gengibre-500g.webp","tipo":"unidade","preco":30,"descricao":"Ingredientes:\nAbóbora cabotià, leite coco, cebola , azeite oliva, alho, gengibre, curcuma e sal."}'::jsonb,
       '{}'::jsonb,
       42, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-jordao-pasta-mole-0300g', 'Queijo Jordão Pasta Mole 0,300g', 'Queijo casca florida', 'unidade'::tipo_preco, 78::numeric, '/produtos/ola/queijo-jordao-pasta-mole-0300g.webp',
       '{"id":"queijo-jordao-pasta-mole-0300g","nome":"Queijo Jordão Pasta Mole 0,300g","categoria":"Queijo casca florida","icone":"nutrition","img":"/produtos/ola/queijo-jordao-pasta-mole-0300g.webp","tipo":"unidade","preco":78,"descricao":"Queijo do Jordão pasta mole\nProduzido por família portuguesa e inspirado no queijo Serra da estrela de Portugal\n porém com leite de vaca Jersey e Brasileiro\n\nPossui uma massa cremosa e amanteigada por dentro\nSendo excelente para consumir ele com torradas e entre outros\n\nIdeal para corte dele seria retirar a tampa do queijo fazendo assim estilo uma panela e não cortar em fatias\n\nPeso em torno de 370 a 420 gramas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/queijo-jordao-pasta-mole-0300g.webp"},{"url":"/produtos/ola/queijo-jordao-pasta-mole-0300g-2.webp"}]}'::jsonb,
       43, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'torradas-super-finas-44g', 'Torradas Super finas 44g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/torradas-super-finas-44g.webp',
       '{"id":"torradas-super-finas-44g","nome":"Torradas Super finas 44g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/torradas-super-finas-44g.webp","tipo":"unidade","preco":15,"descricao":"Poucos alimentos combinam tão bem com queijos como pães e torradas. Mas o queijo deve brilhar e o pão ou a torrada devem ser coadjuvantes, sem mascarar ou se sobrepor ao sabor dos queijos. Pensando nisso lançamos as torradas super finas Vermont, formando uma base delicada e na medida para uma deliciosa degustação de queijos e patês."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/torradas-super-finas-44g.webp"},{"url":"/produtos/ola/torradas-super-finas-44g-2.webp"}]}'::jsonb,
       44, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'palitos-crocantes-grissini-90g', 'Palitos crocantes Grissini 90g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/palitos-crocantes-grissini-90g.webp',
       '{"id":"palitos-crocantes-grissini-90g","nome":"Palitos crocantes Grissini 90g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/palitos-crocantes-grissini-90g.webp","tipo":"unidade","preco":20,"descricao":"Os grissini são palitos finos e crocantes, perfeitos para acompanhar queijos cremosos e compor tábuas de aperitivos com elegância e sabor.Leves, possuem textura crocante e sabor suave, que harmoniza perfeitamente com diferentes tipos de queijos .Ideal para servir em momentos especiais,receber amigos ou completar uma tábua de e frios ."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/palitos-crocantes-grissini-90g.webp"},{"url":"/produtos/ola/palitos-crocantes-grissini-90g-2.webp"}]}'::jsonb,
       45, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canudinhos-200g-de-35-a-40-unid', 'Canudinhos 200g de 35 a 40 unid', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 30::numeric, '/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp',
       '{"id":"canudinhos-200g-de-35-a-40-unid","nome":"Canudinhos 200g de 35 a 40 unid","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp","tipo":"unidade","preco":30,"descricao":"você já experimentou a crocância irresistível dos nossos canudinhos?feito com ingredientes selecionados eles são perfeitos para qualquer momento!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid.webp"},{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid-2.webp"},{"url":"/produtos/ola/canudinhos-200g-de-35-a-40-unid-3.webp"}]}'::jsonb,
       46, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'risoto-pomodori-200g', 'Risoto Pomodori. 200g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/risoto-pomodori-200g.webp',
       '{"id":"risoto-pomodori-200g","nome":"Risoto Pomodori. 200g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/risoto-pomodori-200g.webp","tipo":"unidade","preco":36,"descricao":". O preparo é super simples refogue no azeite ou manteiga, acrescente vinho branco ( opcional ) , adicione agua quente aos poucos mexendo sempre, ate adquirir o ponto desejado .Acerte o sal a gosto . Acrescente queijo se desejar . Pronto em aprox 20 minutinhos. Ingredientes : Arroz arbóreo, tomate seco , castanha de caju, cebola desidratada, alho poro desidratado, cenoura em flocos, alho em flocos, sal rosa, louro folha e cravo da índia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/risoto-pomodori-200g.webp"},{"url":"/produtos/ola/risoto-pomodori-200g-2.webp"}]}'::jsonb,
       47, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'risoto-cogumelos-200g', 'Risoto Cogumelos. 200g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/risoto-cogumelos-200g.webp',
       '{"id":"risoto-cogumelos-200g","nome":"Risoto Cogumelos. 200g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/risoto-cogumelos-200g.webp","tipo":"unidade","preco":36,"descricao":".O preparo é super simples refogue no azeite ou manteiga, acrescente vinho branco ( opcional ) , adicione agua quente aos poucos mexendo sempre, ate adquirir o ponto desejado .Acerte o sal a gosto . Acrescente queijo se desejar . Pronto em aprox 20 minutinhos. Ingredientes : Arroz arbóreo, funghi secchi, shitake secchi, cebola desidratada, alho poro desidratado, cenoura em flocos, alho em flocos, sal rosa, louro folha e cravo da índia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/risoto-cogumelos-200g.webp"},{"url":"/produtos/ola/risoto-cogumelos-200g-2.webp"}]}'::jsonb,
       48, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tostata-de-tomate-seco-180g', 'Tostata de tomate seco 180g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/tostata-de-tomate-seco-180g.webp',
       '{"id":"tostata-de-tomate-seco-180g","nome":"Tostata de tomate seco 180g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/tostata-de-tomate-seco-180g.webp","tipo":"unidade","preco":32,"descricao":"Imagine fatias\nde pão cuidadosamente selecionadas, tostadas à perfeição, cobertas por uma generosa camada de\ntomates frescos picados, temperados com azeite extra virgem, e um toque de sal e pimenta.\nAo morder essa delícia, você será transportado para um campo italiano banhado pelo sol, onde os\nsabores frescos e vibrantes dos tomates se unem à crocante do pão, criando uma explosão de sabor\nautêntico e irresistível. Ideal para quem aprecia a simplicidade e a tradição da culinária italiana"}'::jsonb,
       '{}'::jsonb,
       49, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-puro', 'Provolone Desidratado Puro', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-puro.webp',
       '{"id":"provolone-desidratado-puro","nome":"Provolone Desidratado Puro","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-puro.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia 160 gramas em torno\nacaba sendo difícil comer 1 só"}'::jsonb,
       '{}'::jsonb,
       50, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-c-goiabada', 'Provolone Desidratado c/ Goiabada', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/provolone-desidratado-c-goiabada.webp',
       '{"id":"provolone-desidratado-c-goiabada","nome":"Provolone Desidratado c/ Goiabada","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-c-goiabada.webp","tipo":"unidade","preco":35,"descricao":"é composto de duas rodelas de queijo provolone desidratadas recheadas no meio com doce de goiabada para comer de lanchinho, para matar a vontade de um doce ou apenas para petiscar.\numa mistura de sabores ! Salgado e doce\ntrazendo uma harmonia e baixando o teor de sal do provolone\ndifícil comer um só\n\nem torno de 360 gramas","esgotado":true}'::jsonb,
       '{}'::jsonb,
       51, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-gouda', 'Provolone Desidratado Gouda', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-gouda.webp',
       '{"id":"provolone-desidratado-gouda","nome":"Provolone Desidratado Gouda","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-gouda.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia\nacaba sendo difícil comer 1 só\n\n160 gramas em torno","esgotado":true}'::jsonb,
       '{}'::jsonb,
       52, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-reino', 'Provolone Desidratado Reino', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-reino.webp',
       '{"id":"provolone-desidratado-reino","nome":"Provolone Desidratado Reino","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/provolone-desidratado-reino.webp","tipo":"unidade","preco":25,"descricao":"Queijo Provolone desidratado é uma excelente maneira de snack\nainda mais com uma geleia\nacaba sendo difícil comer 1 só\n\n160 gramas em torno","esgotado":true}'::jsonb,
       '{}'::jsonb,
       53, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-sabor-pim120g', 'Pururuca sabor pim120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-sabor-pim120g.webp',
       '{"id":"pururuca-sabor-pim120g","nome":"Pururuca sabor pim120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-sabor-pim120g.webp","tipo":"unidade","preco":20}'::jsonb,
       '{}'::jsonb,
       54, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-tradicional-120g', 'Pururuca tradicional 120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-tradicional-120g.webp',
       '{"id":"pururuca-tradicional-120g","nome":"Pururuca tradicional 120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-tradicional-120g.webp","tipo":"unidade","preco":20,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       55, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pururuca-limao-l-120g', 'Pururuca limão l 120g', 'Desidratados, grissini e risoto', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/pururuca-limao-l-120g.webp',
       '{"id":"pururuca-limao-l-120g","nome":"Pururuca limão l 120g","categoria":"Desidratados, grissini e risoto","icone":"grain","img":"/produtos/ola/pururuca-limao-l-120g.webp","tipo":"unidade","preco":20,"esgotado":true}'::jsonb,
       '{}'::jsonb,
       56, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'burrata-de-vaca', 'Burrata de Vaca', 'Trufados, patês e manteigas', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/burrata-de-vaca.webp',
       '{"id":"burrata-de-vaca","nome":"Burrata de Vaca","categoria":"Trufados, patês e manteigas","icone":"breakfast_dining","img":"/produtos/ola/burrata-de-vaca.webp","tipo":"unidade","preco":40,"descricao":"A burrata é um tipo de queijo desenvolvido na Itália, no século XX. Se parece com um queijo mussarela fresco com um recheio cremoso, que se assemelha mais à uma coalhada maravilhosa\nEssa receita foi criada como uma estratégia para minimizar o desperdício de alimentos no processo de fabricação de queijos, na cidade de Andria, Itália"}'::jsonb,
       '{}'::jsonb,
       57, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
