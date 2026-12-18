'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { randomUUID } from 'crypto'
import { createClient } from '@/lib/supabase/server'
import { isGerenciaCargo } from '@/lib/membros'
import { CHECKLIST_PROVAS, DOCUMENTO_CATEGORIAS, type ChecklistValor } from '@/lib/processos'

function somaDias(dataISO: string, dias: number): string {
  const data = new Date(`${dataISO}T00:00:00`)
  data.setDate(data.getDate() + dias)
  return data.toISOString().slice(0, 10)
}

function processoFields(formData: FormData) {
  const numero = (formData.get('numero') as string)?.trim()
  const unidade_id = formData.get('unidade_id') as string
  const veiculo_placa = (formData.get('veiculo_placa') as string)?.trim().toUpperCase() || null
  const data_venda = (formData.get('data_venda') as string) || null
  const vendedor = (formData.get('vendedor') as string)?.trim() || null
  const gerente_responsavel = (formData.get('gerente_responsavel') as string)?.trim() || null
  const autor = (formData.get('autor') as string)?.trim()
  const contato = (formData.get('contato') as string)?.trim() || null
  const tipo = (formData.get('tipo') as string) || null
  const pedido_cliente = (formData.get('pedido_cliente') as string)?.trim() || null
  const status = (formData.get('status') as string) || 'aguardando_provas'
  const advogado_pedido_em = (formData.get('advogado_pedido_em') as string) || null
  const prazo_dias = Number(formData.get('prazo_dias')) || 2
  // Prazo pra responder = data do pedido + prazo_dias — só dá pra calcular
  // se a data do pedido estiver preenchida.
  const prazo_resposta = advogado_pedido_em ? somaDias(advogado_pedido_em, prazo_dias) : null
  const responsavel_provas = (formData.get('responsavel_provas') as string)?.trim() || null
  const provas_enviadas_em = (formData.get('provas_enviadas_em') as string) || null
  const acordo_desfecho = (formData.get('acordo_desfecho') as string)?.trim() || null
  const causa_raiz = (formData.get('causa_raiz') as string)?.trim() || null
  const resumo = (formData.get('resumo') as string)?.trim() || null
  const data_audiencia = (formData.get('data_audiencia') as string) || null

  return {
    numero,
    unidade_id,
    veiculo_placa,
    data_venda,
    vendedor,
    gerente_responsavel,
    autor,
    contato,
    tipo,
    pedido_cliente,
    status,
    advogado_pedido_em,
    prazo_dias,
    prazo_resposta,
    responsavel_provas,
    provas_enviadas_em,
    acordo_desfecho,
    causa_raiz,
    resumo,
    data_audiencia,
  }
}

async function requireGerencia() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const { data: profile } = await supabase
    .from('profiles')
    .select('cargo, unidade_id')
    .eq('id', user.id)
    .single<{ cargo: string; unidade_id: string | null }>()

  if (!isGerenciaCargo(profile?.cargo)) redirect('/processos')

  return { supabase, user, profile: profile! }
}

export async function criarProcesso(formData: FormData) {
  const { supabase, user, profile } = await requireGerencia()
  const fields = processoFields(formData)

  if (!fields.numero || !fields.unidade_id || !fields.autor) {
    redirect(`/processos/new?error=${encodeURIComponent('Preencha número do processo, unidade e autor')}`)
  }
  if (profile.cargo !== 'admin' && fields.unidade_id !== profile.unidade_id) {
    redirect(`/processos/new?error=${encodeURIComponent('Você só pode abrir processos da própria unidade')}`)
  }

  const { data: processo, error } = await supabase
    .from('processos')
    .insert({ ...fields, criado_por: user.id })
    .select('id')
    .single<{ id: string }>()

  if (error || !processo) {
    redirect(`/processos/new?error=${encodeURIComponent('Não foi possível salvar o processo')}`)
  }

  revalidatePath('/processos')
  redirect(`/processos/${processo!.id}`)
}

export async function atualizarProcesso(formData: FormData) {
  const { supabase, profile } = await requireGerencia()
  const id = formData.get('id') as string
  const fields = processoFields(formData)

  if (!fields.numero || !fields.unidade_id || !fields.autor) {
    redirect(`/processos/${id}?error=${encodeURIComponent('Preencha número do processo, unidade e autor')}`)
  }
  if (profile.cargo !== 'admin' && fields.unidade_id !== profile.unidade_id) {
    redirect(`/processos/${id}?error=${encodeURIComponent('Você só pode manter processos na própria unidade')}`)
  }

  const { error } = await supabase
    .from('processos')
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    redirect(`/processos/${id}?error=${encodeURIComponent('Não foi possível salvar o processo')}`)
  }

  revalidatePath('/processos')
  revalidatePath(`/processos/${id}`)
  redirect(`/processos/${id}`)
}

export async function salvarChecklist(formData: FormData) {
  const { supabase } = await requireGerencia()
  const id = formData.get('id') as string

  const checklist: Record<string, ChecklistValor> = {}
  for (const item of CHECKLIST_PROVAS) {
    const valor = formData.get(`item_${item.chave}`) as ChecklistValor | null
    if (valor === 'sim' || valor === 'nao' || valor === 'nao_aplica') {
      checklist[item.chave] = valor
    }
  }

  const { error } = await supabase
    .from('processos')
    .update({ checklist, updated_at: new Date().toISOString() })
    .eq('id', id)

  if (error) {
    redirect(`/processos/${id}?error=${encodeURIComponent('Não foi possível salvar o checklist')}`)
  }

  revalidatePath('/processos')
  revalidatePath(`/processos/${id}`)
  redirect(`/processos/${id}`)
}

// Registra a data do envio e manda pro WhatsApp em seguida — o form chama essa
// action com formTarget="_blank", então o redirect final abre numa aba nova.
export async function registrarEnvioWhatsapp(formData: FormData) {
  const { supabase } = await requireGerencia()
  const id = formData.get('processo_id') as string
  const mensagem = formData.get('mensagem') as string

  const { error } = await supabase.from('processos').update({ whatsapp_enviado_em: new Date().toISOString() }).eq('id', id)
  if (error) {
    console.error('Falha ao registrar envio por WhatsApp do processo', id, error)
  }

  revalidatePath(`/processos/${id}`)
  redirect(`https://wa.me/?text=${encodeURIComponent(mensagem)}`)
}

export async function excluirProcesso(formData: FormData) {
  const { supabase } = await requireGerencia()
  const id = formData.get('id') as string

  const { data: documentos } = await supabase
    .from('processos_documentos')
    .select('arquivo_path')
    .eq('processo_id', id)
    .overrideTypes<{ arquivo_path: string }[]>()

  if (documentos && documentos.length > 0) {
    await supabase.storage.from('processos').remove(documentos.map((d) => d.arquivo_path))
  }

  const { error } = await supabase.from('processos').delete().eq('id', id)

  if (error) {
    redirect(`/processos/${id}?error=${encodeURIComponent('Não foi possível excluir o processo')}`)
  }

  revalidatePath('/processos')
  redirect('/processos')
}

export async function enviarDocumento(formData: FormData) {
  const { supabase, user } = await requireGerencia()
  const processoId = formData.get('processo_id') as string
  const categoria = formData.get('categoria') as string
  const arquivo = formData.get('arquivo') as File

  const categoriaValida = DOCUMENTO_CATEGORIAS.some((c) => c.chave === categoria)
  if (!processoId || !categoriaValida || !arquivo || arquivo.size === 0) {
    redirect(`/processos/${processoId}?error=${encodeURIComponent('Escolha o arquivo')}`)
  }

  const documentoId = randomUUID()
  const nomeOriginal = arquivo.name
  const extensao = nomeOriginal.includes('.') ? nomeOriginal.slice(nomeOriginal.lastIndexOf('.')) : ''
  const path = `${processoId}/${documentoId}${extensao}`
  const bytes = new Uint8Array(await arquivo.arrayBuffer())

  const { error: uploadError } = await supabase.storage
    .from('processos')
    .upload(path, bytes, { contentType: arquivo.type || 'application/octet-stream' })

  if (uploadError) {
    redirect(`/processos/${processoId}?error=${encodeURIComponent('Não foi possível subir o arquivo: ' + uploadError.message)}`)
  }

  const { error: dbError } = await supabase.from('processos_documentos').insert({
    id: documentoId,
    processo_id: processoId,
    categoria,
    nome_arquivo: nomeOriginal,
    arquivo_path: path,
    enviado_por: user.id,
  })

  if (dbError) {
    await supabase.storage.from('processos').remove([path])
    redirect(`/processos/${processoId}?error=${encodeURIComponent('Arquivo subiu, mas não foi possível registrar o documento')}`)
  }

  revalidatePath(`/processos/${processoId}`)
  redirect(`/processos/${processoId}`)
}

export async function excluirDocumento(formData: FormData) {
  const { supabase } = await requireGerencia()
  const documentoId = formData.get('documento_id') as string
  const processoId = formData.get('processo_id') as string

  const { data: documento } = await supabase
    .from('processos_documentos')
    .select('arquivo_path')
    .eq('id', documentoId)
    .maybeSingle<{ arquivo_path: string }>()

  if (documento) {
    await supabase.storage.from('processos').remove([documento.arquivo_path])
  }

  const { error } = await supabase.from('processos_documentos').delete().eq('id', documentoId)

  if (error) {
    redirect(`/processos/${processoId}?error=${encodeURIComponent('Não foi possível excluir o documento')}`)
  }

  revalidatePath(`/processos/${processoId}`)
  redirect(`/processos/${processoId}`)
}
