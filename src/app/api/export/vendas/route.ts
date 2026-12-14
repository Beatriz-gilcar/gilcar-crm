import { createClient } from '@/lib/supabase/server'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { gerarCsv, respostaCsv } from '@/lib/csv'
import { isGerenciaCargo, isSomenteLeitura } from '@/lib/membros'

type ProfileSummary = { cargo: string; unidade_id: string | null }
type Venda = {
  veiculo_marca: string
  veiculo_modelo: string
  veiculo_placa: string | null
  tipo: string
  valor: number
  data: string
  status: string
  enviado_autocerto: boolean
  unidade_id: string
  profiles: { nome: string } | null
  unidades: { nome: string } | null
}

export async function GET(request: Request) {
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

  const isGerencia = isGerenciaCargo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'
  const veTudoUnidades = isAdmin || isSomenteLeitura(profile?.cargo)
  // Mesmo corte da tela: gerente/supervisor só exporta a própria unidade.
  const unidadeGerente = !veTudoUnidades && isGerencia ? profile?.unidade_id ?? null : null

  const mes = new URL(request.url).searchParams.get('mes') || mesAtualISO()
  const { inicio, fim } = mesRange(mes)

  let query = supabase
    .from('vendas')
    .select(
      'veiculo_marca, veiculo_modelo, veiculo_placa, tipo, valor, data, status, enviado_autocerto, unidade_id, profiles(nome), unidades(nome)'
    )
    .gte('data', inicio)
    .lt('data', fim)
    .order('posicao', { ascending: true, nullsFirst: false })
    .order('numero_sequencial', { ascending: true })
  if (unidadeGerente) query = query.eq('unidade_id', unidadeGerente)
  const { data } = await query.overrideTypes<Venda[]>()

  const vendas = data ?? []
  const linhas = vendas.map((v) => [
    new Date(`${v.data}T12:00:00`).toLocaleDateString('pt-BR'),
    v.profiles?.nome ?? '—',
    v.unidades?.nome ?? '—',
    v.veiculo_marca,
    v.veiculo_modelo,
    v.veiculo_placa ?? '',
    v.tipo === 'moto' ? 'Moto' : 'Carro',
    v.valor.toFixed(2).replace('.', ','),
    v.status === 'ativa' ? 'Ativa' : 'Caída',
    v.enviado_autocerto ? 'Sim' : 'Não',
  ])

  const csv = gerarCsv(
    ['Data', 'Consultor', 'Unidade', 'Marca', 'Modelo', 'Placa', 'Tipo', 'Valor', 'Status', 'Autocerto'],
    linhas
  )

  return respostaCsv(csv, `vendas-${mesLabel(mes).replace(/\s+/g, '-')}.csv`)
}
