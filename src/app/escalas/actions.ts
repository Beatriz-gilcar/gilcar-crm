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
  const dias_trabalho = Number(formData.get('dias_trabalho'))
  const dias_folga = Number(formData.get('dias_folga'))
  const ancora_folga = formData.get('ancora_folga') as string

  if (!consultor_id || !ancora_folga || !Number.isFinite(dias_trabalho) || !Number.isFinite(dias_folga)) {
    voltar(mes, 'Preencha os dias de trabalho, folga e o primeiro dia de folga')
  }

  if (dias_trabalho <= 0 || dias_folga <= 0) {
    voltar(mes, 'Dias de trabalho e de folga precisam ser maiores que zero')
  }

  const { error } = await supabase
    .from('escalas_revezamento')
    .upsert({ consultor_id, dias_trabalho, dias_folga, ancora_folga }, { onConflict: 'consultor_id' })

  if (error) {
    voltar(mes, 'Não foi possível salvar a escala')
  }

  revalidatePath('/escalas')
  voltar(mes)
}
