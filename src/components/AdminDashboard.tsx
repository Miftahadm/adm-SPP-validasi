import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Check,
  CheckCircle2,
  Database,
  Download,
  FileSpreadsheet,
  GitCommit,
  Image as ImageIcon,
  Plus,
  RefreshCw,
  Send,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  formatRupiah,
  type AppConfigPublic,
  type AppVersionRecord,
  type ErrorLogRecord,
  type SppTransactionRecord,
} from '../lib/spp-utils';
import { exportTransactionsToExcel, parseExcelFileToRows } from '../lib/pdf-receipt';

interface AdminDashboardProps {
  token: string;
  config: AppConfigPublic;
  onConfigUpdated: (updated: AppConfigPublic) => void;
  onTransactionsChanged: () => void;
  onVersionsChanged: () => void;
  onSessionExpired: () => void;
}

type AdminTab = 'transactions' | 'branding' | 'monitoring' | 'changelog';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  token,
  config,
  onConfigUpdated,
  onTransactionsChanged,
  onVersionsChanged,
  onSessionExpired,
}) => {
  const [activeTab, setActiveTab] = useState<AdminTab>('transactions');
  const [transactions, setTransactions] = useState<SppTransactionRecord[]>([]);
  const [errorLogs, setErrorLogs] = useState<ErrorLogRecord[]>([]);
  const [versions, setVersions] = useState<AppVersionRecord[]>([]);
  const [monitoringStatus, setMonitoringStatus] = useState<{
    sentryConfigured: boolean;
    telegramConfigured: boolean;
  }>({ sentryConfigured: false, telegramConfigured: false });
  const [sheetDiag, setSheetDiag] = useState<{
    serviceAccountConfigured: boolean;
    serviceAccountEmail: string | null;
    defaultSheetId: string;
  } | null>(null);

  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [savingConfig, setSavingConfig] = useState(false);
  const [testingTelegram, setTestingTelegram] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // New transaction form state
  const [txForm, setTxForm] = useState({
    bsiva: '',
    studentName: '',
    nis: '',
    classRoom: '',
    monthPeriod: 'Desember 2026',
    amount: '1450000',
    paymentDate: new Date().toISOString().slice(0, 10),
    paymentMethod: 'BSI Virtual Account',
    status: 'LUNAS',
    notes: '',
  });
  const [submittingTx, setSubmittingTx] = useState(false);

  // Branding/Config form state
  const [cfgForm, setCfgForm] = useState({
    schoolName: config.schoolName,
    unitName: config.unitName,
    schoolAddress: config.schoolAddress,
    logoUrl: config.logoUrl,
    thumbnailUrl: config.thumbnailUrl,
    academicYear: config.academicYear,
    treasurerName: config.treasurerName,
    receiptFooterNote: config.receiptFooterNote,
    googleSheetId: config.googleSheetId,
    googleSheetTab: config.googleSheetTab,
  });

  // Changelog form state
  const [verForm, setVerForm] = useState({
    version: '1.2.1',
    commitHash: 'main',
    changeType: 'feat',
    title: '',
    summary: '',
    author: 'Admin Trubus Iman',
  });
  const [submittingVer, setSubmittingVer] = useState(false);

  useEffect(() => {
    setCfgForm({
      schoolName: config.schoolName,
      unitName: config.unitName,
      schoolAddress: config.schoolAddress,
      logoUrl: config.logoUrl,
      thumbnailUrl: config.thumbnailUrl,
      academicYear: config.academicYear,
      treasurerName: config.treasurerName,
      receiptFooterNote: config.receiptFooterNote,
      googleSheetId: config.googleSheetId,
      googleSheetTab: config.googleSheetTab,
    });
  }, [config]);

  const authFetch = async (url: string, options: RequestInit = {}) => {
    const res = await fetch(url, {
      ...options,
      headers: {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    if (res.status === 401) {
      onSessionExpired();
      throw new Error('Sesi admin berakhir. Silakan masuk kembali.');
    }
    return res;
  };

  const loadAdminData = async () => {
    try {
      const [txRes, sheetRes, monRes, verRes] = await Promise.all([
        authFetch('/api/admin/transactions'),
        authFetch('/api/admin/sheets/status'),
        authFetch('/api/admin/monitoring'),
        fetch('/api/versions'),
      ]);

      if (txRes.ok) {
        const data = await txRes.json();
        setTransactions(data.transactions || []);
      }
      if (sheetRes.ok) {
        setSheetDiag(await sheetRes.json());
      }
      if (monRes.ok) {
        const m = await monRes.json();
        setErrorLogs(m.logs || []);
        setMonitoringStatus(m.status || { sentryConfigured: false, telegramConfigured: false });
      }
      if (verRes.ok) {
        const v = await verRes.json();
        setVersions(v.versions || []);
      }
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message || 'Gagal memuat data admin.' });
    }
  };

  useEffect(() => {
    loadAdminData();
  }, [token]);

  const handleSyncSheets = async () => {
    setSyncing(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/sheets/sync', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Sinkronisasi gagal');
      setNotice({ type: 'success', text: data.message });
      await loadAdminData();
      onTransactionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSyncing(false);
    }
  };

  const handleCreateTransaction = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingTx(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...txForm,
          amount: Number(txForm.amount),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan transaksi');
      setNotice({
        type: 'success',
        text: `Transaksi ${data.transaction.receiptNumber} berhasil ditambahkan.`,
      });
      setTxForm((prev) => ({
        ...prev,
        bsiva: '',
        studentName: '',
        nis: '',
        classRoom: '',
        notes: '',
      }));
      await loadAdminData();
      onTransactionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSubmittingTx(false);
    }
  };

  const handleDeleteTransaction = async (id: number, receiptNumber: string) => {
    setNotice(null);
    try {
      const res = await authFetch(`/api/admin/transactions/${id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Gagal menghapus transaksi');
      }
      setNotice({ type: 'success', text: `Transaksi ${receiptNumber} dihapus.` });
      await loadAdminData();
      onTransactionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleToggleStatus = async (tx: SppTransactionRecord) => {
    const nextStatus = tx.status === 'LUNAS' ? 'MENUNGGU' : 'LUNAS';
    try {
      const res = await authFetch(`/api/admin/transactions/${tx.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      if (!res.ok) throw new Error('Gagal mengubah status pembayaran.');
      await loadAdminData();
      onTransactionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleImportExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setNotice(null);
    try {
      const rows = await parseExcelFileToRows(file);
      const res = await authFetch('/api/admin/transactions/import', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rows }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mengimpor file Excel');
      setNotice({
        type: 'success',
        text: `${data.importedCount} baris transaksi berhasil diimpor dari Excel.`,
      });
      await loadAdminData();
      onTransactionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/config', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(cfgForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menyimpan konfigurasi');
      onConfigUpdated(data.config);
      setNotice({ type: 'success', text: 'Identitas visual & pengaturan lembaga disimpan.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleTestTelegram = async () => {
    setTestingTelegram(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/monitoring/test-telegram', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal menguji Telegram webhook');
      setNotice({
        type: 'success',
        text: data.telegram?.sent
          ? 'Pesan uji coba berhasil dikirim ke grup Telegram Admin.'
          : `Event monitoring tercatat (${data.telegram?.status || 'telegram_not_configured'}).`,
      });
      await loadAdminData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setTestingTelegram(false);
    }
  };

  const handleSimulateClientError = async () => {
    try {
      await fetch('/api/monitoring/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          source: 'client',
          severity: 'error',
          message: 'Simulasi uji tangkap error dari Dasbor Monitoring Admin',
          stackTrace: 'Error: Simulated diagnostic check at AdminDashboard.tsx',
        }),
      });
      await loadAdminData();
      setNotice({ type: 'success', text: 'Simulasi error berhasil direkam ke tabel monitoring.' });
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleResolveLog = async (id: number) => {
    try {
      const res = await authFetch(`/api/admin/monitoring/${id}/resolve`, { method: 'PATCH' });
      if (!res.ok) throw new Error('Gagal memperbarui status log');
      await loadAdminData();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    }
  };

  const handleCreateVersion = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingVer(true);
    setNotice(null);
    try {
      const res = await authFetch('/api/admin/versions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(verForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Gagal mencatat versi');
      setVerForm((prev) => ({ ...prev, title: '', summary: '' }));
      setNotice({ type: 'success', text: `Versi ${data.version.version} berhasil dipublikasikan.` });
      await loadAdminData();
      onVersionsChanged();
    } catch (err: any) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setSubmittingVer(false);
    }
  };

  return (
    <div className="rounded-xl border border-stone-200 bg-white">
      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-stone-200 px-6 py-4">
        <div>
          <h3 className="font-display text-lg font-semibold text-stone-900">
            Konsol Administrasi Yayasan
          </h3>
          <p className="text-xs text-stone-500">
            Kelola transaksi SPP, sinkronisasi Google Sheets, aset visual, dan pemantauan sistem.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 rounded-lg bg-stone-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('transactions')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'transactions'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Database className="h-3.5 w-3.5" />
            <span>Transaksi & Sheets</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('branding')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'branding'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <ImageIcon className="h-3.5 w-3.5" />
            <span>Aset Visual</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('monitoring')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'monitoring'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <Activity className="h-3.5 w-3.5" />
            <span>Monitoring Error</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('changelog')}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'changelog'
                ? 'bg-white text-stone-900 shadow-xs'
                : 'text-stone-600 hover:text-stone-900'
            }`}
          >
            <GitCommit className="h-3.5 w-3.5" />
            <span>Rilis Versi</span>
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`mx-6 mt-5 flex items-center gap-2.5 rounded-lg border px-4 py-3 text-sm ${
            notice.type === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
              : 'border-red-200 bg-red-50 text-red-950'
          }`}
        >
          {notice.type === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-800" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-700" />
          )}
          <span>{notice.text}</span>
        </div>
      )}

      <div className="p-6">
        {activeTab === 'transactions' && (
          <div className="space-y-8">
            {/* Google Sheets Two-Way Sync Strip */}
            <div className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-stone-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-sm font-semibold text-stone-900">
                  <FileSpreadsheet className="h-4 w-4 text-emerald-800" />
                  <span>Sinkronisasi Google Sheets Dua Arah</span>
                </div>
                <p className="text-xs text-stone-600">
                  Spreadsheet ID:{' '}
                  <span className="font-mono font-medium text-stone-800">
                    {config.googleSheetId}
                  </span>{' '}
                  · Tab: <span className="font-mono">{config.googleSheetTab}</span> · Service
                  Account:{' '}
                  <span className="font-medium text-stone-800">
                    {sheetDiag?.serviceAccountConfigured
                      ? `Aktif (${sheetDiag.serviceAccountEmail})`
                      : 'Belum dikonfigurasi di ENV'}
                  </span>
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleImportExcel}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Impor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={() => exportTransactionsToExcel(transactions)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Ekspor Excel</span>
                </button>
                <button
                  type="button"
                  onClick={handleSyncSheets}
                  disabled={syncing}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
                  <span>{syncing ? 'Menyinkronkan...' : 'Sync Google Sheets'}</span>
                </button>
              </div>
            </div>

            {/* Add New Transaction Form */}
            <form
              onSubmit={handleCreateTransaction}
              className="space-y-4 border-b border-stone-200 pb-8"
            >
              <h4 className="text-sm font-semibold text-stone-900">Catat Transaksi SPP Baru</h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nomor BSIVA
                  </label>
                  <input
                    required
                    value={txForm.bsiva}
                    onChange={(e) => setTxForm({ ...txForm, bsiva: e.target.value })}
                    placeholder="90012026007"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nama Lengkap Santri
                  </label>
                  <input
                    required
                    value={txForm.studentName}
                    onChange={(e) => setTxForm({ ...txForm, studentName: e.target.value })}
                    placeholder="Ahmad Sulaiman"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">NIS</label>
                  <input
                    value={txForm.nis}
                    onChange={(e) => setTxForm({ ...txForm, nis: e.target.value })}
                    placeholder="2501044"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Unit / Kelas
                  </label>
                  <input
                    required
                    value={txForm.classRoom}
                    onChange={(e) => setTxForm({ ...txForm, classRoom: e.target.value })}
                    placeholder="X IPA 1 (SMA)"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Periode Bulan
                  </label>
                  <input
                    required
                    value={txForm.monthPeriod}
                    onChange={(e) => setTxForm({ ...txForm, monthPeriod: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nominal (IDR)
                  </label>
                  <input
                    required
                    type="number"
                    min={1000}
                    value={txForm.amount}
                    onChange={(e) => setTxForm({ ...txForm, amount: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Tanggal Bayar
                  </label>
                  <input
                    type="date"
                    value={txForm.paymentDate}
                    onChange={(e) => setTxForm({ ...txForm, paymentDate: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">Status</label>
                  <select
                    value={txForm.status}
                    onChange={(e) => setTxForm({ ...txForm, status: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="LUNAS">LUNAS</option>
                    <option value="MENUNGGU">MENUNGGU</option>
                    <option value="CICILAN">CICILAN</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Catatan / Keterangan Tambahan
                  </label>
                  <input
                    value={txForm.notes}
                    onChange={(e) => setTxForm({ ...txForm, notes: e.target.value })}
                    placeholder="Contoh: Pembayaran SPP + Konsumsi Asrama"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingTx}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0F5132] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>{submittingTx ? 'Menyimpan...' : 'Simpan Transaksi'}</span>
                </button>
              </div>
            </form>

            {/* Admin Transaction Table */}
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                    <th className="py-2.5 pr-4">Kwitansi & BSIVA</th>
                    <th className="py-2.5 pr-4">Santri & Kelas</th>
                    <th className="py-2.5 pr-4">Periode</th>
                    <th className="py-2.5 pr-4 text-right">Nominal</th>
                    <th className="py-2.5 pr-4">Status & Sync</th>
                    <th className="py-2.5 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {transactions.map((tx) => (
                    <tr key={tx.id} className="hover:bg-stone-50/70">
                      <td className="py-3 pr-4">
                        <div className="font-mono text-xs font-semibold text-stone-900 tabular-nums">
                          {tx.bsiva}
                        </div>
                        <div className="font-mono text-[11px] text-stone-500 tabular-nums">
                          {tx.receiptNumber}
                        </div>
                      </td>
                      <td className="py-3 pr-4">
                        <div className="font-medium text-stone-900">{tx.studentName}</div>
                        <div className="text-xs text-stone-500">
                          NIS <span className="font-mono">{tx.nis}</span> · {tx.classRoom}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-stone-700">
                        <div>{tx.monthPeriod}</div>
                        <div className="font-mono text-xs text-stone-500 tabular-nums">
                          {tx.paymentDate}
                        </div>
                      </td>
                      <td className="py-3 pr-4 text-right font-mono font-semibold text-stone-900 tabular-nums">
                        {formatRupiah(tx.amount)}
                      </td>
                      <td className="py-3 pr-4">
                        <button
                          type="button"
                          onClick={() => handleToggleStatus(tx)}
                          className={`text-xs font-semibold underline decoration-dotted underline-offset-4 ${
                            tx.status === 'LUNAS'
                              ? 'text-emerald-800'
                              : tx.status === 'CICILAN'
                              ? 'text-amber-700'
                              : 'text-red-700'
                          }`}
                          title="Klik untuk ubah status Lunas/Menunggu"
                        >
                          {tx.status}
                        </button>
                        <div className="text-[11px] text-stone-500">
                          {tx.syncedToSheet ? 'Tersinkron ke Sheets' : 'Menunggu Sync'}
                        </div>
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTransaction(tx.id, tx.receiptNumber)}
                          className="inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-50 transition-colors"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {activeTab === 'branding' && (
          <form onSubmit={handleSaveConfig} className="space-y-6">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nama Lembaga / Yayasan
                  </label>
                  <input
                    required
                    value={cfgForm.schoolName}
                    onChange={(e) => setCfgForm({ ...cfgForm, schoolName: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nama Unit Pendidikan
                  </label>
                  <input
                    required
                    value={cfgForm.unitName}
                    onChange={(e) => setCfgForm({ ...cfgForm, unitName: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Alamat Resmi Kop Surat
                  </label>
                  <input
                    required
                    value={cfgForm.schoolAddress}
                    onChange={(e) => setCfgForm({ ...cfgForm, schoolAddress: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      Tahun Ajaran Aktif
                    </label>
                    <input
                      required
                      value={cfgForm.academicYear}
                      onChange={(e) => setCfgForm({ ...cfgForm, academicYear: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      Nama Bendahara Penandatangan
                    </label>
                    <input
                      required
                      value={cfgForm.treasurerName}
                      onChange={(e) => setCfgForm({ ...cfgForm, treasurerName: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-4">
                  <div className="col-span-2">
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      ID Google Sheets Utama
                    </label>
                    <input
                      required
                      value={cfgForm.googleSheetId}
                      onChange={(e) => setCfgForm({ ...cfgForm, googleSheetId: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-medium text-stone-600">
                      Nama Tab Sheet
                    </label>
                    <input
                      required
                      value={cfgForm.googleSheetTab}
                      onChange={(e) => setCfgForm({ ...cfgForm, googleSheetTab: e.target.value })}
                      className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    URL Logo Yayasan (Kop Surat & Portal)
                  </label>
                  <input
                    required
                    value={cfgForm.logoUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, logoUrl: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    URL Thumbnail Kampus (Hero Banner)
                  </label>
                  <input
                    required
                    value={cfgForm.thumbnailUrl}
                    onChange={(e) => setCfgForm({ ...cfgForm, thumbnailUrl: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-xs text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Catatan Kaki Kwitansi Resmi
                  </label>
                  <input
                    required
                    value={cfgForm.receiptFooterNote}
                    onChange={(e) => setCfgForm({ ...cfgForm, receiptFooterNote: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>

                {/* Live Asset Preview */}
                <div className="grid grid-cols-3 gap-4 pt-2">
                  <div className="rounded-lg border border-stone-200 p-3 text-center">
                    <p className="mb-2 text-[11px] font-medium text-stone-500">Pratinjau Logo</p>
                    <img
                      src={cfgForm.logoUrl}
                      alt="Pratinjau Logo Yayasan"
                      referrerPolicy="no-referrer"
                      className="mx-auto h-16 w-16 rounded-md object-cover border border-stone-100"
                    />
                  </div>
                  <div className="col-span-2 rounded-lg border border-stone-200 p-3">
                    <p className="mb-2 text-[11px] font-medium text-stone-500">
                      Pratinjau Thumbnail Kampus
                    </p>
                    <img
                      src={cfgForm.thumbnailUrl}
                      alt="Pratinjau Thumbnail Kampus"
                      referrerPolicy="no-referrer"
                      className="h-16 w-full rounded-md object-cover border border-stone-100"
                    />
                  </div>
                </div>
              </div>
            </div>

            <div className="flex justify-end border-t border-stone-200 pt-4">
              <button
                type="submit"
                disabled={savingConfig}
                className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors"
              >
                <Check className="h-4 w-4" />
                <span>{savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Visual'}</span>
              </button>
            </div>
          </form>
        )}

        {activeTab === 'monitoring' && (
          <div className="space-y-6">
            <div className="flex flex-col gap-4 rounded-lg border border-stone-200 bg-stone-50 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1 text-xs text-stone-600">
                <p className="text-sm font-semibold text-stone-900">
                  Pemantauan Sentry & Notifikasi Telegram Real-Time
                </p>
                <p>
                  Sentry DSN:{' '}
                  <span className="font-semibold text-stone-900">
                    {monitoringStatus.sentryConfigured ? 'Terhubung' : 'Mode Log Lokal PostgreSQL'}
                  </span>{' '}
                  · Telegram Bot API:{' '}
                  <span className="font-semibold text-stone-900">
                    {monitoringStatus.telegramConfigured ? 'Aktif' : 'Menunggu Token di ENV'}
                  </span>
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button
                  type="button"
                  onClick={handleSimulateClientError}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 bg-white px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-700" />
                  <span>Simulasi Tangkap Error</span>
                </button>
                <button
                  type="button"
                  onClick={handleTestTelegram}
                  disabled={testingTelegram}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{testingTelegram ? 'Mengirim...' : 'Uji Notifikasi Telegram'}</span>
                </button>
              </div>
            </div>

            {errorLogs.length === 0 ? (
              <div className="rounded-lg border border-stone-200 py-10 text-center text-sm text-stone-500">
                Belum ada catatan error sistem. Aplikasi berjalan normal.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-stone-200 text-xs font-semibold text-stone-500">
                      <th className="py-2.5 pr-4">Waktu & Sumber</th>
                      <th className="py-2.5 pr-4">Pesan Error</th>
                      <th className="py-2.5 pr-4">Telegram & Sentry</th>
                      <th className="py-2.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-stone-100">
                    {errorLogs.map((log) => (
                      <tr key={log.id} className="hover:bg-stone-50/70">
                        <td className="py-3 pr-4">
                          <div className="font-mono text-xs text-stone-900 tabular-nums">
                            {new Date(log.createdAt).toLocaleString('id-ID')}
                          </div>
                          <div className="text-xs text-stone-500">
                            {log.source} · {log.severity.toUpperCase()}
                          </div>
                        </td>
                        <td className="py-3 pr-4">
                          <div className="font-medium text-stone-900">{log.message}</div>
                          {log.stackTrace && (
                            <div className="mt-0.5 max-w-md truncate font-mono text-[11px] text-stone-500">
                              {log.stackTrace}
                            </div>
                          )}
                        </td>
                        <td className="py-3 pr-4 text-xs text-stone-600">
                          <div>Telegram: {log.telegramStatus || 'not_configured'}</div>
                          <div className="font-mono text-[11px] text-stone-500">
                            Sentry: {log.sentryEventId || 'local_only'}
                          </div>
                        </td>
                        <td className="py-3 text-right">
                          {log.resolved ? (
                            <span className="text-xs font-semibold text-emerald-800">
                              Terselesaikan
                            </span>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleResolveLog(log.id)}
                              className="rounded-md border border-stone-300 px-3 py-1 text-xs font-medium text-stone-700 hover:bg-stone-100 transition-colors"
                            >
                              Tandai Selesai
                            </button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'changelog' && (
          <div className="space-y-6">
            <form
              onSubmit={handleCreateVersion}
              className="space-y-4 border-b border-stone-200 pb-6"
            >
              <h4 className="text-sm font-semibold text-stone-900">
                Catat Versi Rilis Baru (Tabel app_versions)
              </h4>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Nomor Versi
                  </label>
                  <input
                    required
                    value={verForm.version}
                    onChange={(e) => setVerForm({ ...verForm, version: e.target.value })}
                    placeholder="1.2.1"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 font-mono text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Tipe Conventional Commit
                  </label>
                  <select
                    value={verForm.changeType}
                    onChange={(e) => setVerForm({ ...verForm, changeType: e.target.value })}
                    className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  >
                    <option value="feat">feat (Fitur Baru)</option>
                    <option value="fix">fix (Perbaikan Bug)</option>
                    <option value="security">security (Keamanan)</option>
                    <option value="chore">chore (Pemeliharaan)</option>
                  </select>
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Judul Rilis
                  </label>
                  <input
                    required
                    value={verForm.title}
                    onChange={(e) => setVerForm({ ...verForm, title: e.target.value })}
                    placeholder="Optimasi sinkronisasi BSIVA & format kwitansi"
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                <div className="flex-1">
                  <label className="mb-1 block text-xs font-medium text-stone-600">
                    Ringkasan Perubahan
                  </label>
                  <input
                    required
                    value={verForm.summary}
                    onChange={(e) => setVerForm({ ...verForm, summary: e.target.value })}
                    placeholder="Jelaskan pembaruan teknis atau fungsional pada rilis ini..."
                    className="w-full rounded-lg border border-stone-300 px-3 py-2 text-sm text-stone-900 focus:border-emerald-800 focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  disabled={submittingVer}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F5132] px-5 py-2 text-sm font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span>{submittingVer ? 'Menyimpan...' : 'Publikasikan Versi'}</span>
                </button>
              </div>
            </form>

            <div className="divide-y divide-stone-100">
              {versions.map((v) => (
                <div key={v.id} className="py-3.5">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500">
                    <span className="font-mono font-semibold text-emerald-900">v{v.version}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{v.changeType}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">
                      {new Date(v.releasedAt).toLocaleDateString('id-ID')}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{v.author}</span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-stone-900">{v.title}</p>
                  <p className="mt-0.5 text-sm text-stone-600">{v.summary}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
