do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'produtos' and column_name = 'app_id') then
    raise exception 'Rode antes a etapa 2 (catálogo e pedidos).';
  end if;
end $$;

with lista (app_id, selo) as (values
  ('queijo-reino-cuia', 'A Rainha do Natal'),
  ('queijo-tetra', ''),
  ('kit-provolone-s-lombo-defumado', ''),
  ('salame-italiano-redinha', ''),
  ('geleia-pimenta-defumada-280g', '')
),
marca as (
  insert into config_app (id, dados)
  select 'natal-2026', jsonb_build_object('em', now(), 'produtos', (select count(*) from lista))
   where (select count(*) from produtos p join lista l on l.app_id = p.app_id
           where coalesce(p.dados->>'img', '') not like '%olaclick%') = (select count(*) from lista)
  on conflict (id) do nothing
  returning id
)
update produtos p
   set dados = (p.dados - 'seloNatal')
               || jsonb_strip_nulls(jsonb_build_object('natal', true, 'seloNatal', nullif(l.selo, '')))
  from lista l
 where p.app_id = l.app_id
   and exists (select 1 from marca);

insert into catalogo_app (id, produtos, cfg, atualizado_em)
select 'principal',
       jsonb_agg(dados order by ordem),
       coalesce(jsonb_object_agg(app_id, coalesce(cfg, '{}'::jsonb)), '{}'::jsonb),
       now()
  from produtos
 where app_id is not null
having count(*) > 0
on conflict (id) do update
   set produtos = excluded.produtos, cfg = excluded.cfg, atualizado_em = excluded.atualizado_em;

select case when exists (select 1 from config_app where id = 'natal-2026')
            then 'Catálogo de Natal pronto'
            else 'O catálogo ainda não está no banco: rode antes as etapas 5 e 6 e depois esta de novo'
       end as resultado,
       count(*) filter (where (dados->>'natal')::boolean) as produtos_de_natal,
       string_agg(nome || ' — ' || coalesce(dados->>'seloNatal', 'Natal'), ' · '
                  order by (dados ? 'seloNatal') desc, ordem)
         filter (where (dados->>'natal')::boolean) as quais
  from produtos
 where app_id is not null;
