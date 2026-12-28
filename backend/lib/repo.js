import { getStore } from './store.js'
import { DEFAULT_PRICING, DEFAULT_SETTINGS, GROUNDS } from './defaults.js'
import { todayIST } from './time.js'

const ACTIVE_STATUSES = ['pending', 'confirmed', 'cancel_requested']

function deepMerge(base, override) {
  if (Array.isArray(base) || Array.isArray(override)) return override ?? base
  if (base && typeof base === 'object' && override && typeof override === 'object') {
    const out = { ...base }
    for (const [key, value] of Object.entries(override)) out[key] = deepMerge(base[key], value)
    return out
  }
  return override === undefined || override === null ? base : override
}

let settingsCache = null
let settingsCacheAt = 0
const SETTINGS_TTL_MS = 5000

export async function getSettings() {
  if (settingsCache && Date.now() - settingsCacheAt < SETTINGS_TTL_MS) return settingsCache
  const store = await getStore()
  const doc = await store.findOne('settings', { key: 'site' })
  const settings = deepMerge(DEFAULT_SETTINGS, doc?.value ?? {})
  settingsCache = settings
  settingsCacheAt = Date.now()
  return settings
}

export function clearSettingsCache() {
  settingsCache = null
  settingsCacheAt = 0
}

export async function saveSettings(patch) {
  const store = await getStore()
  const current = await getSettings()
  const value = deepMerge(current, patch)
  const existing = await store.findOne('settings', { key: 'site' })
  if (existing) {
    await store.updateOne('settings', { key: 'site' }, { $set: { value, updatedAt: new Date() } })
  } else {
    await store.insertOne('settings', { key: 'site', value })
  }
  clearSettingsCache()
  return value
}

export async function getPricing() {
  const store = await getStore()
  const docs = await store.find('pricing', {})
  const map = {}
  for (const ground of GROUNDS) {
    const doc = docs.find((d) => d.ground === ground)
    map[ground] = doc
      ? { ...DEFAULT_PRICING[ground], ...doc }
      : { ...DEFAULT_PRICING[ground] }
  }
  return map
}

export async function savePricing(ground, values) {
  const store = await getStore()
  const payload = {
    weekdayMorning: Number(values.weekdayMorning),
    weekendMorning: Number(values.weekendMorning),
    nightPerHour: Number(values.nightPerHour),
    blockHours: Number(values.blockHours ?? 3),
    updatedAt: new Date(),
  }
  const existing = await store.findOne('pricing', { ground })
  if (existing) await store.updateOne('pricing', { ground }, { $set: payload })
  else await store.insertOne('pricing', { ground, ...payload })
  return { ground, id: existing?.id ?? null, ...payload }
}

export async function getSpecialRates(date) {
  const store = await getStore()
  if (!date) return store.find('specialRates', {})
  return store.find('specialRates', { date })
}

export async function listSpecialRates() {
  const store = await getStore()
  return store.find('specialRates', {}, { sort: { date: 1 } })
}

export async function upsertSpecialRate(input) {
  const store = await getStore()
  const doc = {
    date: input.date,
    ground: input.ground || 'both',
    label: input.label || 'Special date',
    morning: input.morning === '' || input.morning == null ? null : Number(input.morning),
    nightPerHour:
      input.nightPerHour === '' || input.nightPerHour == null ? null : Number(input.nightPerHour),
  }
  const existing = await store.findOne('specialRates', { date: doc.date, ground: doc.ground })
  if (existing) {
    await store.updateOne('specialRates', { id: existing.id }, { $set: doc })
    return { ...existing, ...doc }
  }
  return store.insertOne('specialRates', doc)
}

export async function deleteSpecialRate(id) {
  const store = await getStore()
  return store.deleteOne('specialRates', { id })
}

export async function listPhotos() {
  const store = await getStore()
  return store.find('photos', {}, { sort: { order: 1, createdAt: 1 } })
}

export async function addPhoto(input) {
  const store = await getStore()
  const count = await store.count('photos', {})
  return store.insertOne('photos', {
    url: input.url,
    caption: input.caption ?? '',
    ground: input.ground ?? 'any',
    order: Number(input.order ?? count),
  })
}

export async function deletePhoto(id) {
  const store = await getStore()
  return store.deleteOne('photos', { id })
}

export async function listBlocked({ date, ground, from, to } = {}) {
  const store = await getStore()
  const filter = {}
  if (date) filter.date = date
  if (ground) filter.ground = ground
  if (from && to) filter.date = { $gte: from, $lte: to }
  return store.find('blockedSlots', filter, { sort: { date: 1, startTime: 1 } })
}

export async function addBlocked(input) {
  const store = await getStore()
  return store.insertOne('blockedSlots', {
    date: input.date,
    ground: input.ground,
    session: input.session ?? 'any',
    startTime: input.startTime ?? '00:00',
    endTime: input.endTime ?? '24:00',
    reason: input.reason ?? 'Unavailable',
  })
}

export async function deleteBlocked(id) {
  const store = await getStore()
  return store.deleteOne('blockedSlots', { id })
}

export async function findBooking({ id, code, phone }) {
  const store = await getStore()
  if (id) return store.findOne('bookings', { id })
  if (code) return store.findOne('bookings', { bookingCode: code.toUpperCase() })
  if (phone) return store.findOne('bookings', { 'customer.phone': phone })
  return null
}

export async function getBookingByCode(code) {
  const store = await getStore()
  return store.findOne('bookings', { bookingCode: String(code).toUpperCase() })
}

export async function getBookingsForPhone(phone) {
  const store = await getStore()
  return store.find('bookings', { 'customer.phone': phone }, { sort: { date: -1, createdAt: -1 } })
}

export async function listBookings(filter = {}, options = {}) {
  const store = await getStore()
  return store.find('bookings', filter, { sort: { date: -1, startTime: -1 }, ...options })
}

export async function createBooking(doc) {
  const store = await getStore()
  const booking = await store.insertOne('bookings', {
    ...doc,
    bookingCode: doc.bookingCode || (await allocateBookingCode(store)),
    createdAt: new Date(),
    updatedAt: new Date(),
  })
  await upsertCustomer(booking.customer)
  return booking
}

/** Human-friendly booking code that stays unique across the collection. */
async function allocateBookingCode(store) {
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const code = newBookingCode()
    if (!(await store.findOne('bookings', { bookingCode: code }))) return code
  }
  return `${newBookingCode()}${Math.floor(Math.random() * 90 + 10)}`
}

export async function updateBooking(id, values) {
  const store = await getStore()
  await store.updateOne('bookings', { id }, { $set: { ...values, updatedAt: new Date() } })
  return store.findOne('bookings', { id })
}

export async function deleteBooking(id) {
  const store = await getStore()
  return store.deleteOne('bookings', { id })
}

export async function upsertCustomer(customer) {
  const store = await getStore()
  if (!customer?.phone) return null
  const existing = await store.findOne('customers', { phone: customer.phone })
  if (existing) {
    await store.updateOne(
      'customers',
      { phone: customer.phone },
      {
        $set: { name: customer.name || existing.name, email: customer.email || existing.email },
        $inc: { bookingCount: 1 },
      },
    )
    return store.findOne('customers', { phone: customer.phone })
  }
  return store.insertOne('customers', {
    phone: customer.phone,
    name: customer.name ?? '',
    email: customer.email ?? '',
    bookingCount: 1,
    lastBookingAt: new Date(),
  })
}

/** Slots that are already taken for a ground+date (confirmed, pending-in-payment and cancelled-request). */
export async function occupiedRanges(ground, date) {
  const store = await getStore()
  const [bookings, locks] = await Promise.all([
    store.find('bookings', { ground, date, status: { $in: ACTIVE_STATUSES } }),
    store.find('slotLocks', { ground, date, expiresAt: { $gt: new Date() } }),
  ])
  return {
    bookings: bookings.map((b) => ({
      startTime: b.startTime,
      endTime: b.endTime,
      status: b.status,
      bookingCode: b.bookingCode,
      session: b.session,
      hours: b.hours,
      slotToken: b.slotToken ?? null,
    })),
    locks: locks.map((l) => ({
      startTime: l.startTime,
      endTime: l.endTime,
      status: 'locked',
      slotToken: l.slotToken,
      expiresAt: l.expiresAt,
    })),
  }
}

export async function lockSlot({ ground, date, startTime, endTime, slotToken, minutes }) {
  const store = await getStore()
  const key = `${ground}|${date}|${startTime}|${endTime}`
  const expiresAt = new Date(Date.now() + minutes * 60_000)
  const existing = await store.findOne('slotLocks', { key })
  if (existing) {
    if (existing.slotToken !== slotToken && new Date(existing.expiresAt) > new Date()) {
      return { ok: false, reason: 'locked_by_others' }
    }
    await store.updateOne('slotLocks', { key }, { $set: { expiresAt, slotToken } })
    return { ok: true, renewed: true }
  }
  await store.insertOne('slotLocks', {
    key,
    ground,
    date,
    startTime,
    endTime,
    slotToken,
    expiresAt,
  })
  return { ok: true }
}

export async function releaseSlotLock({ slotToken, ground, date, startTime, endTime } = {}) {
  if (!slotToken && !(ground && date && startTime && endTime)) return { deletedCount: 0 }
  const store = await getStore()
  const filter = slotToken
    ? { slotToken }
    : { key: `${ground}|${date}|${startTime}|${endTime}` }
  return store.deleteMany('slotLocks', filter)
}

export async function releaseLocksForBooking(booking) {
  if (!booking?.slotToken) return
  const store = await getStore()
  await store.deleteMany('slotLocks', { slotToken: booking.slotToken })
}

export function newBookingCode() {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  const stamp = todayIST().replace(/-/g, '').slice(2)
  let suffix = ''
  for (let i = 0; i < 4; i += 1) suffix += alphabet[Math.floor(Math.random() * alphabet.length)]
  return `BPCG${stamp}${suffix}`
}

export async function logNotification(entry) {
  const store = await getStore()
  return store.insertOne('notifications', entry)
}

export async function listNotifications(limit = 30) {
  const store = await getStore()
  return store.find('notifications', {}, { sort: { createdAt: -1 }, limit })
}
