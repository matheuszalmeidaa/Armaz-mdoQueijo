-- ============================================================
-- Equipe do painel — criar pessoas e trocar senhas pelo próprio painel
-- (Admin → Equipe). Cada pessoa entra com o NOME E SOBRENOME (o login) e a
-- senha. A senha é guardada só como hash (pgcrypto/bcrypt) e quem cria o hash
-- é o banco: a senha nunca fica salva em texto, nem no histórico do SQL Editor.
--
-- Precisa da etapa 3 (tabelas perfis e usuarios, colunas email e senha_hash).
-- Pode rodar de novo.
-- ============================================================

do $$
begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'usuarios' and column_name = 'senha_hash') then
    raise exception 'Rode antes a etapa 3 (atacado, perfis e login).';
  end if;
end $$;

-- Perfis: Administrador (tudo) e Vendedor (PDV, pedidos, estoque e conferência).
insert into perfis (nome)
select v.nome from (values ('Administrador'), ('Vendedor')) v(nome)
 where not exists (select 1 from perfis p where p.nome = v.nome);

-- Quem foi cadastrado à mão antes dos perfis (sem perfil ou com um perfil que
-- não é Administrador nem Vendedor) tinha acesso total: continua Administrador.
update usuarios
   set perfil_id = (select id from perfis where nome = 'Administrador' limit 1)
 where perfil_id is null
    or perfil_id not in (select id from perfis where nome in ('Administrador', 'Vendedor'));

-- Quando a senha ou o perfil muda, ou a pessoa é desativada, as sessões abertas antes
-- disso deixam de valer (o painel confere esta data).
alter table usuarios add column if not exists sessoes_desde timestamptz;

-- Login = nome e sobrenome, guardado sem acento e em minúsculas pelo sistema
-- (ex.: "maria silva"). Um por pessoa.
alter table usuarios add column if not exists login text;
create unique index if not exists idx_usuarios_login on usuarios (login) where login is not null;

-- Versões antigas desta etapa (com email, ou sem o perfil), se já tiverem sido rodadas.
drop function if exists painel_criar_usuario(text, text, text);
drop function if exists painel_criar_usuario(text, text, text, text);
drop function if exists painel_alterar_usuario(uuid, text, text, boolean);

-- Cria uma pessoa da equipe e devolve o id. p_login já vem do sistema sem
-- acento e em minúsculas (nome e sobrenome).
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

-- Altera nome, senha, perfil e/ou situação. Campo nulo = fica como está.
-- Trocar a senha ou o perfil, ou desativar, encerra as sessões abertas dessa pessoa.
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

-- Entrar no painel: pelo login (nome e sobrenome) ou, para quem foi cadastrado
-- antes, pelo email. A senha é conferida pelo hash; nada volta em texto.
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

-- Só o servidor do sistema (service_role) chama estas funções.
revoke all on function verificar_login(text, text) from public, anon, authenticated;
grant execute on function verificar_login(text, text) to service_role;
revoke all on function painel_criar_usuario(text, text, text, text) from public, anon, authenticated;
revoke all on function painel_alterar_usuario(uuid, text, text, boolean, text) from public, anon, authenticated;
grant execute on function painel_criar_usuario(text, text, text, text) to service_role;
grant execute on function painel_alterar_usuario(uuid, text, text, boolean, text) to service_role;

-- Resultado.
select 'etapa 8 concluída' as resultado,
       (select count(*) from pg_proc where proname in ('painel_criar_usuario', 'painel_alterar_usuario')) as funcoes,
       (select count(*) from information_schema.columns where table_name = 'usuarios' and column_name = 'login') as login_por_nome,
       (select count(*) from perfis where nome in ('Administrador', 'Vendedor')) as perfis,
       (select count(*) from usuarios) as pessoas_na_equipe;
