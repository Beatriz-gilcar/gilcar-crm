import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ConfirmButton } from '@/components/ConfirmButton'
import { mesAtualISO, mesRange, semestreAtual, mesLabel, metaColor } from '@/lib/metas'
import { formatBRL } from '@/lib/ordens'
import { podeVerTudo } from '@/lib/membros'
import { classificacaoNota } from '@/lib/avaliacaoGerente'
import { salvarAvaliacao, excluirAvaliacao } from '../actions'

type ProfileSummary = { nome: string; cargo: string }
type GerenteDetail = { id: string; nome: string; unidade_id: string | null; unidades: { nome: string } | null }
type TicketMedio = { unidade_id: string; ticket_medio: number }
type ChecklistRow = { percentual_sim: number }
type ConsultorRow = { id: string; nome: string }
type ProgressoRow = { consultor_id: string; aprovado_em: string | null }
type Avaliacao = { id: string; periodo: string; nota: number | null; comentario: string | null; updated_at: string; avaliador: { nome: string } | null }
type AvaliacaoCompletaResumo = { id: string; periodo: string; nota_final: number | null; updated_at: string }

export default async function AvaliacaoGerenteDetalhePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  const { error } = await searchParams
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

  if (!isAdmin) {
    redirect('/')
  }

  const { data: gerente } = await supabase
    .from('profiles')
    .select('id, nome, unidade_id, unidades(nome)')
    .eq('id', id)
    .in('cargo', ['gerente', 'supervisor'])
    .single<GerenteDetail>()

  if (!gerente) {
    notFound()
  }

  const mes = mesAtualISO()
  const { inicio, fim } = mesRange(mes)

  const [
    { data: metaData },
    { count: realizado },
    { data: ticketData },
    { data: checklistsData },
    { data: consultoresData },
    { count: totalModulosAtivos },
    { data: avaliacoesData },
    { data: avaliacoesCompletasData },
  ] = await Promise.all([
    gerente.unidade_id
      ? supabase.from('metas').select('valor_meta').eq('tipo', 'vendas').eq('periodo', mes).eq('escopo', 'unidade').eq('unidade_id', gerente.unidade_id).maybeSingle<{ valor_meta: number }>()
      : Promise.resolve({ data: null }),
    gerente.unidade_id
      ? supabase.from('vendas').select('*', { count: 'exact', head: true }).eq('status', 'ativa').eq('unidade_id', gerente.unidade_id).gte('data', inicio).lt('data', fim)
      : Promise.resolve({ count: 0 }),
    supabase.rpc('dashboard_ticket_medio_unidade', { p_inicio: inicio, p_fim: fim }),
    supabase.from('checklists_gerencia').select('percentual_sim').eq('avaliado_id', gerente.id).overrideTypes<ChecklistRow[]>(),
    gerente.unidade_id
      ? supabase.from('profiles').select('id, nome').eq('cargo', 'consultor').eq('ativo', true).eq('unidade_id', gerente.unidade_id).order('nome').overrideTypes<ConsultorRow[]>()
      : Promise.resolve({ data: [] as ConsultorRow[] }),
    supabase.from('treinamento_modulos').select('*', { count: 'exact', head: true }).eq('ativo', true),
    supabase
      .from('avaliacoes_gerente')
      .select('id, periodo, nota, comentario, updated_at, avaliador:profiles!avaliacoes_gerente_avaliado_por_fkey(nome)')
      .eq('gerente_id', gerente.id)
      .order('periodo', { ascending: false })
      .overrideTypes<Avaliacao[]>(),
    supabase
      .from('avaliacoes_gerente_completas')
      .select('id, periodo, nota_final, updated_at')
      .eq('gerente_id', gerente.id)
      .order('periodo', { ascending: false })
      .overrideTypes<AvaliacaoCompletaResumo[]>(),
  ])

  const meta = metaData?.valor_meta ?? 0
  const realizadoNum = realizado ?? 0
  const pctMeta = meta > 0 ? (realizadoNum / meta) * 100 : 0
  const ticket = ((ticketData ?? []) as TicketMedio[]).find((t) => t.unidade_id === gerente.unidade_id)?.ticket_medio
  const mediaChecklist =
    (checklistsData ?? []).length > 0
      ? (checklistsData ?? []).reduce((a, c) => a + c.percentual_sim, 0) / (checklistsData ?? []).length
      : null

  const consultores = consultoresData ?? []
  const idsConsultores = consultores.map((c) => c.id)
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

  const avaliacoes = avaliacoesData ?? []
  const avaliacoesCompletas = avaliacoesCompletasData ?? []
  const periodoAtual = semestreAtual()
  const avaliacaoAtual = avaliacoes.find((a) => a.periodo === periodoAtual)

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
        <div className="mx-auto w-full max-w-2xl">
          <Link href="/avaliacao-gerentes" className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← Avaliação de gerentes
          </Link>

          <div className="mt-2 sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            {gerente.nome}
          </div>
          <p className="text-[.72rem] normal-case text-[var(--text-muted)]">{gerente.unidades?.nome ?? 'sem unidade'}</p>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="kpi-grid mt-4">
            <div className="kpi-card">
              <div className="kpi-label">Meta do mês ({mesLabel(mes)})</div>
              <div className="kpi-val" style={{ color: meta > 0 ? metaColor(pctMeta).fillColor : undefined }}>
                {meta > 0 ? `${realizadoNum}/${meta}` : '—'}
              </div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Ticket médio (mês)</div>
              <div className="kpi-val">{ticket ? formatBRL(ticket) : '—'}</div>
            </div>
            <div className="kpi-card">
              <div className="kpi-label">Checklists (média histórica)</div>
              <div className="kpi-val">{mediaChecklist !== null ? `${mediaChecklist.toFixed(0)}%` : '—'}</div>
            </div>
          </div>

          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/gerencia?avaliado_id=${gerente.id}`} className="btn btn-outline btn-sm">
              Ver checklists dele
            </Link>
            <Link href={`/dashboard?unidade=${gerente.unidade_id ?? ''}`} className="btn btn-outline btn-sm">
              Ver no Dashboard
            </Link>
          </div>

          <div className="mt-6">
            <div className="sec-header">
              <div className="sec-title">Treinamento da equipe</div>
            </div>
            <div className="sec-body" style={{ padding: 0 }}>
              {consultores.length === 0 ? (
                <div className="empty-state">Sem consultores ativos na unidade.</div>
              ) : (
                consultores.map((c) => {
                  const feitas = aprovadosPorConsultor.get(c.id) ?? 0
                  const pct = totalModulosAtivos ? (feitas / totalModulosAtivos) * 100 : 0
                  return (
                    <Link
                      key={c.id}
                      href={`/treinamento/${c.id}`}
                      className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0 hover:bg-white/[.02]"
                    >
                      <span className="normal-case text-white">{c.nome}</span>
                      <span className="text-[.78rem]" style={{ color: metaColor(pct).fillColor }}>
                        {feitas}/{totalModulosAtivos ?? 0} módulos
                      </span>
                    </Link>
                  )
                })
              )}
            </div>
          </div>

          <div className="mt-6">
            <div className="sec-header">
              <div className="sec-title">Avaliações</div>
            </div>

            <form action={salvarAvaliacao} className="card sec-pad flex flex-col gap-3">
              <input type="hidden" name="gerente_id" value={gerente.id} />
              <div className="grid2">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Período</label>
                  <input name="periodo" type="text" defaultValue={avaliacaoAtual?.periodo ?? periodoAtual} placeholder="2026-S1" required />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Nota (0 a 10)</label>
                  <input name="nota" type="number" min="0" max="10" step="0.1" defaultValue={avaliacaoAtual?.nota ?? ''} />
                </div>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Comentário</label>
                <textarea name="comentario" rows={4} defaultValue={avaliacaoAtual?.comentario ?? ''} />
              </div>
              <button type="submit" className="btn btn-red self-start">
                {avaliacaoAtual ? 'Atualizar avaliação' : 'Salvar avaliação'}
              </button>
            </form>

            <div className="mt-4 sec-body" style={{ padding: 0 }}>
              {avaliacoes.length === 0 ? (
                <div className="empty-state">Nenhuma avaliação registrada ainda.</div>
              ) : (
                avaliacoes.map((a) => (
                  <div key={a.id} className="border-t border-[var(--border)] px-4 py-3 first:border-t-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">
                        {a.periodo}
                        {a.nota !== null && <span className="ml-2 text-[var(--coral)]">nota {a.nota}</span>}
                      </p>
                      <form action={excluirAvaliacao}>
                        <input type="hidden" name="id" value={a.id} />
                        <input type="hidden" name="gerente_id" value={gerente.id} />
                        <ConfirmButton
                          className="text-[.68rem] font-bold text-[var(--danger)] hover:underline"
                          confirmMessage={`Excluir a avaliação de ${a.periodo}?`}
                        >
                          Excluir
                        </ConfirmButton>
                      </form>
                    </div>
                    {a.comentario && <p className="mt-1 normal-case text-[.82rem] text-white">{a.comentario}</p>}
                    <p className="mt-1 text-[.66rem] normal-case text-[var(--text-muted)]">
                      Por {a.avaliador?.nome ?? '—'} · {new Date(a.updated_at).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="mt-6">
            <div className="sec-header">
              <div className="sec-title">Avaliação completa (semestral)</div>
            </div>
            <p className="mb-3 text-[.72rem] normal-case text-[var(--text-muted)]">
              Formulário completo — resultados, competências, visão da equipe e plano de ação.
            </p>
            <Link href={`/avaliacao-gerentes/${gerente.id}/completa/novo`} className="btn btn-outline btn-sm">
              + Nova avaliação completa
            </Link>
            <div className="mt-3 sec-body" style={{ padding: 0 }}>
              {avaliacoesCompletas.length === 0 ? (
                <div className="empty-state">Nenhuma avaliação completa registrada ainda.</div>
              ) : (
                avaliacoesCompletas.map((a) => {
                  const classificacao = classificacaoNota(a.nota_final)
                  return (
                    <Link
                      key={a.id}
                      href={`/avaliacao-gerentes/${gerente.id}/completa/${a.id}`}
                      className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0 hover:bg-white/[.02]"
                    >
                      <span className="normal-case text-white">{a.periodo}</span>
                      <span className="text-[.78rem] font-bold" style={{ color: classificacao?.cor }}>
                        {a.nota_final !== null ? a.nota_final.toFixed(2) : '—'}
                        {classificacao ? ` · ${classificacao.label}` : ''}
                      </span>
                    </Link>
                  )
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
