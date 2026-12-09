import crypto from 'node:crypto';
import {
  createTransaction,
  getPublicConfig,
  listAllTransactions,
  updateTransactionById,
} from '../db/repository.ts';

interface ServiceAccountCredentials {
  client_email: string;
  private_key: string;
  token_uri?: string;
}

export interface SheetSyncResult {
  mode: 'service_account' | 'public_readonly' | 'local_postgres';
  sheetId: string;
  sheetTab: string;
  pulledCount: number;
  pushedCount: number;
  message: string;
}

function parseServiceAccount(): ServiceAccountCredentials | null {
  const raw = process.env.GOOGLE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccountCredentials;
    if (!parsed.client_email || !parsed.private_key) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function getGoogleAccessToken(creds: ServiceAccountCredentials): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(JSON.stringify({ alg: 'RS256', typ: 'JWT' })).toString('base64url');
  const claimSet = Buffer.from(
    JSON.stringify({
      iss: creds.client_email,
      scope: 'https://www.googleapis.com/auth/spreadsheets',
      aud: creds.token_uri || 'https://oauth2.googleapis.com/token',
      exp: now + 3600,
      iat: now,
    })
  ).toString('base64url');

  const unsignedJwt = `${header}.${claimSet}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(unsignedJwt);
  const signature = signer.sign(creds.private_key.replace(/\\n/g, '\n'), 'base64url');
  const jwt = `${unsignedJwt}.${signature}`;

  const tokenRes = await fetch(creds.token_uri || 'https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) {
    throw new Error(`Google OAuth token exchange failed (${tokenRes.status})`);
  }

  const tokenData = (await tokenRes.json()) as { access_token?: string };
  if (!tokenData.access_token) {
    throw new Error('Missing access_token from Google OAuth response');
  }
  return tokenData.access_token;
}

function parseCsvRows(csvText: string): string[][] {
  const rows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < csvText.length; i++) {
    const char = csvText[i];
    const nextChar = csvText[i + 1];

    if (char === '"') {
      if (inQuotes && nextChar === '"') {
        currentField += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (char === ',' && !inQuotes) {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if ((char === '\n' || char === '\r') && !inQuotes) {
      if (char === '\r' && nextChar === '\n') i++;
      currentRow.push(currentField.trim());
      if (currentRow.some((cell) => cell.length > 0)) {
        rows.push(currentRow);
      }
      currentRow = [];
      currentField = '';
    } else {
      currentField += char;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    if (currentRow.some((cell) => cell.length > 0)) {
      rows.push(currentRow);
    }
  }

  return rows;
}

export function getSheetDiagnostics() {
  const creds = parseServiceAccount();
  return {
    serviceAccountConfigured: Boolean(creds),
    serviceAccountEmail: creds?.client_email
      ? creds.client_email.replace(/^(.{4}).*(@.*)$/, '$1***$2')
      : null,
    defaultSheetId: process.env.GOOGLE_SHEET_ID || '1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA',
  };
}

export async function syncWithGoogleSheets(): Promise<SheetSyncResult> {
  const config = await getPublicConfig();
  const sheetId = config.googleSheetId || '1jILKoMa6hgKt1JU56QABmLf7-Vi46VUA';
  const sheetTab = config.googleSheetTab || 'SPP';
  const creds = parseServiceAccount();

  let pulledCount = 0;
  let pushedCount = 0;

  if (creds) {
    const accessToken = await getGoogleAccessToken(creds);
    const range = encodeURIComponent(`${sheetTab}!A1:K`);
    const readUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(sheetId)}/values/${range}`;

    const readRes = await fetch(readUrl, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!readRes.ok) {
      const errText = await readRes.text();
      throw new Error(`Google Sheets API read failed (${readRes.status}): ${errText}`);
    }

    const readData = (await readRes.json()) as { values?: string[][] };
    const rows = readData.values || [];

    // Pull rows from Google Sheets (skip header row 0)
    for (let idx = 1; idx < rows.length; idx++) {
      const row = rows[idx];
      if (!row || row.length < 7 || !row[0] || !row[1]) continue;

      const receiptNumber = String(row[0]).trim();
      const bsiva = String(row[1]).trim();
      const studentName = String(row[2] || '').trim();
      const nis = String(row[3] || '').trim();
      const classRoom = String(row[4] || '').trim();
      const monthPeriod = String(row[5] || '').trim();
      const amount = Number(String(row[6] || '0').replace(/[^0-9]/g, '')) || 0;
      const paymentDate = String(row[7] || new Date().toISOString().slice(0, 10)).trim();
      const paymentMethod = String(row[8] || 'BSI Virtual Account').trim();
      const status = String(row[9] || 'LUNAS').trim().toUpperCase();
      const notes = String(row[10] || '').trim();

      if (!studentName || amount <= 0) continue;

      await createTransaction({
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
        sheetRowNumber: idx + 1,
        syncedToSheet: true,
      });
      pulledCount++;
    }

    // Push unsynced PostgreSQL records to Google Sheets
    const localRows = await listAllTransactions();
    const unsynced = localRows.filter((tx) => !tx.syncedToSheet);

    if (unsynced.length > 0) {
      const valuesToAppend = unsynced.map((tx) => [
        tx.receiptNumber,
        tx.bsiva,
        tx.studentName,
        tx.nis,
        tx.classRoom,
        tx.monthPeriod,
        String(tx.amount),
        tx.paymentDate,
        tx.paymentMethod,
        tx.status,
        tx.notes || '',
      ]);

      const appendRange = encodeURIComponent(`${sheetTab}!A:K`);
      const appendUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(
        sheetId
      )}/values/${appendRange}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`;

      const appendRes = await fetch(appendUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: valuesToAppend }),
      });

      if (!appendRes.ok) {
        const errText = await appendRes.text();
        throw new Error(`Google Sheets API append failed (${appendRes.status}): ${errText}`);
      }

      for (const tx of unsynced) {
        await updateTransactionById(tx.id, { syncedToSheet: true });
        pushedCount++;
      }
    }

    return {
      mode: 'service_account',
      sheetId,
      sheetTab,
      pulledCount,
      pushedCount,
      message: `Sinkronisasi dua arah Google Sheets berhasil (${pulledCount} ditarik, ${pushedCount} dikirim).`,
    };
  }

  // Fallback when Service Account JSON is not yet set in ENV: attempt public read-only CSV fetch
  try {
    const csvUrl = `https://docs.google.com/spreadsheets/d/${encodeURIComponent(
      sheetId
    )}/gviz/tq?tqx=out:csv&sheet=${encodeURIComponent(sheetTab)}`;
    const csvRes = await fetch(csvUrl, { signal: AbortSignal.timeout(6000) });

    if (csvRes.ok) {
      const text = await csvRes.text();
      if (!text.trim().startsWith('<!DOCTYPE') && !text.trim().startsWith('<html')) {
        const rows = parseCsvRows(text);
        for (let idx = 1; idx < rows.length; idx++) {
          const row = rows[idx];
          if (!row || row.length < 7 || !row[0] || !row[1]) continue;
          const amount = Number(String(row[6] || '0').replace(/[^0-9]/g, '')) || 0;
          if (!row[2] || amount <= 0) continue;
          await createTransaction({
            receiptNumber: row[0],
            bsiva: row[1],
            studentName: row[2],
            nis: row[3] || '-',
            classRoom: row[4] || '-',
            monthPeriod: row[5] || '-',
            amount,
            paymentDate: row[7] || new Date().toISOString().slice(0, 10),
            paymentMethod: row[8] || 'BSI Virtual Account',
            status: (row[9] || 'LUNAS').toUpperCase(),
            notes: row[10] || '',
            sheetRowNumber: idx + 1,
            syncedToSheet: true,
          });
          pulledCount++;
        }

        return {
          mode: 'public_readonly',
          sheetId,
          sheetTab,
          pulledCount,
          pushedCount: 0,
          message: `Berhasil membaca ${pulledCount} baris dari Google Sheets publik. Tambahkan GOOGLE_SERVICE_ACCOUNT_JSON untuk mengaktifkan sinkronisasi tulis (Write).`,
        };
      }
    }
  } catch {
    // Sheet requires authentication or network unavailable
  }

  return {
    mode: 'local_postgres',
    sheetId,
    sheetTab,
    pulledCount: 0,
    pushedCount: 0,
    message:
      'GOOGLE_SERVICE_ACCOUNT_JSON belum dikonfigurasi di environment server. Transaksi tersimpan aman di PostgreSQL dan siap dikirim saat Service Account diaktifkan.',
  };
}
