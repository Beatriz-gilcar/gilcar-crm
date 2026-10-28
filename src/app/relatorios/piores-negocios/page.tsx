import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo } from '@/lib/membros'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { formatBRL } from '@/lib/ordens'

type ProfileSummary = { nome: string; cargo: string; ve_despesas: boolean }
type PiorNegocioRow = {
  ordem_id: string
  cliente_nome: string
  veiculo_marca: string
  veiculo_modelo: string
  veiculo_placa: string | null
  unidade_nome: string
  consultor_nome: string
  valor_total: number
  desconto: number
  percentual_desconto: number
  data_venda: string
}

export default async function PioresNegociosPage({
  searchParams,
}: {
  searchParams: Promise<{ mes?: string }>
}) {
  const { mes: mesParam } = await searchParams
  const mes = mesParam || mesAtualISO()
  const supabase = await createClient()

  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) return null

  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, cargo, ve_despesas')
    .eq('id', user.id)
    .single<ProfileSummary>()

  if (!profile) return null

  // Admin sempre vê os relatórios, além de quem já tem ve_despesas (pedido
  // explícito da usuária, separado da trava de /despesas).
  if (profile.cargo !== 'admin' && !profile.ve_despesas) {
    redirect('/')
  }

  const verTudo = podeVerTudo(profile.cargo)
  const isAdmin = profile.cargo === 'admin'
  const { inicio, fim } = mesRange(mes)

  const { data: negociosData } = await supabase.rpc('relatorios_piores_negocios', {
    p_inicio: inicio,
    p_fim: fim,
    p_limite: 20,
  })
  const negocios = (negociosData ?? []) as PiorNegocioRow[]

  return (
    <>
      <Topbar
        nome={profile.nome ?? user.email ?? ''}
        cargo={profile.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        veDespesas={profile.ve_despesas}
        active="relatorios"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <Link href="/relatorios" className="text-[.72rem] text-[var(--text-muted)] hover:text-white">
            ← Relatórios
          </Link>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              Piores negócios
            </div>
            <form method="get" className="flex items-center gap-2">
              <input name="mes" type="month" defaultValue={mes} />
              <button type="submit" className="btn btn-outline btn-sm">
                Ver
              </button>
            </form>
          </div>
          <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">
            {mesLabel(mes)} · ranking por maior desconto concedido sobre o valor da ordem (não é margem real — ainda
            não há custo de aquisição do veículo no sistema).
          </p>

          <div className="mt-4">
            <div className="sec-body" style={{ padding: 0 }}>
              {!negocios || negocios.length === 0 ? (
                <div className="empty-state">Nenhuma venda com desconto em {mesLabel(mes)}.</div>
              ) : (
                <div className="flex flex-col">
                  {negocios.map((n) => (
                    <div
                      key={n.ordem_id}
                      className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0"
                    >
                      <div className="normal-case">
                        <p className="text-white">
                          {n.veiculo_marca} {n.veiculo_modelo} {n.veiculo_placa ? `· ${n.veiculo_placa}` : ''}
                        </p>
                        <p className="text-[.72rem] text-[var(--text-muted)]">
                          {n.cliente_nome} · {n.consultor_nome} · {n.unidade_nome}
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="font-semibold text-[var(--danger)]">{n.percentual_desconto}%</span>
                        <p className="text-[.72rem] text-[var(--text-muted)]">-{formatBRL(Number(n.desconto))}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
