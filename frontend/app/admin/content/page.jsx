'use client'

import { useCallback, useEffect, useState } from 'react'
import { adminFetch, adminGet, adminSend } from '@/lib/adminClient'
import { Field, Panel, SaveState, Toggle } from '@/components/AdminBits'

const LANG_LABELS = { en: 'English', hi: 'हिंदी', gu: 'ગુજરાતી' }

function Photos({ photos, onChange }) {
  const [draft, setDraft] = useState({ url: '', caption: '', ground: 'any' })
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  async function addUrl() {
    setBusy(true)
    try {
      const data = await adminSend('/api/admin/photos', 'POST', draft)
      setDraft({ url: '', caption: '', ground: 'any' })
      onChange(data.photos)
      setNote('')
    } catch (e) {
      setNote(e.message)
    } finally {
      setBusy(false)
    }
  }

  async function upload(event) {
    const file = event.target.files?.[0]
    if (!file) return
    setBusy(true)
    setNote('Uploading…')
    try {
      const form = new FormData()
      form.append('file', file)
      const uploaded = await adminFetch('/api/admin/upload', { method: 'POST', body: form })
      const data = await adminSend('/api/admin/photos', 'POST', {
        url: uploaded.url,
        caption: file.name.replace(/\.[^.]+$/, ''),
        ground: draft.ground,
      })
      onChange(data.photos)
      setNote('Uploaded and added to the gallery.')
    } catch (e) {
      setNote(e.message)
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  async function remove(id) {
    await adminFetch(`/api/admin/photos?id=${id}`, { method: 'DELETE' })
    onChange(photos.filter((p) => p.id !== id))
  }

  return (
    <Panel title="Gallery photos" hint="Customers see these in the home page slider, in the order shown here.">
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="Image URL" className="sm:col-span-2">
          <input
            value={draft.url}
            placeholder="https://…"
            onChange={(e) => setDraft({ ...draft, url: e.target.value })}
          />
        </Field>
        <Field label="Caption">
          <input value={draft.caption} onChange={(e) => setDraft({ ...draft, caption: e.target.value })} />
        </Field>
        <Field label="Ground">
          <select value={draft.ground} onChange={(e) => setDraft({ ...draft, ground: e.target.value })}>
            <option value="any">Both / general</option>
            <option value="big">Big ground</option>
            <option value="small">Small ground</option>
          </select>
        </Field>
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2.5">
        <button type="button" className="btn btn-primary btn-sm" onClick={addUrl} disabled={busy}>
          Add photo URL
        </button>
        <label className="btn btn-outline btn-sm cursor-pointer">
          Upload image
          <input type="file" accept="image/*" className="hidden" onChange={upload} />
        </label>
        {note ? <span className="text-[12.5px] font-semibold text-slate-600">{note}</span> : null}
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {photos.map((photo) => (
          <figure key={photo.id} className="overflow-hidden rounded-2xl border border-slate-200">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={photo.url} alt={photo.caption || 'Ground photo'} className="h-28 w-full bg-slate-100 object-cover" />
            <figcaption className="p-2">
              <p className="truncate text-[11px] font-bold text-slate-700">{photo.caption || 'No caption'}</p>
              <p className="text-[11px] font-medium text-slate-500">{photo.ground}</p>
              <button type="button" className="compact mt-1 w-full bg-rose-50 text-rose-700" onClick={() => remove(photo.id)}>
                Delete
              </button>
            </figcaption>
          </figure>
        ))}
        {photos.length === 0 ? (
          <p className="col-span-full rounded-xl bg-slate-50 px-3 py-6 text-center text-sm text-slate-500">
            No photos yet. Add 6–10 ground photos for the best first impression.
          </p>
        ) : null}
      </div>
    </Panel>
  )
}

export default function AdminContent() {
  const [content, setContent] = useState(null)
  const [languages, setLanguages] = useState([])
  const [photos, setPhotos] = useState([])
  const [state, setState] = useState('idle')
  const [error, setError] = useState('')

  const load = useCallback(() => {
    Promise.all([adminGet('/api/admin/settings'), adminGet('/api/admin/photos')])
      .then(([settings, photoList]) => {
        const s = settings.settings
        setContent({
          businessName: s.businessName,
          shortName: s.shortName,
          tagline: s.tagline,
          phones: (s.phones ?? []).join(', '),
          whatsappNumber: s.whatsappNumber ?? '',
          instagramHandle: s.instagramHandle ?? '',
          mapsUrl: s.mapsUrl ?? '',
          mapsEmbedQuery: s.mapsEmbedQuery ?? '',
          announcement: s.announcement ?? '',
          cancellationPolicy: s.cancellationPolicy ?? '',
          facilities: (s.facilities ?? []).map((f) => f.label).join(', '),
          grounds: s.grounds ?? [],
        })
        setLanguages(s.languages ?? ['en', 'hi', 'gu'])
        setPhotos(photoList.photos)
      })
      .catch((e) => setError(e.message))
  }, [])

  useEffect(load, [load])

  async function save() {
    setState('saving')
    setError('')
    try {
      await adminSend('/api/admin/settings', 'PATCH', { content, languages })
      setState('saved')
    } catch (e) {
      setState('error')
      setError(e.message)
    }
  }

  if (!content) return <p className="text-sm font-bold text-slate-500">{error || 'Loading content…'}</p>

  const set = (key) => (event) => setContent({ ...content, [key]: event.target.value })
  const setGround = (index, key) => (event) =>
    setContent({
      ...content,
      grounds: content.grounds.map((g, i) => (i === index ? { ...g, [key]: event.target.value } : g)),
    })

  return (
    <div className="space-y-4">
      <Panel
        title="Business details"
        hint="Everything here appears on the public site: header, footer, call and WhatsApp buttons."
        actions={
          <>
            <button type="button" className="compact bg-brand-800 text-white hover:bg-brand-900" onClick={save}>
              Save content
            </button>
            <SaveState state={state} error={error} />
          </>
        }
      >
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label="Business name">
            <input value={content.businessName} onChange={set('businessName')} />
          </Field>
          <Field label="Short name">
            <input value={content.shortName} onChange={set('shortName')} />
          </Field>
          <Field label="Tagline" className="sm:col-span-2">
            <input value={content.tagline} onChange={set('tagline')} />
          </Field>
          <Field label="Phone numbers" hint="comma separated, shown as Call buttons">
            <input value={content.phones} onChange={set('phones')} />
          </Field>
          <Field label="WhatsApp number" hint="used by the floating WhatsApp button">
            <input value={content.whatsappNumber} onChange={set('whatsappNumber')} placeholder="9157620242" />
          </Field>
          <Field label="Instagram handle" hint="without @">
            <input value={content.instagramHandle} onChange={set('instagramHandle')} />
          </Field>
          <Field label="Google Maps link">
            <input value={content.mapsUrl} onChange={set('mapsUrl')} />
          </Field>
          <Field label="Map place name" hint="used for the embedded map" className="sm:col-span-2">
            <input value={content.mapsEmbedQuery} onChange={set('mapsEmbedQuery')} />
          </Field>
          <Field label="Announcement banner" hint="leave empty to hide" className="sm:col-span-2">
            <input value={content.announcement} onChange={set('announcement')} placeholder="Rainy season offer: 10% off night slots" />
          </Field>
          <Field label="Facilities" hint="comma separated" className="sm:col-span-2">
            <input value={content.facilities} onChange={set('facilities')} />
          </Field>
          <Field label="Cancellation policy" className="sm:col-span-2">
            <textarea rows={4} value={content.cancellationPolicy} onChange={set('cancellationPolicy')} />
          </Field>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="eyebrow mb-2.5">Grounds</p>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {content.grounds.map((ground, index) => (
              <div key={ground.key} className="rounded-2xl border border-slate-200 p-3">
                <p className="eyebrow text-brand-800">{ground.key}</p>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  <Field label="Name">
                    <input value={ground.label} onChange={setGround(index, 'label')} />
                  </Field>
                  <Field label="Size">
                    <input value={ground.size} onChange={setGround(index, 'size')} />
                  </Field>
                  <Field label="Description" className="sm:col-span-2">
                    <input value={ground.note} onChange={setGround(index, 'note')} />
                  </Field>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-4 border-t border-slate-100 pt-4">
          <p className="eyebrow mb-2.5">Languages on the site</p>
          <div className="grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
            {Object.entries(LANG_LABELS).map(([code, label]) => (
              <div key={code} className="sm:w-40">
                <Toggle
                  label={label}
                  checked={languages.includes(code)}
                  onChange={(on) => setLanguages(on ? [...languages, code] : languages.filter((l) => l !== code))}
                />
              </div>
            ))}
          </div>
        </div>
      </Panel>

      <Photos photos={photos} onChange={setPhotos} />
    </div>
  )
}
