// ─── SINCRONIZACIÓN CON GOOGLE SHEETS ─────────────────────────────────────────
// Tres hojas dentro del mismo documento:
//   "Usuarios"       → directorio completo, se actualiza al crear/editar/eliminar
//   "Pagos Próximos" → usuarios con renovación en el mes en curso, se recalcula automáticamente
//   "Accesos del Día"→ cada escaneo QR en tiempo real, se limpia al día siguiente

export const GOOGLE_SHEETS_WEBHOOK_URL = 'https://script.google.com/macros/s/AKfycbyOCzeLJrkVtgSJ8SMJ16cQWEJfLxD8RNRCbGA-fm1nuQpCSrK5WSgYerMacQC4iCk_Xg/exec';

import { User, AccessLog, MEMBERSHIP_LABELS } from '../types';

// ── Usuarios: crear / editar / eliminar ───────────────────────────────────────
export async function syncUserToGoogleSheets(
  user: Partial<User> & { id: string },
  action: 'upsert' | 'delete' = 'upsert'
): Promise<void> {
  if (!GOOGLE_SHEETS_WEBHOOK_URL) return;

  try {
    const payload =
      action === 'delete'
        ? { action: 'delete', userId: user.id }
        : {
            action: 'upsert',
            user: {
              id:                 user.id,
              nombre:             user.name ?? '',
              email:              user.email ?? '',
              telefono:           user.phone ?? '',
              membresia:          user.membershipType ? MEMBERSHIP_LABELS[user.membershipType] : '',
              estado:             user.membershipStatus ?? '',
              diaPago:            user.paymentDay ?? '',
              fechaRenovacion:    user.renewalDate ?? '',
              fechaAlta:          user.startDate ?? '',
              contactoEmergencia: user.emergencyContactName ?? '',
              telEmergencia:      user.emergencyContactPhone ?? '',
              actualizadoEn:      user.updatedAt ?? '',
            },
          };

    await fetch(GOOGLE_SHEETS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
  } catch (e) {
    console.warn('[GoogleSheets] Error al sincronizar usuario:', e);
  }
}

// ── Accesos del Día: cada escaneo QR ─────────────────────────────────────────
export async function syncAccessLogToGoogleSheets(log: AccessLog): Promise<void> {
  if (!GOOGLE_SHEETS_WEBHOOK_URL) return;

  try {
    await fetch(GOOGLE_SHEETS_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: 'access_log',
        log: {
          accessTime:   log.accessTime,
          userName:     log.userName ?? '',
          membershipType: log.membershipType
            ? (MEMBERSHIP_LABELS[log.membershipType] ?? log.membershipType)
            : '',
          status:       log.status,
          deniedReason: log.deniedReason ?? '',
        },
      }),
    });
  } catch (e) {
    console.warn('[GoogleSheets] Error al sincronizar acceso:', e);
  }
}
