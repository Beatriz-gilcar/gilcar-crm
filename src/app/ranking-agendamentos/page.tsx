import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Topbar } from '@/components/Topbar'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { podeVerTudo } from '@/lib/membros'

type ProfileSummary = { nome: string; cargo: string }
type Profile = { id: string; nome: string }
type AgendamentoMin = { consultor_id: string; compareceu: boolean | null }

function mesesRecentes(): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = 0; i < 6; i++) {
    out.push(new Date(d.getFullYear(), d.getMonth() - i, 1).toISOString().slice(0, 7))
  }
  return out
}

export default async function RankingAgendamentosPage({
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

  if (!user) {
    return null
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('nome, cargo')
    .eq('id', user.id)
    .single<ProfileSummary>()
  const verTudo = podeVerTudo(profile?.cargo)
  const isAdmin = profile?.cargo === 'admin'

  const { inicio, fim } = mesRange(mes)
  const inicioISO = `${inicio}T00:00:00Z`
  const fimISO = `${fim}T00:00:00Z`

  // Service role: precisa dos agendamentos de todo mundo (o RLS esconde os
  // atendimentos alheios). Só devolvemos contagens, igual à Premiação.
  const admin = createAdminClient()
  const [vendedoresRes, agendamentosRes] = await Promise.all([
    admin.from('profiles').select('id, nome').eq('ativo', true).neq('cargo', 'visualizador').order('nome'),
    admin
      .from('atendimentos')
      .select('consultor_id, compareceu')
      .eq('tipo', 'digital')
      .eq('agendou_visita', true)
      .gte('data_atendimento', inicioISO)
      .lt('data_atendimento', fimISO)
      .overrideTypes<AgendamentoMin[]>(),
  ])

  const vendedores = (vendedoresRes.data ?? []) as Profile[]
  const agendamentos = agendamentosRes.data ?? []

  const agendadosPor = new Map<string, number>()
  const compareceramPor = new Map<string, number>()
  const naoCompareceramPor = new Map<string, number>()
  for (const a of agendamentos) {
    agendadosPor.set(a.consultor_id, (agendadosPor.get(a.consultor_id) ?? 0) + 1)
    if (a.compareceu === true) {
      compareceramPor.set(a.consultor_id, (compareceramPor.get(a.consultor_id) ?? 0) + 1)
    } else if (a.compareceu === false) {
      naoCompareceramPor.set(a.consultor_id, (naoCompareceramPor.get(a.consultor_id) ?? 0) + 1)
    }
  }

  const linhas = vendedores
    .map((vend) => {
      const agendados = agendadosPor.get(vend.id) ?? 0
      const compareceram = compareceramPor.get(vend.id) ?? 0
      const naoCompareceram = naoCompareceramPor.get(vend.id) ?? 0
      const pendentes = agendados - compareceram - naoCompareceram
      const resolvidos = compareceram + naoCompareceram
      const taxa = resolvidos > 0 ? Math.round((compareceram / resolvidos) * 100) : null
      return { nome: vend.nome, agendados, compareceram, naoCompareceram, pendentes, taxa }
    })
    .filter((l) => l.agendados > 0)
    .sort((a, b) => b.compareceram - a.compareceram || b.agendados - a.agendados)

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="ranking-agendamentos"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              📅 Ranking de Agendamentos — {mesLabel(mes)}
            </div>
            <form method="get" className="flex items-center gap-2">
              <select name="mes" defaultValue={mes}>
                {mesesRecentes().map((m) => (
                  <option key={m} value={m}>
                    {mesLabel(m)}
                  </option>
                ))}
              </select>
              <button type="submit" className="btn btn-outline btn-sm">
                Ver
              </button>
            </form>
          </div>

          <p className="mt-1 text-[.72rem] normal-case text-[var(--text-muted)]">
            Agendamento = atendimento digital com &quot;Agendou visita?&quot; marcado. Comparecimento é confirmado
            manualmente na Ficha, alguns dias depois — enquanto ninguém confirma, o agendamento conta como
            pendente (não entra na taxa).
          </p>

          <div className="sec-body mt-4" style={{ padding: 0 }}>
            {linhas.length === 0 ? (
              <div className="empty-state">Nenhum agendamento em {mesLabel(mes)}.</div>
            ) : (
              <div className="flex flex-col">
                {linhas.map((l) => (
                  <div key={l.nome} className="border-t border-[var(--border)] px-4 py-3 first:border-t-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">{l.nome}</p>
                      <span className="text-[.8rem]">
                        {l.taxa != null ? (
                          <span className="text-[1.05rem] font-extrabold text-[var(--success)]">{l.taxa}%</span>
                        ) : (
                          <span className="text-[var(--text-muted)]">sem confirmação ainda</span>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 text-[.72rem] text-[var(--text-muted)]">
                      📅 {l.agendados} agendados · ✅ {l.compareceram} compareceram · ❌ {l.naoCompareceram} não
                      compareceram
                      {l.pendentes > 0 && ` · ⏳ ${l.pendentes} pendentes`}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </>
  )
}
