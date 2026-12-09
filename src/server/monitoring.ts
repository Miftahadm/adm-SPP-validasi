import crypto from 'node:crypto';
import { insertErrorLog } from '../db/repository.ts';

export function getMonitoringConfigStatus() {
  return {
    sentryConfigured: Boolean(process.env.SENTRY_DSN?.trim()),
    telegramConfigured: Boolean(
      process.env.TELEGRAM_BOT_TOKEN?.trim() && process.env.TELEGRAM_CHAT_ID?.trim()
    ),
  };
}

async function dispatchToSentry(payload: {
  source: string;
  severity: string;
  message: string;
  stackTrace?: string;
  contextJson?: string;
}): Promise<string> {
  const dsn = process.env.SENTRY_DSN?.trim();
  if (!dsn) return '';

  try {
    const parsedDsn = new URL(dsn);
    const publicKey = parsedDsn.username;
    const projectId = parsedDsn.pathname.replace(/\//g, '');
    const envelopeUrl = `${parsedDsn.protocol}//${parsedDsn.host}/api/${projectId}/envelope/`;
    const eventId = crypto.randomUUID().replace(/-/g, '');

    const header = JSON.stringify({ event_id: eventId, dsn });
    const itemHeader = JSON.stringify({ type: 'event' });
    const eventBody = JSON.stringify({
      event_id: eventId,
      timestamp: Math.floor(Date.now() / 1000),
      level: payload.severity === 'fatal' ? 'fatal' : payload.severity === 'warning' ? 'warning' : 'error',
      platform: 'node',
      logger: `adm-spp.${payload.source}`,
      message: { formatted: payload.message },
      tags: { app: 'adm-spp-trubus-iman', source: payload.source },
      extra: {
        stackTrace: payload.stackTrace || '',
        context: payload.contextJson || '{}',
      },
    });

    const res = await fetch(envelopeUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-sentry-envelope',
        'X-Sentry-Auth': `Sentry sentry_version=7, sentry_key=${publicKey}, sentry_client=adm-spp/1.0`,
      },
      body: `${header}\n${itemHeader}\n${eventBody}\n`,
      signal: AbortSignal.timeout(5000),
    });

    return res.ok ? eventId : `sentry_http_${res.status}`;
  } catch {
    return '';
  }
}

export async function sendTelegramAlert(
  title: string,
  details: string,
  severity: 'info' | 'warning' | 'error' | 'fatal' = 'error'
): Promise<{ sent: boolean; status: string }> {
  const botToken = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

  if (!botToken || !chatId) {
    return { sent: false, status: 'not_configured' };
  }

  const label =
    severity === 'fatal'
      ? 'CRITICAL FAILURE'
      : severity === 'error'
      ? 'ERROR ALERT'
      : severity === 'warning'
      ? 'WARNING'
      : 'DEPLOYMENT / INFO';

  const messageText = [
    `[Adm SPP · Yayasan Trubus Iman] ${label}`,
    `Judul: ${title}`,
    `Detail: ${details}`,
    `Waktu: ${new Date().toISOString()}`,
  ].join('\n');

  try {
    const res = await fetch(`https://api.telegram.org/bot${botToken}/sendMessage`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        chat_id: chatId,
        text: messageText,
      }),
      signal: AbortSignal.timeout(5000),
    });

    if (!res.ok) {
      return { sent: false, status: `telegram_http_${res.status}` };
    }
    return { sent: true, status: 'delivered' };
  } catch {
    return { sent: false, status: 'network_error' };
  }
}

export async function captureSystemError(params: {
  source: 'client' | 'server' | 'sheets_sync' | 'pdf_export';
  severity: 'fatal' | 'error' | 'warning';
  message: string;
  stackTrace?: string;
  context?: Record<string, unknown>;
}) {
  const contextJson = JSON.stringify(params.context || {});
  const sentryEventId = await dispatchToSentry({
    source: params.source,
    severity: params.severity,
    message: params.message,
    stackTrace: params.stackTrace,
    contextJson,
  });

  const shouldNotifyTelegram = params.severity === 'fatal' || params.severity === 'error';
  const telegramResult = shouldNotifyTelegram
    ? await sendTelegramAlert(
        `${params.source.toUpperCase()} · ${params.severity.toUpperCase()}`,
        params.message,
        params.severity
      )
    : { sent: false, status: 'skipped_low_severity' };

  return insertErrorLog({
    source: params.source,
    severity: params.severity,
    message: params.message,
    stackTrace: params.stackTrace || '',
    contextJson,
    sentryEventId,
    telegramNotified: telegramResult.sent,
    telegramStatus: telegramResult.status,
  });
}
