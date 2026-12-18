import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
import { processoTipoLabel, PRIORIDADES } from '@/lib/processos'
import { criarProcesso } from '../actions'

type ProfileSummary = { nome: string; cargo: string; unidade_id: string | null }
type Unidade = { id: string; nome: string }

export default async function NewProcessoPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>
}) {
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

  if (!isGerenciaCargo(profile?.cargo)) {
    redirect('/processos')
  }

  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'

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
        <form action={criarProcesso} className="w-full max-w-lg">
          <div className="sec-header">
            <div className="sec-title">Novo processo</div>
          </div>
          <div className="sec-body sec-pad flex flex-col gap-3">
            {error && (
              <p className="rounded-md bg-[#1a0808] px-3 py-2 text-[.78rem] normal-case text-[var(--red)]">
                {error}
              </p>
            )}

            <div className="grid2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Número do processo</label>
                <input name="numero" type="text" required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Prioridade</label>
                <select name="prioridade" defaultValue="P3">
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
                <select name="unidade_id" required defaultValue="">
                  <option value="" disabled>
                    Selecione...
                  </option>
                  {unidades.map((unidade) => (
                    <option key={unidade.id} value={unidade.id}>
                      {unidade.nome}
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <input type="hidden" name="unidade_id" value={profile?.unidade_id ?? ''} />
            )}

            <div className="grid2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Nome do autor (cliente)</label>
                <input name="autor" type="text" required />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Contato do cliente</label>
                <input name="contato" type="text" placeholder="Telefone ou e-mail" />
              </div>
            </div>

            <div className="grid2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Vendedor</label>
                <input name="vendedor" type="text" placeholder="Opcional" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Gerente responsável</label>
                <input name="gerente_responsavel" type="text" placeholder="Opcional" />
              </div>
            </div>

            <div className="grid2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Placa do veículo</label>
                <input name="veiculo_placa" type="text" className="uppercase" placeholder="Opcional" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Data da venda</label>
                <input name="data_venda" type="date" />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Tipo</label>
              <select name="tipo" defaultValue="">
                <option value="">Não informado</option>
                {Object.entries(processoTipoLabel).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>O que o cliente pede</label>
              <textarea name="pedido_cliente" rows={2} placeholder="Danos morais, danos materiais, reembolso..." />
            </div>

            <div className="sec-title mt-2" style={{ borderBottom: 'none', paddingBottom: 0, fontSize: '.78rem' }}>
              Pedido do advogado
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>O que o advogado pediu</label>
              <textarea name="advogado_pedido" rows={2} />
            </div>

            <div className="grid2">
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Quando pediu</label>
                <input name="advogado_pedido_em" type="date" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Prazo pra responder</label>
                <input name="prazo_resposta" type="date" />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Responsável por juntar as provas</label>
              <input name="responsavel_provas" type="text" placeholder="Opcional" />
            </div>

            <button type="submit" className="btn btn-red mt-1 self-start">
              Salvar
            </button>
          </div>
        </form>
      </div>
    </>
  )
}
