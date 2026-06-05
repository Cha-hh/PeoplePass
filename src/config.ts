// ─── CONFIGURACIÓN GLOBAL ─────────────────────────────────────────────────────
// Cambia los valores de este archivo para ajustar el comportamiento general
// de la app sin necesidad de buscar en el código.

// ── Correo para distribución de QRs ──────────────────────────────────────────
// Este es el correo que aparece pre-llenado como destinatario al enviar un QR.
// Cámbialo aquí cuando tengas el correo definitivo del gimnasio.
export const QR_EMAIL_RECIPIENT = 'lh151678@gmail.com';

// ── Nombre del gimnasio ───────────────────────────────────────────────────────
// Aparece en el asunto y cuerpo del correo enviado con los QRs.
export const GYM_NAME = 'People Pass';

// ── Supabase ──────────────────────────────────────────────────────────────────
// Obtén estos valores en: app.supabase.com → tu proyecto → Settings → API
//
//   SUPABASE_URL   → "Project URL"  (ej: https://abcdefgh.supabase.co)
//   SUPABASE_ANON_KEY → "anon public" (string largo que empieza con "eyJ...")
//
// Mientras no los configures la app sigue funcionando solo en local.
export const SUPABASE_URL = 'https://leouxhiftwsxnokupssq.supabase.co';
export const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imxlb3V4aGlmdHdzeG5va3Vwc3NxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzgxMDUwMTksImV4cCI6MjA5MzY4MTAxOX0.BaanFTrxBhpwkViY8Xi9Yp7Ci4gZJomeTUWaQjgJik4';

// ── Contenido de los QRs genéricos ───────────────────────────────────────────
// Estos son los textos que contienen los QRs de Wellhub y Fitness Pass
// cuando se generan desde esta app para distribución.
// Deben contener alguna de las palabras clave configuradas en la pantalla Config.
export const WELLHUB_QR_CONTENT = 'wellhub-access';
export const FITNESS_PASS_QR_CONTENT = 'fitnesspass-access';
