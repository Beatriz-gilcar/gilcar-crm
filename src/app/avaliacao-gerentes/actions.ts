'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

type SupaClient = Awaited<ReturnType<typeof createClient>>

// Mesmo padrão de soAdmin() usado em metas/treinamento — essa aba é
// explicitamente só do admin, nem o próprio gerente avaliado vê.
async function soAdmin(supabase: SupaClient) {
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')
  const { data: p } = await supabase.from('profiles').select('cargo').eq('id', user.id).single<{ cargo: string }>()
  if (p?.cargo !== 'admin') {
    redirect('/')
  }
  return user
}

export async function salvarAvaliacao(formData: FormData) {
  const supabase = await createClient()
  const user = await soAdmin(supabase)

  const gerente_id = formData.get('gerente_id') as string
  const periodo = formData.get('periodo') as string
  const notaRaw = (formData.get('nota') as string)?.trim()
  const nota = notaRaw ? Number(notaRaw) : null
  const comentario = (formData.get('comentario') as string)?.trim() || null

  if (!periodo) {
    redirect(`/avaliacao-gerentes/${gerente_id}?error=${encodeURIComponent('Informe o período')}`)
  }
  if (nota !== null && (Number.isNaN(nota) || nota < 0 || nota > 10)) {
    redirect(`/avaliacao-gerentes/${gerente_id}?error=${encodeURIComponent('A nota precisa ser entre 0 e 10')}`)
  }

  const { error } = await supabase.from('avaliacoes_gerente').upsert(
    { gerente_id, periodo, nota, comentario, avaliado_por: user.id, updated_at: new Date().toISOString() },
    { onConflict: 'gerente_id,periodo' }
  )

  if (error) {
    redirect(`/avaliacao-gerentes/${gerente_id}?error=${encodeURIComponent('Não foi possível salvar a avaliação')}`)
  }

  revalidatePath('/avaliacao-gerentes')
  revalidatePath(`/avaliacao-gerentes/${gerente_id}`)
  redirect(`/avaliacao-gerentes/${gerente_id}`)
}

export async function excluirAvaliacao(formData: FormData) {
  const supabase = await createClient()
  await soAdmin(supabase)

  const id = formData.get('id') as string
  const gerente_id = formData.get('gerente_id') as string

  const { error } = await supabase.from('avaliacoes_gerente').delete().eq('id', id)

  if (error) {
    redirect(`/avaliacao-gerentes/${gerente_id}?error=${encodeURIComponent('Não foi possível excluir')}`)
  }

  revalidatePath('/avaliacao-gerentes')
  revalidatePath(`/avaliacao-gerentes/${gerente_id}`)
  redirect(`/avaliacao-gerentes/${gerente_id}`)
}
