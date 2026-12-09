import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  FileSpreadsheet,
  KeyRound,
  LogOut,
  Search,
  ShieldCheck,
} from 'lucide-react';
import {
  formatRupiah,
  type AppConfigPublic,
  type AppVersionRecord,
  type SppTransactionRecord,
} from './lib/spp-utils';
import { exportTransactionsToExcel } from './lib/pdf-receipt';
import { signInAdminWithGoogle, signOutFirebaseAdmin } from './lib/firebase';
import { ReceiptPreviewModal } from './components/ReceiptPreviewModal';
import { AdminDashboard } from './components/AdminDashboard';

const DEFAULT_CONFIG: AppConfigPublic = {
  id: 1,
  schoolName: 'Yayasan Trubus Iman',
  unitName: 'Pondok Pesantren & Sekolah Terpadu Trubus Iman',
  schoolAddress: 'Jl. H. Syech Abdurrahman, Tanah Grogot, Paser, Kalimantan Timur',
  logoUrl: '/src/assets/images/trubus_iman_logo_1796812784013.jpg',
  thumbnailUrl: '/src/assets/images/trubus_iman_campus_1796812786547.jpg',
  academicYear: '2025/2026',
  treasurerName: 'Ust. Ahmad Fauzi, S.E.',
  receiptFooterNote:
    'Dokumen sah ini diterbitkan secara elektronik oleh Sistem Adm SPP Yayasan Trubus Iman.',
  googleSheetId: '1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA',
  googleSheetTab: 'SPP',
};

export default function App() {
  const [config, setConfig] = useState<AppConfigPublic>(DEFAULT_CONFIG);
  const [logoImgFailed, setLogoImgFailed] = useState(false);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'LUNAS' | 'MENUNGGU' | 'CICILAN'>('ALL');
  const [records, setRecords] = useState<SppTransactionRecord[]>([]);
  const [summary, setSummary] = useState({
    totalRecords: 0,
    matchedCount: 0,
    lunasCount: 0,
    pendingCount: 0,
    totalLunasAmount: 0,
  });
  const [loadingRecords, setLoadingRecords] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [selectedTx, setSelectedTx] = useState<SppTransactionRecord | null>(null);

  // Admin auth state held strictly in React memory
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminLabel, setAdminLabel] = useState<string>('');
  const [adminStatus, setAdminStatus] = useState<{
    configured: boolean;
    mode: 'env' | 'claimed' | 'unclaimed';
  }>({ configured: true, mode: 'env' });
  const [passcodeInput, setPasscodeInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const fetchConfigAndVersions = async () => {
    try {
      const [cfgRes, verRes, authRes] = await Promise.all([
        fetch('/api/config'),
        fetch('/api/versions'),
        fetch('/api/auth/admin-status'),
      ]);
      if (cfgRes.ok) {
        const cfg = await cfgRes.json();
        setConfig(cfg);
        setLogoImgFailed(false);
        setHeroImgFailed(false);
      }
      if (verRes.ok) {
        const v = await verRes.json();
        setVersions(v.versions || []);
      }
      if (authRes.ok) {
        setAdminStatus(await authRes.json());
      }
    } catch {
      // Initial fallback values remain active
    }
  };

  const fetchSearch = async (searchText: string, filter: string) => {
    setLoadingRecords(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        q: searchText,
        status: filter,
      });
      const res = await fetch(`/api/spp/search?${params.toString()}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal memuat data SPP');
      setRecords(data.records || []);
      if (data.summary) setSummary(data.summary);
    } catch (err: any) {
      setLoadError(err.message || 'Gagal memuat data SPP.');
    } finally {
      setLoadingRecords(false);
    }
  };

  useEffect(() => {
    fetchConfigAndVersions();
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      fetchSearch(query, statusFilter);
    }, 180);
    return () => window.clearTimeout(timer);
  }, [query, statusFilter]);

  const handlePasscodeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);
    try {
      const endpoint =
        adminStatus.mode === 'unclaimed' ? '/api/auth/admin-claim' : '/api/auth/admin-login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passcode: passcodeInput }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Autentikasi gagal.');
      }
      setAdminToken(data.token);
      setAdminLabel('Administrator Yayasan');
      setPasscodeInput('');
      if (adminStatus.mode === 'unclaimed') {
        setAdminStatus({ configured: true, mode: 'claimed' });
      }
    } catch (err: any) {
      setAuthError(err.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleAdminLogin = async () => {
    setAuthError(null);
    setAuthLoading(true);
    try {
      const { email, idToken } = await signInAdminWithGoogle();
      const verifyRes = await fetch('/api/auth/firebase-session', {
        method: 'POST',
        headers: { Authorization: `Bearer ${idToken}` },
      });
      if (!verifyRes.ok) {
        throw new Error('Verifikasi akun Google Admin gagal.');
      }
      setAdminToken(idToken);
      setAdminLabel(email);
    } catch (err: any) {
      setAuthError(err.message || 'Login Google dibatalkan atau gagal.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLogout = async () => {
    setAdminToken(null);
    setAdminLabel('');
    await signOutFirebaseAdmin().catch(() => undefined);
  };

  const quickHints = useMemo(() => ['90012026001', 'Aisyah', 'SMP', 'Zaidan'], []);

  return (
    <div id="top" className="min-h-screen flex flex-col bg-[#F8FAF8] text-stone-900">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-8 px-6 py-4">
          {/* Zone 1: Single text element wordmark */}
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-emerald-950 whitespace-nowrap shrink-0"
          >
            Trubus Iman · Adm SPP
          </a>

          {/* Zone 2: 4 concise single-line text nav links */}
          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-stone-600">
            <a
              href="#cek-bsiva"
              className="hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Cek BSIVA
            </a>
            <a
              href="#alur-pembayaran"
              className="hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Alur Pembayaran
            </a>
            <a
              href="#riwayat-versi"
              className="hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Riwayat Versi
            </a>
            <a
              href="#dasbor-admin"
              className="hover:text-emerald-950 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
            >
              Panel Admin
            </a>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="shrink-0">
            {adminToken ? (
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 rounded-lg border border-stone-300 bg-white px-4 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluar Admin</span>
              </button>
            ) : (
              <a
                href="#dasbor-admin"
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3D26] transition-colors whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Masuk Admin</span>
              </a>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1">
        {/* Hero Section: 2-Column Institutional Split */}
        <section className="border-b border-stone-200 bg-white">
          <div className="mx-auto max-w-[1200px] px-6 py-10 lg:py-14">
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 items-stretch">
              <div className="flex flex-col justify-center lg:col-span-7">
                <div className="flex items-center gap-3.5">
                  {!logoImgFailed ? (
                    <img
                      src={config.logoUrl}
                      alt={`Logo ${config.schoolName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setLogoImgFailed(true)}
                      className="h-12 w-12 rounded-lg border border-stone-200 object-cover shrink-0"
                    />
                  ) : (
                    <div className="flex h-12 w-12 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 font-display text-lg font-bold text-emerald-950 shrink-0">
                      TI
                    </div>
                  )}
                  <div className="text-xs text-stone-500">
                    <span className="font-semibold text-emerald-900">{config.unitName}</span>
                    <span className="mx-1.5" aria-hidden="true">
                      ·
                    </span>
                    <span>Tahun Ajaran {config.academicYear}</span>
                  </div>
                </div>

                <h1 className="mt-5 font-display text-3xl font-semibold tracking-tight text-stone-950 sm:text-4xl lg:text-[42px] lg:leading-[1.12]">
                  Portal Administrasi & Verifikasi Pembayaran SPP
                </h1>

                <p className="mt-3 max-w-2xl text-base leading-relaxed text-stone-600">
                  Periksa status pelunasan SPP secara real-time berdasarkan{' '}
                  <strong className="font-semibold text-stone-900">Nomor BSIVA</strong> atau nama
                  santri, terhubung langsung dengan buku kas digital Yayasan Trubus Iman dan unduh
                  kwitansi PDF resmi berstempel.
                </p>

                {/* Primary Search Anchor */}
                <div className="mt-7">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
                    <input
                      type="search"
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="Cari Nomor BSIVA, Nama Santri, NIS, atau Nomor Kwitansi..."
                      aria-label="Cari Nomor BSIVA atau Nama Santri"
                      className="w-full rounded-xl border border-stone-300 bg-white py-3.5 pl-11 pr-4 text-sm text-stone-900 placeholder:text-stone-400 focus:border-emerald-800 focus:outline-none focus:ring-2 focus:ring-emerald-900/10"
                    />
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span>Coba cepat:</span>
                    {quickHints.map((hint) => (
                      <button
                        key={hint}
                        type="button"
                        onClick={() => setQuery(hint)}
                        className="font-mono text-emerald-900 underline decoration-emerald-300 underline-offset-4 hover:text-emerald-950"
                      >
                        {hint}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Right Column: Institutional Campus Media Frame */}
              <div className="lg:col-span-5">
                <div className="relative h-64 overflow-hidden rounded-xl border border-stone-200 bg-stone-100 lg:h-full lg:min-h-[340px]">
                  {!heroImgFailed ? (
                    <img
                      src={config.thumbnailUrl}
                      alt={`Kampus ${config.schoolName}`}
                      referrerPolicy="no-referrer"
                      onError={() => setHeroImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-emerald-950 to-stone-900 p-6 text-center text-white">
                      <span className="font-display text-2xl font-semibold">
                        {config.schoolName}
                      </span>
                      <span className="mt-1 text-xs text-emerald-100">{config.schoolAddress}</span>
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-stone-950/85 via-stone-950/45 to-transparent p-5 text-white">
                    <p className="text-xs font-medium text-emerald-200">
                      {config.schoolName} · {config.academicYear}
                    </p>
                    <p className="mt-0.5 text-sm font-medium">{config.schoolAddress}</p>
                  </div>
                </div>
              </div>
            </div>

            {/* Full-Width 4-Column Operational KPI Strip */}
            <div className="mt-10 grid grid-cols-2 gap-4 border-t border-stone-200 pt-8 lg:grid-cols-4">
              <div>
                <p className="text-xs font-medium text-stone-500">Total Transaksi Tercatat</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
                  {summary.totalRecords}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Pembayaran Lunas</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-emerald-900 tabular-nums">
                  {summary.lunasCount}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Nominal Terverifikasi</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-stone-900 tabular-nums">
                  {formatRupiah(summary.totalLunasAmount)}
                </p>
              </div>
              <div>
                <p className="text-xs font-medium text-stone-500">Menunggu / Cicilan</p>
                <p className="mt-1 font-mono text-2xl font-semibold text-amber-700 tabular-nums">
                  {summary.pendingCount}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Main Public Search Results Table */}
        <section id="cek-bsiva" className="mx-auto max-w-[1200px] px-6 py-12">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-2xl font-semibold text-stone-950">
                Buku Kas & Daftar Pembayaran SPP
              </h2>
              <p className="mt-1 text-sm text-stone-600">
                Menampilkan{' '}
                <span className="font-mono font-semibold text-stone-900 tabular-nums">
                  {records.length}
                </span>{' '}
                transaksi tersinkronisasi · Google Sheet ID{' '}
                <span className="font-mono text-xs text-stone-700">{config.googleSheetId}</span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              {/* Interactive Filter Tabs */}
              <div className="flex items-center gap-1 rounded-lg bg-stone-200/70 p-1">
                {(['ALL', 'LUNAS', 'MENUNGGU', 'CICILAN'] as const).map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => setStatusFilter(status)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      statusFilter === status
                        ? 'bg-white text-stone-950 shadow-xs'
                        : 'text-stone-600 hover:text-stone-950'
                    }`}
                  >
                    {status === 'ALL' ? 'Semua' : status}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => exportTransactionsToExcel(records)}
                disabled={records.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-800 hover:bg-stone-50 disabled:opacity-50 transition-colors whitespace-nowrap shrink-0"
              >
                <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-800" />
                <span>Ekspor Excel</span>
              </button>
            </div>
          </div>

          <div className="mt-6 overflow-hidden rounded-xl border border-stone-200 bg-white">
            {loadingRecords ? (
              <div className="space-y-3 p-6">
                {[1, 2, 3, 4].map((row) => (
                  <div key={row} className="h-10 animate-pulse rounded-md bg-stone-100" />
                ))}
              </div>
            ) : loadError ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-red-700">{loadError}</p>
                <button
                  type="button"
                  onClick={() => fetchSearch(query, statusFilter)}
                  className="mt-3 rounded-lg border border-stone-300 px-4 py-1.5 text-xs font-semibold text-stone-800 hover:bg-stone-50"
                >
                  Coba Muat Ulang
                </button>
              </div>
            ) : records.length === 0 ? (
              <div className="p-12 text-center">
                <p className="font-display text-lg font-medium text-stone-900">
                  Data Tidak Ditemukan
                </p>
                <p className="mt-1 text-sm text-stone-500">
                  Tidak ada catatan pembayaran SPP yang cocok dengan kata kunci &ldquo;{query}
                  &rdquo;.
                </p>
                {query && (
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setStatusFilter('ALL');
                    }}
                    className="mt-4 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3D26]"
                  >
                    Tampilkan Semua Data
                  </button>
                )}
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                      <th className="px-5 py-3">BSIVA & No. Kwitansi</th>
                      <th className="px-4 py-3">Nama Santri</th>
                      <th className="px-4 py-3">Kelas & Periode</th>
                      <th className="px-4 py-3 text-right">Nominal</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-5 py-3 text-right">Dokumen Resmi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {records.map((tx) => (
                      <tr key={tx.id} className="hover:bg-stone-50/70 transition-colors">
                        <td className="px-5 py-3.5">
                          <div className="font-mono text-xs font-semibold text-stone-950 tabular-nums">
                            {tx.bsiva}
                          </div>
                          <div className="font-mono text-[11px] text-stone-500 tabular-nums">
                            {tx.receiptNumber}
                          </div>
                        </td>
                        <td className="px-4 py-3.5">
                          <div className="font-semibold text-stone-900">{tx.studentName}</div>
                          <div className="text-xs text-stone-500">
                            NIS <span className="font-mono tabular-nums">{tx.nis}</span> ·{' '}
                            {tx.paymentMethod}
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-stone-700">
                          <div>{tx.classRoom}</div>
                          <div className="text-xs text-stone-500">
                            {tx.monthPeriod} ·{' '}
                            <span className="font-mono tabular-nums">{tx.paymentDate}</span>
                          </div>
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono font-semibold text-stone-950 tabular-nums">
                          {formatRupiah(tx.amount)}
                        </td>
                        <td className="px-4 py-3.5">
                          {tx.status === 'LUNAS' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                              <span>LUNAS</span>
                            </span>
                          ) : tx.status === 'CICILAN' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-700">
                              <Clock className="h-3.5 w-3.5 shrink-0" />
                              <span>CICILAN</span>
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-red-700">
                              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                              <span>{tx.status}</span>
                            </span>
                          )}
                        </td>
                        <td className="px-5 py-3.5 text-right">
                          <button
                            type="button"
                            onClick={() => setSelectedTx(tx)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-xs font-semibold text-stone-800 hover:border-emerald-800 hover:text-emerald-950 transition-colors whitespace-nowrap shrink-0"
                          >
                            <Eye className="h-3.5 w-3.5" />
                            <span>Kwitansi PDF</span>
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* Payment Flow Guide */}
        <section id="alur-pembayaran" className="border-t border-stone-200 bg-white py-12">
          <div className="mx-auto max-w-[1200px] px-6">
            <h2 className="font-display text-2xl font-semibold text-stone-950">
              Alur Pembayaran BSIVA & Penerbitan Kwitansi
            </h2>
            <div className="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-900">01.</p>
                <h3 className="mt-1.5 text-base font-semibold text-stone-900">
                  Transfer Melalui BSIVA Santri
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  Wali santri melakukan pembayaran SPP melalui Bank Syariah Indonesia Virtual
                  Account (BSIVA) sesuai nomor unik masing-masing santri.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-900">02.</p>
                <h3 className="mt-1.5 text-base font-semibold text-stone-900">
                  Sinkronisasi Google Sheets Dua Arah
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  Bendahara yayasan memverifikasi mutasi pada Google Sheets utama dan menyinkronkan
                  catatan ke database sistem secara terenkripsi.
                </p>
              </div>
              <div>
                <p className="font-mono text-xs font-semibold text-emerald-900">03.</p>
                <h3 className="mt-1.5 text-base font-semibold text-stone-900">
                  Unduh Kwitansi Resmi PDF
                </h3>
                <p className="mt-1.5 text-sm leading-relaxed text-stone-600">
                  Setelah berstatus LUNAS, wali santri dapat mencari nama atau nomor BSIVA dan
                  langsung mengunduh kwitansi PDF berstempel resmi yayasan.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Public Changelog (app_versions) */}
        <section id="riwayat-versi" className="border-t border-stone-200 py-12">
          <div className="mx-auto max-w-[1200px] px-6">
            <div className="flex flex-wrap items-baseline justify-between gap-4">
              <div>
                <h2 className="font-display text-2xl font-semibold text-stone-950">
                  Catatan Pembaruan Sistem
                </h2>
                <p className="mt-1 text-sm text-stone-600">
                  Riwayat rilis dan pembaruan arsitektur yang tercatat persisten di database.
                </p>
              </div>
            </div>

            <div className="mt-6 divide-y divide-stone-200 rounded-xl border border-stone-200 bg-white">
              {versions.map((ver) => (
                <div
                  key={ver.id}
                  className="flex flex-col gap-2 px-6 py-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                      <span className="font-mono font-semibold text-emerald-900">
                        v{ver.version}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{ver.changeType}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono">{ver.commitHash}</span>
                    </div>
                    <h3 className="mt-1 text-sm font-semibold text-stone-900">{ver.title}</h3>
                    <p className="mt-0.5 text-sm text-stone-600">{ver.summary}</p>
                  </div>
                  <div className="shrink-0 text-xs text-stone-500 sm:text-right">
                    <div className="font-mono tabular-nums">
                      {new Date(ver.releasedAt).toLocaleDateString('id-ID')}
                    </div>
                    <div>{ver.author}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Protected Admin Console Section */}
        <section id="dasbor-admin" className="border-t border-stone-200 bg-white py-12">
          <div className="mx-auto max-w-[1200px] px-6">
            {adminToken ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="text-xs text-stone-600">
                    Masuk sebagai{' '}
                    <span className="font-semibold text-stone-900">{adminLabel}</span>
                  </div>
                </div>
                <AdminDashboard
                  token={adminToken}
                  config={config}
                  onConfigUpdated={(updated) => setConfig(updated)}
                  onTransactionsChanged={() => fetchSearch(query, statusFilter)}
                  onVersionsChanged={() => fetchConfigAndVersions()}
                  onSessionExpired={handleLogout}
                />
              </div>
            ) : (
              <div className="mx-auto max-w-md rounded-xl border border-stone-200 bg-[#F8FAF8] p-6 sm:p-8">
                <div className="flex items-center gap-2.5 text-emerald-950">
                  <KeyRound className="h-5 w-5" />
                  <h2 className="font-display text-xl font-semibold">
                    {adminStatus.mode === 'unclaimed'
                      ? 'Aktivasi Sandi Admin Pertama Kali'
                      : 'Masuk Dasbor Admin'}
                  </h2>
                </div>
                <p className="mt-2 text-sm text-stone-600">
                  {adminStatus.mode === 'unclaimed'
                    ? 'Sandi admin belum dikonfigurasi di server. Tetapkan sandi administrator pertama Anda untuk mengaktifkan proteksi dasbor.'
                    : 'Gunakan sandi admin terenkripsi atau akun Google terotorisasi untuk mengelola transaksi SPP dan aset visual.'}
                </p>

                {authError && (
                  <div className="mt-4 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs font-medium text-red-900">
                    {authError}
                  </div>
                )}

                <form onSubmit={handlePasscodeSubmit} className="mt-5 space-y-3.5">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-700">
                      {adminStatus.mode === 'unclaimed' ? 'Buat Sandi Admin Baru' : 'Sandi Admin'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={4}
                      value={passcodeInput}
                      onChange={(e) => setPasscodeInput(e.target.value)}
                      placeholder="Masukkan sandi admin..."
                      className="w-full rounded-lg border border-stone-300 bg-white px-3.5 py-2.5 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={authLoading}
                    className="w-full rounded-lg bg-[#0F5132] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors"
                  >
                    {authLoading
                      ? 'Memverifikasi...'
                      : adminStatus.mode === 'unclaimed'
                      ? 'Simpan Sandi & Buka Konsol'
                      : 'Masuk ke Konsol Admin'}
                  </button>
                </form>

                <div className="my-5 flex items-center gap-3 text-xs text-stone-400">
                  <div className="h-px flex-1 bg-stone-200" />
                  <span>atau</span>
                  <div className="h-px flex-1 bg-stone-200" />
                </div>

                {/* Official Google Sign-In Button */}
                <button
                  type="button"
                  onClick={handleGoogleAdminLogin}
                  disabled={authLoading}
                  className="flex w-full items-center justify-center gap-3 rounded-lg border border-stone-300 bg-white px-4 py-2.5 text-sm font-medium text-stone-800 hover:bg-stone-50 disabled:opacity-60 transition-colors"
                >
                  <svg className="h-4 w-4" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-stone-200 bg-[#F8FAF8] py-8">
        <div className="mx-auto flex max-w-[1200px] flex-col items-start justify-between gap-4 px-6 text-xs text-stone-500 sm:flex-row sm:items-center">
          <div>
            <span className="font-semibold text-stone-800">{config.schoolName}</span>
            <span className="mx-2" aria-hidden="true">
              ·
            </span>
            <span>{config.unitName}</span>
          </div>
          <div className="flex items-center gap-4">
            <a href="#cek-bsiva" className="hover:text-stone-900">
              Cek BSIVA
            </a>
            <a href="#riwayat-versi" className="hover:text-stone-900">
              Changelog
            </a>
            <a href="#dasbor-admin" className="hover:text-stone-900">
              Admin
            </a>
          </div>
        </div>
      </footer>

      <ReceiptPreviewModal
        transaction={selectedTx}
        config={config}
        onClose={() => setSelectedTx(null)}
        onError={(err) => {
          fetch('/api/monitoring/report', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              source: 'pdf_export',
              severity: 'error',
              message: err.message,
              stackTrace: err.stack,
            }),
          }).catch(() => undefined);
        }}
      />
    </div>
  );
}
