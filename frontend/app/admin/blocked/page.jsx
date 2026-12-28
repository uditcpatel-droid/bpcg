'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminFetch, adminGet, adminSend } from '@/lib/adminClient'
import { EmptyState, Field, Panel, SaveState } from '@/components/AdminBits'

const EMPTY = { date: '', ground: 'big', session: 'any', startTime: '06:00', endTime: '18:00', reason: 'Rain' }

export default function AdminBlocked() {
  const [rows, setRows] = useState([])
  const [form, setForm] = useState({ ...EMPTY, date: new Date().toISOString().slice(0, 10) })
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    adminGet('/api/admin/blocked')
      .then((data) => setRows(data.blocked))
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  async function add() {
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/blocked', 'POST', form)
      setState('saved')
      load()
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  async function remove(id) {
    await adminFetch(`/api/admin/blocked?id=${id}`, { method: 'DELETE' })
    setRows((prev) => prev.filter((row) => row.id !== id))
  }

  const set = (key) => (event) => setForm({ ...form, [key]: event.target.value })

  return (
    <div className="space-y-4">
      <Panel
        title="Block slots"
        hint="Rain, maintenance, tournament or private booking. Blocked ranges disappear from the customer booking flow."
      >
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Field label="Date">
            <input type="date" value={form.date} onChange={set('date')} />
          </Field>
          <Field label="Ground">
            <select value={form.ground} onChange={set('ground')}>
              <option value="big">Big</option>
              <option value="small">Small</option>
            </select>
          </Field>
          <Field label="Session">
            <select value={form.session} onChange={set('session')}>
              <option value="any">Whole day</option>
              <option value="morning">Morning</option>
              <option value="night">Night</option>
            </select>
          </Field>
          <Field label="From" hint="HH:MM (24h)">
            <input value={form.startTime} onChange={set('startTime')} />
          </Field>
          <Field label="To" hint="24:00 = midnight">
            <input value={form.endTime} onChange={set('endTime')} />
          </Field>
          <Field label="Reason">
            <input value={form.reason} onChange={set('reason')} />
          </Field>
        </div>
        <div className="mt-4 flex items-center gap-2">
          <button type="button" className="btn btn-primary btn-sm" onClick={add}>
            Add block
          </button>
          <SaveState state={state} error={error} />
        </div>
      </Panel>

      <Panel title={`Blocked ranges (${rows.length})`}>
        {rows.length === 0 ? (
          <EmptyState>Nothing blocked — every slot is open.</EmptyState>
        ) : (
          <ul className="divide-y divide-slate-100">
            {rows.map((row) => (
              <li key={row.id} className="flex flex-wrap items-center gap-2 py-2 text-sm">
                <span className="chip bg-rose-100 text-rose-700">{row.date}</span>
                <span className="font-bold text-slate-700">{row.ground === 'big' ? 'Big' : 'Small'}</span>
                <span className="text-slate-600">
                  {row.startTime}–{row.endTime}
                </span>
                <span className="text-slate-500">{row.reason}</span>
                <button type="button" className="compact ml-auto bg-slate-100" onClick={() => remove(row.id)}>
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
      </Panel>
    </div>
  )
}
