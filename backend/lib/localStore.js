import fs from 'node:fs'
import path from 'node:path'
import { randomUUID } from 'node:crypto'

/**
 * File-backed store used when MONGODB_URI is not configured, so the app runs
 * locally without a database server. It implements the small Mongo query subset
 * the app relies on. Production always uses the real MongoDB driver.
 */
const DATA_DIR = path.join(process.cwd(), '.data')
const DATA_FILE = path.join(DATA_DIR, 'db.json')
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

let cache = null
let writeTimer = null

function load() {
  if (cache) return cache
  try {
    cache = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
  } catch {
    cache = {}
  }
  for (const name of COLLECTIONS) if (!Array.isArray(cache[name])) cache[name] = []
  return cache
}

function persist() {
  if (writeTimer) clearTimeout(writeTimer)
  writeTimer = setTimeout(() => {
    writeTimer = null
    try {
      fs.mkdirSync(DATA_DIR, { recursive: true })
      fs.writeFileSync(DATA_FILE, JSON.stringify(cache, null, 2))
    } catch (error) {
      console.error('[localStore] write failed', error)
    }
  }, 40)
  writeTimer.unref?.()
}

const parse = (v) => (typeof v === 'string' ? Date.parse(v) : v?.getTime?.() ?? v)

function pathValue(doc, key) {
  if (!key.includes('.')) return doc[key]
  return key.split('.').reduce((acc, part) => (acc == null ? acc : acc[part]), doc)
}

function matchValue(docVal, cond) {
  if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
    for (const [op, arg] of Object.entries(cond)) {
      switch (op) {
        case '$eq':
          if (docVal !== arg && parse(docVal) !== parse(arg)) return false
          break
        case '$ne':
          if (docVal === arg || parse(docVal) === parse(arg)) return false
          break
        case '$gt':
          if (docVal == null || arg == null || !(parse(docVal) > parse(arg))) return false
          break
        case '$gte':
          if (docVal == null || arg == null || !(parse(docVal) >= parse(arg))) return false
          break
        case '$lt':
          if (docVal == null || arg == null || !(parse(docVal) < parse(arg))) return false
          break
        case '$lte':
          if (docVal == null || arg == null || !(parse(docVal) <= parse(arg))) return false
          break
        case '$in':
          if (!arg.map(String).includes(String(docVal))) return false
          break
        case '$nin':
          if (arg.map(String).includes(String(docVal))) return false
          break
        case '$regex': {
          const re = new RegExp(arg, cond.$options || '')
          if (!re.test(String(docVal ?? ''))) return false
          break
        }
        case '$options':
          break
        default:
          throw new Error(`localStore: unsupported operator ${op}`)
      }
    }
    return true
  }
  if (cond instanceof Date) return parse(docVal) === parse(cond)
  return String(docVal) === String(cond)
}

function matches(doc, filter = {}) {
  return Object.entries(filter).every(([key, cond]) => {
    if (key === '$or') return cond.some((sub) => matches(doc, sub))
    if (key === '$and') return cond.every((sub) => matches(doc, sub))
    if (key === '_id' || key === 'id') return String(doc._id) === String(cond)
    return matchValue(pathValue(doc, key), cond)
  })
}

function applyUpdate(doc, update) {
  const next = { ...doc, updatedAt: new Date().toISOString() }
  for (const [op, payload] of Object.entries(update)) {
    if (op === '$set') {
      for (const [key, val] of Object.entries(payload)) {
        if (key.includes('.')) {
          const parts = key.split('.')
          const last = parts.pop()
          const target = parts.reduce((acc, p) => (acc[p] ??= {}), next)
          target[last] = val
        } else {
          next[key] = val
        }
      }
    } else if (op === '$inc') {
      for (const [key, val] of Object.entries(payload)) next[key] = (next[key] ?? 0) + val
    } else if (op === '$push') {
      for (const [key, val] of Object.entries(payload)) next[key] = [...(next[key] ?? []), val]
    } else if (op !== '$setOnInsert') {
      throw new Error(`localStore: unsupported update operator ${op}`)
    }
  }
  return next
}

function sortDocs(docs, sort) {
  if (!sort) return docs
  const entries = Object.entries(sort)
  return [...docs].sort((a, b) => {
    for (const [key, dir] of entries) {
      const av = pathValue(a, key)
      const bv = pathValue(b, key)
      if (av === bv) continue
      return (av > bv ? 1 : -1) * (dir < 0 ? -1 : 1)
    }
    return 0
  })
}

/** Same shape the Mongo driver path returns: `_id` is always mirrored to `id`. */
const clone = (doc) => {
  if (!doc) return doc
  const copy = JSON.parse(JSON.stringify(doc))
  if (!copy.id) copy.id = String(copy._id)
  return copy
}

const store = {
  driver: 'local-file',
  async connect() {
    load()
  },
  async find(name, filter = {}, { sort, limit, skip } = {}) {
    let docs = load()[name].filter((doc) => matches(doc, filter))
    docs = sortDocs(docs, sort)
    if (skip) docs = docs.slice(skip)
    if (limit) docs = docs.slice(0, limit)
    return docs.map(clone)
  },
  async findOne(name, filter = {}, options = {}) {
    const [doc] = await store.find(name, filter, { ...options, limit: 1 })
    return doc ?? null
  },
  async insertOne(name, doc) {
    const record = { _id: doc._id ?? randomUUID(), createdAt: new Date().toISOString(), ...doc }
    if (!record._id) record._id = randomUUID()
    load()[name].push(record)
    persist()
    return clone(record)
  },
  async updateOne(name, filter, update) {
    const docs = load()[name]
    const index = docs.findIndex((doc) => matches(doc, filter))
    if (index === -1) {
      if (update.$setOnInsert) {
        const created = await store.insertOne(name, { ...update.$setOnInsert, ...update.$set })
        return { matchedCount: 0, modifiedCount: 0, upserted: created }
      }
      return { matchedCount: 0, modifiedCount: 0 }
    }
    docs[index] = applyUpdate(docs[index], update)
    persist()
    return { matchedCount: 1, modifiedCount: 1 }
  },
  async deleteOne(name, filter) {
    const docs = load()[name]
    const index = docs.findIndex((doc) => matches(doc, filter))
    if (index === -1) return { deletedCount: 0 }
    docs.splice(index, 1)
    persist()
    return { deletedCount: 1 }
  },
  async deleteMany(name, filter = {}) {
    const state = load()
    const before = state[name].length
    state[name] = state[name].filter((doc) => !matches(doc, filter))
    persist()
    return { deletedCount: before - state[name].length }
  },
  async count(name, filter = {}) {
    return load()[name].filter((doc) => matches(doc, filter)).length
  },
  /** Keeps the slot-lock semantics of the Mongo TTL index for the file driver. */
  async purgeExpired() {
    const state = load()
    const nowIso = new Date().toISOString()
    state.slotLocks = state.slotLocks.filter((lock) => new Date(lock.expiresAt) > new Date(nowIso))
    persist()
  },
}

export default store
