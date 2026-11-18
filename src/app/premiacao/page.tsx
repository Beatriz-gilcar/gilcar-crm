import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { Topbar } from '@/components/Topbar'
import { formatBRL } from '@/lib/ordens'
import { mesAtualISO, mesRange, mesLabel } from '@/lib/metas'
import { podeVerTudo } from '@/lib/membros'
import {
  tiersMotos,
  tiersCarros,
  tiersHibrido,
  qualificaHibrido,
  melhorPremio,
  BONUS_COMPRA_CARRO,
  type PremioTier,
} from '@/lib/premiacao'

type ProfileSummary = { nome: string; cargo: string }
type Profile = { id: string; nome: string }
type VendaMin = { consultor_id: string; tipo: string }
type ProtecaoMin = { consultor_id: string }
type CompraMin = { consultor_id: string }

function mesesRecentes(): string[] {
  const out: string[] = []
  const d = new Date()
  for (let i = 0; i < 6; i++) {
    out.push(new Date(d.getFullYear(), d.getMonth() - i, 1).toISOString().slice(0, 7))
  }
  return out
}

function LinhaPremio({ premio, sub }: { premio: PremioTier | null; sub: string }) {
  if (!premio) {
    return <span className="text-[var(--text-muted)]">{sub}: — (sem prêmio)</span>
  }
  return (
    <span className="text-white">
      {sub}: <span className="font-bold text-[var(--success)]">{formatBRL(premio.dinheiro)}</span>
      {premio.trafego > 0 && <> + {formatBRL(premio.trafego)} tráfego</>}
      <span className="text-[var(--text-muted)]"> · {premio.label}</span>
    </span>
  )
}

export default async function PremiacaoPage({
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

  // Service role: precisa dos números de todos os vendedores (o RLS esconde as
  // vendas/proteções alheias). Só devolvemos contagens/prêmios.
  const admin = createAdminClient()
  const [vendedoresRes, vendasRes, protecoesRes, comprasRes] = await Promise.all([
    admin.from('profiles').select('id, nome').eq('ativo', true).neq('cargo', 'visualizador').order('nome'),
    admin.from('vendas').select('consultor_id, tipo').eq('status', 'ativa').gte('data', inicio).lt('data', fim),
    admin
      .from('vendas_protecao')
      .select('consultor_id')
      .eq('status', 'ativa')
      .gte('data', inicio)
      .lt('data', fim),
    // Bônus de aquisição (ver lib/premiacao: BONUS_COMPRA_CARRO) — mesma
    // ordem que já gera a comissão de compra automática, só que contado
    // aqui de novo pro bônus adicional da Premiação.
    admin
      .from('ordens_servico')
      .select('consultor_id')
      .eq('tipo', 'compra')
      .eq('status', 'aprovada')
      .gte('data_venda', inicio)
      .lt('data_venda', fim),
  ])

  const vendedores = (vendedoresRes.data ?? []) as Profile[]
  const vendas = (vendasRes.data ?? []) as VendaMin[]
  const protecoes = (protecoesRes.data ?? []) as ProtecaoMin[]
  const compras = (comprasRes.data ?? []) as CompraMin[]

  const motosPor = new Map<string, number>()
  const carrosPor = new Map<string, number>()
  const protPor = new Map<string, number>()
  const comprasPor = new Map<string, number>()
  for (const v of vendas) {
    const m = v.tipo === 'moto' ? motosPor : carrosPor
    m.set(v.consultor_id, (m.get(v.consultor_id) ?? 0) + 1)
  }
  for (const p of protecoes) {
    protPor.set(p.consultor_id, (protPor.get(p.consultor_id) ?? 0) + 1)
  }
  for (const c of compras) {
    comprasPor.set(c.consultor_id, (comprasPor.get(c.consultor_id) ?? 0) + 1)
  }

  const linhas = vendedores
    .map((vend) => {
      const motos = motosPor.get(vend.id) ?? 0
      const carros = carrosPor.get(vend.id) ?? 0
      const prot = protPor.get(vend.id) ?? 0
      const comprasQtd = comprasPor.get(vend.id) ?? 0
      const hibrido = qualificaHibrido(carros, motos)
      // Híbrido substitui a avaliação separada (não soma) — regra 4: com
      // menos de 3 carros misturado com moto, cai na tabela de Motos normal.
      const premioHibrido = hibrido ? melhorPremio(tiersHibrido, carros + motos, 0) : null
      const premioMotos = hibrido ? null : melhorPremio(tiersMotos, motos, prot)
      const premioCarros = hibrido ? null : melhorPremio(tiersCarros, carros, prot)
      const premioCompra = comprasQtd * BONUS_COMPRA_CARRO
      const total =
        (premioHibrido ? premioHibrido.dinheiro + premioHibrido.trafego : 0) +
        (premioMotos ? premioMotos.dinheiro + premioMotos.trafego : 0) +
        (premioCarros ? premioCarros.dinheiro + premioCarros.trafego : 0) +
        premioCompra
      return {
        nome: vend.nome,
        motos,
        carros,
        prot,
        comprasQtd,
        hibrido,
        premioHibrido,
        premioMotos,
        premioCarros,
        premioCompra,
        total,
      }
    })
    .filter((l) => l.motos > 0 || l.carros > 0 || l.prot > 0 || l.comprasQtd > 0)
    .sort((a, b) => b.total - a.total)

  return (
    <>
      <Topbar
        nome={profile?.nome ?? user.email ?? ''}
        cargo={profile?.cargo ?? ''}
        verTudo={verTudo}
        isAdmin={isAdmin}
        active="premiacao"
      />
      <div className="flex flex-1 flex-col gap-6 px-4 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-3xl">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="sec-title" style={{ borderBottom: 'none', paddingBottom: 0 }}>
              🏆 Prêmios para vendedores — {mesLabel(mes)}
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

          <div className="sec-body mt-4" style={{ padding: 0 }}>
            {linhas.length === 0 ? (
              <div className="empty-state">Nenhuma venda/proteção lançada em {mesLabel(mes)}.</div>
            ) : (
              <div className="flex flex-col">
                {linhas.map((l) => (
                  <div key={l.nome} className="border-t border-[var(--border)] px-4 py-3 first:border-t-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="font-semibold text-white">{l.nome}</p>
                      <span className="text-[.8rem]">
                        Prêmio do mês:{' '}
                        <span className="text-[1.05rem] font-extrabold text-[var(--success)]">
                          {l.total > 0 ? formatBRL(l.total) : '—'}
                        </span>
                      </span>
                    </div>
                    <p className="mt-1 text-[.72rem] text-[var(--text-muted)]">
                      🏍️ {l.motos} motos · 🚗 {l.carros} carros · 🛡️ {l.prot} proteções
                      {l.comprasQtd > 0 && ` · 🔧 ${l.comprasQtd} compras`}
                    </p>
                    <div className="mt-1 flex flex-col gap-0.5 text-[.74rem] normal-case">
                      {l.hibrido ? (
                        <LinhaPremio premio={l.premioHibrido} sub="🏆 Híbrido (carro+moto)" />
                      ) : (
                        <>
                          <LinhaPremio premio={l.premioMotos} sub="🏍️ Motos" />
                          <LinhaPremio premio={l.premioCarros} sub="🚗 Carros" />
                        </>
                      )}
                      {l.premioCompra > 0 && (
                        <span className="text-white">
                          🔧 Bônus de compra:{' '}
                          <span className="font-bold text-[var(--success)]">{formatBRL(l.premioCompra)}</span>
                          <span className="text-[var(--text-muted)]"> · {l.comprasQtd} compra(s)</span>
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Tabela da regra, pra todo mundo saber o que está perseguindo. */}
          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <div className="sec-header">
                <div className="sec-title">🏍️ Motos</div>
              </div>
              <div className="sec-body sec-pad flex flex-col gap-1 text-[.76rem] normal-case text-[var(--text-muted)]">
                {tiersMotos.map((t) => (
                  <p key={t.label}>
                    {t.label} → <span className="text-white">{formatBRL(t.dinheiro)}</span>
                    {t.trafego > 0 && ` + ${formatBRL(t.trafego)} tráfego`}
                  </p>
                ))}
                <p className="mt-1 text-[var(--danger)]">🔴 Vendedor focado em over não bate meta</p>
              </div>
            </div>
            <div>
              <div className="sec-header">
                <div className="sec-title">🚗 Carros</div>
              </div>
              <div className="sec-body sec-pad flex flex-col gap-1 text-[.76rem] normal-case text-[var(--text-muted)]">
                {tiersCarros.map((t) => (
                  <p key={t.label}>
                    {t.label} → <span className="text-white">{formatBRL(t.dinheiro)}</span>
                    {t.trafego > 0 && ` + ${formatBRL(t.trafego)} tráfego`}
                  </p>
                ))}
                <p className="mt-1 text-[var(--danger)]">
                  🔴 Carro acima de 100 mil → 1% de comissão (já ativo na comissão automática por venda)
                </p>
              </div>
            </div>
            <div>
              <div className="sec-header">
                <div className="sec-title">🏆 Híbrido (carro + moto)</div>
              </div>
              <div className="sec-body sec-pad flex flex-col gap-1 text-[.76rem] normal-case text-[var(--text-muted)]">
                {tiersHibrido.map((t) => (
                  <p key={t.label}>
                    {t.label} → <span className="text-white">{formatBRL(t.dinheiro)}</span>
                    {t.trafego > 0 && ` + ${formatBRL(t.trafego)} tráfego`}
                  </p>
                ))}
                <p className="mt-1 text-[var(--text-muted)]">
                  Só entra aqui quem vende carro e moto no mesmo mês com pelo menos 3 carros — substitui a avaliação
                  separada, não soma com ela.
                </p>
                <p className="mt-1 text-[var(--danger)]">
                  🔴 Compra de carro: {formatBRL(500)} (consignado: {formatBRL(250)} pra cada — ajuste manual, o
                  sistema ainda não distingue consignado sozinho)
                </p>
              </div>
            </div>
          </div>

          <div className="mt-6">
            <div className="sec-header">
              <div className="sec-title">🚨 Regras para premiação</div>
            </div>
            <div className="sec-body sec-pad flex flex-col gap-1.5 text-[.76rem] normal-case text-[var(--text-muted)]">
              <p>1. Conta venda pra cliente final. Revenda, repasse ou refin só conta quando bater a margem mínima.</p>
              <p>2. A premiação só é paga depois de todos os contratos pagos e veículos entregues — prazo limite dia 14 do mês seguinte.</p>
              <p>3. A premiação e o cumprimento das regras são individuais; em caso de quebra de regra, os dois vendedores envolvidos perdem o prêmio.</p>
              <p>4. No híbrido, precisa de no mínimo 3 carros vendidos — com menos, cai na premiação de Motos.</p>
              <p>5. A verba de tráfego deve ser investida em conteúdo aprovado pelo marketing, na rede própria do vendedor.</p>
              <p>6. Revenda com lucro mínimo de R$ 1.000 conta pra meta da unidade de origem do veículo.</p>
              <p>7. Data de corte: dia 15. Venda não finalizada 100% até lá conta pro mês em que for finalizada no sistema.</p>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}
