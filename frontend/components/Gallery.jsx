'use client'

import { useEffect, useRef, useState } from 'react'
import { useApp } from './AppProvider'
import { ChevronLeftIcon, ChevronRightIcon } from './Icons'

const FALLBACK_SLIDES = [
  { url: '/photos/floodlights-night.png', caption: 'Night cricket under floodlights' },
  { url: '/photos/pitch-view.png', caption: 'Center turf pitch view' },
  { url: '/photos/sunset-aerial.png', caption: 'Aerial view of the ground' },
  { url: '/photos/aerial-view.png', caption: 'Full boundary layout' },
]

/** Reference-style horizontal multi-card photo carousel with circular arrow controls. */
export default function Gallery() {
  const { photos, t } = useApp()
  const trackRef = useRef(null)
  const [canPrev, setCanPrev] = useState(false)
  const [canNext, setCanNext] = useState(true)

  const slides = photos?.length
    ? photos.map((p) => ({ url: p.url, caption: p.caption || 'BPCG ground' }))
    : FALLBACK_SLIDES

  const syncButtons = () => {
    const el = trackRef.current
    if (!el) return
    setCanPrev(el.scrollLeft > 4)
    setCanNext(el.scrollLeft < el.scrollWidth - el.clientWidth - 4)
  }

  useEffect(() => {
    syncButtons()
    window.addEventListener('resize', syncButtons)
    return () => window.removeEventListener('resize', syncButtons)
  }, [slides.length])

  const scrollBy = (dir) => {
    const el = trackRef.current
    if (!el) return
    const step = Math.max(280, Math.round(el.clientWidth * 0.65))
    el.scrollBy({ left: dir * step, behavior: 'smooth' })
  }

  return (
    <section id="gallery" className="bg-white py-14 sm:py-16 md:py-20">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <div className="flex items-end justify-between gap-4">
          <div>
            <p className="eyebrow">The Grounds</p>
            <h2 className="section-heading mt-1.5">{t('section.gallery')}</h2>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button
              type="button"
              onClick={() => scrollBy(-1)}
              disabled={!canPrev}
              aria-label="Previous photos"
              className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-slate-700 transition hover:border-brand-700 hover:text-brand-900 disabled:opacity-35"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => scrollBy(1)}
              disabled={!canNext}
              aria-label="Next photos"
              className="grid h-9 w-9 place-items-center rounded-full border border-line-strong bg-white text-slate-700 transition hover:border-brand-700 hover:text-brand-900 disabled:opacity-35"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div
          ref={trackRef}
          onScroll={syncButtons}
          className="hide-scrollbar -mx-4 mt-7 flex snap-x snap-mandatory gap-4 overflow-x-auto px-4 sm:mx-0 sm:px-0"
        >
          {slides.map((slide, i) => (
            <figure
              key={`${slide.url}-${i}`}
              className="group relative aspect-[16/10] w-[82%] shrink-0 snap-start overflow-hidden rounded-2xl bg-brand-950 sm:w-[46%] lg:w-[37%]"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={slide.url}
                alt={slide.caption}
                className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent px-4 pb-3.5 pt-10">
                <figcaption className="text-[13.5px] font-medium text-white">
                  {slide.caption}
                </figcaption>
              </div>
            </figure>
          ))}
        </div>
      </div>
    </section>
  )
}
