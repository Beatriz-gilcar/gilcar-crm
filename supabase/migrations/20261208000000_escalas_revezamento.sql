-- Escala de Revezamento (tipo "6x2"): V1 só mostra o calendário de
-- trabalho/folga de cada consultor, calculado a partir de um padrão simples
-- (N dias de trabalho x M dias de folga) ancorado no primeiro dia de folga
-- do ciclo — mesma lógica do app "Criar Escala de Revezamento" que inspirou
-- isso. Só gerência (gerente/supervisor/admin) define a escala; a pessoa
-- enxerga a própria (ela quer saber quando folga).
--
-- Um padrão vigente por pessoa (sem histórico de mudanças na v1) — trocar o
-- padrão substitui o anterior.

create table escalas_revezamento (
  id uuid primary key default gen_random_uuid(),
  consultor_id uuid not null unique references profiles(id),
  dias_trabalho int not null check (dias_trabalho > 0),
  dias_folga int not null check (dias_folga > 0),
  ancora_folga date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table escalas_revezamento enable row level security;

create policy "escalas_revezamento: dono vê a própria, gerência vê tudo"
  on escalas_revezamento for select
  to authenticated
  using (is_gerencia() or consultor_id = auth.uid());

create policy "escalas_revezamento: só gerência cria/edita/apaga"
  on escalas_revezamento for all
  to authenticated
  using (is_gerencia())
  with check (is_gerencia());
