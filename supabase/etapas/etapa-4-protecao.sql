do $$
declare t record;
begin
  for t in
    select tablename from pg_tables where schemaname = 'public'
  loop
    execute format('alter table public.%I enable row level security', t.tablename);
  end loop;
end $$;

revoke all on all tables    in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all functions in schema public from anon, authenticated, public;
grant all on all tables    in schema public to service_role;
grant all on all sequences in schema public to service_role;
grant execute on all functions in schema public to service_role;
alter default privileges in schema public revoke all on tables    from anon, authenticated;
alter default privileges in schema public revoke all on sequences from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated, public;

do $$
begin
  if exists (select 1 from pg_proc where proname = 'verificar_login') then
    revoke all on function verificar_login(text, text) from public, anon, authenticated;
    grant execute on function verificar_login(text, text) to service_role;
    alter function verificar_login(text, text) set search_path = public, extensions;
  end if;
end $$;

do $$
begin
  if exists (select 1 from information_schema.tables
             where table_schema = 'public' and table_name = 'usuarios') then
    update usuarios set ativo = false where lower(email) = 'admin@armazem';
  end if;
end $$;

select tablename, rowsecurity as rls
from pg_tables where schemaname = 'public' order by tablename;

select 'etapa 4 concluída' as resultado,
       (select count(*) from pg_tables where schemaname = 'public') as tabelas,
       (select count(*) from pg_tables where schemaname = 'public' and not rowsecurity) as tabelas_sem_protecao;
