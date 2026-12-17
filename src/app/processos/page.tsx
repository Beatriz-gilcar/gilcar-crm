import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ToggleGroup } from '@/components/ToggleGroup'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import { processoStatusLabel, processoStatusBadgeClass } from '@/lib/processos'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }
type ProcessoRow = {
  id: string
  numero: string
  veiculo_placa: string | null
  vendedor: string | null
  gerente_responsavel: string | null
  autor: string
  data_audiencia: string | null
  status: string
  unidades: { nome: string } | null
}

export default async function ProcessosPage({
  searchParams,
}: {
  searchParams: Promise<{ unidade_id?: string; status?: string; busca?: string }>
}) {
  const { unidade_id, status, busca } = await searchParams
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

  let query = supabase
    .from('processos')
    .select('id, numero, veiculo_placa, vendedor, gerente_responsavel, autor, data_audiencia, status, unidades(nome)')
    .order('created_at', { ascending: false })

  if (unidadeFiltro) query = query.eq('unidade_id', unidadeFiltro)
  if (status) query = query.eq('status', status)
  if (busca) {
    const termo = `%${busca.trim()}%`
    query = query.or(`numero.ilike.${termo},veiculo_placa.ilike.${termo}`)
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
        <div className="mx-auto w-full max-w-5xl">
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
                  <input name="busca" type="text" placeholder="Número do processo ou placa" defaultValue={busca ?? ''} />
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
                    { value: '', label: 'Todos' },
                    ...Object.entries(processoStatusLabel).map(([value, label]) => ({ value, label })),
                  ]}
                />
              </div>
            </form>
          </div>

          <div className="mt-4">
            {processos.length === 0 ? (
              <div className="card empty-state">Nenhum processo encontrado.</div>
            ) : (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {processos.map((p) => (
                  <Link
                    key={p.id}
                    href={`/processos/${p.id}`}
                    className="card sec-pad flex flex-col gap-1.5 transition-colors hover:bg-white/[.03]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-white">{p.numero}</span>
                      <span className={`badge ${processoStatusBadgeClass[p.status]}`}>
                        {processoStatusLabel[p.status] ?? p.status}
                      </span>
                    </div>
                    <p className="text-[.78rem] normal-case text-[var(--text-muted)]">
                      {p.unidades?.nome ?? '—'}
                      {p.veiculo_placa ? ` · ${p.veiculo_placa}` : ''}
                    </p>
                    <p className="text-[.78rem] normal-case text-[var(--text-muted)]">Autor: {p.autor}</p>
                    {p.vendedor && (
                      <p className="text-[.78rem] normal-case text-[var(--text-muted)]">Vendedor: {p.vendedor}</p>
                    )}
                    {p.gerente_responsavel && (
                      <p className="text-[.78rem] normal-case text-[var(--text-muted)]">
                        Gerente responsável: {p.gerente_responsavel}
                      </p>
                    )}
                    <p className="text-[.72rem] normal-case text-[var(--text-muted)]">
                      Audiência: {p.data_audiencia ? new Date(`${p.data_audiencia}T00:00:00`).toLocaleDateString('pt-BR') : 'não marcada'}
                    </p>
                  </Link>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
