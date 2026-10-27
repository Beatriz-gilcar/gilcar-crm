// Constantes e cálculo de nota da Avaliação de Desempenho completa (Partes
// A/B/C/D). Compartilhado entre o form client-side (pré-visualização da
// nota enquanto digita) e a server action (cálculo oficial, que nunca
// confia no valor calculado pelo cliente).

export const INDICADORES_PARTE_A = [
  { key: 'volume_vendas', label: 'Volume de vendas', descricao: 'Veículos vendidos no período', peso: 15, menorMelhor: false, unidadeMeta: 'veículos' },
  { key: 'margem_media', label: 'Margem média', descricao: 'Lucro bruto médio por veículo (R$)', peso: 10, menorMelhor: false, unidadeMeta: 'R$' },
  { key: 'conversao', label: 'Conversão', descricao: 'Vendas ÷ atendimentos/leads recebidos', peso: 10, menorMelhor: false, unidadeMeta: '%' },
  { key: 'giro_estoque', label: 'Giro de estoque', descricao: 'Dias médios do veículo em estoque (menor é melhor)', peso: 5, menorMelhor: true, unidadeMeta: 'dias' },
  { key: 'rotina_gestao', label: 'Rotina de gestão', descricao: '% de cumprimento do checklist do gerente e dos Tratos e Combinados', peso: 5, menorMelhor: false, unidadeMeta: '%' },
  { key: 'estabilidade_equipe', label: 'Estabilidade da equipe', descricao: 'Turnover + faltas da equipe no período (menor é melhor)', peso: 5, menorMelhor: true, unidadeMeta: '%' },
] as const

export type IndicadorKey = (typeof INDICADORES_PARTE_A)[number]['key']

export const COMPETENCIAS_PARTE_B = [
  { key: 'desenvolvimento_equipe', label: 'Desenvolvimento da equipe', descricao: 'Treina, acompanha atendimentos, dá feedback frequente e específico, prepara substitutos.' },
  { key: 'gestao_rotina', label: 'Gestão da rotina', descricao: 'Cumpre e faz cumprir reuniões diárias, metas individuais, CRM atualizado e checklist da unidade.' },
  { key: 'decisao_resolucao', label: 'Decisão e resolução de problemas', descricao: 'Identifica problemas cedo, decide dentro da sua alçada e não empurra tudo para cima.' },
  { key: 'comunicacao', label: 'Comunicação', descricao: 'Mantém a equipe informada, repassa diretrizes com clareza e reporta à gerência sem precisar ser cobrado.' },
  { key: 'foco_cliente', label: 'Foco no cliente', descricao: 'Trata reclamações com agilidade, acompanha pós-venda e protege a reputação da loja.' },
  { key: 'gestao_estoque_vitrine', label: 'Gestão do estoque e da vitrine', descricao: 'Veículos preparados, documentação em dia, pátio organizado, preço revisado com o comercial.' },
  { key: 'postura_exemplo', label: 'Postura e exemplo', descricao: 'Pontualidade, ética, alinhamento com a cultura da Gilcar e tratamento justo com todos.' },
] as const

export type CompetenciaKey = (typeof COMPETENCIAS_PARTE_B)[number]['key']

export const PERGUNTAS_PARTE_C = [
  { key: 'p1', texto: 'Meu gerente me dá feedback claro sobre o meu trabalho.' },
  { key: 'p2', texto: 'Meu gerente me ajuda a vender mais (acompanha, ensina, entra na negociação quando preciso).' },
  { key: 'p3', texto: 'Sei exatamente qual é a minha meta e como estou em relação a ela.' },
  { key: 'p4', texto: 'Meu gerente trata todos da equipe com justiça, sem favoritismo.' },
  { key: 'p5', texto: 'Quando tenho um problema, meu gerente resolve ou encaminha rápido.' },
  { key: 'p6', texto: 'Meu gerente dá o exemplo (horário, postura, atendimento).' },
  { key: 'p7', texto: 'Me sinto à vontade para dar sugestões e falar de problemas.' },
  { key: 'p8', texto: 'Eu recomendaria trabalhar com este gerente a um amigo.' },
] as const

export type PerguntaCKey = (typeof PERGUNTAS_PARTE_C)[number]['key']

export type IndicadorRow = { key: IndicadorKey; meta: number | null; realizado: number | null; nota: number | null }
export type CompetenciaRow = { key: CompetenciaKey; auto: number | null; aval: number | null; evidencia: string }
export type PesquisaRow = { key: PerguntaCKey; media: number | null }
export type PlanoAcaoRow = { comportamento: string; prazo: string; como_verificar: string; apoio: string }

// % de atingimento → nota sugerida (tabela de conversão do modelo em
// papel). Pra indicador "menor é melhor" (giro de estoque, estabilidade da
// equipe), % = meta ÷ realizado em vez de realizado ÷ meta.
export function pctIndicador(meta: number | null, realizado: number | null, menorMelhor: boolean): number | null {
  if (meta === null || meta <= 0 || realizado === null) return null
  return menorMelhor ? (meta / realizado) * 100 : (realizado / meta) * 100
}

export function notaSugerida(pct: number | null): number | null {
  if (pct === null) return null
  if (pct < 70) return 1
  if (pct < 85) return 2
  if (pct < 100) return 3
  if (pct < 115) return 4
  return 5
}

function media(valores: (number | null | undefined)[]): number | null {
  const validos = valores.filter((v): v is number => v !== null && v !== undefined && !Number.isNaN(v))
  if (validos.length === 0) return null
  return validos.reduce((a, b) => a + b, 0) / validos.length
}

// Nota A = Σ(nota × peso) ÷ Σ(peso dos indicadores preenchidos) — quando
// todos os 6 estão preenchidos isso é exatamente a fórmula do papel
// (÷ 50); com algum indicador em branco, degrada em vez de quebrar.
export function calcularNotaA(indicadores: IndicadorRow[]): number | null {
  const pesoPorKey = new Map(INDICADORES_PARTE_A.map((i) => [i.key, i.peso]))
  let somaPonderada = 0
  let somaPeso = 0
  for (const row of indicadores) {
    if (row.nota === null || row.nota === undefined) continue
    const peso = pesoPorKey.get(row.key) ?? 0
    somaPonderada += row.nota * peso
    somaPeso += peso
  }
  if (somaPeso === 0) return null
  return somaPonderada / somaPeso
}

export function calcularNotaB(competencias: CompetenciaRow[]): number | null {
  return media(competencias.map((c) => c.aval))
}

// Mínimo de 3 respostas (regra do modelo) — com menos, a Parte C é
// descartada e o peso dela vai inteiro pra Parte B.
export function calcularNotaC(pesquisa: PesquisaRow[], numeroRespostas: number | null): number | null {
  if (!numeroRespostas || numeroRespostas < 3) return null
  return media(pesquisa.map((p) => p.media))
}

export function calcularNotaFinal(notaA: number | null, notaB: number | null, notaC: number | null): number | null {
  if (notaA === null || notaB === null) return null
  if (notaC === null) return notaA * 0.5 + notaB * 0.5
  return notaA * 0.5 + notaB * 0.35 + notaC * 0.15
}

export function classificacaoNota(nota: number | null): { label: string; cor: string } | null {
  if (nota === null) return null
  if (nota >= 4.5) return { label: 'Destaque', cor: 'var(--success)' }
  if (nota >= 3.5) return { label: 'Acima do esperado', cor: 'var(--success)' }
  if (nota >= 2.5) return { label: 'Dentro do esperado', cor: 'var(--warning)' }
  if (nota >= 1.5) return { label: 'Abaixo do esperado', cor: 'var(--coral)' }
  return { label: 'Insatisfatório', cor: 'var(--danger)' }
}

export function indicadoresPadrao(): IndicadorRow[] {
  return INDICADORES_PARTE_A.map((i) => ({ key: i.key, meta: null, realizado: null, nota: null }))
}

export function competenciasPadrao(): CompetenciaRow[] {
  return COMPETENCIAS_PARTE_B.map((c) => ({ key: c.key, auto: null, aval: null, evidencia: '' }))
}

export function pesquisaPadrao(): PesquisaRow[] {
  return PERGUNTAS_PARTE_C.map((p) => ({ key: p.key, media: null }))
}

export function planoAcaoPadrao(): PlanoAcaoRow[] {
  return [
    { comportamento: '', prazo: '', como_verificar: '', apoio: '' },
    { comportamento: '', prazo: '', como_verificar: '', apoio: '' },
  ]
}
