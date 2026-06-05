// ─── CLIENTE DE SUPABASE ──────────────────────────────────────────────────────
// Inicializa la conexión con Supabase.
// Los datos (URL y Key) vienen de src/config.ts — cámbialos ahí.
//
// AsyncStorage se usa para que Supabase pueda cachear la sesión entre reinicios.

import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SUPABASE_URL, SUPABASE_ANON_KEY } from '../config';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
  auth: {
    storage: AsyncStorage,
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
  },
});

// Verifica si Supabase está configurado (URL no es el placeholder)
export function isSupabaseConfigured(): boolean {
  return SUPABASE_URL !== 'TU_SUPABASE_URL' && SUPABASE_ANON_KEY !== 'TU_SUPABASE_ANON_KEY';
}
