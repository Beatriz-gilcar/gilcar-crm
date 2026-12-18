-- Troca o prazo de resposta de "escolher uma data" por "quantos dias depois
-- do pedido do advogado" (padrão 2 dias) — prazo_resposta continua existindo
-- e passa a ser calculado (pedido_em + prazo_dias) em vez de digitado.
alter table processos add column if not exists prazo_dias int not null default 2;
