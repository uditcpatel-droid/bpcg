'use client'

import { useApp } from './AppProvider'

const STYLES = {
  pending: 'border-amber-200 bg-amber-50 text-amber-800',
  confirmed: 'border-brand-200 bg-brand-50 text-brand-800',
  cancel_requested: 'border-orange-200 bg-orange-50 text-orange-800',
  cancelled: 'border-slate-300 bg-slate-100 text-slate-700',
  completed: 'border-sky-200 bg-sky-50 text-sky-800',
  failed: 'border-rose-200 bg-rose-50 text-rose-800',
  locked: 'border-violet-200 bg-violet-50 text-violet-800',
  paid: 'border-brand-200 bg-brand-50 text-brand-800',
  partial: 'border-amber-200 bg-amber-50 text-amber-800',
  unpaid: 'border-slate-300 bg-slate-100 text-slate-700',
  refunded: 'border-indigo-200 bg-indigo-50 text-indigo-800',
}

const DOT = {
  pending: 'bg-amber-500',
  confirmed: 'bg-brand-600',
  cancel_requested: 'bg-orange-500',
  cancelled: 'bg-slate-400',
  completed: 'bg-sky-500',
  failed: 'bg-rose-500',
  locked: 'bg-violet-500',
  paid: 'bg-brand-600',
  partial: 'bg-amber-500',
  unpaid: 'bg-slate-400',
  refunded: 'bg-indigo-500',
}

export default function StatusBadge({ status, prefix }) {
  const { t } = useApp()
  if (!status) return null
  return (
    <span className={`chip border ${STYLES[status] ?? 'border-slate-200 bg-slate-50 text-slate-700'}`}>
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT[status] ?? 'bg-slate-400'}`} />
      <span>
        {prefix ? `${prefix} · ` : ''}
        {t(`status.${status}`)}
      </span>
    </span>
  )
}
