-- ============================================================
-- ARMAZÉM DO QUEIJO — banco em etapas · ETAPA 6 de 6: fechamento do catálogo
--
-- Confere se os 232 produtos entraram, grava a ordem das categorias, refaz a
-- cópia de reserva e marca o catálogo como carregado. Depois disto, rodar as
-- partes do catálogo de novo não muda nada — o que você editar no painel fica.
-- Precisa das 8 partes da etapa 5.
-- Resultado esperado: "Catálogo completo e fechado", com produtos_no_catalogo = 232.
-- Se aparecer "FALTAM PRODUTOS", rode as partes que ficaram para trás e esta de novo.
--
-- Cole este arquivo inteiro no SQL Editor do Supabase e clique em "Run".
-- Pode rodar de novo sem problema. Gerado por supabase/gerar-importacao.mjs.
-- ============================================================

-- 1) Abre o fechamento — só se os 232 produtos estão no catálogo e ele ainda
--    não foi fechado.
with esperado (app_id) as (values
  ('cafe-gourmet-torrado-e-moido-250g'), ('queijo-figueira-fazenda-atalaia'), ('queijo-emmental-fracionado'), ('kit-3-sabores-com-cafe-400g'),
  ('goiabada-e-marrom-glace-em-lata-jugu'), ('queijo-coalho-430g'), ('queijo-coalho-possamai-ate-590gcopy'), ('queijo-esmeralda-peso-aprox-430g'),
  ('queijo-tetra-c-parmesao-capa-preta-muny'), ('queijo-tetra'), ('kit-provolone-s-lombo-defumado'), ('queijo-reino-cuia'),
  ('gouda-vila-caipira-aprox-370g'), ('meia-cura-defumado-com-mel-calamel'), ('pimentinha-peso-aprox-290'), ('reino-coracaopeso-aprox380g'),
  ('palito-temperado'), ('palito-puro'), ('bolinha-defumada-temperada'), ('bolinha-defumada'),
  ('tranca-defumada'), ('provolone-defumado'), ('palito-temperado-sagrado-queijo'), ('palito-puro-sagrado-queijo'),
  ('grana-padano-granparma'), ('provolone-defumado-sagrado-queijo'), ('tranca-c-tomate-seco-e-ervas-finas'), ('tranca-c-alho-ervas-sagrado-queijo'),
  ('queijo-a-tal-chica-tipo-gouda-550g'), ('kit-3-sabores-com-ao-vinho-400g'), ('escondidinho-de-carne-de-sol-600g'), ('lasanha-de-frango-500g-zg3w'),
  ('lasanha-de-carne-500g'), ('catado-de-aratu'), ('quibe-para-airfryer-500g'), ('pizza-calabresa-c-limao-siciliano'),
  ('pizza-carne-do-sol-com-banana-terra'), ('pizza-frango-com-gorgonzola'), ('pizza-peito-de-peru-com-alho-poro'), ('caipim-camarao-com-cream-cheese-va8a'),
  ('caipim-file-mignon-molho-gorgonzola-xk9o'), ('caldo-carne-do-sol-com-aipim-500g'), ('creme-de-cabotia-com-gengibre-500g'), ('queijo-jordao-pasta-mole-0300g'),
  ('torradas-super-finas-44g'), ('palitos-crocantes-grissini-90g'), ('canudinhos-200g-de-35-a-40-unid'), ('risoto-pomodori-200g'),
  ('risoto-cogumelos-200g'), ('tostata-de-tomate-seco-180g'), ('provolone-desidratado-puro'), ('provolone-desidratado-c-goiabada'),
  ('provolone-desidratado-gouda'), ('provolone-desidratado-reino'), ('pururuca-sabor-pim120g'), ('pururuca-tradicional-120g'),
  ('pururuca-limao-l-120g'), ('burrata-de-vaca'), ('manteiga-artesanal-real'), ('manteiga-artesanal-patricia-500g'),
  ('manteiga-garrafa-500ml'), ('manteiga-premiada-generosa-500g'), ('pate-de-gorgonzola-220g'), ('fondue-queijo-400g-hz78'),
  ('pate-de-gorgonzola-c-damasco-220g'), ('recheado-c-requeijao-vertente-350g'), ('metade-recheado-damasco-e-avela'), ('metade-recheado-c-carne-seca'),
  ('creme-de-gorgonzola-bisnaga-90g'), ('creme-de-brie-bisnaga-90g'), ('guanciale-fracionado-270g'), ('salame-italiano-redinha'),
  ('salame-de-frango-def-provolone'), ('salame-nobre-defumado-c-biquinho'), ('salame-italiano-fatiado-100g'), ('linguica-de-cordeiro-apimentada-300g'),
  ('linguica-de-costela-apimentada-300g'), ('torresmao-premium-1kg'), ('kit-fatiado-450g'), ('torresmo-de-rolo-defumado-500g'),
  ('linguica-frango-dfumo-da-serra-500g'), ('costela-suina-defumada-500g'), ('bacon-panceta-defumada-250g'), ('linguica-pernil-tradicional'),
  ('geleia-mexerica-do-rancho-280g'), ('geleia-abacaxi-com-pimenta-280g'), ('geleia-pimenta-defumada-280g'), ('mini-geleia-deli-chat-40g'),
  ('geleia-pimenta-abacaxi-vermont'), ('geleia-frutas-vermelhas-vermont'), ('geleia-de-cebola-vermont'), ('geleia-de-amora-vermont'),
  ('geleia-pimenta-c-cereja-uai'), ('geleia-pimenta-c-maracuja-uai'), ('geleia-pimenta-c-damasco-uai'), ('geleia-pimenta-c-amora-uai'),
  ('geleia-pimenta-c-morango-uai'), ('geleia-pimenta-c-abacaxi-uai'), ('geleia-pimenta-extra-forte-uai'), ('molho-agr-pimenta-e-alho-carameliza'),
  ('molho-agridoce-pimenta-defumada'), ('geleia-pimenta-c-frutas-ver'), ('queijo-minas-frescal-potinho'), ('requeijao-manteiga-com-raspa'),
  ('queijo-tradicional-lininho'), ('minas-padrao-puro-leite'), ('queijo-minas-padrao-ze-luiz'), ('queijo-colonial-peso-aprox600g'),
  ('cabacinha-tradicional-400g'), ('queijo-manteiga'), ('cabacinha-com-goiabada-aprox-400g'), ('cabacinha-temperada-400g'),
  ('queijo-minas-padrao'), ('ricota-fresca-peso-aprox500g'), ('ricota-fresca-defumada-500g'), ('ricota-fresca-temperada-500g'),
  ('minas-frescal-potinho-prox-450g'), ('minas-frescal-puropeso-aprox500g'), ('minas-frescal-temppeso-aprox500g'), ('requeijao-barra-puro-leite'),
  ('requeijao-barra-c-raspa-do-tacho'), ('creme-de-ricota-bom-da-fazenda'), ('requeijao-cremoso-400g'), ('creme-de-ricota-sabor-peito-de-peru'),
  ('queijo-minas-fresco-do-serro'), ('cream-cheese-200g'), ('canastra-capao-grande-peso-980g'), ('lqueijo-feta-130g'),
  ('queijo-carota-190g'), ('boursin-cabra-tradicional'), ('boursin-cabra-pimenta'), ('boursin-cabra-ervas-finas'),
  ('lendario-meia-cura-fazgenerosa'), ('queijo-fazenda-do-padre-360g'), ('meia-cura-peso-aprox-790g'), ('minas-meia-cura-aprox-400g'),
  ('cremosinho-de-bufala-500g'), ('doce-de-leite-de-bufala-ynah'), ('doce-de-leite-de-bufala-zero-acucar'), ('parmesao-tradicional-500g'),
  ('parmesao-defumado-metade'), ('queijo-quincas-terroir-370g'), ('grana-padano-granparma-210g'), ('goa-120-dias'),
  ('queijo-goa-9-peso-aprox-520g'), ('canastra-capao-grande-peso-900g'), ('canastra-capao-grande-frac-450g'), ('queijo-tradicional-lininho-zero-lact'),
  ('minas-padrao-zero-lactose-550g'), ('mussarela-zero-lactose-500g'), ('minas-padrao-zero-lactose-400g'), ('doce-de-leite-zero-lactose-400g'),
  ('meia-cura-zero-lactose-aprox-400g'), ('provolone-desidratado-zero-lactose'), ('requeijao-cremoso-zero-lactose'), ('manteiga-com-sal-zero-lactose-200g'),
  ('doce-leite-vicosa-zero-zero-400g'), ('goiabada-zelia-sem-adicao-de-acucar'), ('geleia-damasco-c-laranja-zero-acucar'), ('geleia-de-goiaba-zero-acucar'),
  ('doce-de-leite-zero-acucar-210g'), ('doce-leite-zero-adicao-acuc'), ('bananada-zelia-s-adicao-acucar-250g'), ('doce-leite-c-ameixa-zero-acucar-210'),
  ('geleia-de-goiaba-zero-acucar-200g'), ('geleia-amora-zero-adicao-acucar-200g'), ('geleia-morango-zero-adicao-acucar'), ('geleia-de-uva-220g'),
  ('pao-de-queijo-canastra-1kg'), ('pao-queijo-recheado-requeijao500g'), ('pao-queijo-empanado-parmesao'), ('biscoito-chipa-3-queijos-800g'),
  ('pao-queijo-gourmet-xodo-1kg'), ('pao-queijo-recheado-requeijao-xodo-1kg'), ('biscoito-3-queijos-xodo-1kg'), ('pao-queijotradicional-xodo-1kg'),
  ('tomate-seco-do-rancho-220g'), ('antepasto-de-bacalhau'), ('antepasto-abacaxi-do-rancho-210g'), ('molho-pesto-do-rancho-200g'),
  ('sardella-premium-lapetisse-220g'), ('melado-de-cana-420g'), ('antepasto-de-cogumelos-200g-vegano'), ('cebolinha-com-biquinho-300g'),
  ('tapenade-azeitonas-pretas-210g'), ('antepasto-berinjela-200g'), ('figo-ramy-carameli-conhaque-frances'), ('figo-lata-ramy-caramelizado-500g'),
  ('doce-leite-com-amendoim-270g'), ('goiabada-zelia-cremosa-400g'), ('goiabada-zelia-300g'), ('bananada-zelia-barra-250g'),
  ('goiabada-cascao-zelia-500grs'), ('goiabada-zelia-light-250g'), ('mangada-zelia-cremosa-400g'), ('figo-em-calda'),
  ('doce-de-leite-tradicional-rocca-400g'), ('doce-de-leite-cavela-rocca-400g'), ('doce-de-leite-c-pistache-rocca-400g'), ('doce-de-leite-c-cacau-rocca-400g'),
  ('doce-de-leite-c-cafe-rocca-400g'), ('doce-de-leite-vicosa-400g'), ('cerejas-em-caldas-375g'), ('bala-de-doce-de-leite-400g'),
  ('doce-de-leite-vimilk-lata-800g'), ('doce-leite-dom-pastoso-420g'), ('fondant-de-leite-em-tablete500g'), ('doce-leite-fazenda-generosa-500g'),
  ('goiabada-cascao-500g'), ('goiabada-cascao-1kg'), ('doce-de-leite-tradicional-em-cubos'), ('doce-em-pedacos-leite-cafe-em-cubos'),
  ('doce-pedacos-leite-nozes-cubos'), ('bala-na-palha-tradicional-250g-e4cl'), ('bala-na-palha-cafe-250g-ooxa'), ('mel-cremoso-300g'),
  ('favo-de-mel-500g'), ('pote-de-mel-silvestre-800g'), ('mel-mel-florad-reserva-imperador-500g'), ('bisnaga-de-mel-silvestre-500g'),
  ('mel-mel-florad-reserva-imperador-280'), ('mel-favo-apiario-santa-rita-250g'), ('serra-do-alvelhe'), ('queijo-de-ovelha-com-mofo-branco'),
  ('pimenta-biquinho-pote-430g'), ('pimenta-bode-vermelha-430g'), ('pimenta-malagueta-vermelha-430g'), ('pimenta-dedo-de-moca-400g'),
  ('pimenta-mista-300g'), ('pimenta-habanero-300g'), ('pimenta-cumari-verde-300g'), ('pimenta-cumari-vermelha-300g')
)
insert into config_app (id, dados)
select 'carga-catalogo',
       jsonb_build_object('estado', 'fechando', 'coletadoEm', '2026-12-12', 'produtos', 232, 'em', now())
 where not exists (
         select 1 from esperado e
          where not exists (select 1 from produtos p where p.app_id = e.app_id))
on conflict (id) do nothing;

-- 2) Ordem das categorias na loja (a do cardápio) — só neste fechamento.
insert into config_app (id, dados)
select 'principal', jsonb_build_object('categorias', '["Café gourmet","Novidades","Promoção","Coalho","Tábua de frios","Congelados","Queijo casca florida","Desidratados, grissini e risoto","Trufados, patês e manteigas","Charcutaria e defumados","Geleias","Queijos para o dia a dia","Queijo Canastra","Queijo de cabra","Queijo meia cura","Queijo de búfala","Parmesão","Zero lactose","Zero açúcar e zero lactose","Zero açúcar","Pão de queijo","Molhos e antepastos","Doces","Mel","Queijo de ovelha","Pimentas"]'::jsonb)
 where exists (select 1 from config_app where id = 'carga-catalogo' and dados->>'estado' = 'fechando')
on conflict (id) do update
   set dados = jsonb_set(coalesce(config_app.dados, '{}'::jsonb), '{categorias}', excluded.dados->'categorias'),
       atualizado_em = now();

-- 3) Cópia de reserva em JSON (a mesma que o painel refaz a cada salvamento):
--    assim uma cópia antiga nunca volta por engano.
insert into catalogo_app (id, produtos, cfg, atualizado_em)
select 'principal',
       jsonb_agg(dados order by ordem),
       coalesce(jsonb_object_agg(app_id, coalesce(cfg, '{}'::jsonb)), '{}'::jsonb),
       now()
  from produtos
 where app_id is not null
   and exists (select 1 from config_app where id = 'carga-catalogo' and dados->>'estado' = 'fechando')
having count(*) > 0
on conflict (id) do update
   set produtos = excluded.produtos, cfg = excluded.cfg, atualizado_em = excluded.atualizado_em;

-- 4) Fecha: a partir daqui as partes do catálogo não mudam mais nada.
update config_app
   set dados = dados || jsonb_build_object('estado', 'concluida'), atualizado_em = now()
 where id = 'carga-catalogo' and dados->>'estado' = 'fechando';

-- Resultado.
select case when exists (select 1 from config_app where id = 'carga-catalogo')
            then 'Catálogo completo e fechado'
            else 'FALTAM PRODUTOS: rode as partes da etapa 5 que ficaram para trás e depois esta etapa de novo'
       end as resultado,
       count(*) filter (where app_id is not null) as produtos_no_catalogo,
       count(*) filter (where app_id is not null and (dados->>'esgotado')::boolean) as esgotados,
       count(distinct categoria) filter (where app_id is not null) as categorias
  from produtos;
