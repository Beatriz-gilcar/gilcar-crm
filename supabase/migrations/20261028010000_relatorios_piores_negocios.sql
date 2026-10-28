-- Relatório "piores negócios": ranking das vendas aprovadas com maior
-- desconto concedido (em % sobre o valor), dentro de um período. Proxy de
-- margem enquanto não existe custo de aquisição do veículo no sistema (não
-- é lucro real, é só o quanto saiu abaixo do valor lançado na OS). Mesmo
-- padrão das funções em 20261015020000_dashboard_mais_relatorios.sql:
-- security invoker, dedup de placa+cliente (ordem relançada/duplo clique não
-- pode aparecer duas vezes no ranking).
create or replace function relatorios_piores_negocios(p_inicio date, p_fim date, p_limite int default 20)
  returns table (
    ordem_id uuid,
    cliente_nome text,
    veiculo_marca text,
    veiculo_modelo text,
    veiculo_placa text,
    unidade_nome text,
    consultor_nome text,
    valor_total numeric,
    desconto numeric,
    percentual_desconto numeric,
    data_venda date
  )
  language sql security invoker stable set search_path = public
  as $$
  with aprovadas as (
    select
      *,
      case
        when veiculo_placa is not null and trim(veiculo_placa) <> ''
          then upper(trim(veiculo_placa)) || '::' || lower(trim(cliente_nome))
        else id::text
      end as chave_dedup
    from ordens_servico
    where tipo = 'venda'
      and status = 'aprovada'
      and data_venda >= p_inicio
      and data_venda < p_fim
  ),
  dedup as (
    select distinct on (chave_dedup) *
    from aprovadas
    order by chave_dedup, created_at desc
  )
  select
    d.id,
    d.cliente_nome,
    d.veiculo_marca,
    d.veiculo_modelo,
    d.veiculo_placa,
    u.nome,
    p.nome,
    d.valor_total,
    d.desconto,
    case when d.valor_total = 0 then 0 else round(100.0 * d.desconto / d.valor_total, 1) end as percentual_desconto,
    d.data_venda
  from dedup d
  join unidades u on u.id = d.unidade_id
  join profiles p on p.id = d.consultor_id
  where d.desconto > 0
  order by percentual_desconto desc
  limit p_limite
$$;
