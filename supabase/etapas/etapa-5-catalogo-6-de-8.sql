-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 6 de 8
--
-- Carrega os produtos 146 a 174 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 174 (rodando as partes na ordem).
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

-- Produtos 146 a 174: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-peso-900g', 'Canastra Capão Grande peso 900g', 'Zero lactose', 'unidade'::tipo_preco, 138::numeric, '/produtos/ola/canastra-capao-grande-peso-900g.webp',
       '{"id":"canastra-capao-grande-peso-900g","nome":"Canastra Capão Grande peso 900g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/canastra-capao-grande-peso-900g.webp","tipo":"unidade","preco":138,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-peso-900g.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-900g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-peso-900g-3.webp"}]}'::jsonb,
       145, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'canastra-capao-grande-frac-450g', 'Canastra Capão Grande frac 450g', 'Zero lactose', 'unidade'::tipo_preco, 72::numeric, '/produtos/ola/canastra-capao-grande-frac-450g.webp',
       '{"id":"canastra-capao-grande-frac-450g","nome":"Canastra Capão Grande frac 450g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/canastra-capao-grande-frac-450g.webp","tipo":"unidade","preco":72,"descricao":"O Queijo Capão Grande é produzido por Carlos Henrique Soares, na Fazenda Capão Grande, na região da Serra da Canastra, em São Roque de Minas-MG.\nOs Queijos da Fazenda Capão Grande são produzidos desde 1944, mantendo sempre a tradição de serem fabricados com Leite Cru de Gado criado livre no pasto, sal na medida, pingo e coalho, ou seja, sem nenhum aditivo ou conservante.\nEsse queijn Canastra apresenta casca lisa amarela, consistência externa firme, e o interior super macio Possui um sabor suav"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/canastra-capao-grande-frac-450g.webp"},{"url":"/produtos/ola/canastra-capao-grande-frac-450g-2.webp"},{"url":"/produtos/ola/canastra-capao-grande-frac-450g-3.webp"}]}'::jsonb,
       146, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'queijo-tradicional-lininho-zero-lact', 'Queijo tradicional Lininho ZERO LACT', 'Zero lactose', 'unidade'::tipo_preco, 55::numeric, '/produtos/ola/queijo-tradicional-lininho-zero-lact.webp',
       '{"id":"queijo-tradicional-lininho-zero-lact","nome":"Queijo tradicional Lininho ZERO LACT","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/queijo-tradicional-lininho-zero-lact.webp","tipo":"unidade","preco":55,"descricao":"O Queijo Lininho é produzido de forma artesanal, seguindo as técnicas tradicionais que garantem um sabor autêntico e uma textura única. O leite A2, utilizado em sua produção, é conhecido por ser mais fácil de digerir e por trazer benefícios para quem tem sensibilidade ao leite comum. Além disso, é completamente livre de lactose, tornando-o ideal para pessoas com intolerância ou para quem prefere uma alimentação sem lactose.","esgotado":true}'::jsonb,
       '{}'::jsonb,
       147, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-zero-lactose-550g', 'Minas Padrão Zero Lactose 550g', 'Zero lactose', 'unidade'::tipo_preco, 65::numeric, '/produtos/ola/minas-padrao-zero-lactose-550g.webp',
       '{"id":"minas-padrao-zero-lactose-550g","nome":"Minas Padrão Zero Lactose 550g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/minas-padrao-zero-lactose-550g.webp","tipo":"unidade","preco":65,"descricao":"Produzido com leite integral e com um fermento especial. Maturado e com sabor e textura marcantes, e o melhor, 0% de lactose!\nPerfeito para seu café da manhã e dietas com restrições à lactose\n\nMedalha de ouro na Expo Queijo Araxá Internacional\nPeso em torno de 600 gramas"}'::jsonb,
       '{}'::jsonb,
       148, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mussarela-zero-lactose-500g', 'Mussarela Zero Lactose 500g', 'Zero lactose', 'unidade'::tipo_preco, 60::numeric, '/produtos/ola/mussarela-zero-lactose-500g.webp',
       '{"id":"mussarela-zero-lactose-500g","nome":"Mussarela Zero Lactose 500g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/mussarela-zero-lactose-500g.webp","tipo":"unidade","preco":60,"descricao":"Em formato de barra, ideal para lanches rápidos e dietas com restrições à lactose\nzero lactose porém com muito sabor envolvido\npeso em torno de 500 a 550 gramas"}'::jsonb,
       '{}'::jsonb,
       149, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'minas-padrao-zero-lactose-400g', 'Minas padrão zero lactose 400g', 'Zero lactose', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/minas-padrao-zero-lactose-400g.webp',
       '{"id":"minas-padrao-zero-lactose-400g","nome":"Minas padrão zero lactose 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/minas-padrao-zero-lactose-400g.webp","tipo":"unidade","preco":48,"descricao":"O queijo Minas Padrão Zero Lactose Paladar de Minas, é a opção de queijo tradicional para aqueles com dieta com restrição de lactose. Ideal para consumo puro, mas também pode ser usado como acompanhamento de doces ou em receitas"}'::jsonb,
       '{}'::jsonb,
       150, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-zero-lactose-400g', 'Doce de Leite zero lactose 400g', 'Zero lactose', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-de-leite-zero-lactose-400g.webp',
       '{"id":"doce-de-leite-zero-lactose-400g","nome":"Doce de Leite zero lactose 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/doce-de-leite-zero-lactose-400g.webp","tipo":"unidade","preco":45,"descricao":"O doce leite zero lactose BLU foi feito pensando em você que tem intolerância e não vive sem o seu docinho!\nEm seus ingredientes possui a enzima lactase que ajuda na digestão da lactose."}'::jsonb,
       '{}'::jsonb,
       151, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'meia-cura-zero-lactose-aprox-400g', 'Meia Cura zero lactose aprox. 400g', 'Zero lactose', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp',
       '{"id":"meia-cura-zero-lactose-aprox-400g","nome":"Meia Cura zero lactose aprox. 400g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp","tipo":"unidade","preco":45,"descricao":"O queijo Meia Cura Zero Lactose Paladar de Minas, é a opção de queijo tradicional para aqueles com dieta com restrição de lactose. Ideal para consumo puro, mas também pode ser usado como acompanhamento de doces ou em receitas.","esgotado":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/meia-cura-zero-lactose-aprox-400g.webp"},{"url":"/produtos/ola/meia-cura-zero-lactose-aprox-400g-2.webp"}]}'::jsonb,
       152, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'provolone-desidratado-zero-lactose', 'Provolone Desidratado Zero Lactose', 'Zero lactose', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/provolone-desidratado-zero-lactose.webp',
       '{"id":"provolone-desidratado-zero-lactose","nome":"Provolone Desidratado Zero Lactose","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/provolone-desidratado-zero-lactose.webp","tipo":"unidade","preco":25,"descricao":"Chips de Provolone da Serra da Canastra desidratado\nporem sem lactose para quem tem restrição\npara comer sem preocupação\npeso em torno de 150 gramas"}'::jsonb,
       '{}'::jsonb,
       153, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'requeijao-cremoso-zero-lactose', 'Requeijão cremoso zero lactose', 'Zero lactose', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/requeijao-cremoso-zero-lactose.webp',
       '{"id":"requeijao-cremoso-zero-lactose","nome":"Requeijão cremoso zero lactose","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/requeijao-cremoso-zero-lactose.webp","tipo":"unidade","preco":32,"descricao":"Requeijão cremoso Bom da Fazenda zero lactose\nPote com 400grs"}'::jsonb,
       '{}'::jsonb,
       154, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'manteiga-com-sal-zero-lactose-200g', 'Manteiga com sal zero lactose 200g', 'Zero lactose', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp',
       '{"id":"manteiga-com-sal-zero-lactose-200g","nome":"Manteiga com sal zero lactose 200g","categoria":"Zero lactose","icone":"eco","img":"/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp","tipo":"unidade","preco":36,"descricao":"A Manteiga Real Zero Lactose é produzida em Varginha, Minas Gerais, com ingredientes selecionados que preservam o sabor autêntico da manteiga tradicional em uma versão sem lactose.\nProduzida apenas com creme de leite pasteurizado. Apresenta textura cremosa, sabor marcante e equilibrado, ideal para acompanhar pães, torradas, receitas e preparações do dia a dia."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/manteiga-com-sal-zero-lactose-200g.webp"},{"url":"/produtos/ola/manteiga-com-sal-zero-lactose-200g-2.webp"}]}'::jsonb,
       155, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-vicosa-zero-zero-400g', 'Doce leite viçosa zero zero 400g', 'Zero açúcar e zero lactose', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp',
       '{"id":"doce-leite-vicosa-zero-zero-400g","nome":"Doce leite viçosa zero zero 400g","categoria":"Zero açúcar e zero lactose","icone":"eco","img":"/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp","tipo":"unidade","preco":48,"descricao":"Doce de Leite Viçosa Zero 400g Sem Açúcar e Sem Lactose Original Apresentamos o Doce de Leite Viçosa Zero, desenvolvido para quem busca uma alternativa sem adição de açúcar e sem lactose, sem abrir mão do sabor tradicional que tornou a marca uma referência nacional. Agora você pode aproveitar o verdadeiro doce de leite Viçosa com a mesma cremosidade, textura e qualidade reconhecida, em uma versão pensada para atender necessidades alimentares específicas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-vicosa-zero-zero-400g.webp"},{"url":"/produtos/ola/doce-leite-vicosa-zero-zero-400g-2.webp"}]}'::jsonb,
       156, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-sem-adicao-de-acucar', 'Goiabada Zelia sem adição de açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 40::numeric, '/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp',
       '{"id":"goiabada-zelia-sem-adicao-de-acucar","nome":"Goiabada Zelia sem adição de açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp","tipo":"unidade","preco":40,"descricao":"Goiabada Zélia Cascão Cremosa Zero Açúcar – Tradição mineira desde 1950\n\nDireto de Ponte Nova, Minas Gerais, a Goiabada Zélia Cascão Cremosa é um clássico reinventado para quem busca o sabor verdadeiro da fruta, mas sem abrir mão de cuidar da saúde. Feita com goiabas selecionadas e a tradição de uma receita familiar que atravessa gerações desde 1950, ela entrega o doce mais mineiro de todos com apenas o açúcar natural da fruta.\n\n✨ Zero açúcar adicionado. Zero corantes. 100% sabor.\nCada"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar.webp"},{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar-2.webp"},{"url":"/produtos/ola/goiabada-zelia-sem-adicao-de-acucar-3.webp"}]}'::jsonb,
       157, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-damasco-c-laranja-zero-acucar', 'Geleia Damasco c laranja zero açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 39::numeric, '/produtos/ola/geleia-damasco-c-laranja-zero-acucar.webp',
       '{"id":"geleia-damasco-c-laranja-zero-acucar","nome":"Geleia Damasco c laranja zero açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-damasco-c-laranja-zero-acucar.webp","tipo":"unidade","preco":39,"descricao":"Essa geleia foi elaborada para pessoas que estão em processo ou já eliminara o açúcar da alimentação, pois ela só tem o açúcar proveniente das frutas em sua composição. Por isso seu sabor é suave, ressaltando bem o damasco e com um toque sutil de canela. Ideal para acompanhar pães, iogurtes, drinks e também faz uma excelente harmonização com bacon e outras carnes suínas."}'::jsonb,
       '{}'::jsonb,
       158, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-goiaba-zero-acucar', 'Geleia de Goiaba Zero Açúcar', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-de-goiaba-zero-acucar.webp',
       '{"id":"geleia-de-goiaba-zero-acucar","nome":"Geleia de Goiaba Zero Açúcar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-goiaba-zero-acucar.webp","tipo":"unidade","preco":28,"descricao":"Pote contém 200 gramas\nZero adição de açúcares\nfeito em Minas Gerais"}'::jsonb,
       '{}'::jsonb,
       159, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-zero-acucar-210g', 'Doce de Leite Zero Açúcar 210g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-de-leite-zero-acucar-210g.webp',
       '{"id":"doce-de-leite-zero-acucar-210g","nome":"Doce de Leite Zero Açúcar 210g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-de-leite-zero-acucar-210g.webp","tipo":"unidade","preco":28,"descricao":"O Doce de Leite Zero Açúcar é uma opção deliciosa e saudável para quem deseja controlar a ingestão de açúcar na dieta, pode ser consumido por pessoas que possuem restrições alimentares, como diabéticos. Ele pode ser utilizado em diversas receitas, como cobertura de bolos e tortas, recheio de pães de queijo e acompanhamento de frutas."}'::jsonb,
       '{}'::jsonb,
       160, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-zero-adicao-acuc', 'Doce Leite zero adição açúc', 'Zero açúcar', 'unidade'::tipo_preco, 45::numeric, '/produtos/ola/doce-leite-zero-adicao-acuc.webp',
       '{"id":"doce-leite-zero-adicao-acuc","nome":"Doce Leite zero adição açúc","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-leite-zero-adicao-acuc.webp","tipo":"unidade","preco":45,"descricao":"Doce de leite Blu zero adição de açúcar deixa seus dias mais doces, de forma leve, com sua fórmula sem açúcar, sem aditivos e sem conservantes.\nNosso doce é 100% artesanal, da Fazenda para sua mesa!!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-zero-adicao-acuc.webp"},{"url":"/produtos/ola/doce-leite-zero-adicao-acuc-2.webp"}]}'::jsonb,
       161, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bananada-zelia-s-adicao-acucar-250g', 'Bananada Zélia s/ adição açúcar 250g', 'Zero açúcar', 'unidade'::tipo_preco, 25::numeric, '/produtos/ola/bananada-zelia-s-adicao-acucar-250g.webp',
       '{"id":"bananada-zelia-s-adicao-acucar-250g","nome":"Bananada Zélia s/ adição açúcar 250g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/bananada-zelia-s-adicao-acucar-250g.webp","tipo":"unidade","preco":25,"descricao":"Bananada da Zélia, a receita da família mineira❤️"}'::jsonb,
       '{}'::jsonb,
       162, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-c-ameixa-zero-acucar-210', 'Doce leite c/ ameixa Zero Açúcar 210', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp',
       '{"id":"doce-leite-c-ameixa-zero-acucar-210","nome":"Doce leite c/ ameixa Zero Açúcar 210","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp","tipo":"unidade","preco":28,"descricao":"Desfrute da incrível combinação do tradicional doce de leite com a doçura suculenta da ameixa na versão dietética de alta qualidade. Apresentamos o Doce de Leite com Ameixa Diet SÃO LOURENÇO, uma opção irresistível para quem busca equilíbrio sem abrir mão do sabor autêntico.\n\nInformações Importantes:\n\nIdeal para quem busca uma alternativa de indulgência sem açúcares adicionados, o Doce de Leite com Ameixa Diet SÃO LOURENÇO"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210.webp"},{"url":"/produtos/ola/doce-leite-c-ameixa-zero-acucar-210-2.webp"}]}'::jsonb,
       163, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-goiaba-zero-acucar-200g', 'Geleia de goiaba Zero Açúcar 200g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-de-goiaba-zero-acucar-200g.webp',
       '{"id":"geleia-de-goiaba-zero-acucar-200g","nome":"Geleia de goiaba Zero Açúcar 200g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-goiaba-zero-acucar-200g.webp","tipo":"unidade","preco":28,"descricao":"PESO: 200g\n\nIngredientes: Polpa de goiaba; Edulcorantes Sorbitol e Sucralose; Estabilizante Pectina cítrica; Acidulante Ácido Citrico e Conservador: Sorbato de potássio.\n\nVEGANO. NÃO CONTÉM GLÚTEN. ZERO ADIÇÃO DE AÇÚCARES\n\nContém açúcares próprios dos ingredientes."}'::jsonb,
       '{}'::jsonb,
       164, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-amora-zero-adicao-acucar-200g', 'Geleia amora Zero adição açucar 200g', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-amora-zero-adicao-acucar-200g.webp',
       '{"id":"geleia-amora-zero-adicao-acucar-200g","nome":"Geleia amora Zero adição açucar 200g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-amora-zero-adicao-acucar-200g.webp","tipo":"unidade","preco":28,"descricao":"A Geleia Diet Amora da marca São Lourenço é a escolha ideal para quem quer desfrutar de um saboroso e saudável café da manhã. Com sua fórmula dietética, ela é produzida sem a adição de açúcares, tornando-se uma opção saudável e deliciosa para incluir em sua dieta.\n\nA Geleia Diet da marca São Lourenço é versátil e pode ser utilizada em diversas receitas, como em torradas, pães ou como recheio de bolos e tortas. Além disso, ela é fácil de usar e pode ser armazenada por muito tempo, g","esgotado":true}'::jsonb,
       '{}'::jsonb,
       165, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-morango-zero-adicao-acucar', 'Geleia morango Zero adição açucar', 'Zero açúcar', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/geleia-morango-zero-adicao-acucar.webp',
       '{"id":"geleia-morango-zero-adicao-acucar","nome":"Geleia morango Zero adição açucar","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-morango-zero-adicao-acucar.webp","tipo":"unidade","preco":28,"descricao":"Apresentamos a Geleia Diet de Morango SÃO LOURENÇO 200g – uma opção deliciosa e saudável para quem não quer abrir mão do sabor e se preocupa com uma dieta equilibrada. Feita com polpa de morango de alta qualidade e adoçantes naturais, como sorbitol e sucralose, essa geleia é perfeita para quem busca um produto sem adição de açúcares. Com uma textura leve e sabor irresistível, ela é ideal para acompanhar torradas, pães ou ser usada em receitas de sobremesas."}'::jsonb,
       '{}'::jsonb,
       166, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'geleia-de-uva-220g', 'Geleia de uva 220g', 'Zero açúcar', 'unidade'::tipo_preco, 32::numeric, '/produtos/ola/geleia-de-uva-220g.webp',
       '{"id":"geleia-de-uva-220g","nome":"Geleia de uva 220g","categoria":"Zero açúcar","icone":"eco","img":"/produtos/ola/geleia-de-uva-220g.webp","tipo":"unidade","preco":32,"descricao":"Elaborada através da concentração de uvas frescas e maduras, selecionadas manualmente em dois estágios, na colheita e na esteira de classificação, a geleia recebe em sua formulação suco de maçã concentrado, sendo este o responsável pela doçura do produto. Mantendo as características das frutas frescas, possui um alto padrão qualitativo, sem adição de conservantes nem sacarose (açúcar)."}'::jsonb,
       '{}'::jsonb,
       167, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-de-queijo-canastra-1kg', 'Pão de Queijo Canastra 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/pao-de-queijo-canastra-1kg.webp',
       '{"id":"pao-de-queijo-canastra-1kg","nome":"Pão de Queijo Canastra 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-de-queijo-canastra-1kg.webp","tipo":"unidade","preco":34,"descricao":"Diretamente da Serra da Canastra, esse pão de queijo é feito com o legítimo queijo Canastra, trazendo aquele sabor marcante e inconfundível que conquista à primeira mordida. A casquinha crocante por fora, combinada com um interior macio e cheio de sabor. Produzido artesanalmente com ingredientes especiais como: ovo caipira e queijo Canastra"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pao-de-queijo-canastra-1kg.webp"},{"url":"/produtos/ola/pao-de-queijo-canastra-1kg-2.webp"}]}'::jsonb,
       168, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-recheado-requeijao500g', 'Pão Queijo recheado requeijão500g', 'Pão de queijo', 'unidade'::tipo_preco, 18::numeric, '/produtos/ola/pao-queijo-recheado-requeijao500g.webp',
       '{"id":"pao-queijo-recheado-requeijao500g","nome":"Pão Queijo recheado requeijão500g","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-recheado-requeijao500g.webp","tipo":"unidade","preco":18,"descricao":"Pão de queijo recheado\ncom requeijão.\nO que é bom ainda por melhorar...."}'::jsonb,
       '{}'::jsonb,
       169, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-empanado-parmesao', 'Pão queijo empanado parmesão', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/pao-queijo-empanado-parmesao.webp',
       '{"id":"pao-queijo-empanado-parmesao","nome":"Pão queijo empanado parmesão","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-empanado-parmesao.webp","tipo":"unidade","preco":36,"descricao":"peso 800g\nProduzido com ingredientes de qualidade e a tradicional receita mineira, esse pão de queijo empanado no parmesão\nCrocante por fora, macio por dentro e com aquele gostinho de queijo que todo mundo adora, ele é ideal para o café da manhã, o lanche da tarde ou qualquer pausa que mereça um mimo especial."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/pao-queijo-empanado-parmesao.webp"},{"url":"/produtos/ola/pao-queijo-empanado-parmesao-2.webp"}]}'::jsonb,
       170, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'biscoito-chipa-3-queijos-800g', 'Biscoito Chipa 3 queijos 800g', 'Pão de queijo', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/biscoito-chipa-3-queijos-800g.webp',
       '{"id":"biscoito-chipa-3-queijos-800g","nome":"Biscoito Chipa 3 queijos 800g","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/biscoito-chipa-3-queijos-800g.webp","tipo":"unidade","preco":34,"descricao":"Descubra o sabor autêntico da chipa de queijo artesanal da Serra da Canastra\nCrocante por fora e macio por dentro .\nCombinação perfeita entre queijo Canastra provolone e parmesão.\n Ideal para quem valoriza o gostinho caseiro e a tradição mineira."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/biscoito-chipa-3-queijos-800g.webp"},{"url":"/produtos/ola/biscoito-chipa-3-queijos-800g-2.webp"}]}'::jsonb,
       171, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-gourmet-xodo-1kg', 'Pão Queijo Gourmet Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/pao-queijo-gourmet-xodo-1kg.webp',
       '{"id":"pao-queijo-gourmet-xodo-1kg","nome":"Pão Queijo Gourmet Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-gourmet-xodo-1kg.webp","tipo":"unidade","preco":38,"descricao":"O Pão de Queijo Gourmet* *Xodó de Minas é uma versão premium do nosso clássico mineiro.Feito com ingredientes selecionados e uma receita exclusiva, ele oferece um sabor refinado e uma textura equilibrada, extremamente crocante por fora e macio por dentro."}'::jsonb,
       '{}'::jsonb,
       172, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijo-recheado-requeijao-xodo-1kg', 'Pão Queijo Recheado Requeijão Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 46::numeric, '/produtos/ola/pao-queijo-recheado-requeijao-xodo-1kg.webp',
       '{"id":"pao-queijo-recheado-requeijao-xodo-1kg","nome":"Pão Queijo Recheado Requeijão Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijo-recheado-requeijao-xodo-1kg.webp","tipo":"unidade","preco":46,"descricao":"O Pão de Queijo Recheado com requeijão Xodó de Minas combina o autêntico sabor mineiro com ingredientes de alta qualidade, garantindo uma experiência deliciosa a cada mordida. Com sua textura crocante por fora e macia por dentro recheado com frango ele traz o gostinho da tradição,sendo perfeito para qualquer momento do dia."}'::jsonb,
       '{}'::jsonb,
       173, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
