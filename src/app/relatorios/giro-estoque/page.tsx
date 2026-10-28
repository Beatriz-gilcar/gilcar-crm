import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo } from '@/lib/membros'

type ProfileSummary = { nome: string; cargo: string; ve_despesas: boolean }
type VeiculoRow = {
  id: string
  marca: string
  modelo: string
  placa: string | null
  status: string
  unidade_id: string
  created_at: string
  unidades: { nome: string } | null
}

type Balde = '0-30' | '31-60' | '61-90' | '90+'

function baldeDe(dias: number): Balde {
  if (dias <= 30) return '0-30'
  if (dias <= 60) return '31-60'
  if (dias <= 90) return '61-90'
  return '90+'
}

const baldeLabel: Record<Balde, string> = {
  '0-30': 'Até 30 dias',
  '31-60': '31 a 60 dias',
  '61-90': '61 a 90 dias',
  '90+': 'Mais de 90 dias',
}

const baldeCor: Record<Balde, string> = {
  '0-30': 'var(--success)',
  '31-60': 'var(--warning, #eab308)',
  '61-90': 'var(--warning, #eab308)',
  '90+': 'var(--danger)',
}

export default async function GiroEstoquePage() {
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

  const { data: veiculosData } = await supabase
    .from('veiculos')
    .select('id, marca, modelo, placa, status, unidade_id, created_at, unidades(nome)')
    .in('status', ['disponivel', 'reservado'])
    .order('created_at', { ascending: true })
    .overrideTypes<VeiculoRow[]>()

  const hoje = new Date().getTime()
  const veiculos = (veiculosData ?? []).map((v) => {
    const dias = Math.floor((hoje - new Date(v.created_at).getTime()) / (1000 * 60 * 60 * 24))
    return { ...v, dias, balde: baldeDe(dias) }
  })
  // Mais parado primeiro — é o que precisa de atenção.
  veiculos.sort((a, b) => b.dias - a.dias)

  const porBalde: Record<Balde, typeof veiculos> = {
    '0-30': [],
    '31-60': [],
    '61-90': [],
    '90+': [],
  }
  for (const v of veiculos) {
    porBalde[v.balde].push(v)
  }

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
          <div className="mt-2 sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            Giro de estoque
          </div>
          <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">
            Dias desde o cadastro do carro no sistema (proxy de &ldquo;data de entrada&rdquo; — não reseta em
            transferência entre unidades). Carros disponíveis ou reservados.
          </p>

          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {(Object.keys(baldeLabel) as Balde[]).map((b) => (
              <div key={b} className="card sec-pad">
                <p className="text-[1.3rem] font-extrabold" style={{ color: baldeCor[b] }}>
                  {porBalde[b].length}
                </p>
                <p className="text-[.72rem] normal-case text-[var(--text-muted)]">{baldeLabel[b]}</p>
              </div>
            ))}
          </div>

          <div className="mt-6">
            <div className="sec-body" style={{ padding: 0 }}>
              {veiculos.length === 0 ? (
                <div className="empty-state">Nenhum carro disponível ou reservado no momento.</div>
              ) : (
                <div className="flex flex-col">
                  {veiculos.map((v) => (
                    <div
                      key={v.id}
                      className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0"
                    >
                      <div className="normal-case">
                        <p className="text-white">
                          {v.marca} {v.modelo} {v.placa ? `· ${v.placa}` : ''}
                        </p>
                        <p className="text-[.72rem] text-[var(--text-muted)]">{v.unidades?.nome ?? '—'}</p>
                      </div>
                      <span className="font-semibold" style={{ color: baldeCor[v.balde] }}>
                        {v.dias} dias
                      </span>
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
