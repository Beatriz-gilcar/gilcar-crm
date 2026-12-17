import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ConfirmButton } from '@/components/ConfirmButton'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import { processoStatusLabel } from '@/lib/processos'
import { atualizarProcesso, excluirProcesso, enviarDocumento, excluirDocumento } from '../actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }
type ProcessoDetail = {
  id: string
  numero: string
  unidade_id: string
  veiculo_placa: string | null
  vendedor: string | null
  gerente_responsavel: string | null
  autor: string
  motivo: string | null
  data_audiencia: string | null
  status: string
  unidades: { nome: string } | null
}
type Documento = { id: string; nome_arquivo: string; created_at: string }

export default async function ProcessoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string }>
}) {
  const { id } = await params
  const { error } = await searchParams
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()

  if (!user) {
    return null
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, cargo, unidade_id')
    .eq('id', user.id)
    .single<ProfileSummary>()

  const verTudo = podeVerTudo(profile?.cargo)
  if (!verTudo) {
    redirect('/')
  }
  const isAdmin = profile?.cargo === 'admin'

  const { data: processo } = await supabase
    .from('processos')
    .select(
      'id, numero, unidade_id, veiculo_placa, vendedor, gerente_responsavel, autor, motivo, data_audiencia, status, unidades(nome)'
    )
    .eq('id', id)
    .single<ProcessoDetail>()

  if (!processo) {
    notFound()
  }

  const podeEditar = isGerenciaCargo(profile?.cargo) && (isAdmin || processo.unidade_id === profile?.unidade_id)

  const { data: documentosData } = await supabase
    .from('processos_documentos')
    .select('id, nome_arquivo, created_at')
    .eq('processo_id', id)
    .order('created_at', { ascending: false })
    .overrideTypes<Documento[]>()
  const documentos = documentosData ?? []

  let unidades: Unidade[] = []
  if (isAdmin) {
    const { data } = await supabase.from('unidades').select('id, nome').order('nome')
    unidades = data ?? []
  }

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="processos"
      />
      <div className="flex flex-1 justify-center px-4 py-8">
        <div className="w-full max-w-lg">
          <Link href="/processos" className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← Processos
          </Link>

          {!podeEditar ? (
            <div className="mt-2">
              <div className="sec-header">
                <div className="sec-title">{processo.numero}</div>
                <span className="badge badge-neutro">{processoStatusLabel[processo.status] ?? processo.status}</span>
              </div>
              <div className="sec-body sec-pad flex flex-col gap-1 text-[.82rem] normal-case text-white">
                <p>Unidade: {processo.unidades?.nome ?? '—'}</p>
                <p>Placa do veículo: {processo.veiculo_placa ?? '—'}</p>
                <p>Vendedor: {processo.vendedor ?? '—'}</p>
                <p>Gerente responsável: {processo.gerente_responsavel ?? '—'}</p>
                <p>Autor: {processo.autor}</p>
                {processo.motivo && <p>Motivo: {processo.motivo}</p>}
                <p>
                  Audiência:{' '}
                  {processo.data_audiencia
                    ? new Date(`${processo.data_audiencia}T00:00:00`).toLocaleDateString('pt-BR')
                    : 'não marcada'}
                </p>
              </div>
            </div>
          ) : (
            <form action={atualizarProcesso} className="mt-2">
              <div className="sec-header">
                <div className="sec-title">Editar processo</div>
              </div>
              <div className="sec-body sec-pad flex flex-col gap-3">
                {error && (
                  <p className="rounded-md bg-[#1a0808] px-3 py-2 text-[.78rem] normal-case text-[var(--red)]">
                    {error}
                  </p>
                )}

                <input type="hidden" name="id" value={processo.id} />

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Número do processo</label>
                  <input name="numero" type="text" required defaultValue={processo.numero} />
                </div>

                {isAdmin ? (
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Unidade</label>
                    <select name="unidade_id" required defaultValue={processo.unidade_id}>
                      {unidades.map((unidade) => (
                        <option key={unidade.id} value={unidade.id}>
                          {unidade.nome}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <input type="hidden" name="unidade_id" value={processo.unidade_id} />
                )}

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Placa do veículo</label>
                    <input name="veiculo_placa" type="text" className="uppercase" defaultValue={processo.veiculo_placa ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Vendedor</label>
                    <input name="vendedor" type="text" defaultValue={processo.vendedor ?? ''} />
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Gerente responsável</label>
                  <input name="gerente_responsavel" type="text" defaultValue={processo.gerente_responsavel ?? ''} />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Autor</label>
                  <input name="autor" type="text" required defaultValue={processo.autor} />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Motivo</label>
                  <textarea name="motivo" rows={2} defaultValue={processo.motivo ?? ''} />
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Data da audiência</label>
                    <input name="data_audiencia" type="date" defaultValue={processo.data_audiencia ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Status</label>
                    <select name="status" defaultValue={processo.status}>
                      <option value="aberto">Aberto</option>
                      <option value="encerrado">Encerrado</option>
                    </select>
                  </div>
                </div>

                <button type="submit" className="btn btn-red mt-1 self-start">
                  Salvar
                </button>
              </div>
            </form>
          )}

          <div className="mt-4">
            <div className="sec-header">
              <div className="sec-title">Documentos</div>
            </div>
            <div className="sec-body sec-pad flex flex-col gap-2">
              {documentos.length === 0 ? (
                <p className="text-[.78rem] normal-case text-[var(--text-muted)]">Nenhum documento anexado.</p>
              ) : (
                documentos.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-3">
                    <a
                      href={`/processos/${processo.id}/documento/${doc.id}`}
                      className="truncate text-[.8rem] normal-case text-white hover:underline"
                    >
                      {doc.nome_arquivo}
                    </a>
                    {podeEditar && (
                      <form action={excluirDocumento}>
                        <input type="hidden" name="documento_id" value={doc.id} />
                        <input type="hidden" name="processo_id" value={processo.id} />
                        <ConfirmButton
                          className="text-[.72rem] font-bold text-[var(--danger)] hover:underline"
                          confirmMessage={`Remover o documento "${doc.nome_arquivo}"?`}
                        >
                          Excluir
                        </ConfirmButton>
                      </form>
                    )}
                  </div>
                ))
              )}

              {podeEditar && (
                <form action={enviarDocumento} className="mt-2 flex items-center gap-2">
                  <input type="hidden" name="processo_id" value={processo.id} />
                  <input name="arquivo" type="file" required style={{ width: 'auto', flex: '1 1 auto' }} />
                  <button type="submit" className="btn btn-outline btn-sm">
                    Anexar
                  </button>
                </form>
              )}
            </div>
          </div>

          {podeEditar && (
            <form action={excluirProcesso} className="mt-3">
              <input type="hidden" name="id" value={processo.id} />
              <ConfirmButton
                className="text-[.72rem] font-bold text-[var(--danger)] hover:underline"
                confirmMessage={`Excluir o processo ${processo.numero}? Os documentos anexados também serão removidos.`}
              >
                Excluir processo
              </ConfirmButton>
            </form>
          )}
        </div>
      </div>
    </>
  )
}
