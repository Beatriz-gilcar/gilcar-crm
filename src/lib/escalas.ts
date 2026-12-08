// Escala de Revezamento: padrão simples "N dias de trabalho x M dias de
// folga", ancorado no primeiro dia de folga do ciclo — mesma lógica do app
// "Criar Escala de Revezamento". Dado o padrão, qualquer data no futuro (ou
// passado) cai deterministicamente em trabalho ou folga.

export type PadraoEscala = {
  diasTrabalho: number
  diasFolga: number
  ancoraFolga: string // 'YYYY-MM-DD', primeiro dia de folga do ciclo
}

function diffDias(dataISO: string, ancoraISO: string): number {
  const data = new Date(`${dataISO}T00:00:00Z`).getTime()
  const ancora = new Date(`${ancoraISO}T00:00:00Z`).getTime()
  return Math.round((data - ancora) / 86400000)
}

// Módulo sempre positivo (JS "%" preserva o sinal do dividendo).
function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

export function tipoDeDia(padrao: PadraoEscala, dataISO: string): 'trabalho' | 'folga' {
  const ciclo = padrao.diasTrabalho + padrao.diasFolga
  const posicao = mod(diffDias(dataISO, padrao.ancoraFolga), ciclo)
  // Os primeiros `diasFolga` dias do ciclo (a partir da âncora) são folga; o
  // resto é trabalho.
  return posicao < padrao.diasFolga ? 'folga' : 'trabalho'
}

// Dia da semana do dia 1 do mês (0 = domingo .. 6 = sábado) — pra alinhar o
// calendário em grade de 7 colunas, com os espaços em branco do início.
export function diaSemanaInicial(mes: string): number {
  const [ano, mesStr] = mes.split('-')
  return new Date(Number(ano), Number(mesStr) - 1, 1).getDay()
}

// Todos os dias do mês (YYYY-MM) com seu tipo, pra desenhar o calendário.
export function diasDoMes(mes: string, padrao: PadraoEscala): { dia: number; data: string; tipo: 'trabalho' | 'folga' }[] {
  const [anoStr, mesStr] = mes.split('-')
  const ano = Number(anoStr)
  const mesIdx = Number(mesStr) - 1
  const totalDias = new Date(ano, mesIdx + 1, 0).getDate()
  return Array.from({ length: totalDias }, (_, i) => {
    const dia = i + 1
    const data = `${mes}-${String(dia).padStart(2, '0')}`
    return { dia, data, tipo: tipoDeDia(padrao, data) }
  })
}
