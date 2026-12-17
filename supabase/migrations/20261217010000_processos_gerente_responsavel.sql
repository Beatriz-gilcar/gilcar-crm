-- Quem é o gerente responsável pelo processo. Texto livre, igual
-- profiles.gerente_responsavel — não é vínculo com profiles, só um rótulo.
alter table processos add column if not exists gerente_responsavel text;
