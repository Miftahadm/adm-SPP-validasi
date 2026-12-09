import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  createAppVersion,
  createTransaction,
  deleteTransactionById,
  getAdminPasscodeHash,
  getOrCreateUser,
  getPublicConfig,
  listAllTransactions,
  listAppVersions,
  listErrorLogs,
  resolveErrorLogById,
  saveClaimedAdminPasscodeHash,
  updateAdminPasscodeHash,
  updateAppConfig,
  updateTransactionById,
} from './src/db/repository.ts';
import {
  generateReceiptNumber,
  isSafeImageUrl,
  normalizeBsiva,
  searchSppTransactions,
} from './src/lib/spp-utils.ts';
import {
  AuthRequest,
  getAdminAuthStatus,
  hashAdminPasscode,
  issueAdminSessionToken,
  requireAdminAuth,
  verifyPasscodeAgainstEnvOrClaimed,
} from './src/server/auth.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import { getSheetDiagnostics, syncWithGoogleSheets } from './src/server/sheets.ts';
import {
  captureSystemError,
  getMonitoringConfigStatus,
  sendTelegramAlert,
} from './src/server/monitoring.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '2mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'adm-spp-trubus-iman', timestamp: new Date().toISOString() });
});

// Public configuration (branding, sheet ID, treasurer)
app.get('/api/config', async (_req, res) => {
  try {
    const config = await getPublicConfig();
    res.json(config);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memuat konfigurasi aplikasi.' });
  }
});

// Public SPP / BSIVA search
app.get('/api/spp/search', async (req, res) => {
  try {
    const q = typeof req.query.q === 'string' ? req.query.q : '';
    const status = typeof req.query.status === 'string' ? req.query.status : 'ALL';
    const allRecords = await listAllTransactions();
    const matched = searchSppTransactions(allRecords, q, status);

    const totalLunas = allRecords
      .filter((r) => r.status === 'LUNAS')
      .reduce((acc, r) => acc + r.amount, 0);

    res.json({
      records: matched,
      summary: {
        totalRecords: allRecords.length,
        matchedCount: matched.length,
        lunasCount: allRecords.filter((r) => r.status === 'LUNAS').length,
        pendingCount: allRecords.filter((r) => r.status !== 'LUNAS').length,
        totalLunasAmount: totalLunas,
      },
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal mencari data SPP.' });
  }
});

// Public Changelog (app_versions)
app.get('/api/versions', async (_req, res) => {
  try {
    const versions = await listAppVersions();
    res.json({ versions });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memuat riwayat versi.' });
  }
});

// Client-side monitoring reporter
app.post('/api/monitoring/report', async (req, res) => {
  try {
    const { source = 'client', severity = 'error', message, stackTrace, context } = req.body || {};
    if (!message || typeof message !== 'string') {
      return res.status(400).json({ error: 'Pesan error wajib diisi.' });
    }
    const validSources = ['client', 'server', 'sheets_sync', 'pdf_export'] as const;
    const validSeverities = ['fatal', 'error', 'warning'] as const;

    const log = await captureSystemError({
      source: validSources.includes(source) ? source : 'client',
      severity: validSeverities.includes(severity) ? severity : 'error',
      message: message.slice(0, 1000),
      stackTrace: typeof stackTrace === 'string' ? stackTrace.slice(0, 4000) : '',
      context: typeof context === 'object' && context !== null ? context : {},
    });
    res.status(201).json({ log });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal mencatat laporan error.' });
  }
});

// Auth status & login routes
app.get('/api/auth/admin-status', async (_req, res) => {
  try {
    const status = await getAdminAuthStatus();
    res.json(status);
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memeriksa status admin.' });
  }
});

// One-time first-run admin setup when ADMIN_PASSWORD_HASH is unset and no claimed hash exists
app.post('/api/auth/admin-claim', async (req, res) => {
  try {
    const status = await getAdminAuthStatus();
    if (status.mode !== 'unclaimed') {
      return res.status(403).json({
        error: 'Sandi admin sudah dikonfigurasi. Gunakan halaman masuk admin.',
      });
    }

    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (passcode.length < 4) {
      return res.status(400).json({ error: 'Sandi admin minimal 4 karakter.' });
    }

    const hash = hashAdminPasscode(passcode);
    const saved = await saveClaimedAdminPasscodeHash(hash);
    if (!saved) {
      return res.status(409).json({ error: 'Sandi admin sudah pernah diklaim.' });
    }

    const token = issueAdminSessionToken('admin-passcode', 'passcode');
    res.status(201).json({ token, mode: 'claimed' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal mengaktifkan sandi admin.' });
  }
});

app.post('/api/auth/admin-login', async (req, res) => {
  try {
    const passcode = typeof req.body?.passcode === 'string' ? req.body.passcode.trim() : '';
    if (!passcode) {
      return res.status(400).json({ error: 'Masukkan sandi admin terlebih dahulu.' });
    }

    const claimedHash = await getAdminPasscodeHash();
    const isValid = verifyPasscodeAgainstEnvOrClaimed(
      passcode,
      process.env.ADMIN_PASSWORD_HASH,
      claimedHash
    );

    if (!isValid) {
      return res.status(401).json({ error: 'Sandi admin tidak sesuai.' });
    }

    const token = issueAdminSessionToken('admin-passcode', 'passcode');
    res.json({ token });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal melakukan autentikasi admin.' });
  }
});

app.post('/api/auth/firebase-session', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token Firebase tidak ditemukan.' });
  }
  const idToken = authHeader.slice('Bearer '.length).trim();
  try {
    const decoded = await adminAuth.verifyIdToken(idToken);
    if (decoded.uid && decoded.email) {
      await getOrCreateUser(decoded.uid, decoded.email);
    }
    res.json({ ok: true, uid: decoded.uid, email: decoded.email });
  } catch {
    res.status(401).json({ error: 'Verifikasi token Firebase gagal.' });
  }
});

// ==============================================================================
// PROTECTED ADMIN API ROUTES
// ==============================================================================
app.get('/api/admin/me', requireAdminAuth, (req: AuthRequest, res) => {
  res.json({ authenticated: true, session: req.adminSession });
});

app.put('/api/admin/passcode', requireAdminAuth, async (req: AuthRequest, res) => {
  try {
    const status = await getAdminAuthStatus();
    if (status.mode === 'env') {
      return res.status(400).json({
        error: 'Sandi admin dikelola melalui variabel lingkungan ADMIN_PASSWORD_HASH.',
      });
    }

    const newPasscode = typeof req.body?.newPasscode === 'string' ? req.body.newPasscode.trim() : '';
    if (newPasscode.length < 4) {
      return res.status(400).json({ error: 'Sandi admin baru minimal 4 karakter.' });
    }

    const newHash = hashAdminPasscode(newPasscode);
    await updateAdminPasscodeHash(newHash);
    res.json({ ok: true, message: 'Sandi admin berhasil diperbarui.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memperbarui sandi admin.' });
  }
});

app.put('/api/admin/config', requireAdminAuth, async (req: AuthRequest, res) => {
  try {
    const body = req.body || {};
    const updates: Record<string, string> = {};

    const textFields = [
      'schoolName',
      'unitName',
      'schoolAddress',
      'academicYear',
      'treasurerName',
      'receiptFooterNote',
      'googleSheetId',
      'googleSheetTab',
    ] as const;

    for (const key of textFields) {
      if (typeof body[key] === 'string' && body[key].trim().length > 0) {
        updates[key] = body[key].trim();
      }
    }

    if (typeof body.logoUrl === 'string' && body.logoUrl.trim().length > 0) {
      if (!isSafeImageUrl(body.logoUrl)) {
        return res.status(400).json({ error: 'URL Logo harus berupa jalur lokal atau http(s) yang valid.' });
      }
      updates.logoUrl = body.logoUrl.trim();
    }

    if (typeof body.thumbnailUrl === 'string' && body.thumbnailUrl.trim().length > 0) {
      if (!isSafeImageUrl(body.thumbnailUrl)) {
        return res.status(400).json({ error: 'URL Thumbnail harus berupa jalur lokal atau http(s) yang valid.' });
      }
      updates.thumbnailUrl = body.thumbnailUrl.trim();
    }

    const updated = await updateAppConfig(updates);
    res.json({ config: updated });
  } catch (err: any) {
    await captureSystemError({
      source: 'server',
      severity: 'error',
      message: err.message || 'Gagal memperbarui konfigurasi admin',
    });
    res.status(500).json({ error: err.message || 'Gagal memperbarui konfigurasi.' });
  }
});

app.get('/api/admin/transactions', requireAdminAuth, async (_req, res) => {
  try {
    const transactions = await listAllTransactions();
    res.json({ transactions });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memuat daftar transaksi.' });
  }
});

app.post('/api/admin/transactions', requireAdminAuth, async (req, res) => {
  try {
    const {
      receiptNumber,
      bsiva,
      studentName,
      nis,
      classRoom,
      monthPeriod,
      amount,
      paymentDate,
      paymentMethod,
      status,
      notes,
    } = req.body || {};

    if (!bsiva || !studentName || !classRoom || !monthPeriod || !amount) {
      return res.status(400).json({
        error: 'BSIVA, Nama Santri, Kelas, Periode Bulan, dan Nominal wajib diisi.',
      });
    }

    const numericAmount = Number(amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      return res.status(400).json({ error: 'Nominal SPP harus lebih besar dari 0.' });
    }

    const effectiveDate =
      typeof paymentDate === 'string' && paymentDate.trim()
        ? paymentDate.trim()
        : new Date().toISOString().slice(0, 10);
    const existing = await listAllTransactions();
    const generatedReceipt =
      typeof receiptNumber === 'string' && receiptNumber.trim()
        ? receiptNumber.trim()
        : generateReceiptNumber(effectiveDate, existing.length + 1);

    const created = await createTransaction({
      receiptNumber: generatedReceipt,
      bsiva: normalizeBsiva(String(bsiva)),
      studentName: String(studentName).trim(),
      nis: String(nis || '-').trim(),
      classRoom: String(classRoom).trim(),
      monthPeriod: String(monthPeriod).trim(),
      amount: Math.round(numericAmount),
      paymentDate: effectiveDate,
      paymentMethod: String(paymentMethod || 'BSI Virtual Account').trim(),
      status: String(status || 'LUNAS').trim().toUpperCase(),
      notes: String(notes || '').trim(),
      syncedToSheet: false,
    });

    res.status(201).json({ transaction: created });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal menambahkan transaksi SPP.' });
  }
});

app.put('/api/admin/transactions/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID transaksi tidak valid.' });
    }

    const body = req.body || {};
    const updates: Record<string, unknown> = { syncedToSheet: false };
    if (typeof body.bsiva === 'string') updates.bsiva = normalizeBsiva(body.bsiva);
    if (typeof body.studentName === 'string') updates.studentName = body.studentName.trim();
    if (typeof body.nis === 'string') updates.nis = body.nis.trim();
    if (typeof body.classRoom === 'string') updates.classRoom = body.classRoom.trim();
    if (typeof body.monthPeriod === 'string') updates.monthPeriod = body.monthPeriod.trim();
    if (body.amount !== undefined) updates.amount = Math.round(Number(body.amount));
    if (typeof body.paymentDate === 'string') updates.paymentDate = body.paymentDate.trim();
    if (typeof body.paymentMethod === 'string') updates.paymentMethod = body.paymentMethod.trim();
    if (typeof body.status === 'string') updates.status = body.status.trim().toUpperCase();
    if (typeof body.notes === 'string') updates.notes = body.notes.trim();

    const updated = await updateTransactionById(id, updates);
    if (!updated) {
      return res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    }
    res.json({ transaction: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memperbarui transaksi.' });
  }
});

app.delete('/api/admin/transactions/:id', requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID transaksi tidak valid.' });
    }
    const deleted = await deleteTransactionById(id);
    if (!deleted) {
      return res.status(404).json({ error: 'Transaksi tidak ditemukan.' });
    }
    res.json({ deleted: true });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal menghapus transaksi.' });
  }
});

app.post('/api/admin/transactions/import', requireAdminAuth, async (req, res) => {
  try {
    const rows = Array.isArray(req.body?.rows) ? req.body.rows : [];
    if (rows.length === 0) {
      return res.status(400).json({ error: 'Tidak ada baris data yang valid untuk diimpor.' });
    }

    let importedCount = 0;
    const baseDate = new Date().toISOString().slice(0, 10);
    const existing = await listAllTransactions();
    let seq = existing.length + 1;

    for (const row of rows.slice(0, 200)) {
      const bsiva = normalizeBsiva(String(row.bsiva || row.BSIVA || ''));
      const studentName = String(row.studentName || row['Nama Santri'] || row.Nama || '').trim();
      const amount = Number(String(row.amount || row.Nominal || '0').replace(/[^0-9]/g, ''));
      if (!bsiva || !studentName || !Number.isFinite(amount) || amount <= 0) continue;

      const receiptNumber =
        String(row.receiptNumber || row['No Kwitansi'] || '').trim() ||
        generateReceiptNumber(baseDate, seq++);

      await createTransaction({
        receiptNumber,
        bsiva,
        studentName,
        nis: String(row.nis || row.NIS || '-').trim(),
        classRoom: String(row.classRoom || row.Kelas || '-').trim(),
        monthPeriod: String(row.monthPeriod || row.Bulan || 'Desember 2026').trim(),
        amount,
        paymentDate: String(row.paymentDate || row.Tanggal || baseDate).trim(),
        paymentMethod: String(row.paymentMethod || row.Metode || 'BSI Virtual Account').trim(),
        status: String(row.status || row.Status || 'LUNAS').trim().toUpperCase(),
        notes: String(row.notes || row.Keterangan || 'Impor Excel').trim(),
        syncedToSheet: false,
      });
      importedCount++;
    }

    res.status(201).json({ importedCount });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal mengimpor data transaksi.' });
  }
});

// Google Sheets Sync & Diagnostics
app.get('/api/admin/sheets/status', requireAdminAuth, (_req, res) => {
  res.json(getSheetDiagnostics());
});

app.post('/api/admin/sheets/sync', requireAdminAuth, async (_req, res) => {
  try {
    const result = await syncWithGoogleSheets();
    res.json(result);
  } catch (err: any) {
    await captureSystemError({
      source: 'sheets_sync',
      severity: 'error',
      message: err.message || 'Sinkronisasi Google Sheets gagal',
    });
    res.status(502).json({ error: err.message || 'Gagal melakukan sinkronisasi Google Sheets.' });
  }
});

// Changelog management
app.post('/api/admin/versions', requireAdminAuth, async (req, res) => {
  try {
    const { version, commitHash, changeType, title, summary, author } = req.body || {};
    if (!version || !title || !summary) {
      return res.status(400).json({ error: 'Versi, judul, dan ringkasan perubahan wajib diisi.' });
    }
    const created = await createAppVersion({
      version: String(version).trim(),
      commitHash: String(commitHash || 'HEAD').trim(),
      changeType: String(changeType || 'feat').trim(),
      title: String(title).trim(),
      summary: String(summary).trim(),
      author: String(author || 'Admin Trubus Iman').trim(),
    });

    await sendTelegramAlert(
      `Rilis Versi ${created.version}`,
      `${created.title} — ${created.summary}`,
      'info'
    );

    res.status(201).json({ version: created });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal mencatat versi baru.' });
  }
});

// Monitoring console endpoints
app.get('/api/admin/monitoring', requireAdminAuth, async (_req, res) => {
  try {
    const logs = await listErrorLogs();
    res.json({
      logs,
      status: getMonitoringConfigStatus(),
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal memuat data monitoring.' });
  }
});

app.post('/api/admin/monitoring/test-telegram', requireAdminAuth, async (_req, res) => {
  const result = await sendTelegramAlert(
    'Uji Koneksi Monitoring Berhasil',
    'Webhook Bot Telegram Adm SPP Yayasan Trubus Iman aktif dan terhubung.',
    'info'
  );
  const log = await captureSystemError({
    source: 'server',
    severity: 'warning',
    message: 'Uji coba pengiriman notifikasi Telegram & pelacakan Sentry oleh Admin.',
    context: { telegramTestStatus: result.status },
  });
  res.json({ telegram: result, log });
});

app.patch('/api/admin/monitoring/:id/resolve', requireAdminAuth, async (req, res) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      return res.status(400).json({ error: 'ID log tidak valid.' });
    }
    const resolved = await resolveErrorLogById(id);
    if (!resolved) {
      return res.status(404).json({ error: 'Log tidak ditemukan.' });
    }
    res.json({ log: resolved });
  } catch (err: any) {
    res.status(500).json({ error: err.message || 'Gagal menyelesaikan log.' });
  }
});

// Global error capture middleware
app.use(
  async (
    err: Error,
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    console.error('Unhandled server error:', err);
    await captureSystemError({
      source: 'server',
      severity: 'fatal',
      message: err.message || 'Internal Server Error',
      stackTrace: err.stack,
    }).catch(() => undefined);
    res.status(500).json({ error: 'Terjadi kesalahan internal server.' });
  }
);

async function startServer() {
  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Adm SPP Yayasan Trubus Iman running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
