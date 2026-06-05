// ─── ESTADO GLOBAL DE LA APP (Zustand) ───────────────────────────────────────
// Zustand es una librería de manejo de estado simple y rápida.
// Actúa como una "memoria compartida" entre todas las pantallas:
// cualquier pantalla puede leer o modificar usuarios y registros de acceso.
// Cuando el estado cambia, React Native re-renderiza automáticamente las pantallas afectadas.

import { create } from 'zustand';
import { User, AccessLog } from '../types';
import * as db from '../database';

// Definición de qué datos y acciones expone el store
interface AppState {
  users: User[];          // Lista completa de usuarios en memoria
  accessLogs: AccessLog[]; // Lista de registros de acceso en memoria
  isLoading: boolean;     // Indica si hay una operación en curso

  // Acciones de usuarios
  loadUsers: () => Promise<void>;
  addUser: (user: User) => Promise<void>;
  updateUser: (user: User) => Promise<void>;
  deleteUser: (userId: string) => Promise<void>;
  getUserByQr: (qrCode: string) => Promise<User | null>;

  // Acciones de registros de acceso
  loadAccessLogs: () => Promise<void>;
  addAccessLog: (log: AccessLog) => Promise<void>;
  getLogsByDate: (date: string) => Promise<AccessLog[]>;
}

export const useAppStore = create<AppState>((set, get) => ({
  users: [],
  accessLogs: [],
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

  // Consulta directa a SQLite filtrada por fecha
  getLogsByDate: async (date) => {
    return db.getAccessLogsByDate(date);
  },
}));
