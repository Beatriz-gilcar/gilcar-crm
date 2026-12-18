import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ToggleGroup } from '@/components/ToggleGroup'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import {
  processoStatusLabel,
  processoStatusBadgeClass,
  processoTipoLabel,
  prioridadeBadgeClass,
  PRIORIDADES,
  percentChecklist,
  diasParaPrazo,
  type Checklist,
} from '@/lib/processos'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }
type ProcessoRow = {
  id: string
  numero: string
  autor: string
  veiculo_placa: string | null
  vendedor: string | null
  gerente_responsavel: string | null
  tipo: string | null
  prioridade: string
  status: string
  prazo_resposta: string | null
  checklist: Checklist | null
  unidades: { nome: string } | null
}

export default async function ProcessosPage({
  searchParams,
}: {
  searchParams: Promise<{
    unidade_id?: string
    status?: string
    prioridade?: string
    tipo?: string
    gerente_responsavel?: string
    busca?: string
  }>
}) {
  const { unidade_id, status, prioridade, tipo, gerente_responsavel, busca } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, cargo, unidade_id')
    .eq('id', user.id)
    .single<ProfileSummary>()

  const verTudo = podeVerTudo(profile?.cargo)
  if (!verTudo) {
    redirect('/')
  }
  const isAdmin = profile?.cargo === 'admin'
  const veTudoUnidades = isAdmin || profile?.cargo === 'visualizador'
  const podeCriar = isGerenciaCargo(profile?.cargo)

  const unidadeFiltro = veTudoUnidades ? unidade_id || null : profile?.unidade_id ?? null

  let unidades: Unidade[] = []
  if (veTudoUnidades) {
    const { data } = await supabase.from('unidades').select('id, nome').order('nome')
    unidades = data ?? []
  }

  // Lista "crua" escopada só pela unidade (sem os outros filtros), pra tirar
  // a lista de gerentes responsáveis que de fato existem nos processos que
  // esse usuário enxerga — é texto livre, não um cadastro fixo.
  let baseQuery = supabase.from('processos').select('gerente_responsavel')
  if (unidadeFiltro) baseQuery = baseQuery.eq('unidade_id', unidadeFiltro)
  const { data: baseData } = await baseQuery.overrideTypes<{ gerente_responsavel: string | null }[]>()
  const gerentesResponsaveis = [...new Set((baseData ?? []).map((p) => p.gerente_responsavel).filter(Boolean))] as string[]

  let query = supabase
    .from('processos')
    .select(
      'id, numero, autor, veiculo_placa, vendedor, gerente_responsavel, tipo, prioridade, status, prazo_resposta, checklist, unidades(nome)'
    )
    .order('prazo_resposta', { ascending: true, nullsFirst: false })

  if (unidadeFiltro) query = query.eq('unidade_id', unidadeFiltro)
  if (status) query = query.eq('status', status)
  if (prioridade) query = query.eq('prioridade', prioridade)
  if (tipo) query = query.eq('tipo', tipo)
  if (gerente_responsavel) query = query.eq('gerente_responsavel', gerente_responsavel)
  if (busca) {
    const termo = `%${busca.trim()}%`
    query = query.or(`numero.ilike.${termo},autor.ilike.${termo},veiculo_placa.ilike.${termo},vendedor.ilike.${termo}`)
  }

  const { data: processosData } = await query.overrideTypes<ProcessoRow[]>()
  const processos = processosData ?? []

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="processos"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-6xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Processos
            </div>
            {podeCriar && (
              <Link href="/processos/new" className="btn btn-red btn-sm">
                + Novo processo
              </Link>
            )}
          </div>

          <div className="card sec-pad mt-3">
            <form className="flex flex-col gap-3" method="get">
              <div className="filtros">
                <div className="search-wrap">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <circle cx="11" cy="11" r="7" />
                    <line x1="21" y1="21" x2="16.65" y2="16.65" />
                  </svg>
                  <input
                    name="busca"
                    type="text"
                    placeholder="Número, cliente, placa ou vendedor"
                    defaultValue={busca ?? ''}
                  />
                </div>
                <button type="submit" className="btn btn-outline btn-sm">
                  Filtrar
                </button>
              </div>

              {veTudoUnidades && (
                <div className="chip-row">
                  <ToggleGroup
                    name="unidade_id"
                    defaultValue={unidade_id ?? ''}
                    options={[{ value: '', label: 'Todas as unidades' }, ...unidades.map((u) => ({ value: u.id, label: u.nome }))]}
                  />
                </div>
              )}
              <div className="chip-row">
                <ToggleGroup
                  name="status"
                  defaultValue={status ?? ''}
                  options={[
                    { value: '', label: 'Todos os status' },
                    ...Object.entries(processoStatusLabel).map(([value, label]) => ({ value, label })),
                  ]}
                />
              </div>
              <div className="chip-row">
                <ToggleGroup
                  name="prioridade"
                  defaultValue={prioridade ?? ''}
                  options={[{ value: '', label: 'Todas prioridades' }, ...PRIORIDADES.map((p) => ({ value: p, label: p }))]}
                />
              </div>
              <div className="chip-row">
                <ToggleGroup
                  name="tipo"
                  defaultValue={tipo ?? ''}
                  options={[
                    { value: '', label: 'Todos os tipos' },
                    ...Object.entries(processoTipoLabel).map(([value, label]) => ({ value, label })),
                  ]}
                />
              </div>
              {gerentesResponsaveis.length > 0 && (
                <div className="chip-row">
                  <ToggleGroup
                    name="gerente_responsavel"
                    defaultValue={gerente_responsavel ?? ''}
                    options={[
                      { value: '', label: 'Todos os gerentes' },
                      ...gerentesResponsaveis.map((g) => ({ value: g, label: g })),
                    ]}
                  />
                </div>
              )}
            </form>
          </div>

          <div className="mt-4">
            {processos.length === 0 ? (
              <div className="card empty-state">Nenhum processo encontrado.</div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {processos.map((p) => {
                  const dias = diasParaPrazo(p.prazo_resposta)
                  const emAberto = p.status !== 'encerrado' && p.status !== 'em_acordo'
                  const vencido = emAberto && dias !== null && dias < 0
                  const vencendo = emAberto && dias !== null && dias >= 0 && dias <= 3
                  const percent = percentChecklist(p.checklist)
                  return (
                    <Link
                      key={p.id}
                      href={`/processos/${p.id}`}
                      className="card sec-pad flex flex-col gap-1.5 transition-colors hover:bg-white/[.03]"
                      style={vencido ? { borderColor: 'var(--danger)' } : vencendo ? { borderColor: 'var(--coral)' } : undefined}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white">
                          {p.numero} — {p.autor}
                        </span>
                        <span className={`badge ${prioridadeBadgeClass[p.prioridade]}`}>{p.prioridade}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className={`badge ${processoStatusBadgeClass[p.status]}`}>
                          {processoStatusLabel[p.status] ?? p.status}
                        </span>
                        {p.tipo && <span className="badge badge-neutro">{processoTipoLabel[p.tipo] ?? p.tipo}</span>}
                      </div>
                      <p className="text-[.78rem] normal-case text-[var(--text-muted)]">
                        {p.unidades?.nome ?? '—'}
                        {p.veiculo_placa ? ` · ${p.veiculo_placa}` : ''}
                        {p.vendedor ? ` · ${p.vendedor}` : ''}
                      </p>
                      {p.gerente_responsavel && (
                        <p className="text-[.78rem] normal-case text-[var(--text-muted)]">
                          Gerente responsável: {p.gerente_responsavel}
                        </p>
                      )}
                      <div className="flex items-center justify-between gap-2">
                        <p
                          className="text-[.72rem] normal-case"
                          style={{ color: vencido || vencendo ? 'var(--danger)' : 'var(--text-muted)' }}
                        >
                          {p.prazo_resposta
                            ? `Prazo: ${new Date(`${p.prazo_resposta}T00:00:00`).toLocaleDateString('pt-BR')}${
                                vencido ? ' (vencido)' : vencendo ? ' (vencendo)' : ''
                              }`
                            : 'Sem prazo definido'}
                        </p>
                        <p className="text-[.72rem] normal-case text-[var(--text-muted)]">Provas: {percent}%</p>
                      </div>
                    </Link>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
