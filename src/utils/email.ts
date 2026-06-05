// ─── ENVÍO DE CORREOS ─────────────────────────────────────────────────────────
// Dos funciones:
//   sendQRByEmail       → adjunta imagen PNG del QR escaneado desde pantalla
//   sendAccessLogsByEmail → envía tabla HTML con registros de acceso

import * as MailComposer from 'expo-mail-composer';
import * as FileSystem from 'expo-file-system';
import { captureRef } from 'react-native-view-shot';
import { RefObject } from 'react';
import { QR_EMAIL_RECIPIENT, GYM_NAME } from '../config';
import { AccessLog, MEMBERSHIP_LABELS } from '../types';
import { formatDateTime } from '.';

interface SendQROptions {
  viewRef: RefObject<any>;    // Ref del componente que contiene el QR en pantalla
  recipientName: string;
  membershipLabel: string;
  extraInfo?: string;
}

export async function sendQRByEmail(options: SendQROptions): Promise<'sent' | 'saved' | 'cancelled'> {
  const { viewRef, recipientName, membershipLabel, extraInfo } = options;

  // 1. Captura el componente QR como PNG (react-native-view-shot usa APIs nativas)
  const uri = await captureRef(viewRef, {
    format: 'png',
    quality: 1,
    result: 'tmpfile', // Guarda en archivo temporal
  });

  // 2. Verifica que el dispositivo tiene una app de correo configurada
  const isAvailable = await MailComposer.isAvailableAsync();
  if (!isAvailable) {
    throw new Error('No hay una app de correo configurada en este dispositivo.\nConfigura Mail o Gmail para continuar.');
  }

  // 3. Abre el compositor de correo con el QR adjunto
  const result = await MailComposer.composeAsync({
    recipients: [QR_EMAIL_RECIPIENT],
    subject: `${GYM_NAME} — Código QR: ${recipientName}`,
    body: buildEmailBody(recipientName, membershipLabel, extraInfo),
    isHtml: true,
    attachments: [uri],
  });

  return result.status as 'sent' | 'saved' | 'cancelled';
}

// ─── ENVÍO DE REGISTROS DE ACCESO ─────────────────────────────────────────────
// Genera una tabla HTML con todos los registros recibidos y abre el compositor de correo.
// Se usa para enviar el reporte de un día específico o todos los registros.

interface SendLogsOptions {
  logs: AccessLog[];
  title: string; // Ej: "Accesos Hoy — 6 de mayo 2026" o "Todos los accesos"
}

export async function sendAccessLogsByEmail(
  options: SendLogsOptions,
): Promise<'sent' | 'saved' | 'cancelled'> {
  const { logs, title } = options;

  const isAvailable = await MailComposer.isAvailableAsync();
  if (!isAvailable) {
    throw new Error(
      'No hay una app de correo configurada en este dispositivo.\nConfigura Mail o Gmail para continuar.',
    );
  }

  const granted = logs.filter((l) => l.status === 'granted').length;
  const denied  = logs.filter((l) => l.status === 'denied').length;

  const rowsHtml = logs
    .map((log) => {
      const isOk = log.status === 'granted';
      const statusColor = isOk ? '#2d7a60' : '#c0392b';
      const deniedLabel =
        log.deniedReason === 'expired'    ? 'Vencida'       :
        log.deniedReason === 'unknown_qr' ? 'QR desconocido' :
        log.deniedReason ?? '';
      return `
        <tr style="background:${isOk ? '#f0fdf8' : '#fff5f5'};">
          <td style="padding:6px 10px;font-weight:bold;color:${statusColor};">${isOk ? '✓' : '✕'}</td>
          <td style="padding:6px 10px;">${log.userName ?? MEMBERSHIP_LABELS[log.membershipType]}</td>
          <td style="padding:6px 10px;color:#555;">${MEMBERSHIP_LABELS[log.membershipType]}</td>
          <td style="padding:6px 10px;color:#555;">${formatDateTime(log.accessTime)}</td>
          <td style="padding:6px 10px;color:#c0392b;font-size:12px;">${deniedLabel}</td>
        </tr>`;
    })
    .join('');

  const body = `
    <div style="font-family:sans-serif;max-width:720px;margin:0 auto;color:#222;">
      <h2 style="color:#3d7a6f;margin-bottom:4px;">${GYM_NAME}</h2>
      <h3 style="color:#444;font-weight:500;margin-top:0;">${title}</h3>

      <div style="display:flex;gap:24px;padding:12px;background:#f4f9f8;border-radius:8px;margin-bottom:16px;font-size:14px;">
        <span><b style="color:#2d7a60;">${granted}</b> permitidos</span>
        <span><b style="color:#c0392b;">${denied}</b> denegados</span>
        <span><b>${logs.length}</b> total</span>
      </div>

      <table style="width:100%;border-collapse:collapse;font-size:13px;border:1px solid #e0e0e0;border-radius:8px;overflow:hidden;">
        <thead>
          <tr style="background:#e8f4f1;">
            <th style="padding:8px 10px;text-align:left;color:#3d7a6f;"></th>
            <th style="padding:8px 10px;text-align:left;color:#3d7a6f;">Nombre</th>
            <th style="padding:8px 10px;text-align:left;color:#3d7a6f;">Membresía</th>
            <th style="padding:8px 10px;text-align:left;color:#3d7a6f;">Fecha y hora</th>
            <th style="padding:8px 10px;text-align:left;color:#3d7a6f;">Motivo denegado</th>
          </tr>
        </thead>
        <tbody>${rowsHtml}</tbody>
      </table>

      <p style="color:#aaa;font-size:11px;margin-top:20px;">
        Reporte generado automáticamente por ${GYM_NAME}.
      </p>
    </div>`;

  const result = await MailComposer.composeAsync({
    recipients: [QR_EMAIL_RECIPIENT],
    subject: `${GYM_NAME} — ${title}`,
    body,
    isHtml: true,
  });

  return result.status as 'sent' | 'saved' | 'cancelled';
}

// ─── ENVÍO DE QR POR CORREO ───────────────────────────────────────────────────
// Captura un componente QR renderizado en pantalla como imagen PNG,
// lo guarda temporalmente y abre el cliente de correo con el archivo adjunto.

function buildEmailBody(name: string, membership: string, extra?: string): string {
  return `
    <div style="font-family:sans-serif;max-width:480px;margin:0 auto;color:#222;">
      <h2 style="color:#3d7a6f;">${GYM_NAME}</h2>
      <p>Adjunto encontrarás el código QR de acceso para:</p>
      <table style="background:#f4f9f8;border-radius:8px;padding:12px;margin:16px 0;width:100%;">
        <tr><td><b>Nombre:</b></td><td>${name}</td></tr>
        <tr><td><b>Membresía:</b></td><td>${membership}</td></tr>
        ${extra ? `<tr><td colspan="2" style="color:#666;font-size:13px;padding-top:8px;">${extra}</td></tr>` : ''}
      </table>
      <p>Presenta este código QR en la entrada para registrar tu acceso.</p>
      <p style="color:#aaa;font-size:12px;margin-top:24px;">Generado automáticamente por ${GYM_NAME}.</p>
    </div>
  `;
}
