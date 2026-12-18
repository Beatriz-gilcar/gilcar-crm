-- Redesenho do módulo Processos pro fluxo real combinado com o advogado da
-- empresa: ele pede número + cliente + o que precisa (provas/defesa), a loja
-- organiza por categoria de anexo e um checklist de provas, e cada processo
-- carrega prazo de resposta, prioridade e status do andamento. Tabela ainda
-- sem nenhum registro em produção (feature saiu há 1 dia), então dá pra
-- alterar as colunas direto, sem migração de dados.

alter table processos drop column if exists motivo;

alter table processos add column if not exists contato text;
alter table processos add column if not exists data_venda date;
alter table processos add column if not exists tipo text;
alter table processos add column if not exists pedido_cliente text;
alter table processos add column if not exists prioridade text not null default 'P3';
alter table processos add column if not exists advogado_pedido text;
alter table processos add column if not exists advogado_pedido_em date;
alter table processos add column if not exists prazo_resposta date;
alter table processos add column if not exists responsavel_provas text;
alter table processos add column if not exists provas_enviadas_em date;
alter table processos add column if not exists acordo_desfecho text;
alter table processos add column if not exists causa_raiz text;
alter table processos add column if not exists resumo text;
alter table processos add column if not exists checklist jsonb not null default '{}'::jsonb;

alter table processos add constraint processos_tipo_check
  check (tipo is null or tipo in ('manutencao', 'documentacao', 'atendimento'));

alter table processos add constraint processos_prioridade_check
  check (prioridade in ('P1', 'P2', 'P3', 'P4'));

alter table processos drop constraint if exists processos_status_check;
update processos set status = 'aguardando_provas' where status = 'aberto';
alter table processos alter column status set default 'aguardando_provas';
alter table processos add constraint processos_status_check
  check (status in ('aguardando_provas', 'provas_enviadas', 'em_acordo', 'encerrado'));

create index if not exists processos_prioridade_idx on processos (prioridade);
create index if not exists processos_prazo_resposta_idx on processos (prazo_resposta);

-- Sub-abas de anexo dentro do processo: cada documento entra numa categoria
-- fixa (Resumo é campo de texto, não entra aqui — ver processos.resumo).
alter table processos_documentos add column if not exists categoria text;
update processos_documentos set categoria = 'documentos_venda' where categoria is null;
alter table processos_documentos alter column categoria set not null;
alter table processos_documentos add constraint processos_documentos_categoria_check
  check (categoria in ('conversas', 'servicos_pecas', 'documentos_venda', 'documentacao_veiculo', 'pedidos_advogado', 'acordo'));
