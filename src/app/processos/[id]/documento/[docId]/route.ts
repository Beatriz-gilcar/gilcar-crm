import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'

// Serve o documento via URL assinada (bucket é privado) — quem chega até
// aqui já passou pela policy de select de processos_documentos, que segue
// o acesso do processo (gerência da unidade, visualizador ou admin).
export async function GET(request: Request, { params }: { params: Promise<{ id: string; docId: string }> }) {
  const { docId } = await params
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return NextResponse.redirect(new URL('/login', request.url))

  const { data: documento } = await supabase
    .from('processos_documentos')
    .select('arquivo_path')
    .eq('id', docId)
    .maybeSingle<{ arquivo_path: string }>()

  if (!documento) {
    return NextResponse.json({ error: 'não encontrado' }, { status: 404 })
  }

  const admin = createAdminClient()
  const { data: signed, error } = await admin.storage
    .from('processos')
    .createSignedUrl(documento.arquivo_path, 60)

  if (error || !signed) {
    return NextResponse.json({ error: 'não foi possível abrir o arquivo' }, { status: 500 })
  }

  return NextResponse.redirect(signed.signedUrl)
}
