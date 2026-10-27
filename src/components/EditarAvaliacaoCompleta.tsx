'use client'

import { useMemo, useState } from 'react'
import {
  INDICADORES_PARTE_A,
  COMPETENCIAS_PARTE_B,
  PERGUNTAS_PARTE_C,
  pctIndicador,
  notaSugerida,
  calcularNotaA,
  calcularNotaB,
  calcularNotaC,
  calcularNotaFinal,
  classificacaoNota,
  type IndicadorRow,
  type CompetenciaRow,
  type PesquisaRow,
  type PlanoAcaoRow,
} from '@/lib/avaliacaoGerente'

export function EditarAvaliacaoCompleta({
  action,
  avaliacaoId,
  gerenteId,
  unidadeId,
  periodoInicial,
  dataReuniaoInicial,
  tempoNoCargoInicial,
  numeroVendedoresInicial,
  indicadoresIniciais,
  observacoesContextoInicial,
  competenciasIniciais,
  pesquisaIniciais,
  numeroRespostasEquipeInicial,
  comentariosEquipeInicial,
  pontosFortesInicial,
  pontosDesenvolverInicial,
  planoAcaoIniciais,
  apoioDadoSemestreInicial,
  orientacaoClaraInicial,
  notaNaoEnsinadaInicial,
  notaNaoEnsinadaQualInicial,
  apoioProximoSemestreInicial,
  comentariosGerenteAvaliadoInicial,
}: {
  action: (formData: FormData) => void
  avaliacaoId: string
  gerenteId: string
  unidadeId: string | null
  periodoInicial: string
  dataReuniaoInicial: string
  tempoNoCargoInicial: string
  numeroVendedoresInicial: string
  indicadoresIniciais: IndicadorRow[]
  observacoesContextoInicial: string
  competenciasIniciais: CompetenciaRow[]
  pesquisaIniciais: PesquisaRow[]
  numeroRespostasEquipeInicial: string
  comentariosEquipeInicial: string
  pontosFortesInicial: string
  pontosDesenvolverInicial: string
  planoAcaoIniciais: PlanoAcaoRow[]
  apoioDadoSemestreInicial: string
  orientacaoClaraInicial: string
  notaNaoEnsinadaInicial: boolean
  notaNaoEnsinadaQualInicial: string
  apoioProximoSemestreInicial: string
  comentariosGerenteAvaliadoInicial: string
}) {
  const [indicadores, setIndicadores] = useState<IndicadorRow[]>(indicadoresIniciais)
  const [competencias, setCompetencias] = useState<CompetenciaRow[]>(competenciasIniciais)
  const [pesquisa, setPesquisa] = useState<PesquisaRow[]>(pesquisaIniciais)
  const [numeroRespostasEquipe, setNumeroRespostasEquipe] = useState(numeroRespostasEquipeInicial)
  const [planoAcao, setPlanoAcao] = useState<PlanoAcaoRow[]>(planoAcaoIniciais)
  const [notaNaoEnsinada, setNotaNaoEnsinada] = useState(notaNaoEnsinadaInicial)

  function setIndicador(i: number, campo: 'meta' | 'realizado' | 'nota', valor: string) {
    setIndicadores((rows) => rows.map((r, idx) => (idx === i ? { ...r, [campo]: valor === '' ? null : Number(valor) } : r)))
  }
  function setCompetencia(i: number, campo: 'auto' | 'aval' | 'evidencia', valor: string) {
    setCompetencias((rows) =>
      rows.map((r, idx) => (idx === i ? { ...r, [campo]: campo === 'evidencia' ? valor : valor === '' ? null : Number(valor) } : r))
    )
  }
  function setMediaPesquisa(i: number, valor: string) {
    setPesquisa((rows) => rows.map((r, idx) => (idx === i ? { ...r, media: valor === '' ? null : Number(valor) } : r)))
  }
  function setPlano(i: number, campo: keyof PlanoAcaoRow, valor: string) {
    setPlanoAcao((rows) => rows.map((r, idx) => (idx === i ? { ...r, [campo]: valor } : r)))
  }

  const notaA = useMemo(() => calcularNotaA(indicadores), [indicadores])
  const notaB = useMemo(() => calcularNotaB(competencias), [competencias])
  const notaC = useMemo(() => calcularNotaC(pesquisa, Number(numeroRespostasEquipe) || null), [pesquisa, numeroRespostasEquipe])
  const notaFinal = useMemo(() => calcularNotaFinal(notaA, notaB, notaC), [notaA, notaB, notaC])
  const classificacao = classificacaoNota(notaFinal)

  return (
    <form action={action} className="flex flex-col gap-6">
      <input type="hidden" name="avaliacao_id" value={avaliacaoId} />
      <input type="hidden" name="gerente_id" value={gerenteId} />
      <input type="hidden" name="unidade_id" value={unidadeId ?? ''} />
      <input type="hidden" name="indicadores" value={JSON.stringify(indicadores)} />
      <input type="hidden" name="competencias" value={JSON.stringify(competencias)} />
      <input type="hidden" name="pesquisa_equipe" value={JSON.stringify(pesquisa)} />
      <input type="hidden" name="plano_acao" value={JSON.stringify(planoAcao)} />

      {/* Nota final — fixa no topo pra acompanhar enquanto preenche */}
      <div className="card sec-pad flex flex-wrap items-center justify-between gap-3" style={{ borderColor: 'var(--coral)' }}>
        <div className="flex flex-wrap gap-4">
          <MiniNota label="Parte A (50%)" valor={notaA} />
          <MiniNota label="Parte B (35%)" valor={notaB} />
          <MiniNota label="Parte C (15%)" valor={notaC} obs={notaC === null ? 'descartada (< 3 respostas) — peso vai pra B' : undefined} />
        </div>
        <div className="text-right">
          <p className="text-[.6rem] uppercase tracking-wide text-[var(--text-muted)]">Nota final</p>
          <p className="text-[1.4rem] font-bold" style={{ color: classificacao?.cor }}>
            {notaFinal !== null ? notaFinal.toFixed(2) : '—'}
          </p>
          {classificacao && <p className="text-[.72rem] font-bold" style={{ color: classificacao.cor }}>{classificacao.label}</p>}
        </div>
      </div>

      {/* 1. Identificação */}
      <Secao titulo="1. Identificação">
        <div className="grid2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Período (semestre)</label>
            <input name="periodo" type="text" defaultValue={periodoInicial} placeholder="2026-S1" required />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Data da reunião</label>
            <input name="data_reuniao" type="date" defaultValue={dataReuniaoInicial} />
          </div>
        </div>
        <div className="grid2 mt-3">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Tempo no cargo</label>
            <input name="tempo_no_cargo" type="text" defaultValue={tempoNoCargoInicial} placeholder="ex.: 1 ano e 3 meses" />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Nº de vendedores</label>
            <input name="numero_vendedores" type="number" min="0" defaultValue={numeroVendedoresInicial} />
          </div>
        </div>
      </Secao>

      {/* Parte A */}
      <Secao titulo="Parte A — Resultados da unidade (peso 50%)" sub="Meta e realizado com dados do CRM. Indicadores com dado automático já vêm preenchidos; confira antes de definir a nota.">
        <div className="flex flex-col gap-3">
          {INDICADORES_PARTE_A.map((def, i) => {
            const row = indicadores[i]
            const pct = pctIndicador(row.meta, row.realizado, def.menorMelhor)
            const sugestao = notaSugerida(pct)
            return (
              <div key={def.key} className="rounded-2xl border border-[var(--border)] px-3 py-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <p className="font-semibold text-white">
                    {def.label} <span className="font-normal normal-case text-[var(--text-muted)]">· peso {def.peso}%</span>
                  </p>
                  <p className="text-[.68rem] normal-case text-[var(--text-muted)]">{def.descricao}</p>
                </div>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="form-group" style={{ marginBottom: 0, flex: '1 1 110px' }}>
                    <label>Meta ({def.unidadeMeta})</label>
                    <input type="number" step="0.01" value={row.meta ?? ''} onChange={(e) => setIndicador(i, 'meta', e.target.value)} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, flex: '1 1 110px' }}>
                    <label>Realizado ({def.unidadeMeta})</label>
                    <input type="number" step="0.01" value={row.realizado ?? ''} onChange={(e) => setIndicador(i, 'realizado', e.target.value)} />
                  </div>
                  <div className="text-[.72rem] text-[var(--text-muted)]" style={{ flex: '1 1 90px' }}>
                    {pct !== null ? `${pct.toFixed(0)}% ating.` : '—'}
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, flex: '1 1 130px' }}>
                    <label>Nota (1 a 5)</label>
                    <select value={row.nota ?? ''} onChange={(e) => setIndicador(i, 'nota', e.target.value)}>
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  {sugestao !== null && row.nota !== sugestao && (
                    <button
                      type="button"
                      onClick={() => setIndicador(i, 'nota', String(sugestao))}
                      className="btn btn-outline btn-sm"
                      style={{ marginBottom: 0 }}
                    >
                      Usar sugestão ({sugestao})
                    </button>
                  )}
                </div>
              </div>
            )
          })}
        </div>
        <div className="form-group mt-3" style={{ marginBottom: 0 }}>
          <label>Observações e contexto do período (fatores externos que não devem pesar contra o gerente)</label>
          <textarea name="observacoes_contexto" rows={3} defaultValue={observacoesContextoInicial} />
        </div>
      </Secao>

      {/* Parte B */}
      <Secao titulo="Parte B — Competências de liderança (peso 35%)" sub="A nota que vale é a Aval. (avaliador). Auto é o que o próprio gerente se deu, se você aplicar a autoavaliação.">
        <div className="flex flex-col gap-3">
          {COMPETENCIAS_PARTE_B.map((def, i) => {
            const row = competencias[i]
            return (
              <div key={def.key} className="rounded-2xl border border-[var(--border)] px-3 py-3">
                <p className="font-semibold text-white">{def.label}</p>
                <p className="text-[.68rem] normal-case text-[var(--text-muted)]">{def.descricao}</p>
                <div className="mt-2 flex flex-wrap items-end gap-2">
                  <div className="form-group" style={{ marginBottom: 0, flex: '0 1 90px' }}>
                    <label>Auto</label>
                    <select value={row.auto ?? ''} onChange={(e) => setCompetencia(i, 'auto', e.target.value)}>
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, flex: '0 1 90px' }}>
                    <label>Aval.</label>
                    <select value={row.aval ?? ''} onChange={(e) => setCompetencia(i, 'aval', e.target.value)}>
                      <option value="">—</option>
                      {[1, 2, 3, 4, 5].map((n) => (
                        <option key={n} value={n}>{n}</option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, flex: '2 1 220px' }}>
                    <label>Evidência / exemplo</label>
                    <input type="text" value={row.evidencia} onChange={(e) => setCompetencia(i, 'evidencia', e.target.value)} />
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      </Secao>

      {/* Parte C */}
      <Secao
        titulo="Parte C — Visão da equipe (peso 15%)"
        sub="Pesquisa anônima aplicada fora do sistema (papel). Digite aqui a média de cada afirmação e o nº de respostas — é só um dado complementar pra sua avaliação, mínimo 3 respostas pra contar."
      >
        <div className="form-group" style={{ marginBottom: 0, maxWidth: 220 }}>
          <label>Nº de respostas</label>
          <input
            type="number"
            min="0"
            name="numero_respostas_equipe"
            value={numeroRespostasEquipe}
            onChange={(e) => setNumeroRespostasEquipe(e.target.value)}
          />
        </div>
        <div className="mt-3 flex flex-col gap-2">
          {PERGUNTAS_PARTE_C.map((def, i) => (
            <div key={def.key} className="flex flex-wrap items-center gap-2 border-t border-[var(--border)] pt-2 first:border-t-0 first:pt-0">
              <p className="normal-case text-[.78rem] text-white" style={{ flex: '1 1 320px' }}>{def.texto}</p>
              <input
                type="number"
                step="0.1"
                min="1"
                max="5"
                placeholder="média"
                value={pesquisa[i].media ?? ''}
                onChange={(e) => setMediaPesquisa(i, e.target.value)}
                style={{ width: 90 }}
              />
            </div>
          ))}
        </div>
        <div className="form-group mt-3" style={{ marginBottom: 0 }}>
          <label>Principais comentários da equipe (resumidos, sem identificar quem escreveu)</label>
          <textarea name="comentarios_equipe" rows={3} defaultValue={comentariosEquipeInicial} />
        </div>
      </Secao>

      {/* Parte D */}
      <Secao titulo="Parte D — Feedback e plano de ação">
        <div className="grid2">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Pontos fortes (com exemplo)</label>
            <textarea name="pontos_fortes" rows={4} defaultValue={pontosFortesInicial} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Pontos a desenvolver (com exemplo)</label>
            <textarea name="pontos_desenvolver" rows={4} defaultValue={pontosDesenvolverInicial} />
          </div>
        </div>

        <p className="mt-4 mb-2 text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
          Plano de ação (no máximo 2 prioridades)
        </p>
        <div className="flex flex-col gap-3">
          {planoAcao.map((p, i) => (
            <div key={i} className="rounded-2xl border border-[var(--border)] px-3 py-3">
              <p className="mb-2 text-[.72rem] font-bold text-[var(--text-muted)]">Prioridade {i + 1}</p>
              <div className="flex flex-col gap-2">
                <input
                  type="text"
                  placeholder="Comportamento / resultado esperado"
                  value={p.comportamento}
                  onChange={(e) => setPlano(i, 'comportamento', e.target.value)}
                />
                <div className="grid2">
                  <input type="text" placeholder="Prazo" value={p.prazo} onChange={(e) => setPlano(i, 'prazo', e.target.value)} />
                  <input type="text" placeholder="Como vou verificar" value={p.como_verificar} onChange={(e) => setPlano(i, 'como_verificar', e.target.value)} />
                </div>
                <input type="text" placeholder="Apoio que vou dar" value={p.apoio} onChange={(e) => setPlano(i, 'apoio', e.target.value)} />
              </div>
            </div>
          ))}
        </div>

        <p className="mt-4 mb-2 text-[.72rem] font-bold uppercase tracking-wide text-[var(--text-muted)]">
          Minha parte como líder dos líderes
        </p>
        <div className="flex flex-col gap-3">
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>O que fiz no semestre para ajudar este gerente a evoluir?</label>
            <textarea name="apoio_dado_semestre" rows={2} defaultValue={apoioDadoSemestreInicial} />
          </div>
          <div className="grid2">
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Dei orientação clara e exemplos práticos?</label>
              <select name="orientacao_clara" defaultValue={orientacaoClaraInicial}>
                <option value="">—</option>
                <option value="sim">Sim</option>
                <option value="parcialmente">Parcialmente</option>
                <option value="nao">Não</option>
              </select>
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Alguma nota baixa é sobre algo que eu ainda não ensinei?</label>
              <select
                name="nota_nao_ensinada"
                value={notaNaoEnsinada ? 'sim' : 'nao'}
                onChange={(e) => setNotaNaoEnsinada(e.target.value === 'sim')}
              >
                <option value="nao">Não</option>
                <option value="sim">Sim</option>
              </select>
            </div>
          </div>
          {notaNaoEnsinada && (
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Qual?</label>
              <input type="text" name="nota_nao_ensinada_qual" defaultValue={notaNaoEnsinadaQualInicial} />
            </div>
          )}
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Que apoio ou limite vou oferecer no próximo semestre?</label>
            <textarea name="apoio_proximo_semestre" rows={2} defaultValue={apoioProximoSemestreInicial} />
          </div>
          <div className="form-group" style={{ marginBottom: 0 }}>
            <label>Comentários do gerente avaliado (se ele quiser registrar algo)</label>
            <textarea name="comentarios_gerente_avaliado" rows={2} defaultValue={comentariosGerenteAvaliadoInicial} />
          </div>
        </div>
      </Secao>

      <button type="submit" className="btn btn-red self-start">
        Salvar avaliação completa
      </button>
    </form>
  )
}

function Secao({ titulo, sub, children }: { titulo: string; sub?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="sec-header">
        <div className="sec-title">{titulo}</div>
      </div>
      {sub && <p className="mb-3 text-[.72rem] normal-case text-[var(--text-muted)]">{sub}</p>}
      <div className="card sec-pad">{children}</div>
    </div>
  )
}

function MiniNota({ label, valor, obs }: { label: string; valor: number | null; obs?: string }) {
  return (
    <div>
      <p className="text-[.6rem] uppercase tracking-wide text-[var(--text-muted)]">{label}</p>
      <p className="text-[.95rem] font-bold text-white">{valor !== null ? valor.toFixed(2) : '—'}</p>
      {obs && <p className="text-[.62rem] normal-case text-[var(--text-muted)]">{obs}</p>}
    </div>
  )
}
