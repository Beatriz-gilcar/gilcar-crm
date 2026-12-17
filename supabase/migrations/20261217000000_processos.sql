-- Processos jurídicos (ações judiciais envolvendo a loja): uma "pasta" por
-- processo, com os dados básicos e um espaço para anexar documentos.
--
-- Acesso de leitura/escrita espelha o padrão de estoque/despesas: gerência
-- (gerente/supervisor) só vê e mexe nos processos da própria unidade, admin
-- vê e mexe em tudo, visualizador só lê tudo (sem escrever nada). Consultor
-- e os demais cargos não entram nem na navegação nem nas policies.

create table processos (
  id uuid primary key default gen_random_uuid(),
  numero text not null,
  unidade_id uuid not null references unidades(id),
  veiculo_placa text,
  vendedor text,
  autor text not null,
  motivo text,
  data_audiencia date,
  status text not null default 'aberto' check (status in ('aberto', 'encerrado')),
  criado_por uuid not null references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index processos_unidade_id_idx on processos (unidade_id);
create index processos_status_idx on processos (status);

create table processos_documentos (
  id uuid primary key default gen_random_uuid(),
  processo_id uuid not null references processos(id) on delete cascade,
  nome_arquivo text not null,
  arquivo_path text not null,
  enviado_por uuid not null references profiles(id),
  created_at timestamptz not null default now()
);

create index processos_documentos_processo_id_idx on processos_documentos (processo_id);

alter table processos enable row level security;
alter table processos_documentos enable row level security;

create policy "processos: gerencia da unidade, visualizador e admin veem"
  on processos for select
  to authenticated
  using (
    is_admin()
    or get_my_cargo() = 'visualizador'
    or (is_gerencia() and unidade_id = get_my_unidade())
  );

create policy "processos: gerencia cria na propria unidade, admin em qualquer"
  on processos for insert
  to authenticated
  with check (
    is_admin()
    or (is_gerencia() and unidade_id = get_my_unidade())
  );

create policy "processos: gerencia edita os da propria unidade, admin edita tudo"
  on processos for update
  to authenticated
  using (is_admin() or (is_gerencia() and unidade_id = get_my_unidade()))
  with check (is_admin() or (is_gerencia() and unidade_id = get_my_unidade()));

create policy "processos: gerencia apaga os da propria unidade, admin apaga tudo"
  on processos for delete
  to authenticated
  using (is_admin() or (is_gerencia() and unidade_id = get_my_unidade()));

create policy "processos_documentos: segue o acesso do processo"
  on processos_documentos for select
  to authenticated
  using (
    exists (
      select 1 from processos pr
      where pr.id = processos_documentos.processo_id
        and (
          is_admin()
          or get_my_cargo() = 'visualizador'
          or (is_gerencia() and pr.unidade_id = get_my_unidade())
        )
    )
  );

create policy "processos_documentos: gerencia da unidade e admin anexam"
  on processos_documentos for insert
  to authenticated
  with check (
    exists (
      select 1 from processos pr
      where pr.id = processos_documentos.processo_id
        and (is_admin() or (is_gerencia() and pr.unidade_id = get_my_unidade()))
    )
  );

create policy "processos_documentos: gerencia da unidade e admin removem"
  on processos_documentos for delete
  to authenticated
  using (
    exists (
      select 1 from processos pr
      where pr.id = processos_documentos.processo_id
        and (is_admin() or (is_gerencia() and pr.unidade_id = get_my_unidade()))
    )
  );

-- ── Storage: bucket privado, documentos por processo ────────────────────────
-- Caminho: processos/{processo_id}/{documento_id}-{nome_original}

insert into storage.buckets (id, name, public)
values ('processos', 'processos', false)
on conflict (id) do nothing;

create policy "processos storage: gerencia da unidade, visualizador e admin baixam"
  on storage.objects for select
  to authenticated
  using (
    bucket_id = 'processos'
    and (
      is_admin()
      or get_my_cargo() = 'visualizador'
      or exists (
        select 1 from processos pr
        where pr.id::text = (storage.foldername(name))[1]
          and is_gerencia()
          and pr.unidade_id = get_my_unidade()
      )
    )
  );

create policy "processos storage: gerencia da unidade e admin sobem"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'processos'
    and (
      is_admin()
      or exists (
        select 1 from processos pr
        where pr.id::text = (storage.foldername(name))[1]
          and is_gerencia()
          and pr.unidade_id = get_my_unidade()
      )
    )
  );

create policy "processos storage: gerencia da unidade e admin apagam"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'processos'
    and (
      is_admin()
      or exists (
        select 1 from processos pr
        where pr.id::text = (storage.foldername(name))[1]
          and is_gerencia()
          and pr.unidade_id = get_my_unidade()
      )
    )
  );
