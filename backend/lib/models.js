import mongoose from 'mongoose'

const { Schema, model } = mongoose

const opts = { versionKey: false }
const now = () => new Date()

const BookingSchema = new Schema(
  {
    bookingCode: { type: String, required: true, unique: true, index: true },
    date: { type: String, required: true, index: true }, // YYYY-MM-DD (IST ground date)
    ground: { type: String, required: true }, // 'big' | 'small'
    session: { type: String, required: true }, // 'morning' | 'night'
    startTime: { type: String, required: true }, // HH:MM (24h, IST)
    endTime: { type: String, required: true },
    hours: { type: Number, required: true },
    blockHours: { type: Number, default: null },
    customer: {
      name: { type: String, required: true },
      phone: { type: String, required: true, index: true },
      email: { type: String, default: '' },
      notes: { type: String, default: '' },
    },
    pricingSnapshot: { type: Schema.Types.Mixed, required: true },
    totalAmount: { type: Number, required: true },
    amountDueNow: { type: Number, required: true },
    amountPaid: { type: Number, default: 0 },
    paymentMode: { type: String, default: 'online' }, // 'online' | 'cash' | 'offline'
    paymentStatus: { type: String, default: 'pending', index: true }, // pending|paid|failed|refunded
    razorpay: {
      orderId: { type: String, default: null },
      paymentId: { type: String, default: null },
      signatureId: { type: String, default: null },
    },
    status: { type: String, default: 'pending', index: true }, // pending|confirmed|cancelled|cancel_requested|completed
    source: { type: String, default: 'online' }, // online|admin|walk_in|phone
    cancelReason: { type: String, default: '' },
    remarks: { type: String, default: '' },
    slotToken: { type: String, default: null, index: true },
    expiresAt: { type: Date, default: null },
    notifiedAt: { type: Date, default: null },
    reminderSent: { type: Boolean, default: false },
    createdAt: { type: Date, default: now },
    updatedAt: { type: Date, default: now },
  },
  opts,
)

BookingSchema.index({ date: 1, ground: 1, status: 1 })

const SlotLockSchema = new Schema(
  {
    key: { type: String, required: true, unique: true }, // `${ground}|${date}|${start}|${end}`
    ground: { type: String, required: true },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    slotToken: { type: String, required: true },
    expiresAt: { type: Date, required: true },
    createdAt: { type: Date, default: now },
  },
  opts,
)
// TTL index: MongoDB removes the lock by itself, so an abandoned payment frees the slot.
SlotLockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

const PricingSchema = new Schema(
  {
    ground: { type: String, required: true, unique: true },
    weekdayMorning: { type: Number, required: true },
    weekendMorning: { type: Number, required: true },
    nightPerHour: { type: Number, required: true },
    blockHours: { type: Number, default: 3 },
    updatedAt: { type: Date, default: now },
  },
  opts,
)

const SpecialRateSchema = new Schema(
  {
    date: { type: String, required: true }, // YYYY-MM-DD
    ground: { type: String, default: 'both' }, // big | small | both
    label: { type: String, default: 'Special date' },
    morning: { type: Number, default: null }, // overrides weekday/weekend morning price
    nightPerHour: { type: Number, default: null },
    createdAt: { type: Date, default: now },
  },
  opts,
)
SpecialRateSchema.index({ date: 1, ground: 1 })

const SettingsSchema = new Schema(
  {
    key: { type: String, default: 'site', unique: true },
    value: { type: Schema.Types.Mixed, required: true },
    updatedAt: { type: Date, default: now },
  },
  opts,
)

const PhotoSchema = new Schema(
  {
    url: { type: String, required: true },
    caption: { type: String, default: '' },
    ground: { type: String, default: 'any' },
    order: { type: Number, default: 0 },
    createdAt: { type: Date, default: now },
  },
  opts,
)

const BlockedSlotSchema = new Schema(
  {
    date: { type: String, required: true },
    ground: { type: String, required: true },
    session: { type: String, default: 'any' }, // morning | night | any
    startTime: { type: String, default: '00:00' },
    endTime: { type: String, default: '24:00' },
    reason: { type: String, default: 'Unavailable' },
    createdAt: { type: Date, default: now },
  },
  opts,
)
BlockedSlotSchema.index({ date: 1, ground: 1 })

const CustomerSchema = new Schema(
  {
    phone: { type: String, required: true, unique: true },
    name: { type: String, default: '' },
    email: { type: String, default: '' },
    bookingCount: { type: Number, default: 0 },
    lastBookingAt: { type: Date, default: null },
    createdAt: { type: Date, default: now },
  },
  opts,
)

const NotificationSchema = new Schema(
  {
    kind: { type: String, required: true }, // booking_confirmed | payment_failed | cancellation_request
    title: { type: String, default: '' },
    body: { type: String, default: '' },
    bookingCode: { type: String, default: '' },
    read: { type: Boolean, default: false },
    channels: { type: Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: now },
  },
  opts,
)

const models = {
  bookings: mongoose.models.Booking || model('Booking', BookingSchema, 'bookings'),
  slotLocks: mongoose.models.SlotLock || model('SlotLock', SlotLockSchema, 'slotLocks'),
  pricing: mongoose.models.Pricing || model('Pricing', PricingSchema, 'pricing'),
  specialRates:
    mongoose.models.SpecialRate || model('SpecialRate', SpecialRateSchema, 'specialRates'),
  settings: mongoose.models.Setting || model('Setting', SettingsSchema, 'settings'),
  photos: mongoose.models.Photo || model('Photo', PhotoSchema, 'photos'),
  blockedSlots:
    mongoose.models.BlockedSlot || model('BlockedSlot', BlockedSlotSchema, 'blockedSlots'),
  customers: mongoose.models.Customer || model('Customer', CustomerSchema, 'customers'),
  notifications:
    mongoose.models.Notification || model('Notification', NotificationSchema, 'notifications'),
}

export default models
