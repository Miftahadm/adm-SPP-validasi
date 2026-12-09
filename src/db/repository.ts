import { desc, eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  appConfig,
  appVersions,
  errorLogs,
  sppTransactions,
  users,
} from '../db/schema.ts';
import type { AppConfigPublic, SppTransactionRecord } from '../lib/spp-utils.ts';

let seedPromise: Promise<void> | null = null;

export async function getOrCreateUser(uid: string, email: string) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, role: 'admin' })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Failed to upsert user:', error);
    throw new Error('Gagal memverifikasi profil pengguna di database.', { cause: error });
  }
}

export async function ensureInitialSeed(): Promise<void> {
  if (seedPromise) return seedPromise;

  seedPromise = (async () => {
    try {
      const existingConfig = await db.select().from(appConfig).limit(1);
      if (existingConfig.length === 0) {
        await db.insert(appConfig).values({
          schoolName: 'Yayasan Trubus Iman',
          unitName: 'Pondok Pesantren & Sekolah Terpadu Trubus Iman',
          schoolAddress: 'Jl. H. Syech Abdurrahman, Tanah Grogot, Paser, Kalimantan Timur',
          logoUrl: '/src/assets/images/trubus_iman_logo_1796812784013.jpg',
          thumbnailUrl: '/src/assets/images/trubus_iman_campus_1796812786547.jpg',
          academicYear: '2025/2026',
          treasurerName: 'Ust. Ahmad Fauzi, S.E.',
          receiptFooterNote:
            'Dokumen sah ini diterbitkan secara elektronik oleh Sistem Adm SPP Yayasan Trubus Iman.',
          googleSheetId: process.env.GOOGLE_SHEET_ID || '1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA',
          googleSheetTab: 'SPP',
        });
      }

      const existingTx = await db.select({ id: sppTransactions.id }).from(sppTransactions).limit(1);
      if (existingTx.length === 0) {
        await db.insert(sppTransactions).values([
          {
            receiptNumber: 'TI-SPP-20261201-0001',
            bsiva: '90012026001',
            studentName: 'Muhammad Rifqi Al-Fatih',
            nis: '2401001',
            classRoom: 'XII IPA 1 (SMA)',
            monthPeriod: 'Desember 2026',
            amount: 1450000,
            paymentDate: '2026-12-01',
            paymentMethod: 'BSI Virtual Account',
            status: 'LUNAS',
            notes: 'SPP & Asrama Putra',
            sheetRowNumber: 2,
            syncedToSheet: true,
          },
          {
            receiptNumber: 'TI-SPP-20261202-0002',
            bsiva: '90012026002',
            studentName: 'Aisyah Nurul Hidayah',
            nis: '2401014',
            classRoom: 'XI IPS 2 (SMA)',
            monthPeriod: 'Desember 2026',
            amount: 1450000,
            paymentDate: '2026-12-02',
            paymentMethod: 'BSI Virtual Account',
            status: 'LUNAS',
            notes: 'SPP & Asrama Putri',
            sheetRowNumber: 3,
            syncedToSheet: true,
          },
          {
            receiptNumber: 'TI-SPP-20261203-0003',
            bsiva: '90012026003',
            studentName: 'Zaidan Maulana Hakim',
            nis: '2502008',
            classRoom: 'IX-A (SMP)',
            monthPeriod: 'Desember 2026',
            amount: 1250000,
            paymentDate: '2026-12-03',
            paymentMethod: 'BSI Virtual Account',
            status: 'LUNAS',
            notes: 'SPP Bulanan Terverifikasi BSIVA',
            sheetRowNumber: 4,
            syncedToSheet: true,
          },
          {
            receiptNumber: 'TI-SPP-20261204-0004',
            bsiva: '90012026004',
            studentName: 'Siti Khadijah Azzahra',
            nis: '2502019',
            classRoom: 'VIII-B (SMP)',
            monthPeriod: 'Desember 2026',
            amount: 1250000,
            paymentDate: '2026-12-04',
            paymentMethod: 'Transfer Bank',
            status: 'LUNAS',
            notes: 'Pelunasan SPP Desember',
            sheetRowNumber: 5,
            syncedToSheet: true,
          },
          {
            receiptNumber: 'TI-SPP-20261205-0005',
            bsiva: '90012026005',
            studentName: 'Fathan Abdurrahman',
            nis: '2603005',
            classRoom: 'VI-A (SDIT)',
            monthPeriod: 'Desember 2026',
            amount: 850000,
            paymentDate: '2026-12-05',
            paymentMethod: 'BSI Virtual Account',
            status: 'MENUNGGU',
            notes: 'Menunggu konfirmasi settlement BSI',
            sheetRowNumber: 6,
            syncedToSheet: false,
          },
          {
            receiptNumber: 'TI-SPP-20261206-0006',
            bsiva: '90012026006',
            studentName: 'Nayla Rahmawati',
            nis: '2401032',
            classRoom: 'X-C (SMA)',
            monthPeriod: 'Desember 2026',
            amount: 725000,
            paymentDate: '2026-12-06',
            paymentMethod: 'Tunai Bendahara',
            status: 'CICILAN',
            notes: 'Angsuran tahap pertama 50%',
            sheetRowNumber: 7,
            syncedToSheet: false,
          },
        ]);
      }

      const existingVersions = await db.select({ id: appVersions.id }).from(appVersions).limit(1);
      if (existingVersions.length === 0) {
        await db.insert(appVersions).values([
          {
            version: '1.2.0',
            commitHash: 'a4c9f12',
            changeType: 'feat',
            title: 'Arsitektur Enam Lapis & Sinkronisasi Google Sheets',
            summary:
              'Menambahkan integrasi Google Sheets dua arah, portal pencarian BSIVA publik, generator kwitansi PDF resmi Yayasan Trubus Iman, ekspor Excel, dan panel monitoring error real-time.',
            author: 'Lead DevOps Trubus Iman',
          },
          {
            version: '1.1.0',
            commitHash: '7b2e804',
            changeType: 'security',
            title: 'Proteksi Autentikasi Admin Berbasis Scrypt & Firebase',
            summary:
              'Memindahkan kredensial admin ke environment variable dengan hashing scrypt, token bearer in-memory, serta validasi URL aset visual.',
            author: 'Lead DevOps Trubus Iman',
          },
          {
            version: '1.0.0',
            commitHash: '1d08e31',
            changeType: 'feat',
            title: 'Rilis Perdana Portal Adm SPP Yayasan Trubus Iman',
            summary:
              'Inisialisasi skema database PostgreSQL, manajemen konfigurasi visual lembaga, dan pencatatan versi otomatis.',
            author: 'Tim IT Trubus Iman',
          },
        ]);
      }
    } catch (error) {
      seedPromise = null;
      console.error('Database seed error:', error);
      throw new Error('Gagal menyiapkan data awal di database.', { cause: error });
    }
  })();

  return seedPromise;
}

export async function getPublicConfig(): Promise<AppConfigPublic> {
  await ensureInitialSeed();
  try {
    const rows = await db
      .select({
        id: appConfig.id,
        schoolName: appConfig.schoolName,
        unitName: appConfig.unitName,
        schoolAddress: appConfig.schoolAddress,
        logoUrl: appConfig.logoUrl,
        thumbnailUrl: appConfig.thumbnailUrl,
        academicYear: appConfig.academicYear,
        treasurerName: appConfig.treasurerName,
        receiptFooterNote: appConfig.receiptFooterNote,
        googleSheetId: appConfig.googleSheetId,
        googleSheetTab: appConfig.googleSheetTab,
        updatedAt: appConfig.updatedAt,
      })
      .from(appConfig)
      .limit(1);

    return rows[0];
  } catch (error) {
    console.error('Database getPublicConfig failed:', error);
    throw new Error('Gagal memuat konfigurasi aplikasi.', { cause: error });
  }
}

export async function getAdminPasscodeHash(): Promise<string | null> {
  await ensureInitialSeed();
  try {
    const rows = await db
      .select({ adminPasscodeHash: appConfig.adminPasscodeHash })
      .from(appConfig)
      .limit(1);
    return rows[0]?.adminPasscodeHash ?? null;
  } catch (error) {
    console.error('Database getAdminPasscodeHash failed:', error);
    throw new Error('Gagal memeriksa status autentikasi admin.', { cause: error });
  }
}

export async function saveClaimedAdminPasscodeHash(hash: string): Promise<boolean> {
  await ensureInitialSeed();
  try {
    const rows = await db
      .select({ id: appConfig.id, adminPasscodeHash: appConfig.adminPasscodeHash })
      .from(appConfig)
      .limit(1);
    if (!rows[0] || rows[0].adminPasscodeHash) {
      return false;
    }
    await db
      .update(appConfig)
      .set({ adminPasscodeHash: hash, updatedAt: new Date() })
      .where(eq(appConfig.id, rows[0].id));
    return true;
  } catch (error) {
    console.error('Database saveClaimedAdminPasscodeHash failed:', error);
    throw new Error('Gagal menyimpan sandi admin awal.', { cause: error });
  }
}

export async function updateAdminPasscodeHash(hash: string): Promise<void> {
  await ensureInitialSeed();
  try {
    const rows = await db.select({ id: appConfig.id }).from(appConfig).limit(1);
    if (!rows[0]) return;
    await db
      .update(appConfig)
      .set({ adminPasscodeHash: hash, updatedAt: new Date() })
      .where(eq(appConfig.id, rows[0].id));
  } catch (error) {
    console.error('Database updateAdminPasscodeHash failed:', error);
    throw new Error('Gagal memperbarui sandi admin.', { cause: error });
  }
}

export async function updateAppConfig(
  payload: Partial<{
    schoolName: string;
    unitName: string;
    schoolAddress: string;
    logoUrl: string;
    thumbnailUrl: string;
    academicYear: string;
    treasurerName: string;
    receiptFooterNote: string;
    googleSheetId: string;
    googleSheetTab: string;
  }>
): Promise<AppConfigPublic> {
  await ensureInitialSeed();
  try {
    const existing = await db.select({ id: appConfig.id }).from(appConfig).limit(1);
    const updated = await db
      .update(appConfig)
      .set({ ...payload, updatedAt: new Date() })
      .where(eq(appConfig.id, existing[0].id))
      .returning({
        id: appConfig.id,
        schoolName: appConfig.schoolName,
        unitName: appConfig.unitName,
        schoolAddress: appConfig.schoolAddress,
        logoUrl: appConfig.logoUrl,
        thumbnailUrl: appConfig.thumbnailUrl,
        academicYear: appConfig.academicYear,
        treasurerName: appConfig.treasurerName,
        receiptFooterNote: appConfig.receiptFooterNote,
        googleSheetId: appConfig.googleSheetId,
        googleSheetTab: appConfig.googleSheetTab,
        updatedAt: appConfig.updatedAt,
      });
    return updated[0];
  } catch (error) {
    console.error('Database updateAppConfig failed:', error);
    throw new Error('Gagal memperbarui konfigurasi visual lembaga.', { cause: error });
  }
}

export async function listAllTransactions(): Promise<SppTransactionRecord[]> {
  await ensureInitialSeed();
  try {
    return await db
      .select()
      .from(sppTransactions)
      .orderBy(desc(sppTransactions.paymentDate), desc(sppTransactions.id));
  } catch (error) {
    console.error('Database listAllTransactions failed:', error);
    throw new Error('Gagal memuat data transaksi SPP.', { cause: error });
  }
}

export async function createTransaction(input: {
  receiptNumber: string;
  bsiva: string;
  studentName: string;
  nis: string;
  classRoom: string;
  monthPeriod: string;
  amount: number;
  paymentDate: string;
  paymentMethod: string;
  status: string;
  notes?: string;
  sheetRowNumber?: number | null;
  syncedToSheet?: boolean;
}) {
  await ensureInitialSeed();
  try {
    const inserted = await db
      .insert(sppTransactions)
      .values({
        receiptNumber: input.receiptNumber,
        bsiva: input.bsiva,
        studentName: input.studentName,
        nis: input.nis,
        classRoom: input.classRoom,
        monthPeriod: input.monthPeriod,
        amount: input.amount,
        paymentDate: input.paymentDate,
        paymentMethod: input.paymentMethod,
        status: input.status,
        notes: input.notes || '',
        sheetRowNumber: input.sheetRowNumber ?? null,
        syncedToSheet: input.syncedToSheet ?? false,
      })
      .onConflictDoUpdate({
        target: sppTransactions.receiptNumber,
        set: {
          bsiva: input.bsiva,
          studentName: input.studentName,
          nis: input.nis,
          classRoom: input.classRoom,
          monthPeriod: input.monthPeriod,
          amount: input.amount,
          paymentDate: input.paymentDate,
          paymentMethod: input.paymentMethod,
          status: input.status,
          notes: input.notes || '',
          sheetRowNumber: input.sheetRowNumber ?? null,
          syncedToSheet: input.syncedToSheet ?? false,
          updatedAt: new Date(),
        },
      })
      .returning();
    return inserted[0];
  } catch (error) {
    console.error('Database createTransaction failed:', error);
    throw new Error('Gagal menyimpan transaksi SPP.', { cause: error });
  }
}

export async function updateTransactionById(
  id: number,
  input: Partial<{
    bsiva: string;
    studentName: string;
    nis: string;
    classRoom: string;
    monthPeriod: string;
    amount: number;
    paymentDate: string;
    paymentMethod: string;
    status: string;
    notes: string;
    syncedToSheet: boolean;
    sheetRowNumber: number | null;
  }>
) {
  try {
    const updated = await db
      .update(sppTransactions)
      .set({ ...input, updatedAt: new Date() })
      .where(eq(sppTransactions.id, id))
      .returning();
    return updated[0] || null;
  } catch (error) {
    console.error('Database updateTransactionById failed:', error);
    throw new Error('Gagal memperbarui data transaksi SPP.', { cause: error });
  }
}

export async function deleteTransactionById(id: number): Promise<boolean> {
  try {
    const deleted = await db
      .delete(sppTransactions)
      .where(eq(sppTransactions.id, id))
      .returning({ id: sppTransactions.id });
    return deleted.length > 0;
  } catch (error) {
    console.error('Database deleteTransactionById failed:', error);
    throw new Error('Gagal menghapus data transaksi SPP.', { cause: error });
  }
}

export async function listAppVersions() {
  await ensureInitialSeed();
  try {
    return await db.select().from(appVersions).orderBy(desc(appVersions.id));
  } catch (error) {
    console.error('Database listAppVersions failed:', error);
    throw new Error('Gagal memuat riwayat versi aplikasi.', { cause: error });
  }
}

export async function createAppVersion(input: {
  version: string;
  commitHash: string;
  changeType: string;
  title: string;
  summary: string;
  author: string;
}) {
  try {
    const inserted = await db.insert(appVersions).values(input).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database createAppVersion failed:', error);
    throw new Error('Gagal mencatat versi baru.', { cause: error });
  }
}

export async function listErrorLogs() {
  await ensureInitialSeed();
  try {
    return await db.select().from(errorLogs).orderBy(desc(errorLogs.id)).limit(50);
  } catch (error) {
    console.error('Database listErrorLogs failed:', error);
    throw new Error('Gagal memuat log monitoring error.', { cause: error });
  }
}

export async function insertErrorLog(input: {
  source: string;
  severity: string;
  message: string;
  stackTrace?: string;
  contextJson?: string;
  sentryEventId?: string;
  telegramNotified: boolean;
  telegramStatus: string;
}) {
  try {
    const inserted = await db.insert(errorLogs).values(input).returning();
    return inserted[0];
  } catch (error) {
    console.error('Database insertErrorLog failed:', error);
    throw new Error('Gagal menyimpan catatan error.', { cause: error });
  }
}

export async function resolveErrorLogById(id: number) {
  try {
    const updated = await db
      .update(errorLogs)
      .set({ resolved: true })
      .where(eq(errorLogs.id, id))
      .returning();
    return updated[0] || null;
  } catch (error) {
    console.error('Database resolveErrorLogById failed:', error);
    throw new Error('Gagal memperbarui status log error.', { cause: error });
  }
}
