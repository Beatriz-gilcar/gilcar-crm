// Escala de Revezamento (modelo "Grupo Gilcar", 42h / duas equipes): cada
// unidade tem Equipe A e Equipe B, que se revezam no sábado (semana
// sim, semana não, igual pra todas as unidades, a partir de um calendário
// global — ver escalas_config). Quem trabalha o sábado naquela semana folga
// 1 dia útil (fixo por pessoa) + domingo; quem não trabalha sábado folga
// sábado + domingo inteiro. Ninguém passa de 5 dias trabalhados por semana.

export type Equipe = 'A' | 'B'

export type PessoaEscala = {
  equipe: Equipe
  diaFolgaSemanaCheia: number // 1 = segunda .. 5 = sexta
}

export type ConfigEscala = {
  segundaSemana1: string // 'YYYY-MM-DD', uma segunda-feira
  equipeSabadoSemana1: Equipe
}

function diffDias(dataISO: string, outraISO: string): number {
  const data = new Date(`${dataISO}T00:00:00Z`).getTime()
  const outra = new Date(`${outraISO}T00:00:00Z`).getTime()
  return Math.round((data - outra) / 86400000)
}

// Módulo sempre positivo (JS "%" preserva o sinal do dividendo).
function mod(n: number, m: number): number {
  return ((n % m) + m) % m
}

// Segunda-feira da semana que contém a data (0 = domingo .. 6 = sábado no
// Date.getDay(); aqui convertido pra semana começando na segunda).
function segundaDaSemana(dataISO: string): string {
  const d = new Date(`${dataISO}T00:00:00Z`)
  const diaSemana = d.getUTCDay()
  const offsetSegunda = mod(diaSemana - 1, 7)
  d.setUTCDate(d.getUTCDate() - offsetSegunda)
  return d.toISOString().slice(0, 10)
}

// Qual equipe trabalha sábado na semana que contém a data (alterna a cada
// semana a partir de escalas_config).
function equipeDoSabado(dataISO: string, config: ConfigEscala): Equipe {
  const segunda = segundaDaSemana(dataISO)
  const segundaAncora = segundaDaSemana(config.segundaSemana1)
  const semanasDesdeAncora = Math.round(diffDias(segunda, segundaAncora) / 7)
  const mesmaEquipeDaSemana1 = mod(semanasDesdeAncora, 2) === 0
  const outraEquipe: Equipe = config.equipeSabadoSemana1 === 'A' ? 'B' : 'A'
  return mesmaEquipeDaSemana1 ? config.equipeSabadoSemana1 : outraEquipe
}

export function tipoDeDia(pessoa: PessoaEscala, dataISO: string, config: ConfigEscala): 'trabalho' | 'folga' {
  const diaSemana = new Date(`${dataISO}T00:00:00Z`).getUTCDay() // 0 = domingo .. 6 = sábado
  const suaEquipeTrabalhaSabadoEstaSemana = pessoa.equipe === equipeDoSabado(dataISO, config)

  if (diaSemana === 0) return 'folga' // domingo é sempre folga
  if (diaSemana === 6) return suaEquipeTrabalhaSabadoEstaSemana ? 'trabalho' : 'folga'

  // Dia útil (segunda a sexta, 1 a 5): só tem folga no meio da semana
  // quando a equipe da pessoa é quem trabalha o sábado desta semana.
  if (suaEquipeTrabalhaSabadoEstaSemana) {
    return diaSemana === pessoa.diaFolgaSemanaCheia ? 'folga' : 'trabalho'
  }
  return 'trabalho'
}

// Dia da semana do dia 1 do mês (0 = domingo .. 6 = sábado) — pra alinhar o
// calendário em grade de 7 colunas, com os espaços em branco do início.
export function diaSemanaInicial(mes: string): number {
  const [ano, mesStr] = mes.split('-')
  return new Date(Number(ano), Number(mesStr) - 1, 1).getDay()
}

// Todos os dias do mês (YYYY-MM) com seu tipo, pra desenhar o calendário.
export function diasDoMes(
  mes: string,
  pessoa: PessoaEscala,
  config: ConfigEscala
): { dia: number; data: string; tipo: 'trabalho' | 'folga' }[] {
  const [anoStr, mesStr] = mes.split('-')
  const ano = Number(anoStr)
  const mesIdx = Number(mesStr) - 1
  const totalDias = new Date(ano, mesIdx + 1, 0).getDate()
  return Array.from({ length: totalDias }, (_, i) => {
    const dia = i + 1
    const data = `${mes}-${String(dia).padStart(2, '0')}`
    return { dia, data, tipo: tipoDeDia(pessoa, data, config) }
  })
}
