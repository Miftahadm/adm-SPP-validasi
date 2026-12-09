import { relations } from 'drizzle-orm';
import { boolean, integer, pgTable, serial, text, timestamp } from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  role: text('role').notNull().default('admin'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const appConfig = pgTable('app_config', {
  id: serial('id').primaryKey(),
  schoolName: text('school_name').notNull().default('Yayasan Trubus Iman'),
  unitName: text('unit_name').notNull().default('Pondok Pesantren & Sekolah Terpadu Trubus Iman'),
  schoolAddress: text('school_address').notNull().default('Jl. H. Syech Abdurrahman, Tanah Grogot, Paser, Kalimantan Timur'),
  logoUrl: text('logo_url').notNull().default('/src/assets/images/trubus_iman_logo_1796812784013.jpg'),
  thumbnailUrl: text('thumbnail_url').notNull().default('/src/assets/images/trubus_iman_campus_1796812786547.jpg'),
  academicYear: text('academic_year').notNull().default('2025/2026'),
  treasurerName: text('treasurer_name').notNull().default('Ust. Ahmad Fauzi, S.E.'),
  receiptFooterNote: text('receipt_footer_note').notNull().default('Dokumen sah ini diterbitkan secara elektronik oleh Sistem Adm SPP Yayasan Trubus Iman.'),
  googleSheetId: text('google_sheet_id').notNull().default('1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA'),
  googleSheetTab: text('google_sheet_tab').notNull().default('SPP'),
  adminPasscodeHash: text('admin_passcode_hash'),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const sppTransactions = pgTable('spp_transactions', {
  id: serial('id').primaryKey(),
  receiptNumber: text('receipt_number').notNull().unique(),
  bsiva: text('bsiva').notNull(),
  studentName: text('student_name').notNull(),
  nis: text('nis').notNull(),
  classRoom: text('class_room').notNull(),
  monthPeriod: text('month_period').notNull(),
  amount: integer('amount').notNull(),
  paymentDate: text('payment_date').notNull(),
  paymentMethod: text('payment_method').notNull().default('BSI Virtual Account'),
  status: text('status').notNull().default('LUNAS'),
  notes: text('notes').default(''),
  sheetRowNumber: integer('sheet_row_number'),
  syncedToSheet: boolean('synced_to_sheet').notNull().default(false),
  createdByUserId: integer('created_by_user_id').references(() => users.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
  updatedAt: timestamp('updated_at').defaultNow().notNull(),
});

export const appVersions = pgTable('app_versions', {
  id: serial('id').primaryKey(),
  version: text('version').notNull(),
  commitHash: text('commit_hash').notNull().default('HEAD'),
  changeType: text('change_type').notNull().default('feat'),
  title: text('title').notNull(),
  summary: text('summary').notNull(),
  author: text('author').notNull().default('Tim DevOps Trubus Iman'),
  releasedAt: timestamp('released_at').defaultNow().notNull(),
});

export const errorLogs = pgTable('error_logs', {
  id: serial('id').primaryKey(),
  source: text('source').notNull().default('server'),
  severity: text('severity').notNull().default('error'),
  message: text('message').notNull(),
  stackTrace: text('stack_trace').default(''),
  contextJson: text('context_json').default('{}'),
  sentryEventId: text('sentry_event_id').default(''),
  telegramNotified: boolean('telegram_notified').notNull().default(false),
  telegramStatus: text('telegram_status').default('not_configured'),
  resolved: boolean('resolved').notNull().default(false),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  transactions: many(sppTransactions),
}));

export const sppTransactionsRelations = relations(sppTransactions, ({ one }) => ({
  createdBy: one(users, {
    fields: [sppTransactions.createdByUserId],
    references: [users.id],
  }),
}));
