import Link from 'next/link'
import { notFound, redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { ToggleGroup } from '@/components/ToggleGroup'
import { ConfirmButton } from '@/components/ConfirmButton'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import {
  processoStatusLabel,
  processoTipoLabel,
  prioridadeBadgeClass,
  PRIORIDADES,
  DOCUMENTO_CATEGORIAS,
  CHECKLIST_PROVAS,
  percentChecklist,
  type Checklist,
} from '@/lib/processos'
import { atualizarProcesso, excluirProcesso, enviarDocumento, excluirDocumento, salvarChecklist } from '../actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }
type ProcessoDetail = {
  id: string
  numero: string
  unidade_id: string
  veiculo_placa: string | null
  data_venda: string | null
  vendedor: string | null
  gerente_responsavel: string | null
  autor: string
  contato: string | null
  tipo: string | null
  pedido_cliente: string | null
  prioridade: string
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
type Documento = { id: string; categoria: string; nome_arquivo: string; created_at: string }

function fmtData(iso: string | null): string {
  return iso ? new Date(`${iso}T00:00:00`).toLocaleDateString('pt-BR') : '—'
}

export default async function ProcessoDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>
  searchParams: Promise<{ error?: string; aba?: string }>
}) {
  const { id } = await params
  const { error, aba } = await searchParams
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
      'id, numero, unidade_id, veiculo_placa, data_venda, vendedor, gerente_responsavel, autor, contato, tipo, pedido_cliente, prioridade, status, advogado_pedido, advogado_pedido_em, prazo_resposta, responsavel_provas, provas_enviadas_em, acordo_desfecho, causa_raiz, resumo, checklist, unidades(nome)'
    )
    .eq('id', id)
    .single<ProcessoDetail>()

  if (!processo) {
    notFound()
  }

  const podeEditar = isGerenciaCargo(profile?.cargo) && (isAdmin || processo.unidade_id === profile?.unidade_id)

  const { data: documentosData } = await supabase
    .from('processos_documentos')
    .select('id, categoria, nome_arquivo, created_at')
    .eq('processo_id', id)
    .order('created_at', { ascending: false })
    .overrideTypes<Documento[]>()
  const documentos = documentosData ?? []

  let unidades: Unidade[] = []
  if (isAdmin) {
    const { data } = await supabase.from('unidades').select('id, nome').order('nome')
    unidades = data ?? []
  }

  const abaAtiva = DOCUMENTO_CATEGORIAS.some((c) => c.chave === aba) ? aba! : DOCUMENTO_CATEGORIAS[0].chave
  const categoriaAtual = DOCUMENTO_CATEGORIAS.find((c) => c.chave === abaAtiva)!
  const documentosDaAba = documentos.filter((d) => d.categoria === abaAtiva)
  const percent = percentChecklist(processo.checklist)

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
        <div className="w-full max-w-2xl">
          <Link href="/processos" className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← Processos
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              {processo.numero} — {processo.autor}
            </div>
            <span className="badge badge-neutro">{processoStatusLabel[processo.status] ?? processo.status}</span>
            <span className={`badge ${prioridadeBadgeClass[processo.prioridade]}`}>{processo.prioridade}</span>
          </div>

          {!podeEditar ? (
            <div className="mt-2">
              <div className="sec-body sec-pad flex flex-col gap-1 text-[.82rem] normal-case text-white">
                <p>Unidade: {processo.unidades?.nome ?? '—'}</p>
                <p>Contato: {processo.contato ?? '—'}</p>
                <p>Vendedor: {processo.vendedor ?? '—'}</p>
                <p>Gerente responsável: {processo.gerente_responsavel ?? '—'}</p>
                <p>Placa do veículo: {processo.veiculo_placa ?? '—'} · Venda em: {fmtData(processo.data_venda)}</p>
                <p>Tipo: {processo.tipo ? processoTipoLabel[processo.tipo] : '—'}</p>
                {processo.pedido_cliente && <p>O que o cliente pede: {processo.pedido_cliente}</p>}
                {processo.advogado_pedido && <p>Pedido do advogado: {processo.advogado_pedido}</p>}
                <p>
                  Pedido em: {fmtData(processo.advogado_pedido_em)} · Prazo pra responder: {fmtData(processo.prazo_resposta)}
                </p>
                <p>Responsável por juntar provas: {processo.responsavel_provas ?? '—'}</p>
                <p>Provas enviadas em: {fmtData(processo.provas_enviadas_em)}</p>
                {processo.acordo_desfecho && <p>Acordo/desfecho: {processo.acordo_desfecho}</p>}
                {processo.causa_raiz && <p>Causa raiz: {processo.causa_raiz}</p>}
                {processo.resumo && <p>Resumo: {processo.resumo}</p>}
              </div>
            </div>
          ) : (
            <form action={atualizarProcesso} className="mt-2">
              <div className="sec-body sec-pad flex flex-col gap-3">
                {error && (
                  <p className="rounded-md bg-[#1a0808] px-3 py-2 text-[.78rem] normal-case text-[var(--red)]">
                    {error}
                  </p>
                )}

                <input type="hidden" name="id" value={processo.id} />

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Número do processo</label>
                    <input name="numero" type="text" required defaultValue={processo.numero} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Prioridade</label>
                    <select name="prioridade" defaultValue={processo.prioridade}>
                      {PRIORIDADES.map((p) => (
                        <option key={p} value={p}>
                          {p}
                        </option>
                      ))}
                    </select>
                  </div>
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
                    <label>Nome do autor (cliente)</label>
                    <input name="autor" type="text" required defaultValue={processo.autor} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Contato do cliente</label>
                    <input name="contato" type="text" defaultValue={processo.contato ?? ''} />
                  </div>
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Vendedor</label>
                    <input name="vendedor" type="text" defaultValue={processo.vendedor ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Gerente responsável</label>
                    <input name="gerente_responsavel" type="text" defaultValue={processo.gerente_responsavel ?? ''} />
                  </div>
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Placa do veículo</label>
                    <input name="veiculo_placa" type="text" className="uppercase" defaultValue={processo.veiculo_placa ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Data da venda</label>
                    <input name="data_venda" type="date" defaultValue={processo.data_venda ?? ''} />
                  </div>
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Tipo</label>
                    <select name="tipo" defaultValue={processo.tipo ?? ''}>
                      <option value="">Não informado</option>
                      {Object.entries(processoTipoLabel).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Status</label>
                    <select name="status" defaultValue={processo.status}>
                      {Object.entries(processoStatusLabel).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>O que o cliente pede</label>
                  <textarea name="pedido_cliente" rows={2} defaultValue={processo.pedido_cliente ?? ''} />
                </div>

                <div className="sec-title mt-1" style={{ borderBottom: 'none', paddingBottom: 0, fontSize: '.78rem' }}>
                  Pedido do advogado
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>O que o advogado pediu</label>
                  <textarea name="advogado_pedido" rows={2} defaultValue={processo.advogado_pedido ?? ''} />
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Quando pediu</label>
                    <input name="advogado_pedido_em" type="date" defaultValue={processo.advogado_pedido_em ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Prazo pra responder</label>
                    <input name="prazo_resposta" type="date" defaultValue={processo.prazo_resposta ?? ''} />
                  </div>
                </div>

                <div className="grid2">
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Responsável por juntar as provas</label>
                    <input name="responsavel_provas" type="text" defaultValue={processo.responsavel_provas ?? ''} />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label>Provas enviadas em</label>
                    <input name="provas_enviadas_em" type="date" defaultValue={processo.provas_enviadas_em ?? ''} />
                  </div>
                </div>

                <div className="sec-title mt-1" style={{ borderBottom: 'none', paddingBottom: 0, fontSize: '.78rem' }}>
                  Acordo e desfecho
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Acordo/desfecho</label>
                  <textarea name="acordo_desfecho" rows={2} defaultValue={processo.acordo_desfecho ?? ''} />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Causa raiz</label>
                  <textarea name="causa_raiz" rows={2} defaultValue={processo.causa_raiz ?? ''} />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Resumo (o que aconteceu, em ordem de data)</label>
                  <textarea name="resumo" rows={4} defaultValue={processo.resumo ?? ''} />
                </div>

                <button type="submit" className="btn btn-red mt-1 self-start">
                  Salvar
                </button>
              </div>
            </form>
          )}

          <div className="mt-4">
            <div className="sec-header">
              <div className="sec-title">Checklist de provas</div>
              <span className="badge badge-neutro">{percent}% concluído</span>
            </div>
            <div className="sec-body sec-pad">
              {podeEditar ? (
                <form action={salvarChecklist} className="flex flex-col gap-2.5">
                  <input type="hidden" name="id" value={processo.id} />
                  {CHECKLIST_PROVAS.map((item) => (
                    <div key={item.chave} className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[.78rem] normal-case text-white">{item.label}</span>
                      <ToggleGroup
                        name={`item_${item.chave}`}
                        defaultValue={processo.checklist?.[item.chave] ?? ''}
                        options={[
                          { value: 'sim', label: 'Sim' },
                          { value: 'nao', label: 'Não' },
                          { value: 'nao_aplica', label: 'N/A' },
                        ]}
                      />
                    </div>
                  ))}
                  <button type="submit" className="btn btn-outline btn-sm mt-1 self-start">
                    Salvar checklist
                  </button>
                </form>
              ) : (
                <div className="flex flex-col gap-1">
                  {CHECKLIST_PROVAS.map((item) => (
                    <div key={item.chave} className="flex items-center justify-between gap-2 text-[.78rem] normal-case text-white">
                      <span>{item.label}</span>
                      <span className="text-[var(--text-muted)]">
                        {processo.checklist?.[item.chave] === 'sim'
                          ? 'Sim'
                          : processo.checklist?.[item.chave] === 'nao_aplica'
                          ? 'N/A'
                          : processo.checklist?.[item.chave] === 'nao'
                          ? 'Não'
                          : '—'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="mt-4">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Documentos
            </div>
            <div className="chip-row mt-2">
              {DOCUMENTO_CATEGORIAS.map((c) => (
                <Link
                  key={c.chave}
                  href={`/processos/${processo.id}?aba=${c.chave}`}
                  className={`toggle-btn ${abaAtiva === c.chave ? 'ativo' : ''}`}
                >
                  {c.titulo} ({documentos.filter((d) => d.categoria === c.chave).length})
                </Link>
              ))}
            </div>
            <div className="sec-body sec-pad mt-2 flex flex-col gap-2">
              <p className="text-[.72rem] normal-case text-[var(--text-muted)]">{categoriaAtual.descricao}</p>
              {documentosDaAba.length === 0 ? (
                <p className="text-[.78rem] normal-case text-[var(--text-muted)]">Nenhum documento anexado nessa categoria.</p>
              ) : (
                documentosDaAba.map((doc) => (
                  <div key={doc.id} className="flex items-center justify-between gap-3">
                    <a
                      href={`/processos/${processo.id}/documento/${doc.id}`}
                      className="truncate text-[.8rem] normal-case text-white hover:underline"
                    >
                      {doc.nome_arquivo}
                    </a>
                    <div className="flex items-center gap-3">
                      <span className="text-[.68rem] normal-case text-[var(--text-muted)]">{fmtData(doc.created_at.slice(0, 10))}</span>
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
                  </div>
                ))
              )}

              {podeEditar && (
                <form action={enviarDocumento} className="mt-2 flex items-center gap-2">
                  <input type="hidden" name="processo_id" value={processo.id} />
                  <input type="hidden" name="categoria" value={abaAtiva} />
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
