import { getPool, getSchemaState } from './client.js'
import { getMysqlConfig } from './config.js'

/**
 * Idempotent TiDB / MySQL schema definitions for all BPCG collections.
 * Avoids MySQL/TiDB reserved words (e.g., `key`, `order`, `read`) in SQL
 * column names; mapping to app JS property names happens in tidbStore.js.
 */
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS bookings (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    booking_code VARCHAR(64) NOT NULL,
    date VARCHAR(10) NOT NULL,
    ground VARCHAR(32) NOT NULL,
    session VARCHAR(32) NOT NULL,
    start_time VARCHAR(8) NOT NULL,
    end_time VARCHAR(8) NOT NULL,
    hours DOUBLE NOT NULL,
    block_hours DOUBLE NULL,
    customer_phone VARCHAR(32) NOT NULL DEFAULT '',
    customer_name VARCHAR(255) NOT NULL DEFAULT '',
    customer JSON NOT NULL,
    pricing_snapshot JSON NOT NULL,
    total_amount DOUBLE NOT NULL,
    amount_due_now DOUBLE NOT NULL,
    amount_paid DOUBLE NOT NULL DEFAULT 0,
    payment_mode VARCHAR(32) NOT NULL DEFAULT 'online',
    payment_status VARCHAR(32) NOT NULL DEFAULT 'pending',
    razorpay JSON NULL,
    status VARCHAR(32) NOT NULL DEFAULT 'pending',
    source VARCHAR(32) NOT NULL DEFAULT 'online',
    cancel_reason TEXT NULL,
    remarks TEXT NULL,
    slot_token VARCHAR(128) NULL,
    expires_at DATETIME(3) NULL,
    notified_at DATETIME(3) NULL,
    reminder_sent TINYINT(1) NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY uniq_booking_code (booking_code),
    KEY idx_bookings_date_ground_status (date, ground, status),
    KEY idx_bookings_customer_phone (customer_phone),
    KEY idx_bookings_payment_status (payment_status),
    KEY idx_bookings_status (status),
    KEY idx_bookings_slot_token (slot_token)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS slot_locks (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    lock_key VARCHAR(191) NOT NULL,
    ground VARCHAR(32) NOT NULL,
    date VARCHAR(10) NOT NULL,
    start_time VARCHAR(8) NOT NULL,
    end_time VARCHAR(8) NOT NULL,
    slot_token VARCHAR(128) NOT NULL,
    expires_at DATETIME(3) NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY uniq_slot_lock_key (lock_key),
    KEY idx_slot_locks_ground_date (ground, date),
    KEY idx_slot_locks_slot_token (slot_token),
    KEY idx_slot_locks_expires_at (expires_at)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS pricing (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    ground VARCHAR(32) NOT NULL,
    weekday_morning DOUBLE NOT NULL,
    weekend_morning DOUBLE NOT NULL,
    night_per_hour DOUBLE NOT NULL,
    block_hours DOUBLE NOT NULL DEFAULT 3,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY uniq_pricing_ground (ground)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS special_rates (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    date VARCHAR(10) NOT NULL,
    ground VARCHAR(32) NOT NULL DEFAULT 'both',
    label VARCHAR(255) NOT NULL DEFAULT 'Special date',
    morning DOUBLE NULL,
    night_per_hour DOUBLE NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    KEY idx_special_rates_date_ground (date, ground)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS settings (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    setting_key VARCHAR(64) NOT NULL,
    value JSON NOT NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY uniq_settings_key (setting_key)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS photos (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    url TEXT NOT NULL,
    caption VARCHAR(255) NOT NULL DEFAULT '',
    ground VARCHAR(32) NOT NULL DEFAULT 'any',
    sort_order INT NOT NULL DEFAULT 0,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS blocked_slots (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    date VARCHAR(10) NOT NULL,
    ground VARCHAR(32) NOT NULL,
    session VARCHAR(32) NOT NULL DEFAULT 'any',
    start_time VARCHAR(8) NOT NULL DEFAULT '00:00',
    end_time VARCHAR(8) NOT NULL DEFAULT '24:00',
    reason VARCHAR(255) NOT NULL DEFAULT 'Unavailable',
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    KEY idx_blocked_slots_date_ground (date, ground)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS customers (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    phone VARCHAR(32) NOT NULL,
    name VARCHAR(255) NOT NULL DEFAULT '',
    email VARCHAR(255) NOT NULL DEFAULT '',
    booking_count INT NOT NULL DEFAULT 0,
    last_booking_at DATETIME(3) NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    UNIQUE KEY uniq_customers_phone (phone)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,

  `CREATE TABLE IF NOT EXISTS notifications (
    id VARCHAR(64) NOT NULL PRIMARY KEY,
    kind VARCHAR(64) NOT NULL,
    title VARCHAR(255) NOT NULL DEFAULT '',
    body TEXT NULL,
    booking_code VARCHAR(64) NOT NULL DEFAULT '',
    is_read TINYINT(1) NOT NULL DEFAULT 0,
    channels JSON NULL,
    created_at DATETIME(3) NOT NULL,
    updated_at DATETIME(3) NOT NULL,
    KEY idx_notifications_created_at (created_at),
    KEY idx_notifications_is_read (is_read)
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci`,
]

export async function runSchemaInit() {
  const cfg = getMysqlConfig()
  const pool = getPool()

  for (const statement of SCHEMA_STATEMENTS) {
    try {
      await pool.query(statement)
    } catch (error) {
      if (['sys', 'mysql', 'information_schema', 'performance_schema'].includes(cfg.database.toLowerCase())) {
        throw new Error(
          `Cannot create tables in TiDB system database "${cfg.database}". Create or select an app database (for example "bpcg" or "test") and set TIDB_DATABASE accordingly. Original error: ${error.message}`,
        )
      }
      throw error
    }
  }
}

export async function ensureSchema() {
  const state = getSchemaState()
  if (!state.schemaReady) {
    state.schemaReady = runSchemaInit().catch((error) => {
      state.schemaReady = null
      throw error
    })
  }
  await state.schemaReady
}
