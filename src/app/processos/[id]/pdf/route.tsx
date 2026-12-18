import { renderToBuffer } from '@react-pdf/renderer'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { isGerenciaCargo } from '@/lib/membros'
import { DOCUMENTO_CATEGORIAS } from '@/lib/processos'
import { ProcessoPdfDocument, type ProcessoPdfData, type DocumentoLinha } from './ProcessoPdfDocument'

const A4: [number, number] = [595.28, 841.89]

export async function GET(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const previa = new URL(request.url).searchParams.get('previa') === '1'
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return new Response('Não autorizado', { status: 401 })
  }

  if (previa) {
    const { data: profile } = await supabase.from('profiles').select('cargo').eq('id', user.id).single<{ cargo: string }>()
    if (!isGerenciaCargo(profile?.cargo)) {
      return new Response('Não autorizado', { status: 403 })
    }
  }

  const { data: processo } = await supabase
    .from('processos')
    .select(
      `numero, autor, contato, vendedor, gerente_responsavel, veiculo_placa, data_venda, tipo, pedido_cliente,
       status, advogado_pedido_em, prazo_dias, prazo_resposta, responsavel_provas, provas_enviadas_em,
       acordo_desfecho, causa_raiz, resumo, checklist, unidades(nome)`
    )
    .eq('id', id)
    .single<ProcessoPdfData>()

  if (!processo) {
    return new Response('Processo não encontrado', { status: 404 })
  }

  const { data: documentosRaw } = await supabase
    .from('processos_documentos')
    .select('categoria, nome_arquivo, arquivo_path')
    .eq('processo_id', id)
    .overrideTypes<(DocumentoLinha & { arquivo_path: string })[]>()

  const documentos = documentosRaw ?? []

  const capaBuffer = await renderToBuffer(<ProcessoPdfDocument processo={processo} documentos={documentos} />)

  // Prévia: só a capa com os dados do processo, sem baixar/mesclar os
  // anexos — bem mais rápido, útil pra conferir antes de exportar de vez.
  if (previa) {
    return new Response(new Uint8Array(capaBuffer), {
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `inline; filename="previa-processo-${id.slice(0, 8)}.pdf"`,
      },
    })
  }

  const pdfDoc = await PDFDocument.load(capaBuffer)
  const fonte = await pdfDoc.embedFont(StandardFonts.HelveticaBold)
  const admin = createAdminClient()

  for (const categoria of DOCUMENTO_CATEGORIAS) {
    const docsCategoria = documentos.filter((d) => d.categoria === categoria.chave)
    for (const doc of docsCategoria) {
      const titulo = `${categoria.titulo} — ${doc.nome_arquivo}`
      try {
        const { data: blob } = await admin.storage.from('processos').download(doc.arquivo_path)
        if (!blob) throw new Error('arquivo vazio')
        const bytes = new Uint8Array(await blob.arrayBuffer())
        const extensao = doc.nome_arquivo.includes('.')
          ? doc.nome_arquivo.slice(doc.nome_arquivo.lastIndexOf('.') + 1).toLowerCase()
          : ''

        if (extensao === 'jpg' || extensao === 'jpeg' || extensao === 'png') {
          const imagem = extensao === 'png' ? await pdfDoc.embedPng(bytes) : await pdfDoc.embedJpg(bytes)
          const page = pdfDoc.addPage(A4)
          const [pw, ph] = A4
          const margem = 40
          page.drawText(titulo, { x: margem, y: ph - margem, size: 9, font: fonte, color: rgb(0.1, 0.1, 0.18) })
          const maxW = pw - margem * 2
          const maxH = ph - margem * 2 - 20
          const escala = Math.min(maxW / imagem.width, maxH / imagem.height)
          const w = imagem.width * escala
          const h = imagem.height * escala
          page.drawImage(imagem, { x: (pw - w) / 2, y: margem + (maxH - h) / 2, width: w, height: h })
        } else if (extensao === 'pdf') {
          const anexoDoc = await PDFDocument.load(bytes)
          const paginas = await pdfDoc.copyPages(anexoDoc, anexoDoc.getPageIndices())
          paginas.forEach((pagina) => pdfDoc.addPage(pagina))
        } else {
          const page = pdfDoc.addPage(A4)
          const [, ph] = A4
          page.drawText(titulo, { x: 40, y: ph - 40, size: 9, font: fonte, color: rgb(0.1, 0.1, 0.18) })
          page.drawText('Este tipo de arquivo não pode ser mostrado aqui — baixe pelo sistema para visualizar.', {
            x: 40,
            y: ph - 60,
            size: 9,
            font: fonte,
            color: rgb(0.4, 0.4, 0.4),
          })
        }
      } catch {
        const page = pdfDoc.addPage(A4)
        const [, ph] = A4
        page.drawText(titulo, { x: 40, y: ph - 40, size: 9, font: fonte, color: rgb(0.1, 0.1, 0.18) })
        page.drawText('Não foi possível abrir este arquivo.', {
          x: 40,
          y: ph - 60,
          size: 9,
          font: fonte,
          color: rgb(0.4, 0.4, 0.4),
        })
      }
    }
  }

  const bytesFinal = await pdfDoc.save()

  return new Response(new Uint8Array(bytesFinal), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="processo-${id.slice(0, 8)}.pdf"`,
    },
  })
}
