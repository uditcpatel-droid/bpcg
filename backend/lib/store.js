import mongoose from 'mongoose'
import models from './models.js'
import localStore from './localStore.js'
import { closePool, isMysqlConfigured, tidbStore } from './db/index.js'

const state = { ready: null, driver: null, driverName: null }

function normalize(doc) {
  if (!doc) return null
  const { _id, ...rest } = doc
  return { ...rest, id: _id ? String(_id) : rest.id }
}

function toObjectIdFilter(filter = {}) {
  const out = {}
  for (const [key, value] of Object.entries(filter)) {
    if (key === 'id') {
      out._id = mongoose.isValidObjectId(value) ? new mongoose.Types.ObjectId(value) : value
    } else if (key === '_id' && typeof value === 'string' && mongoose.isValidObjectId(value)) {
      out._id = new mongoose.Types.ObjectId(value)
    } else {
      out[key] = value
    }
  }
  return out
}

const mongoStore = {
  driver: 'mongodb',
  async connect() {
    if (mongoose.connection.readyState === 1) return
    await mongoose.connect(process.env.MONGODB_URI, {
      serverSelectionTimeoutMS: 8000,
      autoIndex: true,
    })
  },
  async find(name, filter = {}, { sort, limit, skip, projection } = {}) {
    const docs = await models[name]
      .find(toObjectIdFilter(filter))
      .sort(sort)
      .skip(skip ?? 0)
      .limit(limit ?? 0)
      .select(projection)
      .lean()
      .exec()
    return docs.map(normalize)
  },
  async findOne(name, filter = {}, options = {}) {
    const [doc] = await mongoStore.find(name, filter, { ...options, limit: 1 })
    return doc ?? null
  },
  async insertOne(name, doc) {
    const created = await models[name].create(doc)
    return normalize(created.toObject())
  },
  async updateOne(name, filter, update) {
    const res = await models[name].updateOne(toObjectIdFilter(filter), update, {
      upsert: Boolean(update.$setOnInsert),
    })
    return { matchedCount: res.matchedCount, modifiedCount: res.modifiedCount }
  },
  async deleteOne(name, filter) {
    const res = await models[name].deleteOne(toObjectIdFilter(filter))
    return { deletedCount: res.deletedCount }
  },
  async deleteMany(name, filter = {}) {
    const res = await models[name].deleteMany(toObjectIdFilter(filter))
    return { deletedCount: res.deletedCount }
  },
  async count(name, filter = {}) {
    return models[name].countDocuments(toObjectIdFilter(filter))
  },
  async purgeExpired() {
    await models.slotLocks.deleteMany({ expiresAt: { $lte: new Date() } })
  },
}

function resolveDriver() {
  if (isMysqlConfigured()) return tidbStore
  if (process.env.MONGODB_URI?.trim()) return mongoStore
  return localStore
}

export async function getStore() {
  const target = resolveDriver()
  if (state.driver !== target) {
    state.driver = target
    state.driverName = target.driver
    state.ready = null
  }
  if (!state.ready) {
    state.ready = state.driver.connect().catch((error) => {
      state.ready = null
      throw error
    })
  }
  await state.ready
  return state.driver
}

export function getDatabaseDriver() {
  return resolveDriver().driver
}

export function usingRealDatabase() {
  return isMysqlConfigured() || Boolean(process.env.MONGODB_URI?.trim())
}

export async function disconnectStore() {
  await closePool()
  if (mongoose.connection.readyState !== 0) await mongoose.disconnect()
  state.ready = null
}
