// ─── BASE DE DATOS LOCAL (SQLite) ─────────────────────────────────────────────
// Maneja toda la persistencia de datos en el dispositivo.
// Los datos se guardan localmente en el iPad, sin necesidad de internet.
// expo-sqlite usa la misma sintaxis que SQL estándar.

import * as SQLite from 'expo-sqlite';
import { User, AccessLog, Payment } from '../types';
import { syncUserToSupabase, deleteUserFromSupabase, syncAccessLogToSupabase, syncPaymentToSupabase } from './sync';
import { syncUserToGoogleSheets, syncAccessLogToGoogleSheets } from './googleSheets';

// Instancia única de la base de datos (patrón singleton)
let db: SQLite.SQLiteDatabase;

// Retorna la conexión a la base de datos, creándola si no existe
export async function getDatabase(): Promise<SQLite.SQLiteDatabase> {
  if (!db) {
    db = await SQLite.openDatabaseAsync('peoplepass.db');
  }
  return db;
}

// ─── INICIALIZACIÓN ───────────────────────────────────────────────────────────
// Crea las tablas si no existen. Se llama una vez al arrancar la app.
export async function initDatabase(): Promise<void> {
  const database = await getDatabase();

  await database.execAsync(`
    -- WAL (Write-Ahead Logging) mejora el rendimiento en lecturas/escrituras simultáneas
    PRAGMA journal_mode = WAL;

    -- Tabla de usuarios registrados
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY NOT NULL,
      name TEXT NOT NULL,
      email TEXT,
      phone TEXT,
      membershipType TEXT NOT NULL,
      membershipStatus TEXT NOT NULL DEFAULT 'active',
      paymentDay INTEGER NOT NULL,
      startDate TEXT NOT NULL,
      renewalDate TEXT NOT NULL,
      qrCode TEXT NOT NULL UNIQUE,
      photoUri TEXT,
      visitDays INTEGER,
      emergencyContactName TEXT,
      emergencyContactPhone TEXT,
      createdAt TEXT NOT NULL,
      updatedAt TEXT NOT NULL
    );

    -- Tabla de registros de acceso (cada escaneo de QR)
    CREATE TABLE IF NOT EXISTS access_logs (
      id TEXT PRIMARY KEY NOT NULL,
      userId TEXT,               -- NULL para Wellhub / Fitness Pass
      userName TEXT,
      membershipType TEXT NOT NULL,
      accessTime TEXT NOT NULL,
      status TEXT NOT NULL,      -- 'granted' o 'denied'
      deniedReason TEXT,
      notes TEXT
    );

    -- Tabla de pagos registrados al renovar membresía
    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY NOT NULL,
      userId TEXT NOT NULL,
      userName TEXT NOT NULL,
      membershipType TEXT NOT NULL,
      amount REAL NOT NULL,
      paymentMethod TEXT NOT NULL,
      renewalDate TEXT NOT NULL,
      paidAt TEXT NOT NULL,
      notes TEXT
    );

    -- Índices para acelerar las búsquedas más comunes
    CREATE INDEX IF NOT EXISTS idx_access_logs_time ON access_logs(accessTime);
    CREATE INDEX IF NOT EXISTS idx_access_logs_userId ON access_logs(userId);
    CREATE INDEX IF NOT EXISTS idx_users_qrCode ON users(qrCode);
    CREATE INDEX IF NOT EXISTS idx_payments_paidAt ON payments(paidAt);
    CREATE INDEX IF NOT EXISTS idx_payments_userId ON payments(userId);
  `);

  // Migraciones: agrega columnas si la BD ya existía sin ellas
  const migrations = [
    'ALTER TABLE users ADD COLUMN visitDays INTEGER;',
    'ALTER TABLE users ADD COLUMN emergencyContactName TEXT;',
    'ALTER TABLE users ADD COLUMN emergencyContactPhone TEXT;',
    // synced=1 marca que el pago ya existe en Supabase — evita que initialSync
    // lo vuelva a subir y resucite pagos que se borraron manualmente en el dashboard
    'ALTER TABLE payments ADD COLUMN synced INTEGER NOT NULL DEFAULT 0;',
  ];
  for (const sql of migrations) {
    try { await database.execAsync(sql); } catch { /* columna ya existe */ }
  }
}

// ─── OPERACIONES DE USUARIOS ──────────────────────────────────────────────────

// Inserta un nuevo usuario en SQLite y lo sincroniza con Supabase en segundo plano
export async function createUser(user: User): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO users (id, name, email, phone, membershipType, membershipStatus, paymentDay,
      startDate, renewalDate, qrCode, photoUri, visitDays,
      emergencyContactName, emergencyContactPhone, createdAt, updatedAt)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [user.id, user.name, user.email ?? null, user.phone ?? null, user.membershipType,
     user.membershipStatus, user.paymentDay, user.startDate, user.renewalDate,
     user.qrCode, user.photoUri ?? null, user.visitDays ?? null,
     user.emergencyContactName ?? null, user.emergencyContactPhone ?? null,
     user.createdAt, user.updatedAt]
  );
  // Sync en segundo plano — no bloquea la UI aunque no haya internet
  syncUserToSupabase(user);
  syncUserToGoogleSheets(user, 'upsert');
}

// Actualiza los datos de un usuario existente (no modifica su QR ni fecha de alta)
export async function updateUser(user: User): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `UPDATE users SET name=?, email=?, phone=?, membershipType=?, membershipStatus=?, paymentDay=?,
      renewalDate=?, photoUri=?, visitDays=?, emergencyContactName=?, emergencyContactPhone=?, updatedAt=?
     WHERE id=?`,
    [user.name, user.email ?? null, user.phone ?? null, user.membershipType,
     user.membershipStatus, user.paymentDay, user.renewalDate,
     user.photoUri ?? null, user.visitDays ?? null,
     user.emergencyContactName ?? null, user.emergencyContactPhone ?? null,
     user.updatedAt, user.id]
  );
  syncUserToSupabase(user);
  syncUserToGoogleSheets(user, 'upsert');
}

// Elimina un usuario permanentemente (local, Supabase y Google Sheets)
export async function deleteUser(userId: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('DELETE FROM users WHERE id=?', [userId]);
  deleteUserFromSupabase(userId);
  syncUserToGoogleSheets({ id: userId } as any, 'delete');
}

// Retorna todos los usuarios ordenados alfabéticamente
export async function getAllUsers(): Promise<User[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<User>('SELECT * FROM users ORDER BY name ASC');
  return rows;
}

// Busca un usuario por su ID único
export async function getUserById(id: string): Promise<User | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<User>('SELECT * FROM users WHERE id=?', [id]);
  return row ?? null;
}

// Busca un usuario por el contenido de su código QR (usado al escanear)
export async function getUserByQr(qrCode: string): Promise<User | null> {
  const database = await getDatabase();
  const clean = qrCode.trim();
  // Algunos escáneres USB suprimen los guiones del UUID.
  // Comparamos también con guiones eliminados en ambos lados para cubrir ese caso.
  const row = await database.getFirstAsync<User>(
    `SELECT * FROM users WHERE
       qrCode = ?
       OR LOWER(qrCode) = LOWER(?)
       OR REPLACE(LOWER(qrCode),'-','') = REPLACE(LOWER(?)  ,'-','')`,
    [clean, clean, clean]
  );
  return row ?? null;
}

// ─── OPERACIONES DE ACCESOS ───────────────────────────────────────────────────

// Guarda un nuevo registro de acceso localmente y lo sincroniza con Supabase
export async function createAccessLog(log: AccessLog): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO access_logs (id, userId, userName, membershipType, accessTime, status, deniedReason, notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [log.id, log.userId ?? null, log.userName ?? null, log.membershipType,
     log.accessTime, log.status, log.deniedReason ?? null, log.notes ?? null]
  );
  // El acceso queda registrado aunque no haya internet
  syncAccessLogToSupabase(log);
  syncAccessLogToGoogleSheets(log);
}

// Retorna los últimos registros de acceso (por defecto los 200 más recientes)
export async function getAccessLogs(limit = 200, offset = 0): Promise<AccessLog[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<AccessLog>(
    'SELECT * FROM access_logs ORDER BY accessTime DESC LIMIT ? OFFSET ?',
    [limit, offset]
  );
  return rows;
}

// Filtra registros de acceso por fecha específica (formato: 'yyyy-MM-dd')
// Usa LIKE '2024-01-15%' para buscar todos los registros de ese día
export async function getAccessLogsByDate(date: string): Promise<AccessLog[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<AccessLog>(
    `SELECT * FROM access_logs WHERE accessTime LIKE ? ORDER BY accessTime DESC`,
    [`${date}%`]
  );
  return rows;
}

// Historial de accesos de un usuario específico (para la pantalla de detalle)
export async function getAccessLogsByUser(userId: string): Promise<AccessLog[]> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<AccessLog>(
    'SELECT * FROM access_logs WHERE userId=? ORDER BY accessTime DESC',
    [userId]
  );
  return rows;
}

// ── Reglas de acceso por membresía ───────────────────────────────────────────

// Verifica si el usuario ya tuvo un acceso EXITOSO HOY (mismo día calendario).
// El reset es a medianoche: a las 00:00 puede volver a entrar.
// Usa el prefijo de fecha local 'yyyy-MM-dd' que coincide con como guardamos nowISO().
export async function getUserAccessToday(userId: string, today: string): Promise<AccessLog | null> {
  const database = await getDatabase();
  const row = await database.getFirstAsync<AccessLog>(
    `SELECT * FROM access_logs
     WHERE userId=? AND status='granted' AND accessTime LIKE ?
     ORDER BY accessTime DESC LIMIT 1`,
    [userId, `${today}%`]
  );
  return row ?? null;
}

// Cuenta cuántos DÍAS DISTINTOS dentro del período de membresía actual
// el usuario tuvo al menos un acceso exitoso.
// Se usa para los límites de 2-pass (8 días/mes) y 3-pass (12 días/mes).
// periodStart = renewalDate − 30 días (inicio del ciclo actual de membresía).
export async function getUserAccessDaysThisPeriod(userId: string, periodStart: string): Promise<number> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ day: string }>(
    `SELECT DISTINCT substr(accessTime, 1, 10) as day
     FROM access_logs
     WHERE userId=? AND status='granted' AND accessTime >= ?`,
    [userId, periodStart]
  );
  return rows.length;
}

// Cuenta cuántos DÍAS DISTINTOS (en toda la historia) tuvo acceso exitoso un visit_pass.
// Cuando este número alcanza el total de días comprados (visitDays), el QR queda inactivo.
export async function getVisitDaysUsed(userId: string): Promise<number> {
  const database = await getDatabase();
  const rows = await database.getAllAsync<{ day: string }>(
    `SELECT DISTINCT substr(accessTime, 1, 10) as day
     FROM access_logs
     WHERE userId=? AND status='granted'`,
    [userId]
  );
  return rows.length;
}

// ─── OPERACIONES DE PAGOS ─────────────────────────────────────────────────────

export async function createPayment(payment: Payment): Promise<void> {
  const database = await getDatabase();
  await database.runAsync(
    `INSERT INTO payments (id, userId, userName, membershipType, amount, paymentMethod, renewalDate, paidAt, notes, synced)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0)`,
    [payment.id, payment.userId, payment.userName, payment.membershipType,
     payment.amount, payment.paymentMethod, payment.renewalDate, payment.paidAt, payment.notes ?? null]
  );
  syncPaymentToSupabase(payment).then((ok) => {
    if (ok) markPaymentSynced(payment.id);
  });
}

export async function markPaymentSynced(id: string): Promise<void> {
  const database = await getDatabase();
  await database.runAsync('UPDATE payments SET synced=1 WHERE id=?', [id]);
}

export async function getUnsyncedPayments(limit = 500): Promise<Payment[]> {
  const database = await getDatabase();
  return database.getAllAsync<Payment>(
    'SELECT * FROM payments WHERE synced=0 ORDER BY paidAt DESC LIMIT ?', [limit]
  );
}

export async function getPayments(limit = 200): Promise<Payment[]> {
  const database = await getDatabase();
  return database.getAllAsync<Payment>(
    'SELECT * FROM payments ORDER BY paidAt DESC LIMIT ?', [limit]
  );
}

export async function getPaymentsByDateRange(from: string, to: string): Promise<Payment[]> {
  const database = await getDatabase();
  return database.getAllAsync<Payment>(
    'SELECT * FROM payments WHERE paidAt >= ? AND paidAt <= ? ORDER BY paidAt DESC',
    [from, to + 'T23:59:59']
  );
}

export async function getPaymentsByUser(userId: string): Promise<Payment[]> {
  const database = await getDatabase();
  return database.getAllAsync<Payment>(
    'SELECT * FROM payments WHERE userId=? ORDER BY paidAt DESC', [userId]
  );
}
