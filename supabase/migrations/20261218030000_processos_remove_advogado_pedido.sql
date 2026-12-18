-- Tira o campo "o que o advogado pediu" (pedido explícito) — fica só
-- quando pediu e o prazo pra responder.
alter table processos drop column if exists advogado_pedido;
