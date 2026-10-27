import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { EditarAvaliacaoCompleta } from '@/components/EditarAvaliacaoCompleta'
import { podeVerTudo } from '@/lib/membros'
import { semestreAtual, semestreRange } from '@/lib/metas'
import { indicadoresPadrao, competenciasPadrao, pesquisaPadrao, planoAcaoPadrao, type IndicadorRow } from '@/lib/avaliacaoGerente'
import { salvarAvaliacaoCompleta } from '../../../completa-actions'

type ProfileSummary = { nome: string; cargo: string }
type GerenteDetail = { id: string; nome: string; unidade_id: string | null }
type MetaRow = { valor_meta: number }
type VendaRow = { id: string }
type ChecklistRow = { percentual_sim: number }

export default async function NovaAvaliacaoCompletaPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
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

  const periodo = semestreAtual()

  // Se já existe uma avaliação completa pra esse período, edita ela em vez
  // de deixar criar uma duplicada (a tabela tem unique(gerente_id, periodo)).
  const { data: existente } = await supabase
    .from('avaliacoes_gerente_completas')
    .select('id')
    .eq('gerente_id', gerente.id)
    .eq('periodo', periodo)
    .maybeSingle<{ id: string }>()
  if (existente) {
    redirect(`/avaliacao-gerentes/${gerente.id}/completa/${existente.id}`)
  }

  const { inicio, fim } = semestreRange(periodo)
  const meses: string[] = []
  {
    const cursor = new Date(inicio)
    const fimDate = new Date(fim)
    while (cursor < fimDate) {
      meses.push(cursor.toISOString().slice(0, 7))
      cursor.setMonth(cursor.getMonth() + 1)
    }
  }

  const [{ data: metasData }, { data: vendasData }, { data: checklistsData }] = await Promise.all([
    gerente.unidade_id
      ? supabase.from('metas').select('valor_meta').eq('tipo', 'vendas').eq('escopo', 'unidade').eq('unidade_id', gerente.unidade_id).in('periodo', meses).overrideTypes<MetaRow[]>()
      : Promise.resolve({ data: [] as MetaRow[] }),
    gerente.unidade_id
      ? supabase.from('vendas').select('id').eq('status', 'ativa').eq('unidade_id', gerente.unidade_id).gte('data', inicio).lt('data', fim).overrideTypes<VendaRow[]>()
      : Promise.resolve({ data: [] as VendaRow[] }),
    supabase.from('checklists_gerencia').select('percentual_sim').eq('avaliado_id', gerente.id).gte('data', inicio).lt('data', fim).overrideTypes<ChecklistRow[]>(),
  ])

  const metaVendas = (metasData ?? []).reduce((a, m) => a + m.valor_meta, 0)
  const realizadoVendas = (vendasData ?? []).length
  const mediaChecklist =
    (checklistsData ?? []).length > 0
      ? (checklistsData ?? []).reduce((a, c) => a + c.percentual_sim, 0) / (checklistsData ?? []).length
      : null

  const indicadores: IndicadorRow[] = indicadoresPadrao().map((row) => {
    if (row.key === 'volume_vendas') {
      return { ...row, meta: metaVendas || null, realizado: realizadoVendas }
    }
    if (row.key === 'rotina_gestao') {
      return { ...row, meta: 100, realizado: mediaChecklist !== null ? Number(mediaChecklist.toFixed(1)) : null }
    }
    return row
  })

  return (
    <>
      <Topbar nome={profile?.nome ?? user.email ?? ''} cargo={profile?.cargo ?? ''} verTudo={verTudo} isAdmin={isAdmin} active="avaliacao-gerentes" />
      <div className="flex flex-1 flex-col gap-4 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <Link href={`/avaliacao-gerentes/${gerente.id}`} className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← {gerente.nome}
          </Link>
          <div className="mt-2 sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            Nova avaliação completa — {gerente.nome}
          </div>
          <p className="mb-4 text-[.72rem] normal-case text-[var(--text-muted)]">
            Volume de vendas e Rotina de gestão já vieram do CRM pro período {periodo}. Confira os números antes de definir as notas.
          </p>

          <EditarAvaliacaoCompleta
            action={salvarAvaliacaoCompleta}
            avaliacaoId="novo"
            gerenteId={gerente.id}
            unidadeId={gerente.unidade_id}
            periodoInicial={periodo}
            dataReuniaoInicial=""
            tempoNoCargoInicial=""
            numeroVendedoresInicial=""
            indicadoresIniciais={indicadores}
            observacoesContextoInicial=""
            competenciasIniciais={competenciasPadrao()}
            pesquisaIniciais={pesquisaPadrao()}
            numeroRespostasEquipeInicial=""
            comentariosEquipeInicial=""
            pontosFortesInicial=""
            pontosDesenvolverInicial=""
            planoAcaoIniciais={planoAcaoPadrao()}
            apoioDadoSemestreInicial=""
            orientacaoClaraInicial=""
            notaNaoEnsinadaInicial={false}
            notaNaoEnsinadaQualInicial=""
            apoioProximoSemestreInicial=""
            comentariosGerenteAvaliadoInicial=""
          />
        </div>
      </div>
    </>
  )
}
