'use client'

import { useState } from 'react'

// Modelos prontos pra não precisar digitar dias_trabalho/dias_folga toda
// vez — "42h semanais" é o modelo novo (5x2, turnos de 8h24) que substituiu
// o 6x1 clássico (44h) em parte da equipe.
const MODELOS: { label: string; diasTrabalho: number; diasFolga: number }[] = [
  { label: '42h semanais (5x2)', diasTrabalho: 5, diasFolga: 2 },
  { label: '44h clássico (6x1)', diasTrabalho: 6, diasFolga: 1 },
  { label: '6x2', diasTrabalho: 6, diasFolga: 2 },
]

export function EscalaForm({
  consultorId,
  mes,
  diasTrabalho,
  diasFolga,
  ancoraFolga,
  temEscala,
  action,
}: {
  consultorId: string
  mes: string
  diasTrabalho: number
  diasFolga: number
  ancoraFolga: string
  temEscala: boolean
  action: (formData: FormData) => void
}) {
  const [trabalho, setTrabalho] = useState(diasTrabalho)
  const [folga, setFolga] = useState(diasFolga)

  return (
    <form action={action} className="flex flex-wrap items-end gap-2">
      <input type="hidden" name="consultor_id" value={consultorId} />
      <input type="hidden" name="mes" value={mes} />

      <div className="form-group" style={{ marginBottom: 0, minWidth: 170 }}>
        <label>Modelo</label>
        <select
          defaultValue=""
          onChange={(e) => {
            const modelo = MODELOS[Number(e.target.value)]
            if (modelo) {
              setTrabalho(modelo.diasTrabalho)
              setFolga(modelo.diasFolga)
            }
          }}
        >
          <option value="">Personalizado</option>
          {MODELOS.map((m, i) => (
            <option key={m.label} value={i}>
              {m.label}
            </option>
          ))}
        </select>
      </div>

      <div className="form-group" style={{ marginBottom: 0, maxWidth: 110 }}>
        <label>Dias trabalho</label>
        <input
          name="dias_trabalho"
          type="number"
          min={1}
          value={trabalho}
          onChange={(e) => setTrabalho(Number(e.target.value))}
          required
        />
      </div>
      <div className="form-group" style={{ marginBottom: 0, maxWidth: 110 }}>
        <label>Dias folga</label>
        <input
          name="dias_folga"
          type="number"
          min={1}
          value={folga}
          onChange={(e) => setFolga(Number(e.target.value))}
          required
        />
      </div>
      <div className="form-group" style={{ marginBottom: 0, maxWidth: 170 }}>
        <label>Primeiro dia de folga</label>
        <input name="ancora_folga" type="date" defaultValue={ancoraFolga} required />
      </div>
      <button type="submit" className="btn btn-outline btn-sm">
        {temEscala ? 'Atualizar escala' : 'Criar escala'}
      </button>
    </form>
  )
}
