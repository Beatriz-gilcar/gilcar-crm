import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { mesAtualISO, mesRange, metaColor } from '@/lib/metas'
import { podeVerTudo } from '@/lib/membros'

type ProfileSummary = { nome: string; cargo: string }
type Gerente = { id: string; nome: string; unidade_id: string | null; unidades: { nome: string } | null }
type MetaRow = { unidade_id: string | null; valor_meta: number }
type VendaRow = { unidade_id: string }
type TicketMedio = { unidade_id: string; ticket_medio: number }
type ChecklistRow = { avaliado_id: string; percentual_sim: number }
type ConsultorRow = { id: string; unidade_id: string | null }
type ProgressoRow = { consultor_id: string; aprovado_em: string | null }
type UltimaAvaliacao = { gerente_id: string; periodo: string; nota: number | null }

export default async function AvaliacaoGerentesPage() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, cargo')
    .eq('id', user.id)
    .single<ProfileSummary>()

  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'

  // Aba explicitamente só do admin — nem o resto da gerência vê.
  if (!isAdmin) {
    redirect('/')
  }

  const { data: gerentesData } = await supabase
    .from('profiles')
    .select('id, nome, unidade_id, unidades(nome)')
    .in('cargo', ['gerente', 'supervisor'])
    .eq('ativo', true)
    .eq('oculto_avaliacao_gerentes', false)
    .order('nome')
    .overrideTypes<Gerente[]>()
  const gerentes = gerentesData ?? []

  const mes = mesAtualISO()
  const { inicio, fim } = mesRange(mes)

  const [
    { data: metasData },
    { data: vendasData },
    { data: ticketData },
    { data: checklistsData },
    { data: consultoresData },
    { count: totalModulosAtivos },
    { data: avaliacoesData },
  ] = await Promise.all([
    supabase.from('metas').select('unidade_id, valor_meta').eq('tipo', 'vendas').eq('periodo', mes).eq('escopo', 'unidade').overrideTypes<MetaRow[]>(),
    supabase.from('vendas').select('unidade_id').eq('status', 'ativa').gte('data', inicio).lt('data', fim).overrideTypes<VendaRow[]>(),
    supabase.rpc('dashboard_ticket_medio_unidade', { p_inicio: inicio, p_fim: fim }),
    supabase.from('checklists_gerencia').select('avaliado_id, percentual_sim').overrideTypes<ChecklistRow[]>(),
    supabase.from('profiles').select('id, unidade_id').eq('cargo', 'consultor').eq('ativo', true).overrideTypes<ConsultorRow[]>(),
    supabase.from('treinamento_modulos').select('*', { count: 'exact', head: true }).eq('ativo', true),
    supabase.from('avaliacoes_gerente').select('gerente_id, periodo, nota').order('periodo', { ascending: false }).overrideTypes<UltimaAvaliacao[]>(),
  ])

  const metaPorUnidade = new Map((metasData ?? []).map((m) => [m.unidade_id, m.valor_meta]))
  const realizadoPorUnidade = new Map<string, number>()
  for (const v of vendasData ?? []) {
    realizadoPorUnidade.set(v.unidade_id, (realizadoPorUnidade.get(v.unidade_id) ?? 0) + 1)
  }
  const ticketPorUnidade = new Map(((ticketData ?? []) as TicketMedio[]).map((t) => [t.unidade_id, t.ticket_medio]))

  const checklistsPorGerente = new Map<string, number[]>()
  for (const c of checklistsData ?? []) {
    const lista = checklistsPorGerente.get(c.avaliado_id) ?? []
    lista.push(c.percentual_sim)
    checklistsPorGerente.set(c.avaliado_id, lista)
  }

  const consultoresPorUnidade = new Map<string, string[]>()
  for (const c of consultoresData ?? []) {
    if (!c.unidade_id) continue
    const lista = consultoresPorUnidade.get(c.unidade_id) ?? []
    lista.push(c.id)
    consultoresPorUnidade.set(c.unidade_id, lista)
  }
  const idsConsultores = (consultoresData ?? []).map((c) => c.id)
  let aprovadosPorConsultor = new Map<string, number>()
  if (idsConsultores.length > 0) {
    const { data: progressoData } = await supabase
      .from('treinamento_progresso')
      .select('consultor_id, aprovado_em')
      .in('consultor_id', idsConsultores)
      .overrideTypes<ProgressoRow[]>()
    aprovadosPorConsultor = new Map()
    for (const p of progressoData ?? []) {
      if (!p.aprovado_em) continue
      aprovadosPorConsultor.set(p.consultor_id, (aprovadosPorConsultor.get(p.consultor_id) ?? 0) + 1)
    }
  }

  const ultimaAvaliacaoPorGerente = new Map<string, UltimaAvaliacao>()
  for (const a of avaliacoesData ?? []) {
    if (!ultimaAvaliacaoPorGerente.has(a.gerente_id)) ultimaAvaliacaoPorGerente.set(a.gerente_id, a)
  }

  function mediaArray(nums: number[]): number | null {
    if (nums.length === 0) return null
    return nums.reduce((a, b) => a + b, 0) / nums.length
  }

  function treinamentoPctUnidade(unidade_id: string | null): number | null {
    if (!unidade_id || !totalModulosAtivos) return null
    const ids = consultoresPorUnidade.get(unidade_id) ?? []
    if (ids.length === 0) return null
    const pcts = ids.map((id) => ((aprovadosPorConsultor.get(id) ?? 0) / totalModulosAtivos) * 100)
    return mediaArray(pcts)
  }

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="avaliacao-gerentes"
      />
      <div className="flex flex-1 flex-col gap-4 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            Avaliação de desempenho — Gerentes
          </div>
          <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">
            Visão só do admin. Indicadores do mês atual + a última avaliação registrada.
          </p>

          <div className="mt-4 flex flex-col gap-3">
            {gerentes.length === 0 ? (
              <div className="empty-state">Nenhum gerente ativo.</div>
            ) : (
              gerentes.map((g) => {
                const meta = g.unidade_id ? metaPorUnidade.get(g.unidade_id) ?? 0 : 0
                const realizado = g.unidade_id ? realizadoPorUnidade.get(g.unidade_id) ?? 0 : 0
                const pctMeta = meta > 0 ? (realizado / meta) * 100 : 0
                const ticket = g.unidade_id ? ticketPorUnidade.get(g.unidade_id) : undefined
                const mediaChecklist = mediaArray(checklistsPorGerente.get(g.id) ?? [])
                const pctTreinamento = treinamentoPctUnidade(g.unidade_id)
                const ultima = ultimaAvaliacaoPorGerente.get(g.id)

                return (
                  <Link
                    key={g.id}
                    href={`/avaliacao-gerentes/${g.id}`}
                    className="card sec-pad block hover:border-[var(--coral)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">
                        {g.nome}
                        <span className="ml-1 font-normal normal-case text-[var(--text-muted)]">
                          · {g.unidades?.nome ?? 'sem unidade'}
                        </span>
                      </p>
                      {ultima && (
                        <span className="badge badge-neutro">
                          {ultima.periodo}
                          {ultima.nota !== null ? ` · nota ${ultima.nota}` : ''}
                        </span>
                      )}
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <MiniStat label="Meta do mês" value={meta > 0 ? `${realizado}/${meta}` : '—'} cor={meta > 0 ? metaColor(pctMeta).fillColor : undefined} />
                      <MiniStat label="Ticket médio" value={ticket ? ticket.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL', maximumFractionDigits: 0 }) : '—'} />
                      <MiniStat label="Checklists (méd.)" value={mediaChecklist !== null ? `${mediaChecklist.toFixed(0)}%` : '—'} />
                      <MiniStat label="Treinamento equipe" value={pctTreinamento !== null ? `${pctTreinamento.toFixed(0)}%` : '—'} />
                    </div>
                  </Link>
                )
              })
            )}
          </div>
        </div>
      </div>
    </>
  )
}

function MiniStat({ label, value, cor }: { label: string; value: string; cor?: string }) {
  return (
    <div>
      <p className="text-[.6rem] uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
      <p className="text-[.9rem] font-bold" style={{ color: cor }}>
        {value}
      </p>
    </div>
  )
}
