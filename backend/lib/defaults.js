/**
 * Every value here is editable from /admin — nothing is hard-coded in the UI.
 * These are only the first-run defaults written by `npm run seed`.
 */
export const GROUND_LABELS = {
  big: 'Big Ground (65m)',
  small: 'Small Ground (52m)',
}

export const GROUNDS = ['big', 'small']

export const DEFAULT_PRICING = {
  big: { ground: 'big', weekdayMorning: 4000, weekendMorning: 4500, nightPerHour: 3000, blockHours: 3 },
  small: { ground: 'small', weekdayMorning: 3000, weekendMorning: 3500, nightPerHour: Number((7000 / 3).toFixed(4)), blockHours: 3 },
}

export const DEFAULT_SETTINGS = {
  businessName: 'BPCG – Bhadaj Patidar Cricket Ground',
  shortName: 'BPCG',
  tagline: 'Premium cricket grounds with floodlights, seating and equipment',
  phones: ['9157620242', '9825796802'],
  whatsappNumber: '', // fill in admin -> Content
  instagramHandle: '', // fill in admin -> Content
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
  nightWindow: { start: '18:00', end: '06:00' },
  morningBlockHours: 3,
  maxAdvanceDays: 60,
  slotLockMinutes: 10,
  payment: {
    onlineEnabled: true,
    mode: 'advance', // 'full' | 'advance'
    advanceType: 'fixed', // 'fixed' | 'percent'
    advanceValue: 1000,
    allowCustomerChoice: true,
    allowCashBooking: true,
    razorpayMeUrl: 'https://razorpay.me/@uditchetanbhaipatel',
    advancePaymentUrl: '',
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
