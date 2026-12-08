-- Escala de Revezamento v2: substitui o padrão genérico "N trabalho x M
-- folga" pelo modelo real que a Beatriz já usa (planilha "Grupo Gilcar",
-- 42h, duas equipes por unidade — Equipe A e Equipe B se revezam no sábado,
-- semana sim/semana não). Cada pessoa tem: equipe (A/B) e um dia de folga
-- no meio da semana, usado só na semana em que a equipe dela trabalha
-- sábado (na outra semana ela folga sábado + domingo, sem folga no meio da
-- semana). A planilha também tem um perfil "abre/fecha" por pessoa (define
-- o horário de entrada/saída), mas a v2 da tela só mostra trabalho/folga,
-- sem horário — não entra no banco por enquanto, sem uso real ainda.
--
-- Ainda só admin vê/edita essa tela (ver migration anterior + mudança no
-- app), então é seguro limpar os dados de teste do modelo antigo.

delete from escalas_revezamento;

alter table escalas_revezamento drop column dias_trabalho;
alter table escalas_revezamento drop column dias_folga;
alter table escalas_revezamento drop column ancora_folga;

alter table escalas_revezamento add column equipe text not null check (equipe in ('A', 'B'));
-- 1 = segunda .. 5 = sexta (mesma convenção de Date.getDay(), sem contar fim de semana).
alter table escalas_revezamento add column dia_folga_semana_cheia int not null check (dia_folga_semana_cheia between 1 and 5);

drop policy "escalas_revezamento: dono vê a própria, gerência vê tudo" on escalas_revezamento;
drop policy "escalas_revezamento: só gerência cria/edita/apaga" on escalas_revezamento;

create policy "escalas_revezamento: só admin"
  on escalas_revezamento for all
  to authenticated
  using (is_admin())
  with check (is_admin());

-- Configuração única e global do calendário de semanas (igual à aba
-- "Premissas" da planilha): a partir de qual segunda-feira começa a
-- "Semana 1", e qual equipe trabalha sábado nela (a outra trabalha na
-- "Semana 2", e assim alternando). Vale pra todas as unidades.
create table escalas_config (
  id boolean primary key default true check (id),
  segunda_semana1 date not null,
  equipe_sabado_semana1 text not null check (equipe_sabado_semana1 in ('A', 'B')),
  updated_at timestamptz not null default now()
);

insert into escalas_config (segunda_semana1, equipe_sabado_semana1)
values ('2026-12-14', 'A');

alter table escalas_config enable row level security;

create policy "escalas_config: só admin"
  on escalas_config for all
  to authenticated
  using (is_admin())
  with check (is_admin());
