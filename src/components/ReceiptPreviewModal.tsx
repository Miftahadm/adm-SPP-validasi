import React from 'react';
import { Download, FileCheck2, X } from 'lucide-react';
import {
  formatRupiah,
  terbilangRupiah,
  type AppConfigPublic,
  type SppTransactionRecord,
} from '../lib/spp-utils';
import { downloadOfficialPdfReceipt } from '../lib/pdf-receipt';

interface ReceiptPreviewModalProps {
  transaction: SppTransactionRecord | null;
  config: AppConfigPublic;
  onClose: () => void;
  onError?: (err: Error) => void;
}

export const ReceiptPreviewModal: React.FC<ReceiptPreviewModalProps> = ({
  transaction,
  config,
  onClose,
  onError,
}) => {
  const [downloading, setDownloading] = React.useState(false);

  if (!transaction) return null;

  const handleDownload = async () => {
    setDownloading(true);
    try {
      await downloadOfficialPdfReceipt(transaction, config);
    } catch (err) {
      if (onError && err instanceof Error) {
        onError(err);
      }
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Pratinjau Kwitansi Resmi"
    >
      <div className="w-full max-w-2xl rounded-xl border border-stone-200 bg-white shadow-xl overflow-hidden">
        <div className="flex items-center justify-between border-b border-stone-200 px-6 py-4">
          <div className="flex items-center gap-2.5 text-sm font-semibold text-stone-900">
            <FileCheck2 className="h-4 w-4 text-emerald-800" />
            <span>Pratinjau Kwitansi Resmi Sekolah</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-stone-500 hover:bg-stone-100 hover:text-stone-900 transition-colors"
            aria-label="Tutup pratinjau"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] overflow-y-auto bg-stone-50 p-6">
          <div className="rounded-lg border border-stone-200 bg-white p-6 sm:p-8">
            {/* Kop Surat */}
            <div className="flex items-start gap-4 border-b-2 border-emerald-900 pb-4">
              <img
                src={config.logoUrl}
                alt={`Logo ${config.schoolName}`}
                referrerPolicy="no-referrer"
                className="h-14 w-14 shrink-0 rounded-md object-cover border border-stone-200"
              />
              <div className="min-w-0">
                <h3 className="font-display text-lg font-bold text-emerald-950 tracking-tight">
                  {config.schoolName}
                </h3>
                <p className="text-xs font-semibold text-stone-700">{config.unitName}</p>
                <p className="mt-0.5 text-xs text-stone-500">{config.schoolAddress}</p>
              </div>
            </div>

            <div className="my-5 text-center">
              <p className="text-sm font-bold tracking-wide text-stone-900 uppercase">
                Bukti Pembayaran SPP Resmi
              </p>
              <p className="mt-1 font-mono text-xs font-medium text-emerald-900 tabular-nums">
                {transaction.receiptNumber}
              </p>
            </div>

            <dl className="divide-y divide-stone-100 border-y border-stone-200 text-sm">
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">Nomor BSIVA</dt>
                <dd className="col-span-2 font-mono font-semibold text-stone-900 tabular-nums">
                  {transaction.bsiva}
                </dd>
              </div>
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">Nama Santri</dt>
                <dd className="col-span-2 font-semibold text-stone-900">
                  {transaction.studentName}
                </dd>
              </div>
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">NIS / Kelas</dt>
                <dd className="col-span-2 text-stone-800">
                  <span className="font-mono tabular-nums">{transaction.nis}</span> ·{' '}
                  {transaction.classRoom}
                </dd>
              </div>
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">Periode SPP</dt>
                <dd className="col-span-2 text-stone-800">{transaction.monthPeriod}</dd>
              </div>
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">Tanggal & Metode</dt>
                <dd className="col-span-2 text-stone-800">
                  <span className="font-mono tabular-nums">{transaction.paymentDate}</span> ·{' '}
                  {transaction.paymentMethod}
                </dd>
              </div>
              <div className="grid grid-cols-3 py-2.5">
                <dt className="text-stone-500">Status</dt>
                <dd className="col-span-2 font-semibold text-emerald-900">{transaction.status}</dd>
              </div>
            </dl>

            <div className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50/60 px-4 py-3">
              <div className="flex items-baseline justify-between gap-4">
                <span className="text-xs font-semibold text-emerald-900">Nominal Pembayaran</span>
                <span className="font-mono text-lg font-bold text-emerald-950 tabular-nums">
                  {formatRupiah(transaction.amount)}
                </span>
              </div>
              <p className="mt-1 text-xs italic text-stone-600">
                Terbilang: {terbilangRupiah(transaction.amount)}
              </p>
            </div>

            <div className="mt-6 flex items-end justify-between text-xs text-stone-600">
              <div className="border border-emerald-900 px-3 py-1.5 text-center">
                <p className="font-bold text-emerald-950">{transaction.status}</p>
                <p className="text-[10px] text-emerald-800">TERVERIFIKASI SISTEM</p>
              </div>
              <div className="text-right">
                <p>Bendahara Yayasan,</p>
                <p className="mt-6 font-semibold text-stone-900 underline decoration-stone-300 underline-offset-4">
                  {config.treasurerName}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 border-t border-stone-200 bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-stone-300 px-4 py-2 text-sm font-medium text-stone-700 hover:bg-stone-50 transition-colors whitespace-nowrap shrink-0"
          >
            Tutup
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="inline-flex items-center gap-2 rounded-lg bg-[#0F5132] px-4 py-2 text-sm font-semibold text-white hover:bg-[#0B3D26] disabled:opacity-60 transition-colors whitespace-nowrap shrink-0"
          >
            <Download className="h-4 w-4" />
            <span>{downloading ? 'Menyiapkan PDF...' : 'Unduh PDF Resmi'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
