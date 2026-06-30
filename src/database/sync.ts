// ─── SINCRONIZACIÓN CON SUPABASE ──────────────────────────────────────────────
// Estrategia: offline-first
//   1. Siempre escribe primero en SQLite local (rápido, sin internet)
//   2. Luego intenta sincronizar con Supabase en segundo plano
//   3. Si no hay internet, los datos quedan en local y se sincronizan
//      la próxima vez que haya conexión (al iniciar la app)
//
// El iPad sigue funcionando aunque no haya internet — solo se pierde
// la visibilidad remota hasta que vuelva la conexión.

import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { User, AccessLog, Payment } from '../types';
import { getAllUsers, getAccessLogs, getUnsyncedPayments, markPaymentSynced, getDatabase } from './index';

// ─── PUSH: sube un registro individual a Supabase ─────────────────────────────

export async function syncUserToSupabase(user: User): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const { error } = await supabase.from('users').upsert({
      id: user.id,
      name: user.name,
      email: user.email ?? null,
      phone: user.phone ?? null,
      membershipType: user.membershipType,
      membershipStatus: user.membershipStatus,
      paymentDay: user.paymentDay,
      startDate: user.startDate,
      renewalDate: user.renewalDate,
      qrCode: user.qrCode,
      photoUri: user.photoUri ?? null,
      visitDays: user.visitDays ?? null,
      emergencyContactName: user.emergencyContactName ?? null,
      emergencyContactPhone: user.emergencyContactPhone ?? null,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    });
    if (error) console.warn('[Supabase] Error al sincronizar usuario:', error.message);
  } catch (e) {
    // Sin internet o error de red — el dato ya está en SQLite, no es crítico
    console.warn('[Supabase] Sin conexión, usuario guardado solo localmente');
  }
}

export async function deleteUserFromSupabase(userId: string): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const { error } = await supabase.from('users').delete().eq('id', userId);
    if (error) console.warn('[Supabase] Error al eliminar usuario:', error.message);
  } catch (e) {
    console.warn('[Supabase] Sin conexión al eliminar usuario');
  }
}

export async function syncAccessLogToSupabase(log: AccessLog): Promise<void> {
  if (!isSupabaseConfigured()) return;
  try {
    const { error } = await supabase.from('access_logs').upsert({
      id: log.id,
      userId: log.userId ?? null,
      userName: log.userName ?? null,
      membershipType: log.membershipType,
      accessTime: log.accessTime,
      status: log.status,
      deniedReason: log.deniedReason ?? null,
      notes: log.notes ?? null,
    });
    if (error) console.warn('[Supabase] Error al sincronizar acceso:', error.message);
  } catch (e) {
    console.warn('[Supabase] Sin conexión, acceso guardado solo localmente');
  }
}

export async function syncPaymentToSupabase(payment: Payment): Promise<boolean> {
  if (!isSupabaseConfigured()) return false;
  try {
    const { error } = await supabase.from('payments').upsert({
      id: payment.id,
      userId: payment.userId,
      userName: payment.userName,
      membershipType: payment.membershipType,
      amount: payment.amount,
      paymentMethod: payment.paymentMethod,
      renewalDate: payment.renewalDate,
      paidAt: payment.paidAt,
      notes: payment.notes ?? null,
    });
    if (error) { console.warn('[Supabase] Error al sincronizar pago:', error.message); return false; }
    return true;
  } catch (e) {
    console.warn('[Supabase] Sin conexión, pago guardado solo localmente');
    return false;
  }
}

// ─── PULL: descarga de Supabase → SQLite local ────────────────────────────────
// Se llama al iniciar la app ANTES de mostrar la UI.
// Permite que un dispositivo nuevo (Android) reciba todos los usuarios que
// fueron registrados en otro dispositivo (iOS) y están en Supabase.
//
// Estrategia de conflictos:
//   - Usuarios:  INSERT OR REPLACE (Supabase es fuente de verdad para registros remotos)
//   - Accesos:   INSERT OR IGNORE  (no sobreescribir logs locales ya guardados)
export async function pullFromSupabase(): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    const db = await getDatabase();

    // ── Borrados remotos ──────────────────────────────────────────────────────
    // Usuarios eliminados desde el dashboard web: hay que borrarlos localmente
    // para que initialSync no los vuelva a subir como si fueran nuevos.
    const { data: deletedUsers } = await supabase.from('deleted_users').select('id');
    if (deletedUsers && deletedUsers.length > 0) {
      for (const { id: deletedId } of deletedUsers) {
        await db.runAsync('DELETE FROM payments WHERE userId=?', [deletedId]);
        await db.runAsync('DELETE FROM access_logs WHERE userId=?', [deletedId]);
        await db.runAsync('DELETE FROM users WHERE id=?', [deletedId]);
      }
      console.log(`[Supabase] ${deletedUsers.length} usuarios eliminados remotamente, sincronizados localmente`);
    }

    // ── Usuarios ──────────────────────────────────────────────────────────────
    const { data: remoteUsers, error: usersError } = await supabase
      .from('users')
      .select('*');

    if (usersError) {
      console.warn('[Supabase] Error al descargar usuarios:', usersError.message);
    } else if (remoteUsers && remoteUsers.length > 0) {
      for (const u of remoteUsers) {
        // Inserta el usuario nuevo con su qrCode de Supabase.
        // Si ya existe (conflicto por id), actualiza todo EXCEPTO qrCode para no
        // invalidar el QR físico que el usuario ya tiene impreso o guardado.
        await db.runAsync(
          `INSERT INTO users
           (id, name, email, phone, membershipType, membershipStatus, paymentDay,
            startDate, renewalDate, qrCode, photoUri, visitDays,
            emergencyContactName, emergencyContactPhone, createdAt, updatedAt)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
           ON CONFLICT(id) DO UPDATE SET
             name=excluded.name,
             email=excluded.email,
             phone=excluded.phone,
             membershipType=excluded.membershipType,
             membershipStatus=excluded.membershipStatus,
             paymentDay=excluded.paymentDay,
             startDate=excluded.startDate,
             renewalDate=excluded.renewalDate,
             photoUri=excluded.photoUri,
             visitDays=excluded.visitDays,
             emergencyContactName=excluded.emergencyContactName,
             emergencyContactPhone=excluded.emergencyContactPhone,
             updatedAt=excluded.updatedAt`,
          [
            u.id, u.name, u.email ?? null, u.phone ?? null,
            u.membershipType, u.membershipStatus ?? 'active',
            u.paymentDay, u.startDate, u.renewalDate,
            u.qrCode, u.photoUri ?? null, u.visitDays ?? null,
            u.emergencyContactName ?? null, u.emergencyContactPhone ?? null,
            u.createdAt, u.updatedAt,
          ]
        );
      }
      console.log(`[Supabase] Pull: ${remoteUsers.length} usuarios descargados`);
    }

    // ── Registros de acceso (últimos 500) ─────────────────────────────────────
    const { data: remoteLogs, error: logsError } = await supabase
      .from('access_logs')
      .select('*')
      .order('accessTime', { ascending: false })
      .limit(500);

    if (logsError) {
      console.warn('[Supabase] Error al descargar accesos:', logsError.message);
    } else if (remoteLogs && remoteLogs.length > 0) {
      for (const l of remoteLogs) {
        await db.runAsync(
          `INSERT OR IGNORE INTO access_logs
           (id, userId, userName, membershipType, accessTime, status, deniedReason, notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            l.id, l.userId ?? null, l.userName ?? null,
            l.membershipType, l.accessTime, l.status,
            l.deniedReason ?? null, l.notes ?? null,
          ]
        );
      }
      console.log(`[Supabase] Pull: ${remoteLogs.length} accesos descargados`);
    }
    // ── Pagos (últimos 500) ───────────────────────────────────────────────────
    const { data: remotePayments, error: paymentsError } = await supabase
      .from('payments')
      .select('*')
      .order('paidAt', { ascending: false })
      .limit(500);

    if (paymentsError) {
      console.warn('[Supabase] Error al descargar pagos:', paymentsError.message);
    } else if (remotePayments && remotePayments.length > 0) {
      for (const p of remotePayments) {
        // synced=1: ya existe en Supabase, initialSync no debe re-subirlo
        await db.runAsync(
          `INSERT OR IGNORE INTO payments
           (id, userId, userName, membershipType, amount, paymentMethod, renewalDate, paidAt, notes, synced)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)`,
          [p.id, p.userId, p.userName, p.membershipType, p.amount, p.paymentMethod,
           p.renewalDate, p.paidAt, p.notes ?? null]
        );
      }
      console.log(`[Supabase] Pull: ${remotePayments.length} pagos descargados`);
    }
  } catch (e) {
    // Sin internet — no es crítico, la app inicia con datos locales
    console.warn('[Supabase] Sin conexión al descargar datos remotos');
  }
}

// ─── SYNC INICIAL: sube todo lo que haya en SQLite a Supabase ─────────────────
// Se llama al iniciar la app. Sirve para:
//   - Primera vez que se configura Supabase (sube datos existentes)
//   - Recuperar registros guardados mientras no había internet
export async function initialSync(): Promise<void> {
  if (!isSupabaseConfigured()) return;

  try {
    console.log('[Supabase] Iniciando sincronización completa...');

    // Sube usuarios solo si el local es más nuevo que el remoto (evita pisar cambios del web)
    const db = await getDatabase();
    const users = await getAllUsers();
    if (users.length > 0) {
      const [{ data: remoteUsers }, { data: deletedUsers }] = await Promise.all([
        supabase.from('users').select('id, updatedAt'),
        supabase.from('deleted_users').select('id'),
      ]);
      const remoteMap: Record<string, string> = {};
      (remoteUsers ?? []).forEach((u: any) => { remoteMap[u.id] = u.updatedAt; });
      const deletedIds = new Set((deletedUsers ?? []).map((d: any) => d.id));

      // Usuarios borrados desde el web pero que siguen en SQLite local: limpiarlos
      // aquí también, por si pullFromSupabase no corrió antes.
      for (const u of users) {
        if (deletedIds.has(u.id)) {
          await db.runAsync('DELETE FROM payments WHERE userId=?', [u.id]);
          await db.runAsync('DELETE FROM access_logs WHERE userId=?', [u.id]);
          await db.runAsync('DELETE FROM users WHERE id=?', [u.id]);
        }
      }

      const toUpsert = users.filter(u => {
        if (deletedIds.has(u.id)) return false; // borrado remotamente, nunca resubir
        const remoteUpdated = remoteMap[u.id];
        if (!remoteUpdated) return true; // usuario nuevo, subir siempre
        return u.updatedAt > remoteUpdated; // solo si local es más nuevo
      });

      if (toUpsert.length > 0) {
        const { error: usersError } = await supabase.from('users').upsert(
          toUpsert.map((u) => ({
            id: u.id,
            name: u.name,
            email: u.email ?? null,
            phone: u.phone ?? null,
            membershipType: u.membershipType,
            membershipStatus: u.membershipStatus,
            paymentDay: u.paymentDay,
            startDate: u.startDate,
            renewalDate: u.renewalDate,
            qrCode: u.qrCode,
            photoUri: u.photoUri ?? null,
            visitDays: u.visitDays ?? null,
            emergencyContactName: u.emergencyContactName ?? null,
            emergencyContactPhone: u.emergencyContactPhone ?? null,
            createdAt: u.createdAt,
            updatedAt: u.updatedAt,
          }))
        );
        if (usersError) console.warn('[Supabase] Error en sync de usuarios:', usersError.message);
        else console.log(`[Supabase] ${toUpsert.length}/${users.length} usuarios sincronizados`);
      } else {
        console.log('[Supabase] Usuarios: sin cambios locales nuevos');
      }
    }

    // Sube los últimos 500 registros de acceso
    const logs = await getAccessLogs(500);
    if (logs.length > 0) {
      const { error: logsError } = await supabase.from('access_logs').upsert(
        logs.map((l) => ({
          id: l.id,
          userId: l.userId ?? null,
          userName: l.userName ?? null,
          membershipType: l.membershipType,
          accessTime: l.accessTime,
          status: l.status,
          deniedReason: l.deniedReason ?? null,
          notes: l.notes ?? null,
        }))
      );
      if (logsError) console.warn('[Supabase] Error en sync de accesos:', logsError.message);
      else console.log(`[Supabase] ${logs.length} accesos sincronizados`);
    }

    // Sube solo los pagos que nunca se han subido (synced=0).
    // No se reenvían los ya sincronizados para no resucitar pagos
    // que se hayan borrado intencionalmente desde el dashboard web.
    const payments = await getUnsyncedPayments(500);
    if (payments.length > 0) {
      const { error: paymentsError } = await supabase.from('payments').upsert(
        payments.map((p) => ({
          id: p.id,
          userId: p.userId,
          userName: p.userName,
          membershipType: p.membershipType,
          amount: p.amount,
          paymentMethod: p.paymentMethod,
          renewalDate: p.renewalDate,
          paidAt: p.paidAt,
          notes: p.notes ?? null,
        }))
      );
      if (paymentsError) {
        console.warn('[Supabase] Error en sync de pagos:', paymentsError.message);
      } else {
        for (const p of payments) await markPaymentSynced(p.id);
        console.log(`[Supabase] ${payments.length} pagos pendientes sincronizados`);
      }
    } else {
      console.log('[Supabase] Pagos: sin pendientes por subir');
    }

    console.log('[Supabase] Sincronización completa finalizada');
  } catch (e) {
    // Sin internet — no es crítico, la app sigue funcionando
    console.warn('[Supabase] Sin conexión al iniciar sync');
  }
}
