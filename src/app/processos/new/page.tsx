import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo, isGerenciaCargo } from '@/lib/membros'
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

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Número do processo</label>
              <input name="numero" type="text" required />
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
                <label>Placa do veículo</label>
                <input name="veiculo_placa" type="text" className="uppercase" placeholder="Opcional" />
              </div>
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label>Vendedor</label>
                <input name="vendedor" type="text" placeholder="Opcional" />
              </div>
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Gerente responsável</label>
              <input name="gerente_responsavel" type="text" placeholder="Opcional" />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Autor</label>
              <input name="autor" type="text" required />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Motivo</label>
              <textarea name="motivo" rows={2} />
            </div>

            <div className="form-group" style={{ marginBottom: 0 }}>
              <label>Data da audiência</label>
              <input name="data_audiencia" type="date" />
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
