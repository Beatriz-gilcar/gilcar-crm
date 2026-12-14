import { createClient } from '@/lib/supabase/server'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { gerarCsv, respostaCsv } from '@/lib/csv'
import { isGerenciaCargo, isSomenteLeitura } from '@/lib/membros'

type ProfileSummary = { cargo: string; unidade_id: string | null }
type VendaProtecao = {
  placa: string | null
  cliente: string
  valor: number
  data: string
  status: string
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
  // Mesmo corte da tela: gerente/supervisor só exporta a própria unidade;
  // admin/visualizador podem filtrar por uma unidade via parâmetro.
  const unidadeGerente = !veTudoUnidades && isGerencia ? profile?.unidade_id ?? null : null

  const params = new URL(request.url).searchParams
  const mes = params.get('mes') || mesAtualISO()
  const unidadeFiltro = unidadeGerente ?? params.get('unidade_id') ?? null
  const { inicio, fim } = mesRange(mes)

  let query = supabase
    .from('vendas_protecao')
    .select('placa, cliente, valor, data, status, unidade_id, profiles(nome), unidades(nome)')
    .gte('data', inicio)
    .lt('data', fim)
    .order('data', { ascending: false })
    .order('numero_sequencial', { ascending: false })
  if (unidadeFiltro) query = query.eq('unidade_id', unidadeFiltro)
  const { data } = await query.overrideTypes<VendaProtecao[]>()

  const vendas = data ?? []
  const linhas = vendas.map((v) => [
    new Date(`${v.data}T12:00:00`).toLocaleDateString('pt-BR'),
    v.profiles?.nome ?? '—',
    v.unidades?.nome ?? '—',
    v.placa ?? '',
    v.cliente,
    v.valor.toFixed(2).replace('.', ','),
    v.status === 'ativa' ? 'Ativa' : 'Caída',
  ])

  const csv = gerarCsv(['Data', 'Consultor', 'Unidade', 'Placa', 'Cliente', 'Valor', 'Status'], linhas)

  return respostaCsv(csv, `protecoes-${mesLabel(mes).replace(/\s+/g, '-')}.csv`)
}
