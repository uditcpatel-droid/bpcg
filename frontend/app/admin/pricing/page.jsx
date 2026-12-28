'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminGet, adminSend } from '@/lib/adminClient'
import { isFull24Hours, windowCoverageHours } from '@/lib/time'
import { Field, Panel, SaveState } from '@/components/AdminBits'

const GROUND_LABEL = { big: 'Big Ground (65m)', small: 'Small Ground (52m)' }
const EMPTY_SPECIAL = { date: '', ground: 'both', label: '', morning: '', nightPerHour: '' }

export default function AdminPricing() {
  const [pricing, setPricing] = useState(null)
  const [specials, setSpecials] = useState([])
  const [windows, setWindows] = useState(null)
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')
  const [special, setSpecial] = useState(EMPTY_SPECIAL)

  const load = useCallback(() => {
    Promise.all([adminGet('/api/admin/pricing'), adminGet('/api/admin/settings')])
      .then(([prices, settings]) => {
        setPricing(prices.pricing)
        setSpecials(prices.specials)
        setWindows({
          morningWindow: settings.settings.morningWindow,
          nightWindow: settings.settings.nightWindow,
          morningBlockHours: settings.settings.morningBlockHours,
          maxAdvanceDays: settings.settings.maxAdvanceDays,
          slotLockMinutes: settings.settings.slotLockMinutes,
        })
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  async function saveRates() {
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/pricing', 'POST', { pricing })
      if (windows) await adminSend('/api/admin/settings', 'PATCH', { windows })
      setState('saved')
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  async function addSpecial() {
    if (!special.date) return
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/pricing', 'POST', {
        specials: [
          {
            date: special.date,
            ground: special.ground,
            label: special.label || 'Special date',
            morning: special.morning === '' ? undefined : Number(special.morning),
            nightPerHour: special.nightPerHour === '' ? undefined : Number(special.nightPerHour),
          },
        ],
      })
      setSpecial(EMPTY_SPECIAL)
      const data = await adminGet('/api/admin/pricing')
      setSpecials(data.specials)
      setState('saved')
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  async function removeSpecial(id) {
    await adminSend('/api/admin/pricing', 'POST', { removeSpecial: [id] })
    setSpecials((prev) => prev.filter((s) => s.id !== id))
  }

  if (!pricing || !windows) return <p className="text-[14px] font-medium text-slate-500">{error || 'Loading pricing…'}</p>

  const setRate = (ground, key) => (event) => {
    const raw = Number(event.target.value)
    setPricing({ ...pricing, [ground]: { ...pricing[ground], [key]: Number.isFinite(raw) ? raw : 0 } })
  }

  const setNightThreeHour = (ground) => (event) => {
    const total = Number(event.target.value)
    const perHour = Number.isFinite(total) ? Number((total / 3).toFixed(4)) : 0
    setPricing({ ...pricing, [ground]: { ...pricing[ground], nightPerHour: perHour } })
  }

  return (
    <div className="space-y-5">
      <Panel
        title="Rates"
        hint="Saved instantly and used for every public pricing table, quote, booking and payment."
        actions={
          <>
            <button type="button" className="compact bg-brand-800 text-white hover:bg-brand-900" onClick={saveRates}>
              Save rates
            </button>
            <SaveState state={state} error={error} />
          </>
        }
      >
        <div className="grid gap-4 md:grid-cols-2">
          {['big', 'small'].map((ground) => {
            const g = pricing[ground] ?? {}
            const perHourRounded = Math.round(Number(g.nightPerHour) || 0)
            const threeHrTotal = Math.round((Number(g.nightPerHour) || 0) * 3)
            return (
              <div key={ground} className="rounded-2xl border border-line bg-paper/50 p-4">
                <h3 className="text-[14.5px] font-bold text-brand-900">{GROUND_LABEL[ground]}</h3>
                <div className="mt-3 grid gap-3 sm:grid-cols-2">
                  <Field label="Morning · weekday (per block)">
                    <input
                      type="number"
                      min="0"
                      value={g.weekdayMorning ?? ''}
                      onChange={setRate(ground, 'weekdayMorning')}
                    />
                  </Field>
                  <Field label="Morning · Sat & Sun (per block)">
                    <input
                      type="number"
                      min="0"
                      value={g.weekendMorning ?? ''}
                      onChange={setRate(ground, 'weekendMorning')}
                    />
                  </Field>
                  <Field
                    label="Night · per hour (all days)"
                    hint={`Displays ₹${perHourRounded.toLocaleString('en-IN')}/hr`}
                  >
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={perHourRounded}
                      onChange={setRate(ground, 'nightPerHour')}
                    />
                  </Field>
                  <Field
                    label="Night · 3 hours total (synced)"
                    hint="Set e.g. 9000 or 7000 to auto-calc hourly rate"
                  >
                    <input
                      type="number"
                      min="0"
                      value={threeHrTotal}
                      onChange={setNightThreeHour(ground)}
                    />
                  </Field>
                  <Field label="Morning block hours" className="sm:col-span-2">
                    <input
                      type="number"
                      min="1"
                      max="8"
                      value={g.blockHours ?? 3}
                      onChange={setRate(ground, 'blockHours')}
                    />
                  </Field>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-5 border-t border-line pt-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h3 className="text-[14px] font-bold text-slate-900">Open hours &amp; session windows</h3>
            <span
              className={`chip ${
                isFull24Hours(windows.morningWindow, windows.nightWindow)
                  ? 'bg-brand-100 text-brand-900'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              {isFull24Hours(windows.morningWindow, windows.nightWindow)
                ? 'Open 24 hrs / day'
                : `${windowCoverageHours(windows.morningWindow, windows.nightWindow)} hrs / day`}
            </span>
            <div className="flex flex-wrap gap-1.5 sm:ml-auto">
              <button
                type="button"
                className="compact border border-brand-200 bg-brand-50 text-brand-800 hover:bg-brand-100"
                onClick={() =>
                  setWindows({
                    ...windows,
                    morningWindow: { start: '06:00', end: '18:00' },
                    nightWindow: { start: '18:00', end: '06:00' },
                  })
                }
              >
                Set 24 hours open
              </button>
              <button
                type="button"
                className="compact border border-line bg-white text-slate-700 hover:bg-slate-50"
                onClick={() =>
                  setWindows({
                    ...windows,
                    morningWindow: { start: '06:00', end: '18:00' },
                    nightWindow: { start: '18:00', end: '24:00' },
                  })
                }
              >
                6 AM – 12 AM
              </button>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
            <Field label="Morning start" hint="e.g. 06:00">
              <input
                value={windows.morningWindow.start}
                placeholder="06:00"
                onChange={(e) => setWindows({ ...windows, morningWindow: { ...windows.morningWindow, start: e.target.value } })}
              />
            </Field>
            <Field label="Morning end" hint="e.g. 18:00">
              <input
                value={windows.morningWindow.end}
                placeholder="18:00"
                onChange={(e) => setWindows({ ...windows, morningWindow: { ...windows.morningWindow, end: e.target.value } })}
              />
            </Field>
            <Field label="Night start" hint="e.g. 18:00">
              <input
                value={windows.nightWindow.start}
                placeholder="18:00"
                onChange={(e) => setWindows({ ...windows, nightWindow: { ...windows.nightWindow, start: e.target.value } })}
              />
            </Field>
            <Field label="Night end" hint="06:00 = 24h overnight, 24:00 = midnight">
              <input
                value={windows.nightWindow.end}
                placeholder="06:00"
                onChange={(e) => setWindows({ ...windows, nightWindow: { ...windows.nightWindow, end: e.target.value } })}
              />
            </Field>
            <Field label="Slot hold (mins)" hint="lock during payment">
              <input
                type="number"
                min="2"
                max="60"
                value={windows.slotLockMinutes}
                onChange={(e) => setWindows({ ...windows, slotLockMinutes: Number(e.target.value) })}
              />
            </Field>
            <Field label="Max advance days">
              <input
                type="number"
                min="1"
                max="365"
                value={windows.maxAdvanceDays}
                onChange={(e) => setWindows({ ...windows, maxAdvanceDays: Number(e.target.value) })}
              />
            </Field>
          </div>
          <p className="mt-2 text-[11.5px] text-slate-500">
            Supports overnight hours (for example Night <code>18:00</code> to <code>06:00</code> covers 12 AM–6 AM and 6 PM–12 AM for full 24-hour booking). Click <strong>Save rates</strong> above to apply.
          </p>
        </div>
      </Panel>

      <Panel title="Special date pricing" hint="Festivals, tournaments or holidays override the normal rate for one date.">
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-6">
          <Field label="Date">
            <input type="date" value={special.date} onChange={(e) => setSpecial({ ...special, date: e.target.value })} />
          </Field>
          <Field label="Ground">
            <select value={special.ground} onChange={(e) => setSpecial({ ...special, ground: e.target.value })}>
              <option value="both">Both grounds</option>
              <option value="big">Big only</option>
              <option value="small">Small only</option>
            </select>
          </Field>
          <Field label="Label" className="sm:col-span-2">
            <input
              value={special.label}
              placeholder="Independence Day"
              onChange={(e) => setSpecial({ ...special, label: e.target.value })}
            />
          </Field>
          <Field label="Morning rate">
            <input
              type="number"
              value={special.morning}
              onChange={(e) => setSpecial({ ...special, morning: e.target.value })}
              placeholder="—"
            />
          </Field>
          <Field label="Night / hour">
            <input
              type="number"
              value={special.nightPerHour}
              onChange={(e) => setSpecial({ ...special, nightPerHour: e.target.value })}
              placeholder="—"
            />
          </Field>
        </div>
        <button type="button" className="btn btn-primary btn-sm mt-4" onClick={addSpecial}>
          Add special date
        </button>

        <div className="mt-4 overflow-x-auto">
          {specials.length === 0 ? (
            <p className="text-[13.5px] text-slate-500">No special dates yet.</p>
          ) : (
            <table className="w-full min-w-[520px] border-collapse text-left text-[13.5px]">
              <thead>
                <tr className="border-b border-line bg-paper text-[11px] font-semibold uppercase tracking-[0.08em] text-slate-600">
                  <th className="px-3.5 py-2.5">Date</th>
                  <th className="px-3.5 py-2.5">Ground</th>
                  <th className="px-3.5 py-2.5">Label</th>
                  <th className="px-3.5 py-2.5">Morning</th>
                  <th className="px-3.5 py-2.5">Night/hr</th>
                  <th className="px-3.5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {specials.map((row) => (
                  <tr key={row.id} className="border-b border-line">
                    <td className="px-3.5 py-2.5 font-semibold tabular">{row.date}</td>
                    <td className="px-3.5 py-2.5">{row.ground}</td>
                    <td className="px-3.5 py-2.5">{row.label}</td>
                    <td className="px-3.5 py-2.5 tabular">{row.morning ?? '—'}</td>
                    <td className="px-3.5 py-2.5 tabular">{row.nightPerHour ?? '—'}</td>
                    <td className="px-3.5 py-2.5 text-right">
                      <button type="button" className="compact bg-rose-50 text-rose-700 hover:bg-rose-100" onClick={() => removeSpecial(row.id)}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </Panel>
    </div>
  )
}
