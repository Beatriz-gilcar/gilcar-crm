'use server'

import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'
import {
  calcularNotaA,
  calcularNotaB,
  calcularNotaC,
  calcularNotaFinal,
  type CompetenciaRow,
  type IndicadorRow,
  type PesquisaRow,
  type PlanoAcaoRow,
} from '@/lib/avaliacaoGerente'

type SupaClient = Awaited<ReturnType<typeof createClient>>

// Mesmo padrão de soAdmin() do resto da aba — admin-only, nem o próprio
// gerente avaliado vê.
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

function erro(gerenteId: string, avaliacaoId: string, msg: string): never {
  const destino = avaliacaoId === 'novo' ? `${gerenteId}/completa/novo` : `${gerenteId}/completa/${avaliacaoId}`
  redirect(`/avaliacao-gerentes/${destino}?error=${encodeURIComponent(msg)}`)
}

function parseJsonCampo<T>(formData: FormData, nome: string): T {
  const raw = formData.get(nome) as string
  try {
    return JSON.parse(raw) as T
  } catch {
    return [] as T
  }
}

function numOuNull(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null
  const n = Number(v)
  return Number.isNaN(n) ? null : n
}

export async function salvarAvaliacaoCompleta(formData: FormData) {
  const supabase = await createClient()
  const user = await soAdmin(supabase)

  const avaliacaoId = (formData.get('avaliacao_id') as string) || 'novo'
  const gerenteId = formData.get('gerente_id') as string
  const unidadeId = (formData.get('unidade_id') as string) || null
  const periodo = ((formData.get('periodo') as string) || '').trim()

  if (!periodo) {
    erro(gerenteId, avaliacaoId, 'Informe o período')
  }

  const indicadoresRaw = parseJsonCampo<IndicadorRow[]>(formData, 'indicadores').map((i) => ({
    key: i.key,
    meta: numOuNull(i.meta),
    realizado: numOuNull(i.realizado),
    nota: numOuNull(i.nota),
  }))
  const competenciasRaw = parseJsonCampo<CompetenciaRow[]>(formData, 'competencias').map((c) => ({
    key: c.key,
    auto: numOuNull(c.auto),
    aval: numOuNull(c.aval),
    evidencia: (c.evidencia ?? '').trim(),
  }))
  const pesquisaRaw = parseJsonCampo<PesquisaRow[]>(formData, 'pesquisa_equipe').map((p) => ({
    key: p.key,
    media: numOuNull(p.media),
  }))
  const planoAcaoRaw = parseJsonCampo<PlanoAcaoRow[]>(formData, 'plano_acao').map((p) => ({
    comportamento: (p.comportamento ?? '').trim(),
    prazo: (p.prazo ?? '').trim(),
    como_verificar: (p.como_verificar ?? '').trim(),
    apoio: (p.apoio ?? '').trim(),
  }))

  for (const i of indicadoresRaw) {
    if (i.nota !== null && (i.nota < 1 || i.nota > 5)) {
      erro(gerenteId, avaliacaoId, 'A nota de cada indicador da Parte A precisa ser entre 1 e 5')
    }
  }
  for (const c of competenciasRaw) {
    if (c.aval !== null && (c.aval < 1 || c.aval > 5)) {
      erro(gerenteId, avaliacaoId, 'A nota de cada competência da Parte B precisa ser entre 1 e 5')
    }
  }
  for (const p of pesquisaRaw) {
    if (p.media !== null && (p.media < 1 || p.media > 5)) {
      erro(gerenteId, avaliacaoId, 'A média de cada afirmação da Parte C precisa ser entre 1 e 5')
    }
  }

  const numeroRespostasEquipe = numOuNull(formData.get('numero_respostas_equipe'))

  // Notas calculadas aqui, no servidor — nunca confia no valor que o form
  // mostrou calculado em JS no navegador.
  const notaA = calcularNotaA(indicadoresRaw)
  const notaB = calcularNotaB(competenciasRaw)
  const notaC = calcularNotaC(pesquisaRaw, numeroRespostasEquipe)
  const notaFinal = calcularNotaFinal(notaA, notaB, notaC)

  const payload = {
    gerente_id: gerenteId,
    unidade_id: unidadeId,
    periodo,
    avaliador_id: user.id,
    data_reuniao: (formData.get('data_reuniao') as string) || null,
    tempo_no_cargo: (formData.get('tempo_no_cargo') as string)?.trim() || null,
    numero_vendedores: numOuNull(formData.get('numero_vendedores')),
    indicadores: indicadoresRaw,
    observacoes_contexto: (formData.get('observacoes_contexto') as string)?.trim() || null,
    competencias: competenciasRaw,
    pesquisa_equipe: pesquisaRaw,
    numero_respostas_equipe: numeroRespostasEquipe,
    comentarios_equipe: (formData.get('comentarios_equipe') as string)?.trim() || null,
    pontos_fortes: (formData.get('pontos_fortes') as string)?.trim() || null,
    pontos_desenvolver: (formData.get('pontos_desenvolver') as string)?.trim() || null,
    plano_acao: planoAcaoRaw,
    apoio_dado_semestre: (formData.get('apoio_dado_semestre') as string)?.trim() || null,
    orientacao_clara: (formData.get('orientacao_clara') as string) || null,
    nota_nao_ensinada: formData.get('nota_nao_ensinada') === 'sim',
    nota_nao_ensinada_qual: (formData.get('nota_nao_ensinada_qual') as string)?.trim() || null,
    apoio_proximo_semestre: (formData.get('apoio_proximo_semestre') as string)?.trim() || null,
    comentarios_gerente_avaliado: (formData.get('comentarios_gerente_avaliado') as string)?.trim() || null,
    nota_a: notaA,
    nota_b: notaB,
    nota_c: notaC,
    nota_final: notaFinal,
    updated_at: new Date().toISOString(),
  }

  let savedId = avaliacaoId
  if (avaliacaoId === 'novo') {
    const { data, error } = await supabase
      .from('avaliacoes_gerente_completas')
      .upsert(payload, { onConflict: 'gerente_id,periodo' })
      .select('id')
      .single<{ id: string }>()
    if (error || !data) {
      erro(gerenteId, avaliacaoId, 'Não foi possível salvar a avaliação completa')
    }
    savedId = data.id
  } else {
    const { error } = await supabase.from('avaliacoes_gerente_completas').update(payload).eq('id', avaliacaoId)
    if (error) {
      erro(gerenteId, avaliacaoId, 'Não foi possível salvar a avaliação completa')
    }
  }

  revalidatePath(`/avaliacao-gerentes/${gerenteId}`)
  revalidatePath(`/avaliacao-gerentes/${gerenteId}/completa/${savedId}`)
  redirect(`/avaliacao-gerentes/${gerenteId}/completa/${savedId}`)
}

export async function excluirAvaliacaoCompleta(formData: FormData) {
  const supabase = await createClient()
  await soAdmin(supabase)

  const id = formData.get('id') as string
  const gerenteId = formData.get('gerente_id') as string

  const { error } = await supabase.from('avaliacoes_gerente_completas').delete().eq('id', id)

  if (error) {
    erro(gerenteId, id, 'Não foi possível excluir')
  }

  revalidatePath(`/avaliacao-gerentes/${gerenteId}`)
  redirect(`/avaliacao-gerentes/${gerenteId}`)
}
