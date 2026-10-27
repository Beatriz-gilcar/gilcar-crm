-- Avaliação de desempenho completa do gerente (Partes A/B/C/D do modelo
-- semestral — resultados, competências, visão da equipe, plano de ação).
-- Fica AO LADO da avaliacoes_gerente simples (nota 0-10 + comentário) que já
-- existia — não substitui, são dois formulários diferentes na mesma tela.
--
-- Partes A, B e C têm um número fixo de linhas (6 indicadores, 7
-- competências, 8 afirmações da pesquisa) definido em código
-- (src/lib/avaliacaoGerente.ts), não editável pelo usuário — por isso cada
-- parte vira uma coluna jsonb em vez de uma tabela filha: nunca é
-- consultada linha a linha fora desta tela, só serializada/desserializada
-- inteira, igual o resto do formulário.
create table avaliacoes_gerente_completas (
  id uuid primary key default gen_random_uuid(),
  gerente_id uuid not null references profiles(id),
  unidade_id uuid references unidades(id),
  periodo text not null, -- "2026-S1" / "2026-S2", mesmo formato de avaliacoes_gerente
  avaliador_id uuid references profiles(id),
  data_reuniao date,
  tempo_no_cargo text,
  numero_vendedores integer,

  -- Parte A — Resultados da unidade (peso 50%)
  -- [{ key, meta, realizado, nota }]
  indicadores jsonb not null default '[]'::jsonb,
  observacoes_contexto text,

  -- Parte B — Competências de liderança (peso 35%)
  -- [{ key, auto, aval, evidencia }]
  competencias jsonb not null default '[]'::jsonb,

  -- Parte C — Visão da equipe (peso 15%, pesquisa aplicada fora do sistema)
  -- [{ key, media }]
  pesquisa_equipe jsonb not null default '[]'::jsonb,
  numero_respostas_equipe integer,
  comentarios_equipe text,

  -- Parte D — Feedback e plano de ação
  pontos_fortes text,
  pontos_desenvolver text,
  -- [{ comportamento, prazo, como_verificar, apoio }]
  plano_acao jsonb not null default '[]'::jsonb,
  apoio_dado_semestre text,
  orientacao_clara text, -- 'sim' | 'parcialmente' | 'nao'
  nota_nao_ensinada boolean,
  nota_nao_ensinada_qual text,
  apoio_proximo_semestre text,
  comentarios_gerente_avaliado text,

  -- Notas calculadas no servidor ao salvar (nunca confia no valor vindo do
  -- form) — ver calcularNotasAvaliacaoCompleta em src/lib/avaliacaoGerente.ts.
  nota_a numeric(3, 1),
  nota_b numeric(3, 1),
  nota_c numeric(3, 1),
  nota_final numeric(3, 1),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index avaliacoes_gerente_completas_gerente_periodo_uidx
  on avaliacoes_gerente_completas (gerente_id, periodo);

create index avaliacoes_gerente_completas_gerente_id_idx
  on avaliacoes_gerente_completas (gerente_id);

alter table avaliacoes_gerente_completas enable row level security;

-- Mesma trava de avaliacoes_gerente: só admin, em nenhuma hipótese o
-- próprio gerente avaliado ou o resto da gerência.
create policy "avaliacoes_gerente_completas: admin lê"
  on avaliacoes_gerente_completas for select to authenticated using (is_admin());

create policy "avaliacoes_gerente_completas: admin insere"
  on avaliacoes_gerente_completas for insert to authenticated with check (is_admin());

create policy "avaliacoes_gerente_completas: admin edita"
  on avaliacoes_gerente_completas for update to authenticated using (is_admin()) with check (is_admin());

create policy "avaliacoes_gerente_completas: admin exclui"
  on avaliacoes_gerente_completas for delete to authenticated using (is_admin());
