-- Avaliação de desempenho dos gerentes — aba só do admin (/avaliacao-gerentes).
-- Guarda as avaliações manuais (duas por ano, mas sem travar nisso: só
-- unique por período pra não duplicar o mesmo semestre à toa). Os
-- indicadores automáticos (vendas/meta, ticket médio, treinamento da
-- equipe, média dos checklists de gerência) continuam vindo das tabelas que
-- já existem — isto aqui é só a parte que o admin escreve.

create table avaliacoes_gerente (
  id uuid primary key default gen_random_uuid(),
  gerente_id uuid not null references profiles(id),
  periodo text not null, -- "2026-S1" / "2026-S2", mesmo formato de semestreAtual() em src/lib/metas.ts
  nota numeric(3, 1),
  comentario text,
  avaliado_por uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gerente_id, periodo)
);

create index avaliacoes_gerente_gerente_id_idx on avaliacoes_gerente (gerente_id);

alter table avaliacoes_gerente enable row level security;

-- Só admin — nem o próprio gerente avaliado vê isso (pedido explícito).
create policy "avaliacoes_gerente: admin lê"
  on avaliacoes_gerente for select to authenticated using (is_admin());

create policy "avaliacoes_gerente: admin insere"
  on avaliacoes_gerente for insert to authenticated with check (is_admin());

create policy "avaliacoes_gerente: admin edita"
  on avaliacoes_gerente for update to authenticated using (is_admin()) with check (is_admin());

create policy "avaliacoes_gerente: admin exclui"
  on avaliacoes_gerente for delete to authenticated using (is_admin());
