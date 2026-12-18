import { renderToBuffer } from '@react-pdf/renderer'
import { createClient } from '@/lib/supabase/server'
import { ProcessoPdfDocument, type ProcessoPdfData, type DocumentoLinha } from './ProcessoPdfDocument'

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new Response('Não autorizado', { status: 401 })
  }

  const { data: processo } = await supabase
    .from('processos')
    .select(
      `numero, autor, contato, vendedor, gerente_responsavel, veiculo_placa, data_venda, tipo, pedido_cliente,
       status, advogado_pedido, advogado_pedido_em, prazo_resposta, responsavel_provas, provas_enviadas_em,
       acordo_desfecho, causa_raiz, resumo, checklist, unidades(nome)`
    )
    .eq('id', id)
    .single<ProcessoPdfData>()

  if (!processo) {
    return new Response('Processo não encontrado', { status: 404 })
  }

  const { data: documentos } = await supabase
    .from('processos_documentos')
    .select('categoria, nome_arquivo')
    .eq('processo_id', id)
    .overrideTypes<DocumentoLinha[]>()

  const buffer = await renderToBuffer(<ProcessoPdfDocument processo={processo} documentos={documentos ?? []} />)

  return new Response(new Uint8Array(buffer), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="processo-${id.slice(0, 8)}.pdf"`,
    },
  })
}
