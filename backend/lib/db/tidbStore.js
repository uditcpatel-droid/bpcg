import { randomUUID } from 'node:crypto'
import { getPool } from './client.js'
import { ensureSchema } from './schema.js'

/**
 * Table metadata mapping the app's collection names and camelCase JS fields
 * to safe SQL table and snake_case column names in TiDB Cloud / MySQL.
 */
const TABLES = {
  bookings: {
    table: 'bookings',
    fields: {
      id: { col: 'id', type: 'string' },
      bookingCode: { col: 'booking_code', type: 'string' },
      date: { col: 'date', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      session: { col: 'session', type: 'string' },
      startTime: { col: 'start_time', type: 'string' },
      endTime: { col: 'end_time', type: 'string' },
      hours: { col: 'hours', type: 'number' },
      blockHours: { col: 'block_hours', type: 'number' },
      customer: { col: 'customer', type: 'json' },
      pricingSnapshot: { col: 'pricing_snapshot', type: 'json' },
      totalAmount: { col: 'total_amount', type: 'number' },
      amountDueNow: { col: 'amount_due_now', type: 'number' },
      amountPaid: { col: 'amount_paid', type: 'number' },
      paymentMode: { col: 'payment_mode', type: 'string' },
      paymentStatus: { col: 'payment_status', type: 'string' },
      razorpay: { col: 'razorpay', type: 'json' },
      status: { col: 'status', type: 'string' },
      source: { col: 'source', type: 'string' },
      cancelReason: { col: 'cancel_reason', type: 'string' },
      remarks: { col: 'remarks', type: 'string' },
      slotToken: { col: 'slot_token', type: 'string' },
      expiresAt: { col: 'expires_at', type: 'date' },
      notifiedAt: { col: 'notified_at', type: 'date' },
      reminderSent: { col: 'reminder_sent', type: 'bool' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: {
      customer: {},
      pricingSnapshot: {},
      amountPaid: 0,
      paymentMode: 'online',
      paymentStatus: 'pending',
      razorpay: { orderId: null, paymentId: null, signatureId: null },
      status: 'pending',
      source: 'online',
      cancelReason: '',
      remarks: '',
      slotToken: null,
      expiresAt: null,
      notifiedAt: null,
      reminderSent: false,
    },
    syncColumns(doc) {
      return {
        customer_phone: doc.customer?.phone ?? '',
        customer_name: doc.customer?.name ?? '',
      }
    },
    virtualPaths: {
      'customer.phone': { col: 'customer_phone', type: 'string' },
      'customer.name': { col: 'customer_name', type: 'string' },
    },
  },
  slotLocks: {
    table: 'slot_locks',
    fields: {
      id: { col: 'id', type: 'string' },
      key: { col: 'lock_key', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      date: { col: 'date', type: 'string' },
      startTime: { col: 'start_time', type: 'string' },
      endTime: { col: 'end_time', type: 'string' },
      slotToken: { col: 'slot_token', type: 'string' },
      expiresAt: { col: 'expires_at', type: 'date' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: {},
  },
  pricing: {
    table: 'pricing',
    fields: {
      id: { col: 'id', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      weekdayMorning: { col: 'weekday_morning', type: 'number' },
      weekendMorning: { col: 'weekend_morning', type: 'number' },
      nightPerHour: { col: 'night_per_hour', type: 'number' },
      blockHours: { col: 'block_hours', type: 'number' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { blockHours: 3 },
  },
  specialRates: {
    table: 'special_rates',
    fields: {
      id: { col: 'id', type: 'string' },
      date: { col: 'date', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      label: { col: 'label', type: 'string' },
      morning: { col: 'morning', type: 'number' },
      nightPerHour: { col: 'night_per_hour', type: 'number' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { ground: 'both', label: 'Special date', morning: null, nightPerHour: null },
  },
  settings: {
    table: 'settings',
    fields: {
      id: { col: 'id', type: 'string' },
      key: { col: 'setting_key', type: 'string' },
      value: { col: 'value', type: 'json' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { key: 'site', value: {} },
  },
  photos: {
    table: 'photos',
    fields: {
      id: { col: 'id', type: 'string' },
      url: { col: 'url', type: 'string' },
      caption: { col: 'caption', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      order: { col: 'sort_order', type: 'number' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { caption: '', ground: 'any', order: 0 },
  },
  blockedSlots: {
    table: 'blocked_slots',
    fields: {
      id: { col: 'id', type: 'string' },
      date: { col: 'date', type: 'string' },
      ground: { col: 'ground', type: 'string' },
      session: { col: 'session', type: 'string' },
      startTime: { col: 'start_time', type: 'string' },
      endTime: { col: 'end_time', type: 'string' },
      reason: { col: 'reason', type: 'string' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { session: 'any', startTime: '00:00', endTime: '24:00', reason: 'Unavailable' },
  },
  customers: {
    table: 'customers',
    fields: {
      id: { col: 'id', type: 'string' },
      phone: { col: 'phone', type: 'string' },
      name: { col: 'name', type: 'string' },
      email: { col: 'email', type: 'string' },
      bookingCount: { col: 'booking_count', type: 'number' },
      lastBookingAt: { col: 'last_booking_at', type: 'date' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { name: '', email: '', bookingCount: 0, lastBookingAt: null },
  },
  notifications: {
    table: 'notifications',
    fields: {
      id: { col: 'id', type: 'string' },
      kind: { col: 'kind', type: 'string' },
      title: { col: 'title', type: 'string' },
      body: { col: 'body', type: 'string' },
      bookingCode: { col: 'booking_code', type: 'string' },
      read: { col: 'is_read', type: 'bool' },
      channels: { col: 'channels', type: 'json' },
      createdAt: { col: 'created_at', type: 'date' },
      updatedAt: { col: 'updated_at', type: 'date' },
    },
    defaults: { title: '', body: '', bookingCode: '', read: false, channels: {} },
  },
}

const IDENT_RE = /^[a-zA-Z0-9_]+$/

function getMeta(name) {
  const meta = TABLES[name]
  if (!meta) throw new Error(`tidbStore: unknown table "${name}"`)
  return meta
}

function toSqlDate(value) {
  if (value === null || value === undefined || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toISOString().replace('T', ' ').replace('Z', '')
}

function fromSqlDate(value) {
  if (value === null || value === undefined) return null
  if (value instanceof Date) return value.toISOString()
  const raw = String(value).trim()
  if (!raw) return null
  const iso = raw.includes('T') ? raw : `${raw.replace(' ', 'T')}Z`
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? raw : date.toISOString()
}

function safeJsonParse(value) {
  if (value === null || value === undefined) return null
  if (typeof value === 'object') return value
  try {
    return JSON.parse(value)
  } catch {
    return value
  }
}

function encodeValue(type, value) {
  if (value === undefined) return null
  switch (type) {
    case 'json':
      return value === null ? null : JSON.stringify(value)
    case 'date':
      return toSqlDate(value)
    case 'bool':
      return value ? 1 : 0
    case 'number':
      return value === null || value === '' ? null : Number(value)
    default:
      return value === null ? null : String(value)
  }
}

function decodeValue(type, value) {
  if (value === null || value === undefined) return null
  switch (type) {
    case 'json':
      return safeJsonParse(value)
    case 'date':
      return fromSqlDate(value)
    case 'bool':
      return Boolean(Number(value))
    case 'number':
      return Number(value)
    default:
      return String(value)
  }
}

function rowToDoc(meta, row) {
  if (!row) return null
  const doc = {}
  for (const [jsKey, def] of Object.entries(meta.fields)) {
    if (Object.prototype.hasOwnProperty.call(row, def.col)) {
      doc[jsKey] = decodeValue(def.type, row[def.col])
    }
  }
  return doc
}

function resolveFieldExpr(meta, rawKey) {
  const key = rawKey === '_id' ? 'id' : rawKey
  if (meta.fields[key]) {
    return { expr: `\`${meta.fields[key].col}\``, type: meta.fields[key].type }
  }
  if (meta.virtualPaths?.[key]) {
    const virtual = meta.virtualPaths[key]
    return { expr: `\`${virtual.col}\``, type: virtual.type }
  }
  if (key.includes('.')) {
    const parts = key.split('.')
    const rootKey = parts.shift()
    const rootDef = meta.fields[rootKey]
    if (!rootDef || rootDef.type !== 'json') {
      throw new Error(`tidbStore: unsupported dotted path "${rawKey}" on table "${meta.table}"`)
    }
    if (!parts.every((p) => IDENT_RE.test(p))) {
      throw new Error(`tidbStore: invalid JSON path "${rawKey}"`)
    }
    const jsonPath = `$.${parts.join('.')}`
    return { expr: `JSON_UNQUOTE(JSON_EXTRACT(\`${rootDef.col}\`, '${jsonPath}'))`, type: 'string' }
  }
  throw new Error(`tidbStore: unknown field "${rawKey}" on table "${meta.table}"`)
}

function encodeConditionArg(type, value) {
  if (type === 'date') return toSqlDate(value)
  if (type === 'bool') return value ? 1 : 0
  if (type === 'number') return Number(value)
  return value === null || value === undefined ? null : String(value)
}

function escapeLike(value) {
  return String(value ?? '').replace(/[\\%_]/g, (ch) => `\\${ch}`)
}

function buildFieldCondition(meta, key, cond, params) {
  const { expr, type } = resolveFieldExpr(meta, key)

  if (cond && typeof cond === 'object' && !Array.isArray(cond) && !(cond instanceof Date)) {
    const parts = []
    for (const [op, arg] of Object.entries(cond)) {
      if (op === '$options') continue
      switch (op) {
        case '$eq':
          if (arg === null) parts.push(`${expr} IS NULL`)
          else {
            parts.push(`${expr} = ?`)
            params.push(encodeConditionArg(type, arg))
          }
          break
        case '$ne':
          if (arg === null) parts.push(`${expr} IS NOT NULL`)
          else {
            parts.push(`${expr} <> ?`)
            params.push(encodeConditionArg(type, arg))
          }
          break
        case '$gt':
          parts.push(`${expr} > ?`)
          params.push(encodeConditionArg(type, arg))
          break
        case '$gte':
          parts.push(`${expr} >= ?`)
          params.push(encodeConditionArg(type, arg))
          break
        case '$lt':
          parts.push(`${expr} < ?`)
          params.push(encodeConditionArg(type, arg))
          break
        case '$lte':
          parts.push(`${expr} <= ?`)
          params.push(encodeConditionArg(type, arg))
          break
        case '$in': {
          const list = Array.isArray(arg) ? arg : []
          if (!list.length) return '1 = 0'
          parts.push(`${expr} IN (${list.map(() => '?').join(', ')})`)
          for (const item of list) params.push(encodeConditionArg(type, item))
          break
        }
        case '$nin': {
          const list = Array.isArray(arg) ? arg : []
          if (!list.length) break
          parts.push(`${expr} NOT IN (${list.map(() => '?').join(', ')})`)
          for (const item of list) params.push(encodeConditionArg(type, item))
          break
        }
        case '$regex': {
          const pattern = escapeLike(arg)
          const caseInsensitive = String(cond.$options || '').includes('i')
          if (caseInsensitive) {
            parts.push(`LOWER(${expr}) LIKE LOWER(?) ESCAPE '\\\\'`)
            params.push(`%${pattern}%`)
          } else {
            parts.push(`${expr} LIKE ? ESCAPE '\\\\'`)
            params.push(`%${pattern}%`)
          }
          break
        }
        default:
          throw new Error(`tidbStore: unsupported operator "${op}"`)
      }
    }
    return parts.length ? `(${parts.join(' AND ')})` : '1 = 1'
  }

  if (cond === null) return `${expr} IS NULL`
  params.push(encodeConditionArg(type, cond))
  return `${expr} = ?`
}

function buildWhere(meta, filter = {}, params = []) {
  const entries = Object.entries(filter || {})
  if (!entries.length) return ''

  const clauses = []
  for (const [key, cond] of entries) {
    if (cond === undefined) continue
    if (key === '$or' && Array.isArray(cond)) {
      const sub = cond.map((item) => buildWhere(meta, item, params)).filter(Boolean)
      if (sub.length) clauses.push(`(${sub.map((s) => s.replace(/^WHERE\s+/, '')).join(' OR ')})`)
      continue
    }
    if (key === '$and' && Array.isArray(cond)) {
      const sub = cond.map((item) => buildWhere(meta, item, params)).filter(Boolean)
      if (sub.length) clauses.push(`(${sub.map((s) => s.replace(/^WHERE\s+/, '')).join(' AND ')})`)
      continue
    }
    clauses.push(buildFieldCondition(meta, key, cond, params))
  }

  return clauses.length ? `WHERE ${clauses.join(' AND ')}` : ''
}

function buildOrderBy(meta, sort) {
  if (!sort || typeof sort !== 'object') return ''
  const parts = []
  for (const [key, dir] of Object.entries(sort)) {
    const { expr } = resolveFieldExpr(meta, key)
    const order = dir === -1 || String(dir).toLowerCase() === 'desc' ? 'DESC' : 'ASC'
    parts.push(`${expr} ${order}`)
  }
  return parts.length ? `ORDER BY ${parts.join(', ')}` : ''
}

function selectColumnsFor(meta, projection) {
  if (!projection || typeof projection !== 'object') {
    return Object.values(meta.fields)
      .map((f) => `\`${f.col}\``)
      .join(', ')
  }
  const entries = Object.entries(projection)
  const isInclude = entries.some(([, v]) => Boolean(v))
  const cols = []
  for (const [jsKey, def] of Object.entries(meta.fields)) {
    if (jsKey === 'id') {
      cols.push(`\`${def.col}\``)
      continue
    }
    if (isInclude && projection[jsKey]) cols.push(`\`${def.col}\``)
    if (!isInclude && projection[jsKey] !== 0 && projection[jsKey] !== false) {
      cols.push(`\`${def.col}\``)
    }
  }
  return cols.join(', ')
}

function prepareInsertRow(meta, doc) {
  const nowIso = new Date().toISOString()
  const merged = {
    ...meta.defaults,
    ...doc,
    id: doc.id ?? doc._id ?? randomUUID(),
  }
  if (meta.fields.createdAt && !merged.createdAt) merged.createdAt = nowIso
  if (meta.fields.updatedAt && !merged.updatedAt) merged.updatedAt = nowIso

  const columns = []
  const values = []
  for (const [jsKey, def] of Object.entries(meta.fields)) {
    columns.push(`\`${def.col}\``)
    values.push(encodeValue(def.type, merged[jsKey]))
  }

  if (meta.syncColumns) {
    for (const [col, val] of Object.entries(meta.syncColumns(merged))) {
      columns.push(`\`${col}\``)
      values.push(val)
    }
  }

  return { doc: merged, columns, values }
}

const tidbStore = {
  driver: 'tidb',

  async connect() {
    getPool()
    await ensureSchema()
  },

  async find(name, filter = {}, { sort, limit, skip, projection } = {}) {
    await ensureSchema()
    const meta = getMeta(name)
    const params = []
    const selectCols = selectColumnsFor(meta, projection)
    const whereSql = buildWhere(meta, filter, params)
    const orderSql = buildOrderBy(meta, sort)

    let sql = `SELECT ${selectCols} FROM \`${meta.table}\` ${whereSql} ${orderSql}`
    const safeLimit = Number(limit)
    const safeSkip = Number(skip)
    if (Number.isFinite(safeLimit) && safeLimit > 0) {
      sql += ` LIMIT ${Math.floor(safeLimit)}`
      if (Number.isFinite(safeSkip) && safeSkip > 0) {
        sql += ` OFFSET ${Math.floor(safeSkip)}`
      }
    } else if (Number.isFinite(safeSkip) && safeSkip > 0) {
      sql += ` LIMIT 18446744073709551615 OFFSET ${Math.floor(safeSkip)}`
    }

    const [rows] = await getPool().execute(sql, params)
    return rows.map((row) => rowToDoc(meta, row))
  },

  async findOne(name, filter = {}, options = {}) {
    const [doc] = await tidbStore.find(name, filter, { ...options, limit: 1 })
    return doc ?? null
  },

  async insertOne(name, doc) {
    await ensureSchema()
    const meta = getMeta(name)
    const { doc: merged, columns, values } = prepareInsertRow(meta, doc)
    const placeholders = columns.map(() => '?').join(', ')
    const sql = `INSERT INTO \`${meta.table}\` (${columns.join(', ')}) VALUES (${placeholders})`
    await getPool().execute(sql, values)
    return tidbStore.findOne(name, { id: merged.id })
  },

  async updateOne(name, filter, update = {}) {
    await ensureSchema()
    const meta = getMeta(name)
    const existing = await tidbStore.findOne(name, filter)

    if (!existing) {
      if (update.$setOnInsert) {
        await tidbStore.insertOne(name, { ...update.$setOnInsert, ...(update.$set ?? {}) })
        return { matchedCount: 0, modifiedCount: 0 }
      }
      return { matchedCount: 0, modifiedCount: 0 }
    }

    const setClauses = []
    const params = []
    const nextState = { ...existing }

    const applySetField = (key, val) => {
      if (key.includes('.')) {
        const parts = key.split('.')
        const rootKey = parts.shift()
        const rootDef = meta.fields[rootKey]
        if (!rootDef || rootDef.type !== 'json') return
        const clone = { ...(nextState[rootKey] ?? {}) }
        let cursor = clone
        while (parts.length > 1) {
          const p = parts.shift()
          cursor[p] = { ...(cursor[p] ?? {}) }
          cursor = cursor[p]
        }
        cursor[parts[0]] = val
        nextState[rootKey] = clone
        setClauses.push(`\`${rootDef.col}\` = ?`)
        params.push(encodeValue('json', clone))
        return
      }
      const def = meta.fields[key]
      if (!def || key === 'id') return
      nextState[key] = val
      setClauses.push(`\`${def.col}\` = ?`)
      params.push(encodeValue(def.type, val))
    }

    if (update.$set) {
      for (const [key, val] of Object.entries(update.$set)) applySetField(key, val)
    }

    if (update.$inc) {
      for (const [key, delta] of Object.entries(update.$inc)) {
        const def = meta.fields[key]
        if (!def) continue
        setClauses.push(`\`${def.col}\` = \`${def.col}\` + ?`)
        params.push(Number(delta))
        nextState[key] = (Number(nextState[key]) || 0) + Number(delta)
      }
    }

    if (meta.fields.updatedAt && !update.$set?.updatedAt) {
      setClauses.push(`\`${meta.fields.updatedAt.col}\` = ?`)
      params.push(toSqlDate(new Date()))
    }

    if (meta.syncColumns && update.$set?.customer !== undefined) {
      for (const [col, val] of Object.entries(meta.syncColumns(nextState))) {
        setClauses.push(`\`${col}\` = ?`)
        params.push(val)
      }
    } else if (meta.syncColumns && Object.keys(update.$set ?? {}).some((k) => k.startsWith('customer.'))) {
      for (const [col, val] of Object.entries(meta.syncColumns(nextState))) {
        setClauses.push(`\`${col}\` = ?`)
        params.push(val)
      }
    }

    if (!setClauses.length) return { matchedCount: 1, modifiedCount: 0 }

    const sql = `UPDATE \`${meta.table}\` SET ${setClauses.join(', ')} WHERE \`id\` = ?`
    params.push(existing.id)
    const [result] = await getPool().execute(sql, params)
    return {
      matchedCount: result.affectedRows ?? 1,
      modifiedCount: result.changedRows ?? result.affectedRows ?? 1,
    }
  },

  async deleteOne(name, filter = {}) {
    await ensureSchema()
    const meta = getMeta(name)
    const params = []
    const whereSql = buildWhere(meta, filter, params)
    const sql = `DELETE FROM \`${meta.table}\` ${whereSql} LIMIT 1`
    const [result] = await getPool().execute(sql, params)
    return { deletedCount: result.affectedRows ?? 0 }
  },

  async deleteMany(name, filter = {}) {
    await ensureSchema()
    const meta = getMeta(name)
    const params = []
    const whereSql = buildWhere(meta, filter, params)
    const sql = `DELETE FROM \`${meta.table}\` ${whereSql}`
    const [result] = await getPool().execute(sql, params)
    return { deletedCount: result.affectedRows ?? 0 }
  },

  async count(name, filter = {}) {
    await ensureSchema()
    const meta = getMeta(name)
    const params = []
    const whereSql = buildWhere(meta, filter, params)
    const sql = `SELECT COUNT(*) AS cnt FROM \`${meta.table}\` ${whereSql}`
    const [rows] = await getPool().execute(sql, params)
    return Number(rows[0]?.cnt ?? 0)
  },

  async purgeExpired() {
    await ensureSchema()
    await getPool().execute('DELETE FROM `slot_locks` WHERE `expires_at` <= ?', [
      toSqlDate(new Date()),
    ])
  },
}

export default tidbStore
