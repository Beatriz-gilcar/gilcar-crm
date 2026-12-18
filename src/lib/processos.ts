export const processoStatusLabel: Record<string, string> = {
  aguardando_provas: 'Aguardando provas',
  provas_enviadas: 'Provas enviadas',
  em_acordo: 'Em acordo',
  encerrado: 'Encerrado',
}

export const processoStatusBadgeClass: Record<string, string> = {
  aguardando_provas: 'badge-pendente',
  provas_enviadas: 'badge-enviado',
  em_acordo: 'badge-neutro',
  encerrado: 'badge-aprovado',
}

export const processoTipoLabel: Record<string, string> = {
  manutencao: 'Manutenção',
  documentacao: 'Documentação',
  atendimento: 'Atendimento',
}

export const PRIORIDADES = ['P1', 'P2', 'P3', 'P4'] as const
export type Prioridade = (typeof PRIORIDADES)[number]

// P1 = mais urgente (vermelho), P4 = mais tranquilo (cinza) — mesma lógica
// de "quanto mais baixo o número, mais grave" usada pelo advogado.
export const prioridadeBadgeClass: Record<string, string> = {
  P1: 'badge-rejeitado',
  P2: 'badge-pendente',
  P3: 'badge-neutro',
  P4: 'badge-aprovado',
}

export const DOCUMENTO_CATEGORIAS: { chave: string; titulo: string; descricao: string }[] = [
  { chave: 'conversas', titulo: 'Conversas', descricao: 'Prints e exportação das conversas com o cliente' },
  { chave: 'servicos_pecas', titulo: 'Serviços e peças', descricao: 'Notas dos serviços feitos (OS) e das peças compradas' },
  { chave: 'documentos_venda', titulo: 'Documentos da venda', descricao: 'Contrato, proposta, checklist de venda, checklist de saída, anúncio da época' },
  { chave: 'documentacao_veiculo', titulo: 'Documentação do veículo', descricao: 'Transferência, comprovantes, multas/gravame se houver' },
  { chave: 'pedidos_advogado', titulo: 'Pedidos do advogado', descricao: 'O que o advogado pediu e o que já foi enviado' },
  { chave: 'acordo', titulo: 'Acordo', descricao: 'Proposta, termo assinado com quitação, valores e datas' },
]

// Checklist de provas: itens fixos combinados com o advogado — não é
// customizável por processo, então fica em código (mesmo padrão de
// ITENS_CONFERENCIA_PADRAO em veiculos.ts).
export const CHECKLIST_PROVAS: { chave: string; label: string }[] = [
  { chave: 'conversas_cliente', label: 'Conversas com o cliente' },
  { chave: 'notas_servicos', label: 'Notas dos serviços feitos' },
  { chave: 'notas_pecas', label: 'Notas das peças compradas' },
  { chave: 'contrato_proposta', label: 'Contrato e proposta' },
  { chave: 'checklist_venda', label: 'Checklist de venda' },
  { chave: 'checklist_saida', label: 'Checklist de saída com fotos' },
  { chave: 'documentos_veiculo', label: 'Documentos do veículo/transferência' },
  { chave: 'anuncio_epoca', label: 'Anúncio da época' },
  { chave: 'comprovantes_pagamento', label: 'Comprovantes de pagamento/reembolso' },
  { chave: 'resumo_caso', label: 'Resumo do caso em 1 página' },
]

export type ChecklistValor = 'sim' | 'nao' | 'nao_aplica'
export type Checklist = Record<string, ChecklistValor | undefined>

// % concluído = itens marcados "sim" sobre os itens que de fato se aplicam
// (itens "não se aplica" saem do denominador, senão o processo nunca chega a
// 100% quando alguma prova simplesmente não existe nesse caso).
export function percentChecklist(checklist: Checklist | null | undefined): number {
  const valores = CHECKLIST_PROVAS.map((item) => checklist?.[item.chave])
  const aplicaveis = valores.filter((v) => v !== 'nao_aplica')
  if (aplicaveis.length === 0) return 0
  const feitos = aplicaveis.filter((v) => v === 'sim').length
  return Math.round((feitos / aplicaveis.length) * 100)
}

export function diasParaPrazo(prazoISO: string | null): number | null {
  if (!prazoISO) return null
  const hoje = new Date()
  hoje.setHours(0, 0, 0, 0)
  const prazo = new Date(`${prazoISO}T00:00:00`)
  return Math.round((prazo.getTime() - hoje.getTime()) / 86400000)
}
