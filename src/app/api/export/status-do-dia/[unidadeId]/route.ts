import { createClient } from '@/lib/supabase/server'
import { gerarCsv, respostaCsv } from '@/lib/csv'
import { podeVerTudo, isSomenteLeitura } from '@/lib/membros'
import { origemPresencialLabel, origemDigitalLabel } from '@/lib/atendimentos'
import { horaBR } from '@/lib/datas'

type ProfileSummary = { cargo: string; unidade_id: string | null }
type AtendimentoDetalhe = {
  consultor_id: string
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
  profiles: { nome: string } | null
}

function hojeISO() {
  return new Date().toISOString().slice(0, 10)
}

export async function GET(request: Request, { params }: { params: Promise<{ unidadeId: string }> }) {
  const { unidadeId } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new Response('Não autorizado', { status: 401 })
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('cargo, unidade_id')
    .eq('id', user.id)
    .single<ProfileSummary>()

  const verTudo = podeVerTudo(profile?.cargo)
  if (!verTudo) {
    return new Response('Não autorizado', { status: 401 })
  }

  // Mesmo corte da tela: gerente/supervisor só exporta a própria unidade.
  const isAdmin = profile?.cargo === 'admin'
  const veTodas = isAdmin || isSomenteLeitura(profile?.cargo)
  if (!veTodas && unidadeId !== profile?.unidade_id) {
    return new Response('Não autorizado', { status: 401 })
  }

  const data = new URL(request.url).searchParams.get('data') || hojeISO()

  const { data: unidade } = await supabase.from('unidades').select('nome').eq('id', unidadeId).single<{ nome: string }>()

  const { data: consultoresUnidade } = await supabase
    .from('profiles')
    .select('id')
    .eq('unidade_id', unidadeId)
  const consultorIds = (consultoresUnidade ?? []).map((c) => c.id)

  const inicio = `${data}T00:00:00Z`
  const fim = new Date(new Date(inicio).getTime() + 24 * 60 * 60 * 1000).toISOString()

  const { data: atendimentosData } =
    consultorIds.length > 0
      ? await supabase
          .from('atendimentos')
          .select(
            'consultor_id, tipo, cliente_nome, celular, veiculo_interesse, cv, fechou_negocio, agendou_visita, origem, observacao, data_atendimento, profiles(nome)'
          )
          .in('consultor_id', consultorIds)
          .gte('data_atendimento', inicio)
          .lt('data_atendimento', fim)
          .order('data_atendimento', { ascending: true })
          .overrideTypes<AtendimentoDetalhe[]>()
      : { data: [] as AtendimentoDetalhe[] }

  const atendimentos = atendimentosData ?? []
  const linhas = atendimentos.map((a) => {
    const origemLabel =
      a.tipo === 'presencial' ? origemPresencialLabel[a.origem ?? ''] : origemDigitalLabel[a.origem ?? '']
    return [
      horaBR(a.data_atendimento),
      a.profiles?.nome ?? '—',
      a.tipo === 'presencial' ? 'Presencial' : 'Digital',
      a.cliente_nome ?? '',
      a.celular ?? '',
      a.veiculo_interesse ?? '',
      a.tipo === 'presencial' ? (a.cv === 'compra' ? 'Compra' : 'Venda') : '',
      a.tipo === 'presencial' ? (a.fechou_negocio ? 'Fechou' : 'Não fechou') : a.agendou_visita ? 'Agendou' : 'Não agendou',
      origemLabel ?? '',
      a.observacao ?? '',
    ]
  })

  const csv = gerarCsv(
    ['Hora', 'Consultor', 'Tipo', 'Cliente', 'Celular', 'Veículo de interesse', 'Compra/Venda', 'Resultado', 'Origem', 'Observação'],
    linhas
  )

  return respostaCsv(csv, `status-do-dia-${unidade?.nome ?? unidadeId}-${data}.csv`)
}
