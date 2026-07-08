// ─── UTILIDADES GENERALES ─────────────────────────────────────────────────────
// Funciones reutilizables para generar IDs, calcular fechas, formatear texto
// y tomar decisiones de acceso. No tienen estado propio.

import { format, addDays, subDays, isBefore, parseISO, startOfWeek, differenceInCalendarDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { MembershipType, User, AccessLog } from '../types';

// ─── IDs y QR ─────────────────────────────────────────────────────────────────

// Genera un UUID v4 sin dependencias externas
export function generateId(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

// Genera el contenido del QR de un usuario: "PP-" + UUID
// El prefijo "PP-" ayuda a identificar que es un QR de People Pass
export function generateQrContent(): string {
  return `PP-${generateId()}`;
}

// ─── FECHAS DE MEMBRESÍA ──────────────────────────────────────────────────────

// Calcula la fecha de vencimiento sumando exactamente 30 días desde una fecha base.
// Esto maneja automáticamente meses de 28, 29, 30 y 31 días:
//   • 15 ene + 30 = 14 feb  (sin importar si feb tiene 28 o 29)
//   • 30 ene + 30 = 1 mar   (salta sobre febrero)
//   • 1 dic  + 30 = 31 dic
//
// Para renovar: pasa la fecha actual de vencimiento como base si aún no venció,
// o no pases nada (usa hoy) si ya venció → siempre +30 días desde el punto correcto.
export function calculateRenewalDate(fromDate?: Date): string {
  const base = fromDate ?? new Date();
  return format(addDays(base, 30), 'yyyy-MM-dd');
}

// Retorna el estado de pago de un usuario:
//   'today' → el día de renovación es HOY (pago vence hoy)
//   'soon'  → faltan 1, 2 o 3 días para el pago
//   null    → sin alerta (membresías sin fecha de pago mensual)
export function getPaymentStatus(user: User): 'today' | 'soon' | null {
  // Solo aplica a membresías mensuales
  if (['visit_pass', 'trial_pass', 'wellhub', 'fitness_pass'].includes(user.membershipType)) return null;
  const renewal = parseISO(user.renewalDate);
  const diff = differenceInCalendarDays(renewal, new Date());
  if (diff === 0) return 'today';
  if (diff >= 1 && diff <= 3) return 'soon';
  return null;
}

// Devuelve true si la fecha de renovación del usuario ya pasó.
// Los visit_pass no expiran por fecha — su expiración la maneja el escáner por días usados.
export function isMembershipExpired(user: User): boolean {
  if (user.membershipType === 'visit_pass') return false;
  const renewal = parseISO(user.renewalDate);
  return isBefore(renewal, new Date());
}

// Valida si el usuario puede acceder hoy según su tipo de membresía
// y cuántos días ha asistido esta semana
export function isAllowedToday(membershipType: MembershipType, usedDaysThisWeek: number): boolean {
  if (membershipType === 'full_pass') return true;
  if (membershipType === '3_pass') return usedDaysThisWeek < 3;
  if (membershipType === '2_pass') return usedDaysThisWeek < 2;
  return true; // Wellhub y Fitness Pass siempre se registran sin restricción
}

// ─── FORMATEO DE FECHAS ───────────────────────────────────────────────────────

// Muestra fecha en formato legible: "15 de enero 2025"
export function formatDate(isoString: string): string {
  return format(parseISO(isoString), "d 'de' MMMM yyyy", { locale: es });
}

// Muestra fecha y hora: "15 ene 2025, 09:30"
export function formatDateTime(isoString: string): string {
  return format(parseISO(isoString), "d MMM yyyy, HH:mm", { locale: es });
}

// Solo la hora: "09:30"
export function formatTime(isoString: string): string {
  return format(parseISO(isoString), 'HH:mm', { locale: es });
}

// Primer día de la semana actual (lunes) en formato ISO local.
export function currentWeekStart(): string {
  const monday = startOfWeek(new Date(), { weekStartsOn: 1 });
  return format(monday, "yyyy-MM-dd'T'00:00:00.000");
}

// Inicio del período de membresía actual: renewalDate − 30 días.
// Para 2-pass y 3-pass: los días usados se cuentan dentro de este rango.
export function getPeriodStart(renewalDate: string): string {
  const start = subDays(parseISO(renewalDate), 30);
  return format(start, "yyyy-MM-dd'T'00:00:00.000");
}

// Fecha de hoy en horario LOCAL del dispositivo: "2025-01-15"
// IMPORTANTE: no usar toISOString() aquí porque devuelve fecha UTC,
// y si el dispositivo está en UTC-6, una hora local de las 7pm sería ya día siguiente en UTC.
export function todayISO(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

// Fecha y hora actual en formato local (NO UTC) para guardar en la base de datos.
// Así la fecha almacenada siempre coincide con el día local al filtrar con LIKE 'yyyy-MM-dd%'.
export function nowISO(): string {
  return format(new Date(), "yyyy-MM-dd'T'HH:mm:ss.SSS");
}

// ─── COLORES POR MEMBRESÍA ────────────────────────────────────────────────────

// Retorna el color del badge según el tipo de membresía (verde agua en distintos tonos)
export function getMembershipColor(type: MembershipType): string {
  switch (type) {
    case 'full_pass':    return '#4e9e90';  // Verde agua claro
    case '3_pass':       return '#3d7a6f';  // Verde agua medio
    case '2_pass':       return '#2d5c54';  // Verde agua oscuro
    case 'wellhub':      return '#7a6f9e';  // Púrpura
    case 'fitness_pass': return '#9e7a3d';  // Dorado
    case 'visit_pass':   return '#4e7a9e';  // Azul acero para visitas
    case 'trial_pass':   return '#b06820';  // Naranja ámbar para pruebas
  }
}

// ─── DETECCIÓN DE MEMBRESÍAS GENÉRICAS ───────────────────────────────────────

// Patrones en memoria (se cargan al iniciar la app desde AsyncStorage)
let _wellhubPatterns = ['wellhub', 'gympass'];
let _fitnessPatterns = ['fitpass', 'fitnesspass', 'fitness_pass'];

// Carga los patrones guardados por el usuario desde AsyncStorage.
// Se llama una vez al iniciar la app (desde App.tsx).
export async function loadGenericPatterns(): Promise<void> {
  try {
    const AsyncStorage = (await import('@react-native-async-storage/async-storage')).default;
    const wh = await AsyncStorage.getItem('patterns_wellhub');
    const fp = await AsyncStorage.getItem('patterns_fitnesspass');
    if (wh) _wellhubPatterns = JSON.parse(wh);
    if (fp) _fitnessPatterns = JSON.parse(fp);
  } catch {
    // Si falla la carga, usa los patrones predeterminados en memoria
  }
}

// Analiza el contenido de un QR escaneado para detectar si proviene de
// Wellhub o Fitness Pass usando los patrones configurados en Settings.
export function detectGenericMembership(qrData: string): 'wellhub' | 'fitness_pass' | null {
  const lower = qrData.toLowerCase();
  if (_wellhubPatterns.some((p) => lower.includes(p))) return 'wellhub';
  if (_fitnessPatterns.some((p) => lower.includes(p))) return 'fitness_pass';
  return null;
}

// ─── CONSTRUCCIÓN DE REGISTROS DE ACCESO ─────────────────────────────────────

// Crea un objeto AccessLog listo para guardar en la base de datos.
// Centraliza la creación para evitar repetir el mismo código en cada pantalla.
export function buildAccessLog(params: {
  userId?: string;
  userName?: string;
  membershipType: MembershipType;
  status: AccessLog['status'];
  deniedReason?: AccessLog['deniedReason'];
}): AccessLog {
  return {
    id: generateId(),
    userId: params.userId,
    userName: params.userName,
    membershipType: params.membershipType,
    accessTime: nowISO(),  // Marca de tiempo exacta del escaneo
    status: params.status,
    deniedReason: params.deniedReason,
  };
}
