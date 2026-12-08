'use client'

const DIAS_SEMANA_CHEIA = [
  { valor: 1, label: 'Segunda' },
  { valor: 2, label: 'Terça' },
  { valor: 3, label: 'Quarta' },
  { valor: 4, label: 'Quinta' },
  { valor: 5, label: 'Sexta' },
]

export function EscalaForm({
  consultorId,
  mes,
  equipe,
  diaFolgaSemanaCheia,
  funcao,
  temEscala,
  action,
}: {
  consultorId: string
  mes: string
  equipe: 'A' | 'B'
  diaFolgaSemanaCheia: number
  funcao: string
  temEscala: boolean
  action: (formData: FormData) => void
}) {
  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="consultor_id" value={consultorId} />
      <input type="hidden" name="mes" value={mes} />

      <div className="form-group" style={{ marginBottom: 0, minWidth: 110 }}>
        <label>Equipe</label>
        <select name="equipe" defaultValue={equipe}>
          <option value="A">A</option>
          <option value="B">B</option>
        </select>
      </div>

      <div className="form-group" style={{ marginBottom: 0, minWidth: 170 }}>
        <label>Folga no meio da semana</label>
        <select name="dia_folga_semana_cheia" defaultValue={diaFolgaSemanaCheia}>
          {DIAS_SEMANA_CHEIA.map((d) => (
            <option key={d.valor} value={d.valor}>
              {d.label}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group" style={{ marginBottom: 0, minWidth: 150 }}>
        <label>Função (opcional)</label>
        <input name="funcao" type="text" defaultValue={funcao} placeholder="ex: Guariba" />
      </div>

      <button type="submit" className="btn btn-outline btn-sm">
        {temEscala ? 'Atualizar escala' : 'Criar escala'}
      </button>
    </form>
  )
}
