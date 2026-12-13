-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 5 de 6: catálogo, parte 7 de 8
--
-- Carrega os produtos 175 a 203 de 232 (fotos do próprio site).
-- Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
-- existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
-- As partes podem ser rodadas em qualquer ordem.
-- Resultado esperado: produtos_no_catalogo = 203 (rodando as partes na ordem).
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

-- Produtos 175 a 203: um comando por produto.
insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'biscoito-3-queijos-xodo-1kg', 'Biscoito 3 Queijos Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/biscoito-3-queijos-xodo-1kg.webp',
       '{"id":"biscoito-3-queijos-xodo-1kg","nome":"Biscoito 3 Queijos Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/biscoito-3-queijos-xodo-1kg.webp","tipo":"unidade","preco":36,"descricao":"O Biscoitinho 3 Queijos Xodó de Minas combina a intensidade do parmesão e provolone com o toque especial do queijo canastra mineiro, trazendo um ,trazendo um sabor inconfundível e uma textura deliciosa, crocante por fora e macia por dentro."}'::jsonb,
       '{}'::jsonb,
       174, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'pao-queijotradicional-xodo-1kg', 'Pão QueijoTradicional Xodó 1kg', 'Pão de queijo', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/pao-queijotradicional-xodo-1kg.webp',
       '{"id":"pao-queijotradicional-xodo-1kg","nome":"Pão QueijoTradicional Xodó 1kg","categoria":"Pão de queijo","icone":"bakery_dining","img":"/produtos/ola/pao-queijotradicional-xodo-1kg.webp","tipo":"unidade","preco":36,"descricao":"O Pão de Queijo Tradicional Xodó de Minas combina o autêntico sabor mineiro com ingredientes de alta qualidade, garantindo uma experiência deliciosa a cada mordida. Com sua textura crocante por fora e macia por dentro, ele traz o gostinho da tradição,sendo perfeito para qualquer momento do dia."}'::jsonb,
       '{}'::jsonb,
       175, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tomate-seco-do-rancho-220g', 'Tomate seco Do Rancho 220g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/tomate-seco-do-rancho-220g.webp',
       '{"id":"tomate-seco-do-rancho-220g","nome":"Tomate seco Do Rancho 220g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/tomate-seco-do-rancho-220g.webp","tipo":"unidade","preco":38,"descricao":"Super suculentos, nossos tomates são produzidos de forma orgânica no nosso Rancho e por isso tem o sabor bem puro e adocicado, deixando esse produto com sabor agridoce. Ele fica perfeito em saladas, massas, pizzas e risotos. E podem ser usados para fazer patês e bruschettas"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/tomate-seco-do-rancho-220g.webp"},{"url":"/produtos/ola/tomate-seco-do-rancho-220g-2.webp"}]}'::jsonb,
       176, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-de-bacalhau', 'Antepasto de Bacalhau', 'Molhos e antepastos', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/antepasto-de-bacalhau.webp',
       '{"id":"antepasto-de-bacalhau","nome":"Antepasto de Bacalhau","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-de-bacalhau.webp","tipo":"unidade","preco":48,"descricao":"ntepasto de Bacalhau é uma iguaria irresistível que combina tradição e sabor em um único produto. Feito com bacalhau de alta qualidade, este antepasto é ideal para ser servido como aperitivo ou acompanhamento em refeições.\n\nCom uma mistura perfeita de temperos e ingredientes frescos, cada colherada traz a riqueza do mar para a sua mesa"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/antepasto-de-bacalhau.webp"},{"url":"/produtos/ola/antepasto-de-bacalhau-2.webp"}]}'::jsonb,
       177, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-abacaxi-do-rancho-210g', 'Antepasto abacaxi Do Rancho 210g', 'Molhos e antepastos', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/antepasto-abacaxi-do-rancho-210g.webp',
       '{"id":"antepasto-abacaxi-do-rancho-210g","nome":"Antepasto abacaxi Do Rancho 210g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-abacaxi-do-rancho-210g.webp","tipo":"unidade","preco":35,"categoriasExtras":["Promoção"],"descricao":"Com sabor agridoce, esse antepasto tem ingredientes naturais que se complementam e trazem uma explosão de sabores.Já é pronto para consumo e pode ser servido com torradas, queijos (especialmente os mais amarelos), charcutaria e carnes","precoAntigo":44}'::jsonb,
       '{}'::jsonb,
       178, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'molho-pesto-do-rancho-200g', 'Molho Pesto Do Rancho 200g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/molho-pesto-do-rancho-200g.webp',
       '{"id":"molho-pesto-do-rancho-200g","nome":"Molho Pesto Do Rancho 200g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/molho-pesto-do-rancho-200g.webp","tipo":"unidade","preco":38,"descricao":"Feito com manjericão fresco e orgânico, azeite, alho e nozes, esse molho é um coringa. Ela fica perfeito em massas, saladas, carnes brancas e queijos. Combina com vinhos brancos, dê preferência os vinhos elaborados com uva Sauvignon Blanc, que tem ótima acidez e corpo leve."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/molho-pesto-do-rancho-200g.webp"},{"url":"/produtos/ola/molho-pesto-do-rancho-200g-2.webp"},{"url":"/produtos/ola/molho-pesto-do-rancho-200g-3.webp"}]}'::jsonb,
       179, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'sardella-premium-lapetisse-220g', 'Sardella Premium L’apetisse 220g', 'Molhos e antepastos', 'unidade'::tipo_preco, 36::numeric, '/produtos/ola/sardella-premium-lapetisse-220g.webp',
       '{"id":"sardella-premium-lapetisse-220g","nome":"Sardella Premium L’apetisse 220g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/sardella-premium-lapetisse-220g.webp","tipo":"unidade","preco":36,"descricao":"selecionados e preparo artesanal. Feita com especialmente com aliches, tomates frescos, azeite de oliva\nextra virgem, e um toque único de pimenta, nossa Sardella é ideal para os amantes da gastronomia\nitaliana.\nDeliciosamente versátil, pode ser apreciada como entrada, acompanhamento ou até mesmo como recheio\nde deliciosos sanduíches. Permita-se desfrutar de um pedacinho da Itália em cada colherada"}'::jsonb,
       '{}'::jsonb,
       180, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'melado-de-cana-420g', 'Melado de Cana 420g', 'Molhos e antepastos', 'unidade'::tipo_preco, 15::numeric, '/produtos/ola/melado-de-cana-420g.webp',
       '{"id":"melado-de-cana-420g","nome":"Melado de Cana 420g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/melado-de-cana-420g.webp","tipo":"unidade","preco":15,"descricao":"O Melado de Cana é um produto tradicional e delicioso, produzido a partir da cana-de-açúcar. Com seu sabor doce e intenso, ele é perfeito para ser utilizado como acompanhamento para diversos pratos, como queijo coalho, por exemplo. O contraste do sabor salgado do queijo com o adocicado do melado de cana é simplesmente irresistível."}'::jsonb,
       '{}'::jsonb,
       181, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-de-cogumelos-200g-vegano', 'Antepasto de Cogumelos 200g Vegano', 'Molhos e antepastos', 'unidade'::tipo_preco, 44::numeric, '/produtos/ola/antepasto-de-cogumelos-200g-vegano.webp',
       '{"id":"antepasto-de-cogumelos-200g-vegano","nome":"Antepasto de Cogumelos 200g Vegano","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-de-cogumelos-200g-vegano.webp","tipo":"unidade","preco":44,"descricao":"Explore o sabor autêntico do Antepasto de Cogumelos Conditto, uma delícia que traz cogumelos Shitake e Funghi, cuidadosamente selecionados e mergulhados em azeite de oliva extra virgem. Com uma textura rica e um sabor envolvente, este antepasto é perfeito para petiscar, como acompanhamento ou para dar um toque especial a seus pratos favoritos."}'::jsonb,
       '{}'::jsonb,
       182, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cebolinha-com-biquinho-300g', 'Cebolinha com Biquinho 300g', 'Molhos e antepastos', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/cebolinha-com-biquinho-300g.webp',
       '{"id":"cebolinha-com-biquinho-300g","nome":"Cebolinha com Biquinho 300g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/cebolinha-com-biquinho-300g.webp","tipo":"unidade","preco":28,"descricao":"Peso líquido 300g\nPeso drenado 180g\nCebolinha com Pimenta Biquinho, da marca Pimenta Foguim do Chicão. É um produto em conserva com baixo nível de ardência, ideal para ser consumido como petisco ou acompanhamento em diversas receitas."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/cebolinha-com-biquinho-300g.webp"},{"url":"/produtos/ola/cebolinha-com-biquinho-300g-2.webp"}]}'::jsonb,
       183, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'tapenade-azeitonas-pretas-210g', 'Tapenade Azeitonas Pretas 210g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/tapenade-azeitonas-pretas-210g.webp',
       '{"id":"tapenade-azeitonas-pretas-210g","nome":"Tapenade Azeitonas Pretas 210g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/tapenade-azeitonas-pretas-210g.webp","tipo":"unidade","preco":38,"descricao":"O clássico sabor da Provence em sua mesa: a união marcante de azeitonas selecionadas, alcaparras e azeite de oliva extra virgem.\n Coringa nas Entradas e Jantares: O acompanhamento perfeito para transformar pães artesanais, torradas e bruschetas em uma recepção de alto padrão.\n\n🌱 100% Inclusiva, Low Carb & Vegana: Receita naturalmente Vegana, Low Carb, Sem Glúten e Sem Lactose, feita com ingredientes puros e sem conservantes artificiais."}'::jsonb,
       '{}'::jsonb,
       184, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'antepasto-berinjela-200g', 'Antepasto Berinjela 200g', 'Molhos e antepastos', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/antepasto-berinjela-200g.webp',
       '{"id":"antepasto-berinjela-200g","nome":"Antepasto Berinjela 200g","categoria":"Molhos e antepastos","icone":"soup_kitchen","img":"/produtos/ola/antepasto-berinjela-200g.webp","tipo":"unidade","preco":38,"descricao":"O Antepasto de Berinjela Conditto é uma receita exclusiva desenvolvida pela casa para surpreender o seu paladar. Combinamos berinjela macia com temperos 100% naturais — como cebola, alho, pimentão vermelho, orégano, pimenta e especiarias selecionadas —, tudo imerso em um azeite de oliva de altíssima qualidade. O resultado é uma explosão de sabor e textura aveludada a cada colherada.\n🌱 100% Inclusivo, Low Carb & Vegano: Receita naturalmente Vegana, Low Carb, Sem Glúten e Sem Lactose."}'::jsonb,
       '{}'::jsonb,
       185, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-ramy-carameli-conhaque-frances', 'Figo Ramy carameli conhaque francês', 'Doces', 'unidade'::tipo_preco, 58::numeric, '/produtos/ola/figo-ramy-carameli-conhaque-frances.webp',
       '{"id":"figo-ramy-carameli-conhaque-frances","nome":"Figo Ramy carameli conhaque francês","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-ramy-carameli-conhaque-frances.webp","tipo":"unidade","preco":58,"descricao":"O Doce de Figo Ramy – 600g\nO Doce de Figo Ramy, em sua embalagem de 600g, é uma escolha perfeita para os amantes de sabores autênticos e sofisticados. Feito com figos frescos e cuidadosamente selecionados, esse doce passa por um processo de cozimento lento, que preserva a textura suculenta e o sabor intenso da fruta. A doçura natural do figo é complementada por uma calda suave e levemente caramelizada, criando uma sobremesa que agrada aos mais variados paladares."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-ramy-carameli-conhaque-frances.webp"},{"url":"/produtos/ola/figo-ramy-carameli-conhaque-frances-2.webp"}]}'::jsonb,
       186, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-lata-ramy-caramelizado-500g', 'Figo lata Ramy caramelizado 500g', 'Doces', 'unidade'::tipo_preco, 62::numeric, '/produtos/ola/figo-lata-ramy-caramelizado-500g.webp',
       '{"id":"figo-lata-ramy-caramelizado-500g","nome":"Figo lata Ramy caramelizado 500g","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-lata-ramy-caramelizado-500g.webp","tipo":"unidade","preco":62,"categoriasExtras":["Novidades"],"descricao":"Tudo começou há meio século com um tacho de cobre e um fogão improvisado no quintal. A produção era maior que o consumo da família. Os vizinhos compravam o excesso e a fama da qualidade se espalhava. A casa à beira da estrada logo se transformou numa parada obrigatória para se comprar doce. Mais tarde surgiu a indústria Doces David, sempre preocupada em manter a excelência do padrão que fez fama. Hoje, tachos de inox e processos modernos produzem compotas, geléias, frutas cristalizadas,","novidade":true}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g.webp"},{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g-2.webp"},{"url":"/produtos/ola/figo-lata-ramy-caramelizado-500g-3.webp"}]}'::jsonb,
       187, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-leite-com-amendoim-270g', 'Doce leite com amendoim 270g', 'Doces', 'unidade'::tipo_preco, 24::numeric, '/produtos/ola/doce-leite-com-amendoim-270g.webp',
       '{"id":"doce-leite-com-amendoim-270g","nome":"Doce leite com amendoim 270g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-leite-com-amendoim-270g.webp","tipo":"unidade","preco":24,"descricao":"O Doce de Leite Serra Bella Barra com Amendoim combina a cremosidade do doce de leite com pedaços crocantes de amendoim, criando uma textura"}'::jsonb,
       '{}'::jsonb,
       188, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-cremosa-400g', 'Goiabada Zélia Cremosa 400g', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/goiabada-zelia-cremosa-400g.webp',
       '{"id":"goiabada-zelia-cremosa-400g","nome":"Goiabada Zélia Cremosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-cremosa-400g.webp","tipo":"unidade","preco":28,"descricao":"A Goiabada Zélia Cremosa é uma deliciosa sobremesa tradicional feita com ingredientes simples e com um toque especial. Preparada artesanalmente em fogão a lenha, essa goiabada é feita com apenas goiaba e açúcar, sem a adição de conservantes ou corantes. Sua textura cremosa e sabor intenso de goiaba tornam essa sobremesa uma verdadeira tentação para os amantes de doces."}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-cremosa-400g.webp"},{"url":"/produtos/ola/goiabada-zelia-cremosa-400g-2.webp"}]}'::jsonb,
       189, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-300g', 'Goiabada Zelia 300g', 'Doces', 'unidade'::tipo_preco, 16::numeric, '/produtos/ola/goiabada-zelia-300g.webp',
       '{"id":"goiabada-zelia-300g","nome":"Goiabada Zelia 300g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-300g.webp","tipo":"unidade","preco":16,"descricao":"🍯 Goiabada de Corte Zélia – Sabor da Roça\nA Goiabada de Corte Zélia é um clássico da doçaria mineira, produzida de forma artesanal com goiabas selecionadas e ingredientes naturais. Sua textura firme e macia ao corte, combinada com um sabor intenso e adocicado na medida certa, remete às receitas tradicionais feitas no tacho.\nIdeal para ser apreciada pura, como sobremesa, ou para harmonizar com queijos artesanais — formando o famoso e irresistível Romeu e Julieta.\nSem aditivos artificiais,"}'::jsonb,
       '{}'::jsonb,
       190, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'bananada-zelia-barra-250g', 'Bananada Zélia barra 250g', 'Doces', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/bananada-zelia-barra-250g.webp',
       '{"id":"bananada-zelia-barra-250g","nome":"Bananada Zélia barra 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/bananada-zelia-barra-250g.webp","tipo":"unidade","preco":20,"descricao":"Bananada da Zélia, a receita da família mineira❤️"}'::jsonb,
       '{}'::jsonb,
       191, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-cascao-zelia-500grs', 'Goiabada cascão Zélia 500grs', 'Doces', 'unidade'::tipo_preco, 28::numeric, '/produtos/ola/goiabada-cascao-zelia-500grs.webp',
       '{"id":"goiabada-cascao-zelia-500grs","nome":"Goiabada cascão Zélia 500grs","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-cascao-zelia-500grs.webp","tipo":"unidade","preco":28,"descricao":"Quem conhece sabe que o sabor da goiabada Zélia é incomparável.Essa marca familiar trabalha com matéria-prima selecionada, resultando em produtos com menos concentração de açúcar e um sabor que conquistou o paladar de todo Brasil.Além disso , a Zélia foi eleita um das melhores goiabadas do país , se tornando sinônimo de qualidade e tradição!"}'::jsonb,
       '{}'::jsonb,
       192, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'goiabada-zelia-light-250g', 'Goiabada Zélia Light 250g', 'Doces', 'unidade'::tipo_preco, 20::numeric, '/produtos/ola/goiabada-zelia-light-250g.webp',
       '{"id":"goiabada-zelia-light-250g","nome":"Goiabada Zélia Light 250g","categoria":"Doces","icone":"cake","img":"/produtos/ola/goiabada-zelia-light-250g.webp","tipo":"unidade","preco":20,"descricao":"A Goiabada Zélia agora possui uma versão light, com 50% menos açúcares que a versão comum, mantendo todo o sabor e qualidade artesanal da marca. Elaborada somente com goiabada e açúcar, feitos em processo tradicional no fogão a lenha, essa delícia é uma opção saudável e irresistível para quem quer manter uma alimentação equilibrada sem abrir mão do prazer de saborear uma boa goiabad"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/goiabada-zelia-light-250g.webp"},{"url":"/produtos/ola/goiabada-zelia-light-250g-2.webp"}]}'::jsonb,
       193, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'mangada-zelia-cremosa-400g', 'Mangada Zelia Cremosa 400g', 'Doces', 'unidade'::tipo_preco, 34::numeric, '/produtos/ola/mangada-zelia-cremosa-400g.webp',
       '{"id":"mangada-zelia-cremosa-400g","nome":"Mangada Zelia Cremosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/mangada-zelia-cremosa-400g.webp","tipo":"unidade","preco":34,"descricao":"Produzida em tacho de cobre e no fogão a lenha, a Mangada Zélia tem como ingredientes apenas manga e açúcar. Cremoso na medida certa, é um doce"}'::jsonb,
       '{}'::jsonb,
       194, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'figo-em-calda', 'Figo em Calda', 'Doces', 'unidade'::tipo_preco, 48::numeric, '/produtos/ola/figo-em-calda.webp',
       '{"id":"figo-em-calda","nome":"Figo em Calda","categoria":"Doces","icone":"cake","img":"/produtos/ola/figo-em-calda.webp","tipo":"unidade","preco":48,"descricao":"O figo em calda é uma sobremesa feita a partir de figos cozidos em calda de açúcar e especiarias, resultando em um doce macio e saboroso. É uma opção versátil, que pode ser consumida pura ou acompanhada de sorvete, iogurte, queijo ou outras frutas. Além disso, o figo em calda é rico em nutrientes como fibras, vitaminas e minerais, tornando-se uma sobremesa saudável e nutritiva. Experimente essa deliciosa opção de doce em sua próxima refeição!"}'::jsonb,
       '{"fotos":[{"url":"/produtos/ola/figo-em-calda.webp"},{"url":"/produtos/ola/figo-em-calda-2.webp"}]}'::jsonb,
       195, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-tradicional-rocca-400g', 'Doce de Leite TRADICIONAL rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-tradicional-rocca-400g.webp',
       '{"id":"doce-de-leite-tradicional-rocca-400g","nome":"Doce de Leite TRADICIONAL rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-tradicional-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite Puro ROOCA é um doce de leite artesanal, feito apenas com leite e açúcar, sem adição de conservantes ou aromatizantes. Produzido em pequenas quantidades, esse doce de leite tem um sabor autêntico e cremoso, que remete aos doces de leite caseiros feitos pelas avós. Ideal para ser degustado puro, com pão ou como ingrediente em diversas sobremesas."}'::jsonb,
       '{}'::jsonb,
       196, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-cavela-rocca-400g', 'Doce de Leite c/AVELÂ rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-cavela-rocca-400g.webp',
       '{"id":"doce-de-leite-cavela-rocca-400g","nome":"Doce de Leite c/AVELÂ rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-cavela-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite com Avelã ROOCA é uma deliciosa combinação entre o doce de leite puro e a crocância das avelãs. Produzido de forma artesanal e utilizando apenas ingredientes selecionados, esse doce tem um sabor único e irresistível. A doçura do leite condensado é balanceada pela presença das avelãs, criando uma experiência sensorial completa. O Doce de Leite com Avelã ROOCA pode ser consumido puro, como sobremesa, ou utilizado em diversas receitas, como recheios de bolos e tortas."}'::jsonb,
       '{}'::jsonb,
       197, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-pistache-rocca-400g', 'Doce de Leite c/ PISTACHE rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-pistache-rocca-400g.webp',
       '{"id":"doce-de-leite-c-pistache-rocca-400g","nome":"Doce de Leite c/ PISTACHE rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-pistache-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Rocca Doce De Leite C/ Pistache 400g - Sabor De Minas é um produto de alta qualidade da marca Rocca, conhecida por sua excelência em doces. Este doce de leite clássico é enriquecido com pistache, proporcionando um sabor único e irresistível. Além disso, é livre de glúten, tornando-o uma opção segura para pessoas com doença celíaca ou sensibilidade ao glúten. No entanto, não é orgânico nem vegano, portanto, pode não ser adequado para todos os estilos de vida."}'::jsonb,
       '{}'::jsonb,
       198, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-cacau-rocca-400g', 'Doce de Leite c/ CACAU rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-cacau-rocca-400g.webp',
       '{"id":"doce-de-leite-c-cacau-rocca-400g","nome":"Doce de Leite c/ CACAU rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-cacau-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"Doce de Leite com Cacau Rocca 400g. Produzido em Minas Gerais com receita artesanal e ingredientes selecionados. Possui textura cremosa e sabor intenso que combina o doce de leite tradicional com o toque equilibrado do cacau. Ideal para consumo puro, com pães, torradas, sobremesas ou como ingrediente em diversas preparações culinárias. Produto direto da fazenda com qualidade e procedência."}'::jsonb,
       '{}'::jsonb,
       199, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-c-cafe-rocca-400g', 'Doce de Leite c/ CAFÉ rocca 400g', 'Doces', 'unidade'::tipo_preco, 35::numeric, '/produtos/ola/doce-de-leite-c-cafe-rocca-400g.webp',
       '{"id":"doce-de-leite-c-cafe-rocca-400g","nome":"Doce de Leite c/ CAFÉ rocca 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-c-cafe-rocca-400g.webp","tipo":"unidade","preco":35,"descricao":"O Doce de Leite com Café ROOCA é uma combinação perfeita para os amantes de café e doce de leite. Feito com leite fresco, açúcar e café selecionado, esse doce tem um sabor equilibrado e sofisticado, com um toque de amargor do café que harmoniza perfeitamente com a doçura do leite. Ideal para ser consumido puro, com pão, torradas ou para ser utilizado em receitas de sobremesas"}'::jsonb,
       '{}'::jsonb,
       200, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'doce-de-leite-vicosa-400g', 'Doce de Leite Viçosa 400g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/doce-de-leite-vicosa-400g.webp',
       '{"id":"doce-de-leite-vicosa-400g","nome":"Doce de Leite Viçosa 400g","categoria":"Doces","icone":"cake","img":"/produtos/ola/doce-de-leite-vicosa-400g.webp","tipo":"unidade","preco":38,"descricao":"O Doce de Leite Viçosa é uma iguaria típica de Minas Gerais, produzida na cidade de Viçosa com leite de vaca selecionado e açúcar. O doce é cozido em fogo baixo por horas, até atingir a textura cremosa e o sabor característico. O Doce de Leite Viçosa pode ser apreciado puro, com pães e torradas, ou utilizado em diversas receitas de sobremesas. É uma opção deliciosa e tradicional da culinária mineira, que encanta paladares de todas as idades"}'::jsonb,
       '{}'::jsonb,
       201, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

insert into produtos (app_id, nome, categoria, tipo_preco, preco_venda, foto_url, dados, cfg, ordem, ativo)
select 'cerejas-em-caldas-375g', 'Cerejas em Caldas 375g', 'Doces', 'unidade'::tipo_preco, 38::numeric, '/produtos/ola/cerejas-em-caldas-375g.webp',
       '{"id":"cerejas-em-caldas-375g","nome":"Cerejas em Caldas 375g","categoria":"Doces","icone":"cake","img":"/produtos/ola/cerejas-em-caldas-375g.webp","tipo":"unidade","preco":38,"descricao":"A cereja em calda Tesouro Real consiste em um produto alimentício processado, classificado tecnicamente na categoria de conservas vegetais. O item é composto por frutos selecionados, imersos em uma solução de calda açucarada que atua como meio de conservação para o produto."}'::jsonb,
       '{}'::jsonb,
       202, true
 where not exists (select 1 from config_app where id = 'carga-catalogo')
on conflict (app_id) do nothing;

select count(*) as produtos_no_catalogo from produtos where app_id is not null;
