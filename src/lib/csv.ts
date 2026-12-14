// CSV com ponto-e-vírgula (não vírgula): no Excel em pt-BR a vírgula já é o
// separador decimal, então vírgula como separador de coluna bagunça número
// (ex: valor "350,00" vira duas colunas). BOM no início pra acento abrir
// certo (ã, ç, é) direto no Excel, sem ele perguntar a codificação.
function escaparCelula(valor: string): string {
  if (/[";\n\r]/.test(valor)) {
    return `"${valor.replace(/"/g, '""')}"`
  }
  return valor
}

export function gerarCsv(cabecalho: string[], linhas: string[][]): string {
  const todas = [cabecalho, ...linhas]
  const texto = todas.map((linha) => linha.map(escaparCelula).join(';')).join('\r\n')
  return '﻿' + texto
}

export function respostaCsv(csv: string, nomeArquivo: string): Response {
  return new Response(csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${nomeArquivo}"`,
    },
  })
}
