#!/usr/bin/env node
/**
 * First-run data loader for BPCG.
 *
 *   npm run seed                 create pricing, settings and gallery photos
 *   npm run seed -- --reset      delete those documents first, then write them again
 *   npm run seed -- --samples    also add a few demo bookings so /admin is not empty
 *
 * Uses MONGODB_URI when it is set (load it from .env.local first), otherwise it
 * writes the same data into .data/db.json, the file store used for local dev.
 * Everything seeded here stays editable from the admin panel.
 */
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'

const ROOT = process.cwd()
const FLAGS = process.argv.slice(2)
const RESET = FLAGS.includes('--reset')
const SAMPLES = FLAGS.includes('--samples')

// ---------------------------------------------------------------- env loading
function loadEnv() {
  for (const file of ['.env.local', '.env']) {
    const full = path.join(ROOT, file)
    if (!fs.existsSync(full)) continue
    for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/i)
      if (!match) continue
      const value = match[2].replace(/^["']|["']$/g, '')
      if (process.env[match[1]] === undefined) process.env[match[1]] = value
    }
  }
}
loadEnv()

// ------------------------------------------------------------------- defaults
const DEFAULT_PRICING = {
  big: { ground: 'big', weekdayMorning: 4000, weekendMorning: 4500, nightPerHour: 3000, blockHours: 3 },
  small: { ground: 'small', weekdayMorning: 3000, weekendMorning: 3500, nightPerHour: Number((7000 / 3).toFixed(4)), blockHours: 3 },
}

const DEFAULT_SETTINGS = {
  businessName: 'BPCG – Bhadaj Patidar Cricket Ground',
  shortName: 'BPCG',
  tagline: 'Premium cricket grounds with floodlights, seating and equipment',
  phones: ['9157620242', '9825796802'],
  whatsappNumber: '',
  instagramHandle: '',
  mapsUrl: 'https://share.google/G9Wi5AUWegHrgX3Zb',
  mapsEmbedQuery: 'Bhadaj Patidar Cricket Ground, Ahmedabad',
  facilities: [
    { key: 'floodlights', label: 'Floodlights' },
    { key: 'seating', label: 'Seating' },
    { key: 'water', label: 'Drinking Water' },
    { key: 'equipment', label: 'Cricket Equipment' },
  ],
  grounds: [
    { key: 'big', label: 'Big Ground', size: '65m', note: 'Full size turf ground' },
    { key: 'small', label: 'Small Ground', size: '52m', note: 'Perfect for practice & mini matches' },
  ],
  morningWindow: { start: '06:00', end: '18:00' },
  nightWindow: { start: '18:00', end: '24:00' },
  morningBlockHours: 3,
  maxAdvanceDays: 60,
  slotLockMinutes: 10,
  payment: {
    onlineEnabled: true,
    mode: 'advance',
    advanceType: 'percent',
    advanceValue: 30,
    allowCashBooking: true,
  },
  cancellationPolicy:
    'Bookings can be cancelled up to 24 hours before the slot. Advance paid is refunded to the original payment method after admin approval. No refund for no-shows.',
  announcement: '',
  owner: {
    whatsappNumber: '',
    email: '',
    telegramChatId: '',
    notifyOn: { booking: true, paymentFailed: true, cancellation: true },
  },
  customerNotify: { whatsapp: true, email: true, sms: false },
  reminderHoursBefore: 3,
  languages: ['en', 'hi', 'gu'],
}

const DEMO_PHOTOS = [
  { url: '/photos/sunset-aerial.png', caption: 'Big Ground · Evening match view', ground: 'big' },
  { url: '/photos/floodlights-night.png', caption: 'Floodlit night sessions', ground: 'any' },
  { url: '/photos/aerial-view.png', caption: 'Aerial view · Full ground layout', ground: 'big' },
  { url: '/photos/pitch-view.png', caption: 'Cricket pitch · Marked crease', ground: 'any' },
]

/** Ground date in IST, n days from now (the app stores YYYY-MM-DD strings). */
function istDate(n = 0) {
  const now = new Date(Date.now() + n * 86_400_000 + 5.5 * 3_600_000)
  return now.toISOString().slice(0, 10)
}

function bookingCode(seed) {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let out = ''
  for (let i = 0; i < 4; i += 1) out += alphabet[(seed * (i + 7)) % alphabet.length]
  return `BPCG${istDate(0).replace(/-/g, '').slice(2)}${out}`
}

function sampleBookings() {
  const advance = (total) => Math.round(total * 0.3)
  return [
    {
      bookingCode: bookingCode(3),
      date: istDate(1),
      ground: 'big',
      session: 'morning',
      startTime: '07:00',
      endTime: '10:00',
      hours: 3,
      blockHours: 3,
      customer: { name: 'Rahul Patidar', phone: '9825700001', email: '', notes: 'Society match practice' },
      pricingSnapshot: { note: 'seed sample' },
      totalAmount: 4500,
      amountDueNow: advance(4500),
      amountPaid: advance(4500),
      paymentMode: 'online',
      paymentStatus: 'paid',
      status: 'confirmed',
      source: 'online',
      reminderSent: false,
    },
    {
      bookingCode: bookingCode(11),
      date: istDate(1),
      ground: 'small',
      session: 'night',
      startTime: '20:00',
      endTime: '22:00',
      hours: 2,
      blockHours: null,
      customer: { name: 'Jayesh Singh', phone: '9825700002', email: '', notes: '' },
      pricingSnapshot: { note: 'seed sample' },
      totalAmount: 4000,
      amountDueNow: advance(4000),
      amountPaid: 0,
      paymentMode: 'cash',
      paymentStatus: 'pending',
      status: 'pending',
      source: 'phone',
      reminderSent: false,
    },
    {
      bookingCode: bookingCode(23),
      date: istDate(3),
      ground: 'big',
      session: 'night',
      startTime: '19:00',
      endTime: '21:00',
      hours: 2,
      blockHours: null,
      customer: { name: 'Akshay Patidar', phone: '9825700003', email: '', notes: 'Tournament warm-up' },
      pricingSnapshot: { note: 'seed sample' },
      totalAmount: 5400,
      amountDueNow: advance(5400),
      amountPaid: advance(5400),
      paymentMode: 'online',
      paymentStatus: 'paid',
      status: 'confirmed',
      source: 'online',
      reminderSent: false,
    },
  ]
}

// -------------------------------------------------------------------- drivers
function buildDocs() {
  const now = new Date().toISOString()
  return {
    pricing: Object.values(DEFAULT_PRICING).map((row) => ({ ...row, updatedAt: now })),
    settings: [{ key: 'site', value: DEFAULT_SETTINGS, updatedAt: now }],
    photos: DEMO_PHOTOS.map((photo, index) => ({ ...photo, order: index, createdAt: now })),
    bookings: SAMPLES
      ? sampleBookings().map((booking) => ({
          ...booking,
          razorpay: { orderId: null, paymentId: null, signatureId: null },
          slotToken: null,
          expiresAt: null,
          cancelReason: '',
          remarks: 'Seed sample – delete from Admin → Bookings',
          createdAt: now,
          updatedAt: now,
        }))
      : [],
    customers: SAMPLES
      ? sampleBookings().map((b) => ({
          phone: b.customer.phone,
          name: b.customer.name,
          email: b.customer.email,
          bookingCount: 1,
          lastBookingAt: now,
          createdAt: now,
        }))
      : [],
  }
}

async function seedWithMongoose(docs) {
  const mongoose = (await import('mongoose')).default
  await mongoose.connect(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 15_000 })
  const dbName = mongoose.connection.name
  const db = mongoose.connection.db
  // Collection names match lib/models.js, so the app reads exactly these documents.
  const collections = {
    pricing: db.collection('pricing'),
    settings: db.collection('settings'),
    photos: db.collection('photos'),
    bookings: db.collection('bookings'),
    customers: db.collection('customers'),
  }
  if (RESET) {
    await collections.pricing.deleteMany({ ground: { $in: ['big', 'small'] } })
    await collections.settings.deleteMany({ key: 'site' })
    await collections.photos.deleteMany({ url: { $in: DEMO_PHOTOS.map((p) => p.url) } })
    if (SAMPLES) await collections.bookings.deleteMany({ remarks: /^Seed sample/ })
  }
  for (const row of docs.pricing) {
    await collections.pricing.updateOne({ ground: row.ground }, { $set: row }, { upsert: true })
  }
  await collections.settings.updateOne({ key: 'site' }, { $set: docs.settings[0] }, { upsert: true })
  for (const photo of docs.photos) {
    const existing = await collections.photos.findOne({ url: photo.url })
    if (existing) continue
    await collections.photos.insertOne({ ...photo, _id: new mongoose.Types.ObjectId() })
  }
  for (const booking of docs.bookings) {
    const existing = await collections.bookings.findOne({ bookingCode: booking.bookingCode })
    if (existing) continue
    await collections.bookings.insertOne({ ...booking, _id: new mongoose.Types.ObjectId() })
  }
  for (const customer of docs.customers) {
    await collections.customers.updateOne({ phone: customer.phone }, { $set: customer }, { upsert: true })
  }
  await mongoose.disconnect()
  return `MongoDB database "${dbName}"`
}

function seedWithFile(docs) {
  const dir = path.join(ROOT, '.data')
  const file = path.join(dir, 'db.json')
  const COLLECTIONS = [
    'bookings',
    'slotLocks',
    'pricing',
    'specialRates',
    'settings',
    'photos',
    'blockedSlots',
    'customers',
    'notifications',
  ]
  let state = {}
  try {
    state = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {
    state = {}
  }
  for (const name of COLLECTIONS) if (!Array.isArray(state[name])) state[name] = []

  const id = () => crypto.randomUUID()
  if (RESET) {
    state.pricing = state.pricing.filter((row) => !docs.pricing.some((d) => d.ground === row.ground))
    state.photos = state.photos.filter((row) => !docs.photos.some((d) => d.url === row.url))
    state.settings = state.settings.filter((row) => row.key !== 'site')
    if (SAMPLES) state.bookings = state.bookings.filter((row) => !String(row.remarks ?? '').startsWith('Seed sample'))
  }
  for (const row of docs.pricing) {
    const existing = state.pricing.find((item) => item.ground === row.ground)
    if (existing) Object.assign(existing, row)
    else state.pricing.push({ _id: id(), ...row })
  }
  const settings = state.settings.find((item) => item.key === 'site')
  if (settings) Object.assign(settings, docs.settings[0])
  else state.settings.push({ _id: id(), ...docs.settings[0] })
  for (const photo of docs.photos) {
    if (state.photos.some((item) => item.url === photo.url)) continue
    state.photos.push({ _id: id(), ...photo })
  }
  for (const booking of docs.bookings) {
    if (state.bookings.some((item) => item.bookingCode === booking.bookingCode)) continue
    state.bookings.push({ _id: id(), ...booking })
  }
  for (const customer of docs.customers) {
    const existing = state.customers.find((item) => item.phone === customer.phone)
    if (existing) Object.assign(existing, customer)
    else state.customers.push({ _id: id(), ...customer })
  }
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(file, JSON.stringify(state, null, 2))
  return `file store ${path.relative(ROOT, file)}`
}

async function seedWithTiDB(docs) {
  const { closePool, getSafeConfigSummary, tidbStore } = await import('../lib/db/index.js')
  const summary = getSafeConfigSummary()
  await tidbStore.connect()

  if (RESET) {
    await tidbStore.deleteMany('pricing', { ground: { $in: ['big', 'small'] } })
    await tidbStore.deleteMany('settings', { key: 'site' })
    await tidbStore.deleteMany('photos', { url: { $in: DEMO_PHOTOS.map((p) => p.url) } })
    if (SAMPLES) {
      await tidbStore.deleteMany('bookings', { remarks: { $regex: 'Seed sample' } })
    }
  }
  for (const row of docs.pricing) {
    const existing = await tidbStore.findOne('pricing', { ground: row.ground })
    if (existing) await tidbStore.updateOne('pricing', { id: existing.id }, { $set: row })
    else await tidbStore.insertOne('pricing', row)
  }
  const existingSettings = await tidbStore.findOne('settings', { key: 'site' })
  if (existingSettings) {
    await tidbStore.updateOne('settings', { key: 'site' }, { $set: docs.settings[0] })
  } else {
    await tidbStore.insertOne('settings', docs.settings[0])
  }
  for (const photo of docs.photos) {
    if (await tidbStore.findOne('photos', { url: photo.url })) continue
    await tidbStore.insertOne('photos', photo)
  }
  for (const booking of docs.bookings) {
    if (await tidbStore.findOne('bookings', { bookingCode: booking.bookingCode })) continue
    await tidbStore.insertOne('bookings', booking)
  }
  for (const customer of docs.customers) {
    const existing = await tidbStore.findOne('customers', { phone: customer.phone })
    if (existing) await tidbStore.updateOne('customers', { phone: customer.phone }, { $set: customer })
    else await tidbStore.insertOne('customers', customer)
  }
  await closePool()
  return `TiDB Cloud database "${summary.database}" (${summary.host}:${summary.port})`
}

// ----------------------------------------------------------------------- main
const docs = buildDocs()
const usingTiDB = Boolean(
  process.env.DATABASE_URL?.trim() || process.env.TIDB_HOST?.trim() || process.env.DB_HOST?.trim(),
)
const usingMongo = !usingTiDB && Boolean(process.env.MONGODB_URI?.trim())
try {
  const where = usingTiDB
    ? await seedWithTiDB(docs)
    : usingMongo
      ? await seedWithMongoose(docs)
      : seedWithFile(docs)
  console.log('BPCG seed written to', where)
  console.log(`  pricing      : ${docs.pricing.length} grounds`)
  console.log('  settings     : 1 site document')
  console.log(`  photos       : ${docs.photos.length} gallery images`)
  if (SAMPLES) console.log(`  samples      : ${docs.bookings.length} bookings, ${docs.customers.length} customers`)
  if (!process.env.ADMIN_PASSWORD && !process.env.ADMIN_PASSWORD_HASH) {
    console.log('\n  NOTE: set ADMIN_PASSWORD in .env.local before opening /admin.')
  }
  if (!usingTiDB && !usingMongo) {
    console.log('  No database env vars set, so data went to the local file store. Set TIDB_* or MONGODB_URI in .env.local.')
  }
} catch (error) {
  console.error('Seed failed:', error.message)
  if (!usingTiDB && !usingMongo) {
    console.error('Tip: check that ./.data is writable, or set TIDB_* / MONGODB_URI to use a cloud database.')
  }
  process.exitCode = 1
}
