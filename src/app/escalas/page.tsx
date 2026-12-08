import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo } from '@/lib/membros'
import { mesAtualISO, mesLabel } from '@/lib/metas'
import { diasDoMes, diaSemanaInicial, type ConfigEscala, type PessoaEscala } from '@/lib/escalas'
import { EscalaForm } from '@/components/EscalaForm'
import { salvarEscala, salvarConfig } from './actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Consultor = { id: string; nome: string; unidade_id: string | null; unidades: { nome: string } | null }
type EscalaRow = { consultor_id: string; equipe: 'A' | 'B'; dia_folga_semana_cheia: number; funcao: string | null }
type ConfigRow = { segunda_semana1: string; equipe_sabado_semana1: 'A' | 'B' }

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
  searchParams: Promise<{ mes?: string; error?: string; unidade?: string }>
}) {
  const { mes: mesParam, error, unidade: unidadeParam } = await searchParams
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

  const isAdmin = profile?.cargo === 'admin'

  // Por enquanto só o admin enxerga essa tela — pedido explícito, feature
  // ainda em ajuste. Quando abrir pra gerente/supervisor também, a edição
  // continua só do admin (ver soGerencia em actions.ts).
  if (!isAdmin) {
    return null
  }

  const verTudo = podeVerTudo(profile?.cargo)

  // Só a galera comercial (consultor/supervisor/gerente) — financeiro,
  // pos_venda, sdr, social_media, admin e visualizador ficam de fora, não
  // seguem escala de revezamento. Admin vê todo mundo; gerente/supervisor só
  // a própria unidade.
  //
  // Gilmar Rocha (gerente, sem unidade fixa) fica fora igual já é na
  // Avaliação de Gerentes — pedido explícito, não segue escala.
  const GILMAR_ROCHA_ID = 'da158af0-5e4e-4e36-9816-24c03b08d7d4'
  let q = supabase
    .from('profiles')
    .select('id, nome, unidade_id, unidades(nome)')
    .eq('ativo', true)
    .in('cargo', ['consultor', 'supervisor', 'gerente'])
    .neq('id', GILMAR_ROCHA_ID)
    .order('nome')
  if (!isAdmin && profile?.unidade_id) {
    q = q.eq('unidade_id', profile.unidade_id)
  }
  const { data: consultoresData } = await q.overrideTypes<Consultor[]>()
  const consultores = consultoresData ?? []

  const { data: escalasData } = await supabase
    .from('escalas_revezamento')
    .select('consultor_id, equipe, dia_folga_semana_cheia, funcao')
    .in('consultor_id', consultores.map((c) => c.id))
    .overrideTypes<EscalaRow[]>()
  const escalaPor = new Map((escalasData ?? []).map((e) => [e.consultor_id, e]))

  const { data: configData } = await supabase
    .from('escalas_config')
    .select('segunda_semana1, equipe_sabado_semana1')
    .eq('id', true)
    .single<ConfigRow>()
  const config: ConfigEscala | null = configData
    ? { segundaSemana1: configData.segunda_semana1, equipeSabadoSemana1: configData.equipe_sabado_semana1 }
    : null

  const offsetInicial = diaSemanaInicial(mes)
  const diasSemana = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

  // Agrupa por unidade pra quem vê mais de uma (admin) — gerente/supervisor
  // já têm a query filtrada na própria unidade, então sempre dá um grupo só.
  const grupoPor = new Map<string, { chave: string; nomeUnidade: string; pessoas: Consultor[] }>()
  for (const c of consultores) {
    const chave = c.unidade_id ?? 'sem-unidade'
    const nomeUnidade = c.unidades?.nome ?? 'Sem unidade'
    if (!grupoPor.has(chave)) grupoPor.set(chave, { chave, nomeUnidade, pessoas: [] })
    grupoPor.get(chave)!.pessoas.push(c)
  }
  const todosGrupos = Array.from(grupoPor.values()).sort((a, b) => a.nomeUnidade.localeCompare(b.nomeUnidade))

  // Abas por unidade (só faz sentido com mais de uma, ou seja, pro admin) —
  // filtra pra uma loja por vez em vez de empilhar tudo na tela, mais fácil
  // de achar quem se procura.
  const mostrarAbas = isAdmin && todosGrupos.length > 1
  const unidadeAtiva = mostrarAbas ? unidadeParam || todosGrupos[0].chave : ''
  const grupos = mostrarAbas ? todosGrupos.filter((g) => g.chave === unidadeAtiva) : todosGrupos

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
              <span style={{ background: 'var(--danger)' }} className="inline-block h-3 w-3 rounded-sm" /> Folga
            </span>
          </p>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              {error}
            </p>
          )}

          <details className="mt-4 rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2">
            <summary className="cursor-pointer py-1 text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
              Configuração do calendário de semanas
            </summary>
            <form action={salvarConfig} className="mt-3 flex flex-wrap items-end gap-2 pb-2">
              <input type="hidden" name="mes" value={mes} />
              <div className="form-group" style={{ marginBottom: 0, maxWidth: 190 }}>
                <label>Segunda-feira da Semana 1</label>
                <input type="date" name="segunda_semana1" defaultValue={config?.segundaSemana1 ?? ''} required />
              </div>
              <div className="form-group" style={{ marginBottom: 0, minWidth: 150 }}>
                <label>Equipe que trabalha sábado na Semana 1</label>
                <select name="equipe_sabado_semana1" defaultValue={config?.equipeSabadoSemana1 ?? 'A'}>
                  <option value="A">A</option>
                  <option value="B">B</option>
                </select>
              </div>
              <button type="submit" className="btn btn-outline btn-sm">
                Salvar configuração
              </button>
            </form>
          </details>

          {mostrarAbas && (
            <div className="chip-row mt-4">
              {todosGrupos.map((g) => (
                <a
                  key={g.chave}
                  href={`?mes=${mes}&unidade=${g.chave}`}
                  className={
                    g.chave === unidadeAtiva
                      ? 'whitespace-nowrap rounded-full bg-[var(--coral)] px-4 py-2 text-[.75rem] font-bold tracking-wide text-white'
                      : 'whitespace-nowrap rounded-full border border-[var(--border)] px-4 py-2 text-[.75rem] font-bold tracking-wide text-[var(--text-muted)] transition-colors hover:text-white'
                  }
                >
                  {g.nomeUnidade}
                </a>
              ))}
            </div>
          )}

          <div className="mt-4 flex flex-col gap-6">
            {consultores.length === 0 ? (
              <div className="empty-state">Nenhum membro da equipe encontrado.</div>
            ) : (
              grupos.map((grupo) => (
                <div key={grupo.chave} className="flex flex-col gap-4">
                  {grupo.pessoas.map((c) => {
                    const escala = escalaPor.get(c.id)
                    const pessoa: PessoaEscala | null = escala
                      ? { equipe: escala.equipe, diaFolgaSemanaCheia: escala.dia_folga_semana_cheia }
                      : null
                    const calendario = pessoa && config ? diasDoMes(mes, pessoa, config) : null

                    return (
                      <div key={c.id}>
                        <div className="sec-header">
                          <div className="sec-title">
                            {c.nome}
                            {escala?.funcao && (
                              <span className="ml-2 text-[.68rem] normal-case text-[var(--text-muted)]">
                                {escala.funcao}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="sec-body sec-pad flex flex-col gap-3">
                          {calendario && (
                            <div style={{ maxWidth: 280 }}>
                              <div className="grid grid-cols-7 gap-1">
                                {diasSemana.map((letra, i) => (
                                  <div
                                    key={`${letra}-${i}`}
                                    className="flex h-6 items-center justify-center text-[.64rem] font-bold text-[var(--text-muted)]"
                                  >
                                    {letra}
                                  </div>
                                ))}
                                {Array.from({ length: offsetInicial }, (_, i) => (
                                  <div key={`vazio-${i}`} />
                                ))}
                                {calendario.map((d) => (
                                  <div
                                    key={d.data}
                                    title={d.tipo === 'folga' ? 'Folga' : 'Trabalho'}
                                    style={{ background: d.tipo === 'folga' ? 'var(--danger)' : 'var(--warning)' }}
                                    className="flex aspect-square items-center justify-center rounded-sm text-[.7rem] font-bold text-[#0d1420]"
                                  >
                                    {d.dia}
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                          {!pessoa && (
                            <p className="text-[.72rem] normal-case text-[var(--text-muted)]">
                              Sem escala definida ainda.
                            </p>
                          )}
                          {pessoa && !config && (
                            <p className="text-[.72rem] normal-case text-[var(--text-muted)]">
                              Configure o calendário de semanas acima pra ver o calendário dessa pessoa.
                            </p>
                          )}

                          <EscalaForm
                            consultorId={c.id}
                            mes={mes}
                            equipe={escala?.equipe ?? 'A'}
                            diaFolgaSemanaCheia={escala?.dia_folga_semana_cheia ?? 3}
                            funcao={escala?.funcao ?? ''}
                            temEscala={Boolean(pessoa)}
                            action={salvarEscala}
                          />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </>
  )
}
