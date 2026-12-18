import { Document, Page, Text, View, Image, StyleSheet } from '@react-pdf/renderer'
import { GILCAR_LOGO } from '@/lib/logo'
import { processoStatusLabel, processoTipoLabel, DOCUMENTO_CATEGORIAS, CHECKLIST_PROVAS, type Checklist } from '@/lib/processos'

export type ProcessoPdfData = {
  numero: string
  autor: string
  contato: string | null
  vendedor: string | null
  gerente_responsavel: string | null
  veiculo_placa: string | null
  data_venda: string | null
  tipo: string | null
  pedido_cliente: string | null
  status: string
  advogado_pedido: string | null
  advogado_pedido_em: string | null
  prazo_resposta: string | null
  responsavel_provas: string | null
  provas_enviadas_em: string | null
  acordo_desfecho: string | null
  causa_raiz: string | null
  resumo: string | null
  checklist: Checklist | null
  unidades: { nome: string } | null
}

export type DocumentoLinha = { categoria: string; nome_arquivo: string }

function fmtData(iso: string | null) {
  if (!iso) return '—'
  return new Date(`${iso}T12:00:00`).toLocaleDateString('pt-BR')
}

const styles = StyleSheet.create({
  page: { padding: 30, fontSize: 9, color: '#1a1a2e', fontFamily: 'Helvetica' },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
    paddingBottom: 10,
    borderBottomWidth: 2,
    borderBottomColor: '#ff6f5e',
  },
  logoBox: {
    backgroundColor: '#12121c',
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 8,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  logoImg: { width: 104, height: 28, objectFit: 'contain' },
  headerFields: { flex: 1 },
  row: { flexDirection: 'row' },
  campo: { flex: 1, marginRight: 10, marginBottom: 6 },
  campoLabel: {
    fontSize: 6.5,
    color: '#8a8a8a',
    fontFamily: 'Helvetica-Bold',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  campoValue: {
    fontSize: 9.5,
    color: '#1a1a2e',
    borderBottomWidth: 0.5,
    borderBottomColor: '#cccccc',
    paddingTop: 1.5,
    paddingBottom: 2,
  },
  secTitle: {
    fontSize: 9,
    fontFamily: 'Helvetica-Bold',
    color: '#1a1a2e',
    textAlign: 'center',
    textTransform: 'uppercase',
    letterSpacing: 2,
    marginTop: 8,
    marginBottom: 6,
  },
  paragrafo: { fontSize: 9, lineHeight: 1.4, marginBottom: 6 },
  checklistRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 2,
    borderBottomWidth: 0.5,
    borderBottomColor: '#eeeeee',
  },
  checklistLabel: { fontSize: 8.5 },
  checklistValor: { fontSize: 8.5, fontFamily: 'Helvetica-Bold' },
  docCategoria: { marginBottom: 4 },
  docCategoriaTitulo: { fontSize: 8, fontFamily: 'Helvetica-Bold', marginBottom: 1 },
  docNome: { fontSize: 8, color: '#555555' },
})

function Campo({ label, value, flex = 1 }: { label: string; value: string | null | undefined; flex?: number }) {
  return (
    <View style={[styles.campo, { flex }]}>
      <Text style={styles.campoLabel}>{label}</Text>
      <Text style={styles.campoValue}>{value ? value : '—'}</Text>
    </View>
  )
}

function checklistValorLabel(valor: string | undefined) {
  if (valor === 'sim') return 'Sim'
  if (valor === 'nao') return 'Não'
  if (valor === 'nao_aplica') return 'N/A'
  return '—'
}

export function ProcessoPdfDocument({
  processo,
  documentos,
}: {
  processo: ProcessoPdfData
  documentos: DocumentoLinha[]
}) {
  return (
    <Document>
      <Page size="A4" style={styles.page}>
        <View style={styles.header}>
          <View style={styles.logoBox}>
            <Image src={GILCAR_LOGO} style={styles.logoImg} />
          </View>
          <View style={styles.headerFields}>
            <View style={styles.row}>
              <Campo label="Processo" value={processo.numero} />
              <Campo label="Unidade" value={processo.unidades?.nome} />
              <Campo label="Status" value={processoStatusLabel[processo.status] ?? processo.status} />
            </View>
          </View>
        </View>

        <Text style={styles.secTitle}>Dados do processo</Text>
        <View style={styles.row}>
          <Campo label="Autor (cliente)" value={processo.autor} />
          <Campo label="Contato" value={processo.contato} />
        </View>
        <View style={styles.row}>
          <Campo label="Vendedor" value={processo.vendedor} />
          <Campo label="Gerente responsável" value={processo.gerente_responsavel} />
        </View>
        <View style={styles.row}>
          <Campo label="Placa do veículo" value={processo.veiculo_placa} />
          <Campo label="Data da venda" value={fmtData(processo.data_venda)} />
          <Campo label="Tipo" value={processo.tipo ? processoTipoLabel[processo.tipo] : null} />
        </View>
        <View style={styles.row}>
          <Campo label="O que o cliente pede" value={processo.pedido_cliente} flex={2} />
        </View>

        <Text style={styles.secTitle}>Pedido do advogado</Text>
        <View style={styles.row}>
          <Campo label="O que pediu" value={processo.advogado_pedido} flex={2} />
        </View>
        <View style={styles.row}>
          <Campo label="Quando pediu" value={fmtData(processo.advogado_pedido_em)} />
          <Campo label="Prazo pra responder" value={fmtData(processo.prazo_resposta)} />
        </View>
        <View style={styles.row}>
          <Campo label="Responsável por juntar as provas" value={processo.responsavel_provas} />
          <Campo label="Provas enviadas em" value={fmtData(processo.provas_enviadas_em)} />
        </View>

        <Text style={styles.secTitle}>Checklist de provas</Text>
        {CHECKLIST_PROVAS.map((item) => (
          <View key={item.chave} style={styles.checklistRow}>
            <Text style={styles.checklistLabel}>{item.label}</Text>
            <Text style={styles.checklistValor}>{checklistValorLabel(processo.checklist?.[item.chave])}</Text>
          </View>
        ))}

        <Text style={styles.secTitle}>Documentos anexados</Text>
        {DOCUMENTO_CATEGORIAS.map((cat) => {
          const docs = documentos.filter((d) => d.categoria === cat.chave)
          return (
            <View key={cat.chave} style={styles.docCategoria}>
              <Text style={styles.docCategoriaTitulo}>
                {cat.titulo} ({docs.length})
              </Text>
              {docs.length === 0 ? (
                <Text style={styles.docNome}>Nenhum documento</Text>
              ) : (
                docs.map((d, i) => (
                  <Text key={i} style={styles.docNome}>
                    • {d.nome_arquivo}
                  </Text>
                ))
              )}
            </View>
          )
        })}

        <Text style={styles.secTitle}>Acordo, desfecho e resumo</Text>
        <Text style={styles.paragrafo}>Acordo/desfecho: {processo.acordo_desfecho || '—'}</Text>
        <Text style={styles.paragrafo}>Causa raiz: {processo.causa_raiz || '—'}</Text>
        <Text style={styles.paragrafo}>Resumo: {processo.resumo || '—'}</Text>
      </Page>
    </Document>
  )
}
