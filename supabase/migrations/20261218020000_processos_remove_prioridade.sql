-- Tira o campo de prioridade do processo (pedido explícito — não é mais
-- usado no fluxo combinado com o advogado).
drop index if exists processos_prioridade_idx;
alter table processos drop constraint if exists processos_prioridade_check;
alter table processos drop column if exists prioridade;
