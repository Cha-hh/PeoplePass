// ─── ESTADO GLOBAL DE LA APP (Zustand) ───────────────────────────────────────
// Zustand es una librería de manejo de estado simple y rápida.
// Actúa como una "memoria compartida" entre todas las pantallas:
// cualquier pantalla puede leer o modificar usuarios y registros de acceso.
// Cuando el estado cambia, React Native re-renderiza automáticamente las pantallas afectadas.

import { create } from 'zustand';
import { User, AccessLog, Payment } from '../types';
import * as db from '../database';

interface AppState {
  users: User[];
  accessLogs: AccessLog[];
  payments: Payment[];
  isLoading: boolean;

  loadUsers: () => Promise<void>;
  addUser: (user: User) => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  getUserByQr: (qrCode: string) => Promise<User | null>;

  loadAccessLogs: () => Promise<void>;
  addAccessLog: (log: AccessLog) => Promise<void>;
  getLogsByDate: (date: string) => Promise<AccessLog[]>;

  loadPayments: () => Promise<void>;
  addPayment: (payment: Payment) => Promise<void>;
  getPaymentsByRange: (from: string, to: string) => Promise<Payment[]>;
}

export const useAppStore = create<AppState>((set, get) => ({
  users: [],
  accessLogs: [],
  payments: [],
  isLoading: false,

  // Carga todos los usuarios desde SQLite y los guarda en memoria
  loadUsers: async () => {
    set({ isLoading: true });
    const users = await db.getAllUsers();
    set({ users, isLoading: false });
  },

  // Guarda el usuario en SQLite y recarga la lista en memoria
  addUser: async (user) => {
    await db.createUser(user);
    await get().loadUsers();
  },

  // Actualiza el usuario en SQLite y recarga la lista
  updateUser: async (user) => {
    await db.updateUser(user);
    await get().loadUsers();
  },

  // Elimina el usuario de SQLite y lo quita del estado sin recargar toda la lista
  deleteUser: async (userId) => {
    await db.deleteUser(userId);
    set((state) => ({ users: state.users.filter((u) => u.id !== userId) }));
  },

  // Búsqueda directa en SQLite por contenido del QR (usado al escanear)
  getUserByQr: async (qrCode) => {
    return db.getUserByQr(qrCode);
  },

  // Carga los registros de acceso recientes desde SQLite
  loadAccessLogs: async () => {
    const accessLogs = await db.getAccessLogs();
    set({ accessLogs });
  },

  // Guarda el nuevo registro y lo agrega al inicio de la lista en memoria
  // sin recargar todos los registros (más eficiente)
  addAccessLog: async (log) => {
    await db.createAccessLog(log);
    set((state) => ({ accessLogs: [log, ...state.accessLogs] }));
  },

  getLogsByDate: async (date) => {
    return db.getAccessLogsByDate(date);
  },

  loadPayments: async () => {
    const payments = await db.getPayments();
    set({ payments });
  },

  addPayment: async (payment) => {
    await db.createPayment(payment);
    set((state) => ({ payments: [payment, ...state.payments] }));
  },

  getPaymentsByRange: async (from, to) => {
    return db.getPaymentsByDateRange(from, to);
  },
}));
