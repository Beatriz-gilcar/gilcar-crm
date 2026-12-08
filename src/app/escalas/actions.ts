'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

// Por enquanto só o admin edita — mesmo corte da page.tsx. Quando a tela
// abrir pra gerente/supervisor verem a própria escala, a edição continua
// restrita ao admin (pedido explícito).
async function soGerencia() {
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('cargo')
    .eq('id', user.id)
    .single<{ cargo: string }>()

  if (profile?.cargo !== 'admin') {
    redirect('/')
  }

  return supabase
}

function voltar(mes: string, erro?: string) {
  const qs = new URLSearchParams({ mes })
  if (erro) qs.set('error', erro)
  redirect(`/escalas?${qs.toString()}`)
}

export async function salvarEscala(formData: FormData) {
  const supabase = await soGerencia()

  const consultor_id = formData.get('consultor_id') as string
  const mes = (formData.get('mes') as string) || ''
  const equipe = formData.get('equipe') as string
  const dia_folga_semana_cheia = Number(formData.get('dia_folga_semana_cheia'))
  const funcao = (formData.get('funcao') as string)?.trim() || null

  if (!consultor_id || (equipe !== 'A' && equipe !== 'B') || !Number.isFinite(dia_folga_semana_cheia)) {
    voltar(mes, 'Preencha a equipe e o dia de folga')
  }

  if (dia_folga_semana_cheia < 1 || dia_folga_semana_cheia > 5) {
    voltar(mes, 'O dia de folga precisa ser entre segunda e sexta')
  }

  const { error } = await supabase
    .from('escalas_revezamento')
    .upsert({ consultor_id, equipe, dia_folga_semana_cheia, funcao }, { onConflict: 'consultor_id' })

  if (error) {
    voltar(mes, 'Não foi possível salvar a escala')
  }

  revalidatePath('/escalas')
  voltar(mes)
}

export async function salvarConfig(formData: FormData) {
  const supabase = await soGerencia()

  const mes = (formData.get('mes') as string) || ''
  const segunda_semana1 = formData.get('segunda_semana1') as string
  const equipe_sabado_semana1 = formData.get('equipe_sabado_semana1') as string

  if (!segunda_semana1 || (equipe_sabado_semana1 !== 'A' && equipe_sabado_semana1 !== 'B')) {
    voltar(mes, 'Preencha a segunda-feira da Semana 1 e a equipe que trabalha sábado nela')
  }

  const { error } = await supabase
    .from('escalas_config')
    .update({ segunda_semana1, equipe_sabado_semana1, updated_at: new Date().toISOString() })
    .eq('id', true)

  if (error) {
    voltar(mes, 'Não foi possível salvar a configuração')
  }

  revalidatePath('/escalas')
  voltar(mes)
}
