export interface SppTransactionRecord {
  id: number;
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
  notes?: string | null;
  sheetRowNumber?: number | null;
  syncedToSheet: boolean;
  createdAt?: string | Date;
  updatedAt?: string | Date;
}

export interface AppConfigPublic {
  id: number;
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
  updatedAt?: string | Date;
}

export interface AppVersionRecord {
  id: number;
  version: string;
  commitHash: string;
  changeType: string;
  title: string;
  summary: string;
  author: string;
  releasedAt: string | Date;
}

export interface ErrorLogRecord {
  id: number;
  source: string;
  severity: string;
  message: string;
  stackTrace?: string | null;
  contextJson?: string | null;
  sentryEventId?: string | null;
  telegramNotified: boolean;
  telegramStatus?: string | null;
  resolved: boolean;
  createdAt: string | Date;
}

export function normalizeBsiva(input: string): string {
  return input.replace(/[^a-zA-Z0-9]/g, '').toUpperCase().trim();
}

export function searchSppTransactions(
  records: SppTransactionRecord[],
  query: string,
  statusFilter: string = 'ALL'
): SppTransactionRecord[] {
  const trimmed = query.trim();
  const normalizedQuery = normalizeBsiva(trimmed);
  const lowerQuery = trimmed.toLowerCase();

  return records.filter((item) => {
    if (statusFilter !== 'ALL' && item.status.toUpperCase() !== statusFilter.toUpperCase()) {
      return false;
    }

    if (!trimmed) {
      return true;
    }

    const bsivaMatch = normalizeBsiva(item.bsiva).includes(normalizedQuery);
    const nameMatch = item.studentName.toLowerCase().includes(lowerQuery);
    const nisMatch = item.nis.toLowerCase().includes(lowerQuery);
    const receiptMatch = item.receiptNumber.toLowerCase().includes(lowerQuery);
    const classMatch = item.classRoom.toLowerCase().includes(lowerQuery);

    return bsivaMatch || nameMatch || nisMatch || receiptMatch || classMatch;
  });
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

const SATUAN = [
  '',
  'Satu',
  'Dua',
  'Tiga',
  'Empat',
  'Lima',
  'Enam',
  'Tujuh',
  'Delapan',
  'Sembilan',
  'Sepuluh',
  'Sebelas',
];

function terbilangCore(n: number): string {
  const num = Math.floor(Math.abs(n));
  if (num < 12) return SATUAN[num];
  if (num < 20) return `${terbilangCore(num - 10)} Belas`;
  if (num < 100) {
    const puluh = Math.floor(num / 10);
    const sisa = num % 10;
    return `${SATUAN[puluh]} Puluh${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (num < 200) {
    const sisa = num % 100;
    return `Seratus${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (num < 1000) {
    const ratus = Math.floor(num / 100);
    const sisa = num % 100;
    return `${SATUAN[ratus]} Ratus${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (num < 2000) {
    const sisa = num % 1000;
    return `Seribu${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (num < 1_000_000) {
    const ribu = Math.floor(num / 1000);
    const sisa = num % 1000;
    return `${terbilangCore(ribu)} Ribu${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  if (num < 1_000_000_000) {
    const juta = Math.floor(num / 1_000_000);
    const sisa = num % 1_000_000;
    return `${terbilangCore(juta)} Juta${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
  }
  const milyar = Math.floor(num / 1_000_000_000);
  const sisa = num % 1_000_000_000;
  return `${terbilangCore(milyar)} Milyar${sisa ? ` ${terbilangCore(sisa)}` : ''}`;
}

export function terbilangRupiah(amount: number): string {
  if (!Number.isFinite(amount) || amount <= 0) {
    return 'Nol Rupiah';
  }
  return `${terbilangCore(amount).replace(/\s+/g, ' ').trim()} Rupiah`;
}

export function generateReceiptNumber(dateStr: string, sequence: number): string {
  const cleanDate = dateStr.replace(/[^0-9]/g, '').slice(0, 8) || '20261209';
  const paddedSeq = String(sequence).padStart(4, '0');
  return `TI-SPP-${cleanDate}-${paddedSeq}`;
}

export function isSafeImageUrl(rawUrl: string): boolean {
  const url = rawUrl.trim();
  if (!url) return false;
  if (url.startsWith('/src/assets/') || url.startsWith('/assets/')) {
    return !url.includes('..');
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}
