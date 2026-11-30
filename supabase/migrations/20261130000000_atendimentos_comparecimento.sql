-- Comparecimento do agendamento (atendimento digital com agendou_visita =
-- true): null = ainda não confirmado, true = compareceu, false = não
-- compareceu. Confirmado manualmente pelo consultor alguns dias depois, na
-- Ficha — alimenta o ranking de Agendamentos/Comparecimentos.
alter table atendimentos add column if not exists compareceu boolean;
