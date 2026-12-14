do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'usuarios' and column_name = 'senha_hash') then
    raise exception 'Rode antes a etapa 3 (atacado, perfis e login).';
  end if;
end $$;

insert into perfis (nome)
select v.nome from (values ('Administrador'), ('Vendedor')) v(nome)
 where not exists (select 1 from perfis p where p.nome = v.nome);

update usuarios
   set perfil_id = (select id from perfis where nome = 'Administrador' limit 1)
 where perfil_id is null
    or perfil_id not in (select id from perfis where nome in ('Administrador', 'Vendedor'));

alter table usuarios add column if not exists sessoes_desde timestamptz;

alter table usuarios add column if not exists login text;
create unique index if not exists idx_usuarios_login on usuarios (login) where login is not null;

drop function if exists painel_criar_usuario(text, text, text);
drop function if exists painel_criar_usuario(text, text, text, text);
drop function if exists painel_alterar_usuario(uuid, text, text, boolean);

create or replace function painel_criar_usuario(p_nome text, p_login text, p_senha text, p_perfil text)
returns uuid
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  novo uuid := gen_random_uuid();
begin
  if coalesce(length(trim(p_nome)), 0) = 0 then
    raise exception 'nome vazio';
  end if;
  if coalesce(p_login, '') !~ '^[a-z0-9''-]+( [a-z0-9''-]+)+$' then
    raise exception 'login invalido';
  end if;
  if coalesce(length(p_senha), 0) < 10 then
    raise exception 'senha curta';
  end if;
  if not exists (select 1 from perfis where nome = p_perfil) then
    raise exception 'perfil invalido';
  end if;
  insert into usuarios (id, nome, login, senha_hash, perfil_id, ativo)
  values (novo, trim(p_nome), p_login, crypt(p_senha, gen_salt('bf', 12)),
          (select id from perfis where nome = p_perfil limit 1), true);
  return novo;
end
$$;

create or replace function painel_alterar_usuario(p_id uuid, p_nome text, p_senha text, p_ativo boolean, p_perfil text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  if p_senha is not null and length(p_senha) < 10 then
    raise exception 'senha curta';
  end if;
  if p_perfil is not null and not exists (select 1 from perfis where nome = p_perfil) then
    raise exception 'perfil invalido';
  end if;
  update usuarios
     set nome = coalesce(nullif(trim(p_nome), ''), nome),
         senha_hash = case when p_senha is null then senha_hash
                           else crypt(p_senha, gen_salt('bf', 12)) end,
         ativo = coalesce(p_ativo, ativo),
         perfil_id = coalesce((select id from perfis where nome = p_perfil limit 1), perfil_id),
         sessoes_desde = case
           when p_senha is not null or p_ativo = false
             or (p_perfil is not null and perfil_id is distinct from
                 (select id from perfis where nome = p_perfil limit 1)) then now()
           else sessoes_desde end
   where id = p_id;
  if not found then
    raise exception 'usuario nao encontrado';
  end if;
end
$$;

create or replace function verificar_login(p_email text, p_senha text)
returns table (id uuid, nome text, email text, perfil text, permissoes jsonb)
language sql
stable
security definer
set search_path = public, extensions
as $$
  select u.id, u.nome, u.email, p.nome as perfil,
         coalesce(p.permissoes, '{}'::jsonb) as permissoes
  from usuarios u
  left join perfis p on p.id = u.perfil_id
  where u.ativo
    and (u.login = lower(trim(p_email)) or lower(u.email) = lower(trim(p_email)))
    and u.senha_hash = crypt(p_senha, u.senha_hash)
  limit 1;
$$;

revoke all on function verificar_login(text, text) from public, anon, authenticated;
grant execute on function verificar_login(text, text) to service_role;
revoke all on function painel_criar_usuario(text, text, text, text) from public, anon, authenticated;
revoke all on function painel_alterar_usuario(uuid, text, text, boolean, text) from public, anon, authenticated;
grant execute on function painel_criar_usuario(text, text, text, text) to service_role;
grant execute on function painel_alterar_usuario(uuid, text, text, boolean, text) to service_role;

select 'etapa 8 concluída' as resultado,
       (select count(*) from pg_proc where proname in ('painel_criar_usuario', 'painel_alterar_usuario')) as funcoes,
       (select count(*) from information_schema.columns where table_name = 'usuarios' and column_name = 'login') as login_por_nome,
       (select count(*) from perfis where nome in ('Administrador', 'Vendedor')) as perfis,
       (select count(*) from usuarios) as pessoas_na_equipe;
