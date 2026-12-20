# Banco do Armazém do Queijo — em etapas

Cole **um arquivo inteiro por vez** no SQL Editor do Supabase e clique em **Run**,
na ordem dos números. Para copiar: abra o arquivo, use **Selecionar tudo**
(Ctrl+A) e **Copiar**.

Os arquivos não têm comentários: o texto colado começa direto no código. Se a
primeira linha colada não for a primeira do arquivo, a cópia veio pela metade —
copie de novo. Quando dá erro, nada daquela colagem é gravado.

Todas as etapas podem rodar de novo sem problema. Na dúvida de onde parou, rode
`conferir.sql`: ele mostra o próximo passo.

Gerado por `supabase/gerar-importacao.mjs` — não edite à mão.

## etapa-1-tabelas.sql

**ETAPA 1 de 6: tabelas**

Cria as tabelas do sistema. O que já existir fica como está.
Resultado esperado: "etapa 1 concluída".

## etapa-2-catalogo-e-pedidos.sql

**ETAPA 2 de 6: catálogo e pedidos**

Colunas que o catálogo e os pedidos usam. Precisa da etapa 1.
Resultado esperado: uma linha "etapa 2 concluída", com 4 e 4.

## etapa-3-atacado-e-login.sql

**ETAPA 3 de 6: atacado, perfis e login**

Tabelas de perfis e usuários, campos do atacado e a função de login por
usuário. Precisa da etapa 1. A loja e o painel funcionam sem esta etapa
(o painel entra com a senha ADMIN_SENHA); ela prepara o que vem depois.
Resultado esperado: uma linha "etapa 3 concluída", com 3 e 1.

## etapa-4-protecao.sql

**ETAPA 4 de 6: proteção dos dados**

Liga a proteção (RLS) em todas as tabelas e tira o acesso direto da chave
pública: os dados só saem pelas rotas do sistema, que conferem o login.
Resultado esperado: "etapa 4 concluída", com tabelas_sem_protecao = 0.

## etapa-5-catalogo-1-de-8.sql

**ETAPA 5 de 6: catálogo, parte 1 de 8**

Carrega os produtos 1 a 29 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 1 de 8 concluída", com produtos_no_catalogo = 29 (rodando as partes na ordem).

## etapa-5-catalogo-2-de-8.sql

**ETAPA 5 de 6: catálogo, parte 2 de 8**

Carrega os produtos 30 a 58 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 2 de 8 concluída", com produtos_no_catalogo = 58 (rodando as partes na ordem).

## etapa-5-catalogo-3-de-8.sql

**ETAPA 5 de 6: catálogo, parte 3 de 8**

Carrega os produtos 59 a 87 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 3 de 8 concluída", com produtos_no_catalogo = 87 (rodando as partes na ordem).

## etapa-5-catalogo-4-de-8.sql

**ETAPA 5 de 6: catálogo, parte 4 de 8**

Carrega os produtos 88 a 116 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 4 de 8 concluída", com produtos_no_catalogo = 116 (rodando as partes na ordem).

## etapa-5-catalogo-5-de-8.sql

**ETAPA 5 de 6: catálogo, parte 5 de 8**

Carrega os produtos 117 a 145 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 5 de 8 concluída", com produtos_no_catalogo = 145 (rodando as partes na ordem).

## etapa-5-catalogo-6-de-8.sql

**ETAPA 5 de 6: catálogo, parte 6 de 8**

Carrega os produtos 146 a 174 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 6 de 8 concluída", com produtos_no_catalogo = 174 (rodando as partes na ordem).

## etapa-5-catalogo-7-de-8.sql

**ETAPA 5 de 6: catálogo, parte 7 de 8**

Carrega os produtos 175 a 203 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 7 de 8 concluída", com produtos_no_catalogo = 203 (rodando as partes na ordem).

## etapa-5-catalogo-8-de-8.sql

**ETAPA 5 de 6: catálogo, parte 8 de 8**

Carrega os produtos 204 a 232 de 232 (fotos do próprio site).
Precisa das etapas 1 e 2. Só inclui o que falta: não muda produto que já
existe, e não faz nada depois que o catálogo foi fechado (etapa 6).
As partes podem ser rodadas em qualquer ordem.
Resultado esperado: "etapa 5, parte 8 de 8 concluída", com produtos_no_catalogo = 232 (rodando as partes na ordem).

## etapa-6-fechamento.sql

**ETAPA 6 de 6: fechamento do catálogo**

Confere se os 232 produtos entraram, grava a ordem das categorias, refaz a
cópia de reserva e marca o catálogo como carregado. Depois disto, rodar as
partes do catálogo de novo não muda nada — o que você editar no painel fica.
Precisa das 8 partes da etapa 5.
Resultado esperado: "Catálogo completo e fechado", com produtos_no_catalogo = 232.
Se aparecer "FALTAM PRODUTOS", rode as partes que ficaram para trás e esta de novo.

## etapa-7-natal.sql

**ETAPA 7 (opcional, depois da 6): Catálogo de Natal**

Coloca no Catálogo de Natal os produtos da campanha (a mesma lista da
página da bio), cada um com o seu selo:
  • Queijo Reino (Cuia) — selo "A Rainha do Natal" (aparece primeiro)
  • Queijo Tetra — selo "Natal"
  • Kit Provolone s/ Lombo Defumado — selo "Natal"
  • Salame Italiano redinha — selo "Natal"
  • Geleia pimenta defumada 280g — selo "Natal"
Precisa do catálogo no banco (etapas 5 e 6, ou o botão Importar do painel).
Marca uma vez só: rodar de novo não muda nada, e o que você mudar no painel
(Organizar catálogo → Catálogo de Natal) fica.
Resultado esperado: "Catálogo de Natal pronto", com produtos_de_natal = 5.

## etapa-8-equipe.sql

**ETAPA 8 (equipe): equipe do painel**

Perfis Administrador e Vendedor, login por nome e sobrenome, e as funções
para criar pessoas, trocar senha e perfil em Admin → Equipe. A senha é
guardada só como hash: quem cria o hash é o banco, e ela nunca fica em
texto. Precisa da etapa 3. Pode rodar de novo.
Resultado esperado: "etapa 8 concluída", com funcoes = 2, login_por_nome = 1 e perfis = 2.

## etapa-9-analises.sql

**ETAPA 9 (análises): análises da loja**

Cria a tabela que guarda a jornada anônima dos clientes na loja (o que foi
visto e posto no carrinho, sem nome, telefone ou endereço), liga o pedido à
visita e cria o resumo usado em Admin → Análises: funil, carrinhos parados,
ticket médio e o que o Combina com vendeu. Só o servidor lê e grava.
Precisa da etapa 2. Pode rodar de novo.
Resultado esperado: "etapa 9 concluída", com colunas_de_eventos = 14,
colunas_no_pedido = 2, funcoes = 1 e chave_publica_le_eventos = false.

## conferir.sql

**CONFERÊNCIA DO BANCO**

Mostra em que pé está o banco e qual é o próximo passo. Não muda nada:
pode rodar quantas vezes quiser, antes, durante ou depois das etapas.
Precisa só da etapa 1 (tabelas).
