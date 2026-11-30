import Link from 'next/link'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ConfirmButton } from '@/components/ConfirmButton'
import { SubmitButton } from '@/components/SubmitButton'
import { AtividadesDia } from '@/components/AtividadesDia'
import { TelefoneInput } from '@/components/TelefoneInput'
import { origemPresencialLabel, origemDigitalLabel } from '@/lib/atendimentos'
import { normalizarTelefone } from '@/lib/whatsapp'
import { dataHoraBR } from '@/lib/datas'
import { atividadeCampos, type AtividadeCampo } from '@/lib/atividades'
import { podeVerTudo, isSomenteLeitura } from '@/lib/membros'
import {
  registrarAtendimento,
  excluirAtendimento,
  registrarDia,
  enviarParaAprovacao,
  confirmarComparecimento,
} from './actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }

type Atendimento = {
  id: string
  consultor_id?: string
  tipo: string
  cliente_nome: string | null
  celular: string | null
  veiculo_interesse: string | null
  cv: string | null
  fechou_negocio: boolean | null
  agendou_visita: boolean | null
  origem: string | null
  observacao: string | null
  data_atendimento: string
}

type Ficha = { status: string }

type AgendamentoPendente = {
  id: string
  cliente_nome: string | null
  celular: string | null
  data_atendimento: string
}

function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}

// Linha de detalhe de 1 atendimento, reaproveitada tanto pro caso de contato
// único (mostra direto) quanto dentro do "Ver os N contatos" de um grupo.
function LinhaAtendimentoDetalhe({ a, nomeConsultor }: { a: Atendimento; nomeConsultor?: string }) {
  return (
    <div className="mt-1">
      <p className="flex flex-wrap items-center gap-2">
        {nomeConsultor && <span className="font-semibold text-white">{nomeConsultor}</span>}
        <span className="badge badge-enviado">{a.tipo === 'presencial' ? 'Presencial' : 'Digital'}</span>
        {a.tipo === 'presencial' && (
          <span className={`badge ${a.fechou_negocio ? 'badge-aprovado' : 'badge-rejeitado'}`}>
            {a.fechou_negocio ? 'Fechou' : 'Não fechou'}
          </span>
        )}
        {a.tipo === 'digital' && (
          <span className={`badge ${a.agendou_visita ? 'badge-aprovado' : 'badge-rejeitado'}`}>
            {a.agendou_visita ? 'Agendou' : 'Não agendou'}
          </span>
        )}
      </p>
      {a.veiculo_interesse && <p className="mt-1 normal-case text-white">{a.veiculo_interesse}</p>}
    </div>
  )
}

export default async function FichaPage({
  searchParams,
}: {
  searchParams: Promise<{
    data?: string
    error?: string
    success?: string
    busca_de?: string
    busca_ate?: string
  }>
}) {
  const { data: dataParam, error, success, busca_de: buscaDe, busca_ate: buscaAte } = await searchParams
  const data = dataParam || hojeISO()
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
  const isAdmin = profile?.cargo === 'admin'
  const soLeitura = isSomenteLeitura(profile?.cargo)
  // Só o gerente não preenche ficha — apenas pesquisa os atendimentos dos
  // consultores da própria unidade. Supervisor preenche a própria ficha como
  // um consultor (mantém a mesma tela de baixo).
  const apenasBusca = profile?.cargo === 'gerente'

  const idsUnidade: string[] = []
  const nomePorConsultor = new Map<string, string>()
  if (apenasBusca && profile?.unidade_id) {
    const { data: consultores } = await supabase
      .from('profiles')
      .select('id, nome')
      .eq('unidade_id', profile.unidade_id)
    for (const c of consultores ?? []) {
      idsUnidade.push(c.id)
      nomePorConsultor.set(c.id, c.nome)
    }
  }

  const inicio = `${data}T00:00:00Z`
  const fim = new Date(new Date(inicio).getTime() + 24 * 60 * 60 * 1000).toISOString()

  const [{ data: atendimentosData }, { data: ficha }, { data: atividades }] = await Promise.all([
    supabase
      .from('atendimentos')
      .select(
        'id, tipo, cliente_nome, celular, veiculo_interesse, cv, fechou_negocio, agendou_visita, origem, observacao, data_atendimento'
      )
      .eq('consultor_id', user.id)
      .gte('data_atendimento', inicio)
      .lt('data_atendimento', fim)
      .order('data_atendimento', { ascending: false })
      .overrideTypes<Atendimento[]>(),
    supabase
      .from('fichas_diarias')
      .select('status')
      .eq('consultor_id', user.id)
      .eq('data', data)
      .maybeSingle<Ficha>(),
    supabase
      .from('atividades_dia')
      .select(atividadeCampos.join(', '))
      .eq('consultor_id', user.id)
      .eq('data', data)
      .maybeSingle<Record<AtividadeCampo, number>>(),
  ])

  const atendimentos = atendimentosData ?? []

  // Agendamentos (digital, agendou_visita) ainda sem confirmação de
  // comparecimento — independe da data em exibição, senão some da tela assim
  // que o consultor troca de dia e a pendência fica esquecida.
  const { data: agendamentosPendentesData } = await supabase
    .from('atendimentos')
    .select('id, cliente_nome, celular, data_atendimento')
    .eq('consultor_id', user.id)
    .eq('tipo', 'digital')
    .eq('agendou_visita', true)
    .is('compareceu', null)
    .order('data_atendimento', { ascending: true })
    .overrideTypes<AgendamentoPendente[]>()
  const agendamentosPendentes = agendamentosPendentesData ?? []

  // Buscador de atendimentos por intervalo (só os próprios). Independente do
  // dia da ficha; só roda quando a pessoa preenche de/até.
  const temBusca = Boolean(buscaDe || buscaAte)
  let resultadosBusca: Atendimento[] = []
  if (temBusca) {
    let q = supabase
      .from('atendimentos')
      .select(
        'id, consultor_id, tipo, cliente_nome, celular, veiculo_interesse, cv, fechou_negocio, agendou_visita, origem, observacao, data_atendimento'
      )
      .order('data_atendimento', { ascending: false })
    // Gerente: atendimentos dos consultores da unidade. Consultor: só os dele.
    q = apenasBusca
      ? q.in('consultor_id', idsUnidade.length ? idsUnidade : ['00000000-0000-0000-0000-000000000000'])
      : q.eq('consultor_id', user.id)
    if (buscaDe) q = q.gte('data_atendimento', new Date(`${buscaDe}T00:00:00-03:00`).toISOString())
    if (buscaAte) {
      const fimBusca = new Date(`${buscaAte}T00:00:00-03:00`)
      fimBusca.setDate(fimBusca.getDate() + 1)
      q = q.lt('data_atendimento', fimBusca.toISOString())
    }
    const { data: encontrados } = await q.overrideTypes<Atendimento[]>()
    resultadosBusca = encontrados ?? []
  }

  // Agrupa o resumo por telefone (normalizado) pra não repetir o mesmo
  // cliente várias vezes no follow-up mensal quando ele foi atendido mais de
  // uma vez no período. Sem telefone válido não agrupa com ninguém (cada
  // atendimento fica sozinho) — evita juntar duas pessoas diferentes só
  // porque nenhuma informou celular. resultadosBusca já vem ordenado por
  // data desc, então o primeiro item de cada grupo é sempre o mais recente.
  type GrupoTelefone = { chave: string; telefone: string | null; nomes: Set<string>; itens: Atendimento[] }
  const gruposMap = new Map<string, GrupoTelefone>()
  for (const a of resultadosBusca) {
    const telefone = normalizarTelefone(a.celular)
    const chave = telefone ?? `sem-telefone-${a.id}`
    const grupo = gruposMap.get(chave) ?? { chave, telefone, nomes: new Set<string>(), itens: [] }
    if (a.cliente_nome?.trim()) grupo.nomes.add(a.cliente_nome.trim())
    grupo.itens.push(a)
    gruposMap.set(chave, grupo)
  }
  const gruposBusca = [...gruposMap.values()]
  const presenciais = atendimentos.filter((a) => a.tipo === 'presencial')
  const digitais = atendimentos.filter((a) => a.tipo === 'digital')

  const valoresAtividades = Object.fromEntries(
    atividadeCampos.map((c) => [c, atividades?.[c] ?? 0])
  ) as Record<AtividadeCampo, number>

  const statusFicha = ficha?.status ?? null
  const jaEnviada = statusFicha === 'enviado' || statusFicha === 'aprovado'
  const bloqueado = soLeitura || jaEnviada

  const statusBadge: Record<string, { label: string; classe: string }> = {
    pendente: { label: 'Registrado', classe: 'badge-pendente' },
    enviado: { label: 'Enviado para aprovação', classe: 'badge-enviado' },
    aprovado: { label: 'Aprovado', classe: 'badge-aprovado' },
  }

  // Gerente/supervisor: tela só de busca (não preenche ficha).
  if (apenasBusca) {
    return (
      <>
        <Topbar
          nome={profile?.nome ?? user.email ?? ''}
          cargo={profile?.cargo ?? ''}
          verTudo={verTudo}
          isAdmin={isAdmin}
          active="ficha"
        />
        <div className="flex flex-1 flex-col gap-4 px-4 py-8 sm:px-10">
          <div className="mx-auto w-full max-w-2xl">
            <div className="sec-header">
              <div className="sec-title">Buscar atendimentos da unidade</div>
            </div>
            <div className="sec-body sec-pad">
              <form method="get" className="flex flex-wrap items-end gap-3">
                <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
                  <label>De</label>
                  <input type="date" name="busca_de" defaultValue={buscaDe ?? ''} />
                </div>
                <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
                  <label>Até</label>
                  <input type="date" name="busca_ate" defaultValue={buscaAte ?? ''} />
                </div>
                <button type="submit" className="btn btn-red btn-sm">
                  Buscar
                </button>
              </form>

              {temBusca &&
                (resultadosBusca.length === 0 ? (
                  <p className="mt-4 text-[.78rem] text-[var(--text-muted)]">
                    Nenhum atendimento no período.
                  </p>
                ) : (
                  <>
                    <p className="mt-4 text-[.72rem] text-[var(--text-muted)]">
                      {resultadosBusca.length} atendimento{resultadosBusca.length === 1 ? '' : 's'} em{' '}
                      {gruposBusca.length} contato{gruposBusca.length === 1 ? '' : 's'} (agrupado por telefone).
                    </p>
                    <ul className="mt-2 flex flex-col gap-2">
                      {gruposBusca.map((g) => {
                        const nomesDiferentes = g.nomes.size > 1
                        const nomeExibido = g.itens[0].cliente_nome ?? '—'
                        return (
                          <li key={g.chave} className="border-t border-[var(--border)] pt-2 text-[.78rem]">
                            <p className="flex flex-wrap items-center gap-2">
                              <span className="text-[var(--text-muted)]">{dataHoraBR(g.itens[0].data_atendimento)}</span>
                              <span className="font-semibold text-white">{nomeExibido}</span>
                              {g.telefone && (
                                <a
                                  href={`https://wa.me/${g.telefone}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[var(--text-muted)] underline decoration-[var(--text-muted)] hover:text-[var(--coral)]"
                                >
                                  {g.itens[0].celular}
                                </a>
                              )}
                              {g.itens.length > 1 && (
                                <span className="badge badge-neutro">{g.itens.length}x no período</span>
                              )}
                              {nomesDiferentes && (
                                <span className="badge badge-pendente" title={[...g.nomes].join(' / ')}>
                                  ⚠️ nomes diferentes
                                </span>
                              )}
                            </p>

                            {g.itens.length === 1 ? (
                              <LinhaAtendimentoDetalhe a={g.itens[0]} nomeConsultor={nomePorConsultor.get(g.itens[0].consultor_id ?? '') ?? '—'} />
                            ) : (
                              <details className="mt-1">
                                <summary className="cursor-pointer text-[.72rem] font-bold text-[var(--coral)]">
                                  Ver os {g.itens.length} contatos
                                </summary>
                                <div className="mt-2 flex flex-col gap-2 border-l border-[var(--border)] pl-3">
                                  {g.itens.map((a) => (
                                    <div key={a.id}>
                                      <p className="text-[.68rem] text-[var(--text-muted)]">{dataHoraBR(a.data_atendimento)}</p>
                                      <LinhaAtendimentoDetalhe a={a} nomeConsultor={nomePorConsultor.get(a.consultor_id ?? '') ?? '—'} />
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </>
                ))}
            </div>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="ficha"
      />
      <div className="flex flex-1 flex-col gap-4 px-4 py-8 sm:px-10">
        <div className="mx-auto flex w-full max-w-2xl flex-col gap-4">
          {error && (
            <p className="rounded-md bg-[#1a0808] px-3 py-2 text-[.78rem] normal-case text-[var(--red)]">
              {error}
            </p>
          )}
          {success === 'registrado' && (
            <p className="rounded-md bg-[#001600] px-3 py-2 text-[.78rem] normal-case text-[#2db82d]">
              Dia registrado. Confira e envie para aprovação.
            </p>
          )}
          {success === 'enviado' && (
            <p className="rounded-md bg-[#001600] px-3 py-2 text-[.78rem] normal-case text-[#2db82d]">
              Ficha enviada para aprovação.
            </p>
          )}

          {/* ── Registro do dia ─────────────────────────────────────────── */}
          <div>
            <div className="sec-header">
              <div className="sec-title">Registro do dia</div>
              {statusFicha && (
                <span className={`badge ${statusBadge[statusFicha]?.classe ?? 'badge-pendente'}`}>
                  {statusBadge[statusFicha]?.label ?? statusFicha}
                </span>
              )}
            </div>
            <div className="sec-body sec-pad">
              <form method="get" className="flex flex-wrap items-end gap-3">
                <div className="form-group flex-1" style={{ marginBottom: 0, minWidth: 180 }}>
                  <label>Data</label>
                  <input type="date" name="data" defaultValue={data} />
                </div>
                <button type="submit" className="btn btn-outline btn-sm">
                  Trocar data
                </button>
              </form>
            </div>
          </div>

          {/* ── Agendamentos pendentes de confirmar comparecimento ──────── */}
          {agendamentosPendentes.length > 0 && (
            <div>
              <div className="sec-header">
                <div className="sec-title">📅 Agendamentos pendentes de confirmar</div>
                <span className="badge badge-pendente">{agendamentosPendentes.length}</span>
              </div>
              <div className="sec-body" style={{ padding: 0 }}>
                {agendamentosPendentes.map((a) => (
                  <div
                    key={a.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0"
                  >
                    <div className="normal-case">
                      <p className="text-white">{a.cliente_nome ?? '—'}</p>
                      <p className="text-[.7rem] text-[var(--text-muted)]">
                        Agendado em {dataHoraBR(a.data_atendimento)}
                        {a.celular && ` · ${a.celular}`}
                      </p>
                    </div>
                    <form action={confirmarComparecimento} className="flex gap-2">
                      <input type="hidden" name="id" value={a.id} />
                      <input type="hidden" name="data" value={data} />
                      <button type="submit" name="compareceu" value="sim" className="btn btn-outline btn-sm">
                        Compareceu
                      </button>
                      <button type="submit" name="compareceu" value="nao" className="btn btn-outline btn-sm">
                        Não compareceu
                      </button>
                    </form>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Buscar atendimentos por data (só os próprios) ───────────── */}
          <div>
            <div className="sec-header">
              <div className="sec-title">🔎 Buscar meus atendimentos por data</div>
            </div>
            <div className="sec-body sec-pad">
              <form method="get" className="flex flex-wrap items-end gap-3">
                <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
                  <label>De</label>
                  <input type="date" name="busca_de" defaultValue={buscaDe ?? ''} />
                </div>
                <div className="form-group" style={{ marginBottom: 0, maxWidth: 160 }}>
                  <label>Até</label>
                  <input type="date" name="busca_ate" defaultValue={buscaAte ?? ''} />
                </div>
                <button type="submit" className="btn btn-outline btn-sm">
                  Buscar
                </button>
              </form>

              {temBusca &&
                (resultadosBusca.length === 0 ? (
                  <p className="mt-3 text-[.78rem] text-[var(--text-muted)]">
                    Nenhum atendimento seu no período.
                  </p>
                ) : (
                  <>
                    <p className="mt-3 text-[.72rem] text-[var(--text-muted)]">
                      {resultadosBusca.length} atendimento{resultadosBusca.length === 1 ? '' : 's'} em{' '}
                      {gruposBusca.length} contato{gruposBusca.length === 1 ? '' : 's'} (agrupado por telefone).
                    </p>
                    <ul className="mt-2 flex flex-col gap-2">
                      {gruposBusca.map((g) => {
                        const nomesDiferentes = g.nomes.size > 1
                        const nomeExibido = g.itens[0].cliente_nome ?? '—'
                        return (
                          <li key={g.chave} className="border-t border-[var(--border)] pt-2 text-[.78rem]">
                            <p className="flex flex-wrap items-center gap-2">
                              <span className="text-[var(--text-muted)]">{dataHoraBR(g.itens[0].data_atendimento)}</span>
                              <span className="font-semibold text-white">{nomeExibido}</span>
                              {g.telefone && (
                                <a
                                  href={`https://wa.me/${g.telefone}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[var(--text-muted)] underline decoration-[var(--text-muted)] hover:text-[var(--coral)]"
                                >
                                  {g.itens[0].celular}
                                </a>
                              )}
                              {g.itens.length > 1 && (
                                <span className="badge badge-neutro">{g.itens.length}x no período</span>
                              )}
                              {nomesDiferentes && (
                                <span className="badge badge-pendente" title={[...g.nomes].join(' / ')}>
                                  ⚠️ nomes diferentes
                                </span>
                              )}
                            </p>

                            {g.itens.length === 1 ? (
                              <LinhaAtendimentoDetalhe a={g.itens[0]} />
                            ) : (
                              <details className="mt-1">
                                <summary className="cursor-pointer text-[.72rem] font-bold text-[var(--coral)]">
                                  Ver os {g.itens.length} contatos
                                </summary>
                                <div className="mt-2 flex flex-col gap-2 border-l border-[var(--border)] pl-3">
                                  {g.itens.map((a) => (
                                    <div key={a.id}>
                                      <p className="text-[.68rem] text-[var(--text-muted)]">{dataHoraBR(a.data_atendimento)}</p>
                                      <LinhaAtendimentoDetalhe a={a} />
                                    </div>
                                  ))}
                                </div>
                              </details>
                            )}
                          </li>
                        )
                      })}
                    </ul>
                  </>
                ))}
            </div>
          </div>

          {jaEnviada && (
            <p className="rounded-md bg-[#0f1830] px-3 py-2 text-[.75rem] normal-case text-[var(--text-muted)]">
              Esta ficha já foi enviada para aprovação. Para corrigir algo, peça ao seu gerente.
            </p>
          )}

          {/* ── Novo atendimento ────────────────────────────────────────── */}
          {!bloqueado && (
            <>
              <FormAtendimento tipo="presencial" data={data} />
              <FormAtendimento tipo="digital" data={data} />
            </>
          )}

          {/* ── Enviados hoje ───────────────────────────────────────────── */}
          <div>
            <div className="sec-header">
              <div className="sec-title">Atendimentos já enviados</div>
              <span className="badge badge-enviado">
                {presenciais.length} pres · {digitais.length} dig
              </span>
            </div>
            <div className="sec-body" style={{ padding: 0 }}>
              {atendimentos.length === 0 ? (
                <div className="empty-state">Nenhum atendimento enviado ainda.</div>
              ) : (
                <ul className="flex flex-col">
                  {atendimentos.map((a) => {
                    const origemLabel =
                      a.tipo === 'presencial'
                        ? origemPresencialLabel[a.origem ?? '']
                        : origemDigitalLabel[a.origem ?? '']

                    return (
                      <li
                        key={a.id}
                        className="flex items-start justify-between gap-3 border-t border-[var(--border)] px-4 py-3 first:border-t-0"
                      >
                        <div className="flex flex-col gap-1">
                          <p className="flex flex-wrap items-center gap-2">
                            <span className="badge badge-enviado">
                              {a.tipo === 'presencial' ? 'Presencial' : 'Digital'}
                            </span>
                            {a.fechou_negocio && <span className="badge badge-aprovado">Fechou</span>}
                            {a.agendou_visita && <span className="badge badge-pendente">Agendou</span>}
                          </p>
                          <p className="normal-case text-[.85rem] text-white">
                            {a.cliente_nome ?? '—'}
                            {a.celular && <> · {a.celular}</>}
                            {a.veiculo_interesse && <> · {a.veiculo_interesse}</>}
                          </p>
                          {(origemLabel || a.observacao) && (
                            <p className="text-[.72rem] normal-case text-[var(--text-muted)]">
                              {origemLabel}
                              {origemLabel && a.observacao && ' · '}
                              {a.observacao}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-2">
                          {/* "Virou venda" leva os dados do atendimento pra uma
                              OS nova, como o converterEmVenda() do antigo. Fica
                              disponível mesmo com a ficha já enviada — a venda
                              pode fechar depois, e criar OS não altera a ficha. */}
                          <Link
                            href={`/ordens/new?${new URLSearchParams({
                              ...(a.cliente_nome ? { cliente: a.cliente_nome } : {}),
                              ...(a.celular ? { celular: a.celular } : {}),
                              ...(a.veiculo_interesse ? { veiculo: a.veiculo_interesse } : {}),
                            }).toString()}`}
                            className="btn btn-red btn-sm whitespace-nowrap"
                          >
                            → Virou venda
                          </Link>
                          {!bloqueado && (
                            <form action={excluirAtendimento}>
                              <input type="hidden" name="id" value={a.id} />
                              <input type="hidden" name="data" value={data} />
                              <ConfirmButton
                                className="btn btn-outline btn-sm"
                                confirmMessage={`Excluir o atendimento de ${a.cliente_nome ?? 'cliente'}?`}
                              >
                                Excluir
                              </ConfirmButton>
                            </form>
                          )}
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>

          {/* ── Atividades + botões do dia ──────────────────────────────── */}
          <form action={registrarDia}>
            <input type="hidden" name="data" value={data} />
            <div className="sec-header">
              <div className="sec-title">Atividades do dia</div>
            </div>
            <div className="sec-body" style={{ padding: 0 }}>
              <AtividadesDia valores={valoresAtividades} somenteLeitura={bloqueado} />
            </div>

            {!bloqueado && (
              <div className="mt-3 flex flex-wrap gap-3">
                <button type="submit" className="btn btn-red flex-1">
                  Registrar dia
                </button>
                <button
                  type="submit"
                  formAction={enviarParaAprovacao}
                  className="btn btn-outline flex-1"
                >
                  Enviar para aprovação
                </button>
              </div>
            )}
          </form>
        </div>
      </div>
    </>
  )
}

function FormAtendimento({ tipo, data }: { tipo: 'presencial' | 'digital'; data: string }) {
  const presencial = tipo === 'presencial'
  const origens = presencial ? origemPresencialLabel : origemDigitalLabel

  return (
    <form action={registrarAtendimento}>
      <input type="hidden" name="tipo" value={tipo} />
      <input type="hidden" name="data" value={data} />
      <div className="sec-header">
        <div className="sec-title">
          {presencial ? 'Adicionar atendimento presencial' : 'Adicionar atendimento digital'}
        </div>
      </div>
      <div className="sec-body sec-pad flex flex-col gap-3">
        <div className="grid2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Cliente</label>
            <input name="cliente_nome" type="text" required />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Celular</label>
            <TelefoneInput name="celular" />
          </div>
        </div>

        <div className="grid2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Veículo de interesse</label>
            <input name="veiculo_interesse" type="text" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Origem</label>
            <select name="origem" defaultValue="">
              <option value="">—</option>
              {Object.entries(origens).map(([valor, label]) => (
                <option key={valor} value={valor}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="grid2">
          {presencial ? (
            <>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Compra / Venda</label>
                <select name="cv" defaultValue="">
                  <option value="">—</option>
                  <option value="compra">Compra</option>
                  <option value="venda">Venda</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Fechou negócio?</label>
                <select name="fechou_negocio" defaultValue="nao">
                  <option value="nao">Não</option>
                  <option value="sim">Sim</option>
                </select>
              </div>
            </>
          ) : (
            <>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Agendou visita?</label>
                <select name="agendou_visita" defaultValue="nao">
                  <option value="nao">Não</option>
                  <option value="sim">Sim</option>
                </select>
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Fechou negócio?</label>
                <select name="fechou_negocio" defaultValue="nao">
                  <option value="nao">Não</option>
                  <option value="sim">Sim</option>
                </select>
              </div>
            </>
          )}
        </div>

        <div className="form-group" style={{ marginBottom: 0 }}>
          <label>Observação</label>
          <textarea name="observacao" rows={2} />
        </div>

        <SubmitButton className="btn btn-red btn-sm self-start">Enviar atendimento</SubmitButton>
      </div>
    </form>
  )
}
