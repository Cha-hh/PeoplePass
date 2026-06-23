// ─── TIPOS GLOBALES DE LA APP ─────────────────────────────────────────────────

// full_pass / 3_pass / 2_pass → membresías mensuales de usuario registrado
// wellhub / fitness_pass       → apps externas, sin usuario, solo se loguea el acceso
// visit_pass                   → visita de días fijos (1-30), solo requiere nombre
export type MembershipType =
  | 'full_pass'
  | '3_pass'
  | '2_pass'
  | 'wellhub'
  | 'fitness_pass'
  | 'visit_pass'
  | 'trial_pass';   // QR de prueba: 3 visitas en 7 días

export type MembershipStatus = 'active' | 'expired' | 'suspended';

export type PaymentMethod = 'cash' | 'card';

export interface Payment {
  id: string;
  userId: string;
  userName: string;
  membershipType: MembershipType;
  amount: number;
  paymentMethod: PaymentMethod;
  renewalDate: string;
  paidAt: string;
  notes?: string;
}

// ─── Usuario registrado ───────────────────────────────────────────────────────
export interface User {
  id: string;
  name: string;
  email?: string;
  phone?: string;
  membershipType: MembershipType;
  membershipStatus: MembershipStatus;
  paymentDay: number;          // Día del mes en que paga (1-31); para visit_pass = 0
  startDate: string;           // Fecha de alta 'yyyy-MM-dd'
  renewalDate: string;         // Próxima renovación; para visit_pass = fecha lejana
  qrCode: string;              // Contenido único del QR: "PP-uuid"
  photoUri?: string;
  visitDays?: number;          // Solo visit_pass: total de días comprados (1-30)
  emergencyContactName?: string;   // Nombre del contacto de emergencia
  emergencyContactPhone?: string;  // Teléfono del contacto de emergencia
  createdAt: string;
  updatedAt: string;
}

// ─── Registro de acceso ───────────────────────────────────────────────────────
export interface AccessLog {
  id: string;
  userId?: string;
  userName?: string;
  membershipType: MembershipType;
  accessTime: string;
  status: 'granted' | 'denied';
  deniedReason?: 'expired' | 'not_scheduled_day' | 'unknown_qr';
  notes?: string;
}

// ─── Navegación ───────────────────────────────────────────────────────────────
export type NavParamList = {
  Scanner: undefined;
  Users: undefined;
  UserDetail: { userId: string };
  UserForm: { userId?: string };
  VisitForm: undefined;        // Registro de visitas de días fijos
  TrialForm: undefined;        // QR de prueba: 3 días en 1 semana
  AccessLogs: undefined;
};

// Membresías genéricas (Wellhub / Fitness Pass)
export interface GenericMembership {
  type: 'wellhub' | 'fitness_pass';
  label: string;
  qrCodes: string[];
}

// Etiquetas legibles para mostrar en la interfaz
export const MEMBERSHIP_LABELS: Record<MembershipType, string> = {
  full_pass:    'Full Pass',
  '3_pass':     '3 Pass',
  '2_pass':     '2 Pass',
  wellhub:      'Wellhub',
  fitness_pass: 'Fitness Pass',
  visit_pass:   'Visita',
  trial_pass:   'Prueba',
};

// Días semanales permitidos (solo aplica a 3_pass y 2_pass)
export const MEMBERSHIP_DAYS: Record<'full_pass' | '3_pass' | '2_pass', number> = {
  full_pass: 7,
  '3_pass':  3,
  '2_pass':  2,
};
