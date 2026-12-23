'use client'

import { Suspense } from 'react'
import { useSearchParams } from 'next/navigation'
import BookingWizard from '@/components/BookingWizard'
import { useApp } from '@/components/AppProvider'

function BookingPageInner() {
  const params = useSearchParams()
  const ground = params.get('ground')
  return <BookingWizard initialGround={['big', 'small'].includes(ground) ? ground : null} />
}

export default function BookingPage() {
  const { t } = useApp()
  return (
    <Suspense fallback={<p className="p-6 text-center text-sm font-bold text-slate-500">{t('common.loading')}</p>}>
      <BookingPageInner />
    </Suspense>
  )
}
