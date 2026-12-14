import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { MetaWidget } from '@/components/MetaWidget'
import { ConfirmButton } from '@/components/ConfirmButton'
import { ToggleGroup } from '@/components/ToggleGroup'
import { formatBRL } from '@/lib/ordens'
import {
  statusLabel,
  statusBadgeClass,
  mesAtualISO,
  mesRange,
  mesLabel,
  protecoesLabel,
  metaColor,
} from '@/lib/metas'
import { toggleVendaProtecaoStatus, deleteVendaProtecao, salvarMetasProtecaoLote } from '../actions'
import { isGerenciaCargo, podeVerTudo, isSomenteLeitura } from '@/lib/membros'

type VendaProtecao = {
  id: string
  numero_sequencial: number
  consultor_id: string
  unidade_id: string
  placa: string | null
  cliente: string
  valor: number
  data: string
  status: string
  profiles: { nome: string } | null
  unidades: { nome: string } | null
}

type Meta = { escopo: string; unidade_id: string | null; consultor_id: string | null; valor_meta: number }
type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }
type Vendedor = { id: string; nome: string; unidade_id: string | null; unidades: { nome: string } | null }

export default async function ProtecaoPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; error?: string; success?: string; placa?: string; unidade_id?: string }>
}) {
  const { mes: mesParam, error, success, placa: placaParam, unidade_id: unidadeParam } = await searchParams
  const mes = mesParam || mesAtualISO()
  const buscaPlaca = (placaParam ?? '').trim()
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

  const isGerencia = isGerenciaCargo(profile?.cargo)
  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'
  const soLeitura = isSomenteLeitura(profile?.cargo)
  // Gerente/supervisor vê só a própria unidade; admin/CEO veem tudo (mas
  // podem filtrar por uma só, via unidade_id na URL).
  const veTudoUnidades = isAdmin || soLeitura
  const unidadeGerente = !veTudoUnidades && isGerencia ? profile?.unidade_id ?? null : null
  const unidadeFiltro = unidadeGerente ?? (unidadeParam || null)

  const { inicio, fim } = mesRange(mes)

  let vendasQuery = supabase
    .from('vendas_protecao')
    .select(
      'id, numero_sequencial, consultor_id, unidade_id, placa, cliente, valor, data, status, profiles(nome), unidades(nome)'
    )
    .gte('data', inicio)
    .lt('data', fim)
    .order('data', { ascending: false })
    .order('numero_sequencial', { ascending: false })
  if (unidadeFiltro) vendasQuery = vendasQuery.eq('unidade_id', unidadeFiltro)
  const { data: vendasData } = await vendasQuery.overrideTypes<VendaProtecao[]>()

  const vendas = vendasData ?? []

  // Busca por placa: ignora o mês selecionado (a pessoa pode não lembrar em
  // qual mês a proteção foi lançada) e procura em todo o histórico. Mesmo
  // filtro de unidade da visão normal.
  let resultadoBusca: VendaProtecao[] | null = null
  if (buscaPlaca) {
    let buscaQuery = supabase
      .from('vendas_protecao')
      .select(
        'id, numero_sequencial, consultor_id, unidade_id, placa, cliente, valor, data, status, profiles(nome), unidades(nome)'
      )
      .ilike('placa', `%${buscaPlaca}%`)
      .order('data', { ascending: false })
    if (unidadeFiltro) buscaQuery = buscaQuery.eq('unidade_id', unidadeFiltro)
    const { data: buscaData } = await buscaQuery.overrideTypes<VendaProtecao[]>()
    resultadoBusca = buscaData ?? []
  }

  const listaExibida = buscaPlaca ? resultadoBusca ?? [] : vendas

  const { data: metasData } = await supabase
    .from('metas')
    .select('escopo, unidade_id, consultor_id, valor_meta')
    .eq('tipo', 'protecao')
    .eq('periodo', mes)
    .overrideTypes<Meta[]>()

  const metas = metasData ?? []
  const metaPorUnidade = new Map(
    metas.filter((m) => m.escopo === 'unidade').map((m) => [m.unidade_id, m.valor_meta])
  )
  const metaPorConsultor = new Map(
    metas.filter((m) => m.escopo === 'consultor').map((m) => [m.consultor_id, m.valor_meta])
  )
  const metaConsultorLogado = metaPorConsultor.get(user.id) ?? 0

  const { data: unidadesData } = await supabase.from('unidades').select('id, nome').order('nome')
  const todasUnidades = (unidadesData ?? []) as Unidade[]
  const unidades = unidadeFiltro ? todasUnidades.filter((u) => u.id === unidadeFiltro) : todasUnidades

  // Só quem vende entra nas metas por vendedor — supervisor conta junto com o
  // consultor (gs:1671), e gerente também vende proteção. Inativo fora: não
  // vende mais.
  let vendedoresQuery = supabase
    .from('profiles')
    .select('id, nome, unidade_id, unidades(nome)')
    .in('cargo', ['consultor', 'supervisor', 'gerente'])
    .eq('ativo', true)
    .order('nome')
  if (unidadeFiltro) vendedoresQuery = vendedoresQuery.eq('unidade_id', unidadeFiltro)
  const { data: vendedoresData } = verTudo
    ? await vendedoresQuery.overrideTypes<Vendedor[]>()
    : { data: [] as Vendedor[] }

  const vendedores = vendedoresData ?? []

  // A meta é contada em unidades ("6/12 seguros"), não em reais: uma proteção
  // de R$ 0,00 conta como 1 igual às outras. Por isso count, não sum(valor).
  // Só proteções ATIVAS contam pra meta — caída não conta. A lista continua
  // mostrando todas.
  const vendasAtivas = vendas.filter((v) => v.status === 'ativa')
  const realizadoPorUnidade = new Map<string, number>()
  const realizadoPorConsultor = new Map<string, number>()
  for (const v of vendasAtivas) {
    realizadoPorUnidade.set(v.unidade_id, (realizadoPorUnidade.get(v.unidade_id) ?? 0) + 1)
    realizadoPorConsultor.set(v.consultor_id, (realizadoPorConsultor.get(v.consultor_id) ?? 0) + 1)
  }
  const realizadoConsultorLogado = realizadoPorConsultor.get(user.id) ?? 0

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="metas"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-4xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Meta de Proteção
            </div>
            <div className="flex flex-wrap gap-2">
              <Link href="/metas" className="btn btn-outline btn-sm">
                Vendas
              </Link>
              <a
                href={`/api/export/protecao?mes=${mes}${unidadeFiltro ? `&unidade_id=${unidadeFiltro}` : ''}`}
                className="btn btn-outline btn-sm"
              >
                Exportar CSV
              </a>
              {!soLeitura && (
                <Link href="/metas/protecao/new" className="btn btn-red btn-sm">
                  + Lançar proteção
                </Link>
              )}
            </div>
          </div>

          <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
              <label>Mês</label>
              <input name="mes" type="month" defaultValue={mes} />
            </div>
            {veTudoUnidades && (
              <ToggleGroup
                name="unidade_id"
                defaultValue={unidadeParam ?? ''}
                options={[{ value: '', label: 'Todas as unidades' }, ...todasUnidades.map((u) => ({ value: u.id, label: u.nome }))]}
              />
            )}
            <button type="submit" className="btn btn-outline btn-sm">
              Ver
            </button>
          </form>

          <form method="get" className="mt-3 flex flex-wrap items-end gap-2">
            {veTudoUnidades && <input type="hidden" name="unidade_id" value={unidadeParam ?? ''} />}
            <div className="form-group" style={{ marginBottom: 0, maxWidth: 200 }}>
              <label>Buscar proteção pela placa</label>
              <input name="placa" type="text" defaultValue={buscaPlaca} placeholder="ex: ABC1D23" />
            </div>
            <button type="submit" className="btn btn-outline btn-sm">
              Buscar
            </button>
            {buscaPlaca && (
              <Link href={`/metas/protecao${unidadeParam ? `?unidade_id=${unidadeParam}` : ''}`} className="btn btn-outline btn-sm">
                Limpar busca
              </Link>
            )}
          </form>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              {error}
            </p>
          )}
          {success === 'metas' && (
            <p className="mt-3 rounded-2xl bg-[var(--success-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--success)]">
              Metas salvas.
            </p>
          )}

          {!buscaPlaca && (verTudo ? (
            <>
              {/* ── Progresso por unidade ──────────────────────────────── */}
              <div className="sec-header mt-6">
                <div className="sec-title">Progresso de proteções por unidade</div>
                <span className="badge badge-enviado">{mesLabel(mes)}</span>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
                {unidades.map((u) => {
                  const realizado = realizadoPorUnidade.get(u.id) ?? 0
                  const meta = metaPorUnidade.get(u.id) ?? 0
                  return (
                    <MetaWidget
                      key={u.id}
                      titulo={u.nome}
                      realizadoLabel={protecoesLabel(realizado)}
                      metaLabel={meta > 0 ? protecoesLabel(meta) : 'sem meta'}
                      pct={meta > 0 ? (realizado / meta) * 100 : 0}
                    />
                  )
                })}
              </div>

              {/* ── Metas em lote: unidades + vendedores num submit só ─── */}
              {isAdmin && (
                <details className="mt-6 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2">
                  <summary className="cursor-pointer py-1 text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                    Editar metas de proteção
                  </summary>
                  <form action={salvarMetasProtecaoLote} className="mt-3 pb-2">
                    <input type="hidden" name="periodo" value={mes} />

                    <div className="flex items-center justify-between gap-3">
                      <p className="text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                        Meta por unidade
                      </p>
                      <button type="submit" className="btn btn-red btn-sm">
                        Salvar metas
                      </button>
                    </div>
                    <div className="mt-2 grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                      {unidades.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-2.5 py-1.5"
                        >
                          <span className="truncate text-[.74rem] font-semibold text-white">{u.nome}</span>
                          <input
                            name={`meta_unidade_${u.id}`}
                            type="number"
                            min="0"
                            step="1"
                            defaultValue={metaPorUnidade.get(u.id) ?? 0}
                            // width inline (não w-24): o globals.css tem
                            // `input { width: 100% }` fora de @layer, que vence
                            // o utilitário do Tailwind e esticaria o campo.
                            style={{ width: '3.2rem', flex: '0 0 auto' }}
                            className="text-center"
                            aria-label={`Meta de proteções da unidade ${u.nome}`}
                          />
                        </div>
                      ))}
                    </div>

                    <p className="mt-4 text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
                      Meta por vendedor
                    </p>
                    {vendedores.length === 0 ? (
                      <div className="empty-state">Nenhum vendedor ativo.</div>
                    ) : (
                      <div className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
                        {vendedores.map((v) => {
                          const realizado = realizadoPorConsultor.get(v.id) ?? 0
                          const meta = metaPorConsultor.get(v.id) ?? 0
                          return (
                            <div
                              key={v.id}
                              className="flex items-center justify-between gap-2 rounded-xl border border-[var(--border)] px-2.5 py-1.5"
                            >
                              <span className="min-w-0 truncate text-[.74rem] font-semibold text-white" title={v.unidades?.nome ?? '—'}>
                                {v.nome}
                              </span>
                              <div className="flex shrink-0 items-center gap-1.5">
                                <input
                                  name={`meta_consultor_${v.id}`}
                                  type="number"
                                  min="0"
                                  step="1"
                                  defaultValue={meta}
                                  // width inline (não w-24): o globals.css tem
                                  // `input { width: 100% }` fora de @layer, que
                                  // vence o utilitário do Tailwind e esticaria
                                  // o campo, espremendo o nome do vendedor.
                                  style={{ width: '3.2rem', flex: '0 0 auto' }}
                                  className="text-center"
                                  aria-label={`Meta de proteções de ${v.nome}`}
                                />
                                <span
                                  className="w-6 text-right text-[.74rem] font-bold"
                                  style={{ color: metaColor(meta > 0 ? (realizado / meta) * 100 : 0).fillColor }}
                                  title="Realizado no mês"
                                >
                                  {realizado}
                                </span>
                              </div>
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </form>
                </details>
              )}
            </>
          ) : (
            <div className="mt-4">
              <MetaWidget
                titulo="Minha proteção"
                subtitulo={mesLabel(mes)}
                realizadoLabel={protecoesLabel(realizadoConsultorLogado)}
                metaLabel={metaConsultorLogado > 0 ? protecoesLabel(metaConsultorLogado) : 'sem meta'}
                pct={metaConsultorLogado > 0 ? (realizadoConsultorLogado / metaConsultorLogado) * 100 : 0}
              />
            </div>
          ))}

          {/* ── Proteções registradas ─────────────────────────────────── */}
          <div className="sec-header mt-6">
            <div className="sec-title">
              {buscaPlaca
                ? `Resultado da busca por "${buscaPlaca}"`
                : verTudo
                ? 'Proteções registradas'
                : 'Minhas proteções do mês'}
            </div>
            <span className="badge badge-enviado">{protecoesLabel(listaExibida.length)}</span>
          </div>
          <div className="sec-body" style={{ padding: 0 }}>
            {listaExibida.length === 0 ? (
              <div className="empty-state">
                {buscaPlaca ? 'Nenhuma proteção encontrada com essa placa.' : `Nenhuma proteção lançada em ${mesLabel(mes)}.`}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[.78rem]">
                  <thead>
                    <tr className="text-left text-[.68rem] text-[var(--text-muted)]">
                      <th className="px-4 py-2 font-bold">Data</th>
                      {verTudo && <th className="px-4 py-2 font-bold">Vendedor</th>}
                      {verTudo && <th className="px-4 py-2 font-bold">Unidade</th>}
                      <th className="px-4 py-2 font-bold">Placa</th>
                      <th className="px-4 py-2 font-bold">Cliente</th>
                      <th className="px-4 py-2 text-right font-bold">Valor</th>
                      <th className="px-4 py-2" />
                    </tr>
                  </thead>
                  <tbody>
                    {listaExibida.map((v) => (
                      <tr key={v.id} className="border-t border-[var(--border)]">
                        <td className="whitespace-nowrap px-4 py-3 normal-case text-[var(--text-muted)]">
                          {new Date(`${v.data}T12:00:00`).toLocaleDateString('pt-BR')}
                        </td>
                        {verTudo && (
                          <td className="px-4 py-3 normal-case text-white">{v.profiles?.nome ?? '—'}</td>
                        )}
                        {verTudo && (
                          <td className="px-4 py-3 normal-case text-[var(--text-muted)]">
                            {v.unidades?.nome ?? '—'}
                          </td>
                        )}
                        <td className="whitespace-nowrap px-4 py-3 text-white">{v.placa ?? '—'}</td>
                        <td className="px-4 py-3 normal-case text-white">{v.cliente}</td>
                        <td className="whitespace-nowrap px-4 py-3 text-right text-[var(--success)]">
                          {formatBRL(v.valor)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-3">
                            <span className={`badge ${statusBadgeClass[v.status]}`}>
                              {statusLabel[v.status]}
                            </span>
                            {!soLeitura && (
                              <form action={toggleVendaProtecaoStatus}>
                                <input type="hidden" name="id" value={v.id} />
                                <input type="hidden" name="status_atual" value={v.status} />
                                <button
                                  type="submit"
                                  className="whitespace-nowrap text-[.72rem] font-bold text-[var(--text-muted)] hover:text-white"
                                >
                                  {v.status === 'ativa' ? 'Marcar caída' : 'Reativar'}
                                </button>
                              </form>
                            )}
                            {isGerencia && (
                              <form action={deleteVendaProtecao}>
                                <input type="hidden" name="id" value={v.id} />
                                <ConfirmButton
                                  className="text-[.72rem] font-bold text-[var(--danger)] hover:underline"
                                  confirmMessage={`Excluir a proteção de ${v.cliente} definitivamente?`}
                                >
                                  Excluir
                                </ConfirmButton>
                              </form>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
