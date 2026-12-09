import { jsPDF } from 'jspdf';
import ExcelJS from 'exceljs';
import {
  formatRupiah,
  terbilangRupiah,
  type AppConfigPublic,
  type SppTransactionRecord,
} from './spp-utils';

async function loadImageAsDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result));
      reader.onerror = () => reject(new Error('Failed to read image'));
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

export async function downloadOfficialPdfReceipt(
  tx: SppTransactionRecord,
  config: AppConfigPublic
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 18;
  const contentWidth = pageWidth - margin * 2;

  // Header Letterhead (Kop Surat Resmi Yayasan Trubus Iman)
  doc.setFillColor(15, 81, 50);
  doc.rect(margin, 14, contentWidth, 1.5, 'F');

  const logoDataUrl = await loadImageAsDataUrl(config.logoUrl);
  if (logoDataUrl) {
    try {
      doc.addImage(logoDataUrl, 'JPEG', margin, 19, 20, 20);
    } catch {
      // Skip image embed if unsupported format
    }
  }

  const textStartX = logoDataUrl ? margin + 25 : margin;
  doc.setTextColor(15, 81, 50);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(config.schoolName.toUpperCase(), textStartX, 25);

  doc.setTextColor(41, 37, 36);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.text(config.unitName, textStartX, 30.5);

  doc.setTextColor(87, 83, 78);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(config.schoolAddress, textStartX, 35.5, { maxContentWidth: contentWidth - 28 } as any);
  doc.text(`Tahun Ajaran ${config.academicYear}  |  Ref. Ledger: ${config.googleSheetId}`, textStartX, 40);

  doc.setDrawColor(15, 81, 50);
  doc.setLineWidth(0.7);
  doc.line(margin, 44, pageWidth - margin, 44);
  doc.setLineWidth(0.2);
  doc.line(margin, 45.2, pageWidth - margin, 45.2);

  // Title
  doc.setTextColor(28, 25, 23);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.text('BUKTI PEMBAYARAN SPP RESMI (KWITANSI)', pageWidth / 2, 55, { align: 'center' });

  doc.setFont('courier', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 81, 50);
  doc.text(`No. Dokumen: ${tx.receiptNumber}`, pageWidth / 2, 61, { align: 'center' });

  // Details Box
  doc.setDrawColor(214, 211, 209);
  doc.setFillColor(250, 250, 249);
  doc.roundedRect(margin, 67, contentWidth, 82, 2, 2, 'FD');

  const rows: Array<[string, string]> = [
    ['Nomor BSIVA (Virtual Account)', tx.bsiva],
    ['Nama Lengkap Santri / Siswa', tx.studentName],
    ['Nomor Induk Santri (NIS)', tx.nis],
    ['Unit / Kelas', tx.classRoom],
    ['Periode Pembayaran SPP', tx.monthPeriod],
    ['Tanggal Transaksi', tx.paymentDate],
    ['Metode Pembayaran', tx.paymentMethod],
    ['Status Verifikasi', tx.status],
    ['Keterangan', tx.notes || '-'],
  ];

  let y = 76;
  rows.forEach(([label, val]) => {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9.5);
    doc.setTextColor(87, 83, 78);
    doc.text(label, margin + 6, y);

    doc.text(':', margin + 64, y);

    doc.setFont(label.includes('BSIVA') || label.includes('NIS') ? 'courier' : 'helvetica', 'bold');
    doc.setTextColor(28, 25, 23);
    doc.text(String(val), margin + 68, y);
    y += 8;
  });

  // Nominal Highlight Strip
  doc.setFillColor(240, 249, 244);
  doc.setDrawColor(15, 81, 50);
  doc.roundedRect(margin, 155, contentWidth, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(15, 81, 50);
  doc.text('JUMLAH PEMBAYARAN', margin + 6, 164);

  doc.setFont('courier', 'bold');
  doc.setFontSize(14);
  doc.text(formatRupiah(tx.amount), pageWidth - margin - 6, 164, { align: 'right' });

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(41, 37, 36);
  doc.text(`Terbilang: ${terbilangRupiah(tx.amount)}`, margin + 6, 173);

  // Official Status Stamp & Treasurer Signature
  const signY = 198;
  doc.setDrawColor(15, 81, 50);
  doc.setLineWidth(0.5);
  doc.rect(margin, signY, 46, 18);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(15, 81, 50);
  doc.text(tx.status, margin + 23, signY + 8, { align: 'center' });
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text('TERVERIFIKASI SISTEM', margin + 23, signY + 14, { align: 'center' });

  const rightSignX = pageWidth - margin - 35;
  doc.setTextColor(41, 37, 36);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.text(`Tanah Grogot, ${tx.paymentDate}`, rightSignX, signY, { align: 'center' });
  doc.text('Bendahara Yayasan,', rightSignX, signY + 5, { align: 'center' });

  doc.setFont('helvetica', 'bold');
  doc.text(config.treasurerName, rightSignX, signY + 26, { align: 'center' });
  doc.setDrawColor(168, 162, 158);
  doc.line(rightSignX - 28, signY + 27.5, rightSignX + 28, signY + 27.5);

  // Footer
  doc.setDrawColor(231, 229, 228);
  doc.line(margin, 265, pageWidth - margin, 265);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(120, 113, 108);
  doc.text(config.receiptFooterNote, pageWidth / 2, 271, { align: 'center' });
  doc.text(
    `Dicetak pada ${new Date().toLocaleString('id-ID')}  |  Yayasan Trubus Iman`,
    pageWidth / 2,
    276,
    { align: 'center' }
  );

  const safeStudent = tx.studentName.replace(/[^a-zA-Z0-9]/g, '_');
  doc.save(`Kwitansi_SPP_Trubus_Iman_${tx.bsiva}_${safeStudent}.pdf`);
}

export async function exportTransactionsToExcel(
  records: SppTransactionRecord[],
  filenamePrefix: string = 'Rekap_SPP_Yayasan_Trubus_Iman'
): Promise<void> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'Adm SPP Yayasan Trubus Iman';
  const sheet = workbook.addWorksheet('Data SPP');

  sheet.columns = [
    { header: 'No', key: 'no', width: 6 },
    { header: 'No Kwitansi', key: 'receiptNumber', width: 24 },
    { header: 'BSIVA', key: 'bsiva', width: 16 },
    { header: 'Nama Santri', key: 'studentName', width: 28 },
    { header: 'NIS', key: 'nis', width: 12 },
    { header: 'Kelas', key: 'classRoom', width: 18 },
    { header: 'Periode', key: 'monthPeriod', width: 16 },
    { header: 'Nominal (IDR)', key: 'amount', width: 16 },
    { header: 'Tanggal Bayar', key: 'paymentDate', width: 14 },
    { header: 'Metode', key: 'paymentMethod', width: 22 },
    { header: 'Status', key: 'status', width: 12 },
    { header: 'Keterangan', key: 'notes', width: 28 },
    { header: 'Sync Google Sheets', key: 'synced', width: 18 },
  ];

  records.forEach((r, index) => {
    sheet.addRow({
      no: index + 1,
      receiptNumber: r.receiptNumber,
      bsiva: r.bsiva,
      studentName: r.studentName,
      nis: r.nis,
      classRoom: r.classRoom,
      monthPeriod: r.monthPeriod,
      amount: r.amount,
      paymentDate: r.paymentDate,
      paymentMethod: r.paymentMethod,
      status: r.status,
      notes: r.notes || '',
      synced: r.syncedToSheet ? 'Tersinkron' : 'Belum Sync',
    });
  });

  sheet.getRow(1).font = { bold: true };

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const dateTag = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `${filenamePrefix}_${dateTag}.xlsx`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function parseExcelFileToRows(file: File): Promise<Record<string, unknown>[]> {
  const buffer = await file.arrayBuffer();
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(buffer);
  const sheet = workbook.worksheets[0];
  if (!sheet) return [];

  const headers: string[] = [];
  const rows: Record<string, unknown>[] = [];

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber === 1) {
      row.eachCell((cell, colNumber) => {
        headers[colNumber] = String(cell.value ?? '').trim();
      });
      return;
    }

    const record: Record<string, unknown> = {};
    let hasValue = false;
    row.eachCell((cell, colNumber) => {
      const key = headers[colNumber];
      if (!key) return;
      const val = cell.value;
      record[key] = typeof val === 'object' && val !== null && 'text' in val ? (val as any).text : val;
      if (record[key] !== undefined && record[key] !== null && String(record[key]).trim() !== '') {
        hasValue = true;
      }
    });
    if (hasValue) rows.push(record);
  });

  return rows;
}
