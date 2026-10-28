import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Topbar } from '@/components/Topbar'
import { podeVerTudo } from '@/lib/membros'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { formatBRL } from '@/lib/ordens'

type ProfileSummary = { nome: string; cargo: string; ve_despesas: boolean }

// comissoes é do banco compartilhado com o Gestão Gilcar (sem migration
// aqui — ver comentário em src/app/ordens/actions.ts). RLS dela é
// desconhecida daqui, por isso lê com o client admin (service role); o
// ve_despesas acima É o limite de segurança desta página.
type ComissaoRow = {
  vendedor_nome: string
  consultor_id: string
  valor: number
}

export default async function ComissoesPage({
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

  const admin = createAdminClient()
  const { data: comissoesData, error } = await admin
    .from('comissoes')
    .select('vendedor_nome, consultor_id, valor')
    .gte('data', inicio)
    .lt('data', fim)
    .overrideTypes<ComissaoRow[]>()

  const porVendedor = new Map<string, { nome: string; total: number }>()
  for (const c of comissoesData ?? []) {
    const atual = porVendedor.get(c.consultor_id) ?? { nome: c.vendedor_nome, total: 0 }
    atual.total += Number(c.valor)
    porVendedor.set(c.consultor_id, atual)
  }
  const ranking = [...porVendedor.values()].sort((a, b) => b.total - a.total)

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
              Comissões por vendedor
            </div>
            <form method="get" className="flex items-center gap-2">
              <input name="mes" type="month" defaultValue={mes} />
              <button type="submit" className="btn btn-outline btn-sm">
                Ver
              </button>
            </form>
          </div>
          <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">
            {mesLabel(mes)} · comissão já lançada pela regra fixa (src/lib/comissao.ts, definida pela diretoria) —
            relatório informativo, não é lucro bruto (ainda não há custo de aquisição no sistema).
          </p>

          {error && (
            <p className="mt-3 rounded-2xl bg-[var(--danger-soft)] px-3 py-2 text-[.78rem] normal-case text-[var(--danger)]">
              Não foi possível ler a tabela de comissões.
            </p>
          )}

          <div className="mt-4">
            <div className="sec-body" style={{ padding: 0 }}>
              {ranking.length === 0 ? (
                <div className="empty-state">Nenhuma comissão lançada em {mesLabel(mes)}.</div>
              ) : (
                <div className="flex flex-col">
                  {ranking.map((r) => (
                    <div
                      key={r.nome}
                      className="flex items-center justify-between gap-3 border-t border-[var(--border)] px-4 py-2.5 first:border-t-0"
                    >
                      <p className="text-white">{r.nome}</p>
                      <span className="font-semibold text-white">{formatBRL(r.total)}</span>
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
