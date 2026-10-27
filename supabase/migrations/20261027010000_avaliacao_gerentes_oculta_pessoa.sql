-- Permite tirar uma pessoa específica da tela de Avaliação de Gerentes sem
-- mexer no cargo dela (que continua valendo pra tudo mais no sistema) —
-- mesmo padrão de flag por pessoa já usado em acesso_financeiro/
-- ve_despesas/gerencia_holerites.

alter table profiles add column if not exists oculto_avaliacao_gerentes boolean not null default false;

-- Pedido pontual: Gilmar Rocha não deve aparecer na Avaliação de Gerentes.
update profiles set oculto_avaliacao_gerentes = true where nome ilike 'Gilmar Rocha';
