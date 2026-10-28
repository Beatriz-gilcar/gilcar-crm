import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo } from '@/lib/membros'

type ProfileSummary = { nome: string; cargo: string; ve_despesas: boolean }

const relatorios = [
  {
    href: '/relatorios/giro-estoque',
    titulo: 'Giro de estoque',
    descricao: 'Há quantos dias cada carro disponível está parado, por unidade.',
  },
  {
    href: '/relatorios/comissoes',
    titulo: 'Comissões por vendedor',
    descricao: 'Ranking da comissão já lançada (regra fixa da diretoria), por período.',
  },
  {
    href: '/relatorios/piores-negocios',
    titulo: 'Piores negócios',
    descricao: 'Vendas aprovadas com maior desconto concedido, por período.',
  },
]

export default async function RelatoriosPage() {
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

  const verTudo = podeVerTudo(profile.cargo)
  const isAdmin = profile.cargo === 'admin'

  // Admin sempre vê os relatórios, além de quem já tem ve_despesas (pedido
  // explícito da usuária, separado da trava de /despesas).
  if (!isAdmin && !profile.ve_despesas) {
    redirect('/')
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
        <div className="mx-auto w-full max-w-4xl">
          <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
            Relatórios
          </div>

          <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
            {relatorios.map((r) => (
              <Link key={r.href} href={r.href} className="card sec-pad hover:border-[var(--border-strong)]">
                <p className="font-semibold text-white">{r.titulo}</p>
                <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">{r.descricao}</p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}
