import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import { mesAtualISO, mesLabel } from '@/lib/metas'
import { diasDoMes, type PadraoEscala } from '@/lib/escalas'
import { salvarEscala } from './actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Consultor = { id: string; nome: string; unidade_id: string | null; unidades: { nome: string } | null }
type EscalaRow = { consultor_id: string; dias_trabalho: number; dias_folga: number; ancora_folga: string }

function mesAnterior(mes: string): string {
  const [ano, m] = mes.split('-').map(Number)
  const d = new Date(ano, m - 2, 1)
  return d.toISOString().slice(0, 7)
}
function mesSeguinte(mes: string): string {
  const [ano, m] = mes.split('-').map(Number)
  const d = new Date(ano, m, 1)
  return d.toISOString().slice(0, 7)
}

export default async function EscalasPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string; error?: string }>
}) {
  const { mes: mesParam, error } = await searchParams
  const mes = mesParam || mesAtualISO()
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

  if (!isGerenciaCargo(profile?.cargo)) {
    return null
  }

  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'

  // Admin vê todo mundo; gerente/supervisor só a própria unidade.
  let q = supabase
    .from('profiles')
    .select('id, nome, unidade_id, unidades(nome)')
    .eq('ativo', true)
    .neq('cargo', 'visualizador')
    .order('nome')
  if (!isAdmin && profile?.unidade_id) {
    q = q.eq('unidade_id', profile.unidade_id)
  }
  const { data: consultoresData } = await q.overrideTypes<Consultor[]>()
  const consultores = consultoresData ?? []

  const { data: escalasData } = await supabase
    .from('escalas_revezamento')
    .select('consultor_id, dias_trabalho, dias_folga, ancora_folga')
    .in('consultor_id', consultores.map((c) => c.id))
    .overrideTypes<EscalaRow[]>()
  const escalaPor = new Map((escalasData ?? []).map((e) => [e.consultor_id, e]))

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="escalas"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-5xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              🔁 Escala de Revezamento — {mesLabel(mes)}
            </div>
            <div className="flex items-center gap-2">
              <a href={`?mes=${mesAnterior(mes)}`} className="btn btn-outline btn-sm">
                ← Anterior
              </a>
              <a href={`?mes=${mesAtualISO()}`} className="btn btn-outline btn-sm">
                Hoje
              </a>
              <a href={`?mes=${mesSeguinte(mes)}`} className="btn btn-outline btn-sm">
                Próximo →
              </a>
            </div>
          </div>

          <p className="mt-1 flex flex-wrap items-center gap-3 text-[.72rem] normal-case text-[var(--text-muted)]">
            <span className="flex items-center gap-1">
              <span style={{ background: 'var(--warning)' }} className="inline-block h-3 w-3 rounded-sm" /> Trabalho
            </span>
            <span className="flex items-center gap-1">
              <span style={{ background: 'var(--success)' }} className="inline-block h-3 w-3 rounded-sm" /> Folga
            </span>
          </p>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="mt-4 flex flex-col gap-4">
            {consultores.length === 0 ? (
              <div className="empty-state">Nenhum membro da equipe encontrado.</div>
            ) : (
              consultores.map((c) => {
                const escala = escalaPor.get(c.id)
                const padrao: PadraoEscala | null = escala
                  ? { diasTrabalho: escala.dias_trabalho, diasFolga: escala.dias_folga, ancoraFolga: escala.ancora_folga }
                  : null
                const calendario = padrao ? diasDoMes(mes, padrao) : null

                return (
                  <div key={c.id}>
                    <div className="sec-header">
                      <div className="sec-title">
                        {c.nome}
                        {isAdmin && c.unidades?.nome && (
                          <span className="ml-2 text-[.68rem] normal-case text-[var(--text-muted)]">
                            {c.unidades.nome}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="sec-body sec-pad flex flex-col gap-3">
                      {calendario && (
                        <div className="overflow-x-auto">
                          <div className="flex gap-1">
                            {calendario.map((d) => (
                              <div
                                key={d.data}
                                title={d.tipo === 'folga' ? 'Folga' : 'Trabalho'}
                                style={{ background: d.tipo === 'folga' ? 'var(--success)' : 'var(--warning)' }}
                                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-sm text-[.68rem] font-bold text-[#0d1420]"
                              >
                                {d.dia}
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                      {!padrao && (
                        <p className="text-[.72rem] normal-case text-[var(--text-muted)]">
                          Sem escala definida ainda.
                        </p>
                      )}

                      <form action={salvarEscala} className="flex flex-wrap items-end gap-2">
                        <input type="hidden" name="consultor_id" value={c.id} />
                        <input type="hidden" name="mes" value={mes} />
                        <div className="form-group" style={{ marginBottom: 0, maxWidth: 110 }}>
                          <label>Dias trabalho</label>
                          <input
                            name="dias_trabalho"
                            type="number"
                            min={1}
                            defaultValue={escala?.dias_trabalho ?? 6}
                            required
                          />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0, maxWidth: 110 }}>
                          <label>Dias folga</label>
                          <input name="dias_folga" type="number" min={1} defaultValue={escala?.dias_folga ?? 2} required />
                        </div>
                        <div className="form-group" style={{ marginBottom: 0, maxWidth: 170 }}>
                          <label>Primeiro dia de folga</label>
                          <input name="ancora_folga" type="date" defaultValue={escala?.ancora_folga ?? ''} required />
                        </div>
                        <button type="submit" className="btn btn-outline btn-sm">
                          {padrao ? 'Atualizar escala' : 'Criar escala'}
                        </button>
                      </form>
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </div>
      </div>
    </>
  )
}
