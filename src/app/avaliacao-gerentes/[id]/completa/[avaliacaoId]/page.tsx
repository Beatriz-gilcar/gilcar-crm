import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ConfirmButton } from '@/components/ConfirmButton'
import { EditarAvaliacaoCompleta } from '@/components/EditarAvaliacaoCompleta'
import { podeVerTudo } from '@/lib/membros'
import {
  indicadoresPadrao,
  competenciasPadrao,
  pesquisaPadrao,
  planoAcaoPadrao,
  type IndicadorRow,
  type CompetenciaRow,
  type PesquisaRow,
  type PlanoAcaoRow,
} from '@/lib/avaliacaoGerente'
import { salvarAvaliacaoCompleta, excluirAvaliacaoCompleta } from '../../../completa-actions'

type ProfileSummary = { nome: string; cargo: string }
type GerenteDetail = { id: string; nome: string; unidade_id: string | null }

type AvaliacaoCompleta = {
  id: string
  gerente_id: string
  unidade_id: string | null
  periodo: string
  data_reuniao: string | null
  tempo_no_cargo: string | null
  numero_vendedores: number | null
  indicadores: IndicadorRow[]
  observacoes_contexto: string | null
  competencias: CompetenciaRow[]
  pesquisa_equipe: PesquisaRow[]
  numero_respostas_equipe: number | null
  comentarios_equipe: string | null
  pontos_fortes: string | null
  pontos_desenvolver: string | null
  plano_acao: PlanoAcaoRow[]
  apoio_dado_semestre: string | null
  orientacao_clara: string | null
  nota_nao_ensinada: boolean
  nota_nao_ensinada_qual: string | null
  apoio_proximo_semestre: string | null
  comentarios_gerente_avaliado: string | null
}

function preencheIndicadores(salvos: IndicadorRow[]): IndicadorRow[] {
  const porKey = new Map(salvos.map((r) => [r.key, r]))
  return indicadoresPadrao().map((padrao) => porKey.get(padrao.key) ?? padrao)
}
function preencheCompetencias(salvas: CompetenciaRow[]): CompetenciaRow[] {
  const porKey = new Map(salvas.map((r) => [r.key, r]))
  return competenciasPadrao().map((padrao) => porKey.get(padrao.key) ?? padrao)
}
function preenchePesquisa(salva: PesquisaRow[]): PesquisaRow[] {
  const porKey = new Map(salva.map((r) => [r.key, r]))
  return pesquisaPadrao().map((padrao) => porKey.get(padrao.key) ?? padrao)
}

export default async function AvaliacaoCompletaPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; avaliacaoId: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id, avaliacaoId } = await params
  const { error } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase.from('profiles').select('nome, cargo').eq('id', user.id).single<ProfileSummary>()
  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'
  if (!isAdmin) redirect('/')

  const { data: gerente } = await supabase
    .from('profiles')
    .select('id, nome, unidade_id')
    .eq('id', id)
    .in('cargo', ['gerente', 'supervisor'])
    .single<GerenteDetail>()
  if (!gerente) notFound()

  const { data: avaliacao } = await supabase
    .from('avaliacoes_gerente_completas')
    .select('*')
    .eq('id', avaliacaoId)
    .eq('gerente_id', gerente.id)
    .single<AvaliacaoCompleta>()
  if (!avaliacao) notFound()

  return (
    <>
      <Topbar nome={profile?.nome ?? user.email ?? ''} cargo={profile?.cargo ?? ''} verTudo={verTudo} isAdmin={isAdmin} active="avaliacao-gerentes" />
      <div className="flex flex-1 flex-col gap-4 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <Link href={`/avaliacao-gerentes/${gerente.id}`} className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← {gerente.nome}
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Avaliação completa — {avaliacao.periodo}
            </div>
            <form action={excluirAvaliacaoCompleta}>
              <input type="hidden" name="id" value={avaliacao.id} />
              <input type="hidden" name="gerente_id" value={gerente.id} />
              <ConfirmButton
                className="text-[.68rem] font-bold text-[var(--danger)] hover:underline"
                confirmMessage={`Excluir a avaliação completa de ${avaliacao.periodo}?`}
              >
                Excluir
              </ConfirmButton>
            </form>
          </div>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              {error}
            </p>
          )}

          <div className="mt-4">
            <EditarAvaliacaoCompleta
              action={salvarAvaliacaoCompleta}
              avaliacaoId={avaliacao.id}
              gerenteId={gerente.id}
              unidadeId={avaliacao.unidade_id ?? gerente.unidade_id}
              periodoInicial={avaliacao.periodo}
              dataReuniaoInicial={avaliacao.data_reuniao ?? ''}
              tempoNoCargoInicial={avaliacao.tempo_no_cargo ?? ''}
              numeroVendedoresInicial={avaliacao.numero_vendedores?.toString() ?? ''}
              indicadoresIniciais={preencheIndicadores(avaliacao.indicadores ?? [])}
              observacoesContextoInicial={avaliacao.observacoes_contexto ?? ''}
              competenciasIniciais={preencheCompetencias(avaliacao.competencias ?? [])}
              pesquisaIniciais={preenchePesquisa(avaliacao.pesquisa_equipe ?? [])}
              numeroRespostasEquipeInicial={avaliacao.numero_respostas_equipe?.toString() ?? ''}
              comentariosEquipeInicial={avaliacao.comentarios_equipe ?? ''}
              pontosFortesInicial={avaliacao.pontos_fortes ?? ''}
              pontosDesenvolverInicial={avaliacao.pontos_desenvolver ?? ''}
              planoAcaoIniciais={avaliacao.plano_acao?.length ? avaliacao.plano_acao : planoAcaoPadrao()}
              apoioDadoSemestreInicial={avaliacao.apoio_dado_semestre ?? ''}
              orientacaoClaraInicial={avaliacao.orientacao_clara ?? ''}
              notaNaoEnsinadaInicial={avaliacao.nota_nao_ensinada ?? false}
              notaNaoEnsinadaQualInicial={avaliacao.nota_nao_ensinada_qual ?? ''}
              apoioProximoSemestreInicial={avaliacao.apoio_proximo_semestre ?? ''}
              comentariosGerenteAvaliadoInicial={avaliacao.comentarios_gerente_avaliado ?? ''}
            />
          </div>
        </div>
      </div>
    </>
  )
}
