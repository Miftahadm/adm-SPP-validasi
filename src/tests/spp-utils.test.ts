import { describe, expect, it } from 'vitest';
import {
  formatRupiah,
  generateReceiptNumber,
  isSafeImageUrl,
  normalizeBsiva,
  searchSppTransactions,
  terbilangRupiah,
  type SppTransactionRecord,
} from '../lib/spp-utils.ts';
import {
  hashAdminPasscode,
  issueAdminSessionToken,
  verifyAdminSessionToken,
  verifyPasscodeAgainstEnvOrClaimed,
} from '../server/auth.ts';

const SAMPLE_RECORDS: SppTransactionRecord[] = [
  {
    id: 1,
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
    syncedToSheet: true,
  },
  {
    id: 2,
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
    notes: 'Menunggu settlement',
    syncedToSheet: false,
  },
];

describe('BSIVA & Pencarian SPP Yayasan Trubus Iman', () => {
  it('menormalisasi nomor BSIVA dengan menghapus spasi dan tanda baca', () => {
    expect(normalizeBsiva(' 9001-2026 001 ')).toBe('90012026001');
  });

  it('menemukan transaksi berdasarkan nomor BSIVA persis maupun parsial', () => {
    const res = searchSppTransactions(SAMPLE_RECORDS, '9001-2026001');
    expect(res).toHaveLength(1);
    expect(res[0].studentName).toBe('Muhammad Rifqi Al-Fatih');
  });

  it('menemukan transaksi berdasarkan nama santri case-insensitive dan filter status', () => {
    const resAll = searchSppTransactions(SAMPLE_RECORDS, 'fathan', 'ALL');
    expect(resAll).toHaveLength(1);
    const resLunas = searchSppTransactions(SAMPLE_RECORDS, 'fathan', 'LUNAS');
    expect(resLunas).toHaveLength(0);
  });

  it('memformat nominal Rupiah dan terbilang bahasa Indonesia dengan akurat', () => {
    expect(formatRupiah(1450000)).toContain('1.450.000');
    expect(terbilangRupiah(1450000)).toBe('Satu Juta Empat Ratus Lima Puluh Ribu Rupiah');
    expect(generateReceiptNumber('2026-12-09', 12)).toBe('TI-SPP-20261209-0012');
  });

  it('menolak skema URL berbahaya pada aset visual admin', () => {
    expect(isSafeImageUrl('/src/assets/images/trubus_iman_logo.jpg')).toBe(true);
    expect(isSafeImageUrl('https://cdn.trubusiman.sch.id/logo.png')).toBe(true);
    expect(isSafeImageUrl('javascript:alert(1)')).toBe(false);
    expect(isSafeImageUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
  });
});

describe('Keamanan Autentikasi Admin (ENV & Scrypt)', () => {
  it('memverifikasi sandi admin menggunakan scrypt hash secara aman', () => {
    const samplePass = 'secret-trubus-test';
    const hash = hashAdminPasscode(samplePass);
    expect(verifyPasscodeAgainstEnvOrClaimed(samplePass, hash, null)).toBe(true);
    expect(verifyPasscodeAgainstEnvOrClaimed('salah', hash, null)).toBe(false);
  });

  it('memprioritaskan ADMIN_PASSWORD_HASH dari ENV di atas hash claimed database', () => {
    const envHash = hashAdminPasscode('env-override-pass');
    const claimedHash = hashAdminPasscode('claimed-pass');
    expect(verifyPasscodeAgainstEnvOrClaimed('env-override-pass', envHash, claimedHash)).toBe(true);
    expect(verifyPasscodeAgainstEnvOrClaimed('claimed-pass', envHash, claimedHash)).toBe(false);
  });

  it('menerbitkan dan memverifikasi token sesi HMAC admin dengan benar', () => {
    const token = issueAdminSessionToken('admin-passcode', 'passcode');
    const payload = verifyAdminSessionToken(token);
    expect(payload).not.toBeNull();
    expect(payload?.role).toBe('admin');
    expect(verifyAdminSessionToken(`${token}tampered`)).toBeNull();
  });
});
