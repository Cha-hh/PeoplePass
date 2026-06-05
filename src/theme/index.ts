// ─── TEMA VISUAL DE LA APP ───────────────────────────────────────────────────
// Define todos los colores, tamaños y tipografía usados en la interfaz.
// Cambiar un valor aquí lo aplica a toda la app de forma consistente.

export const colors = {
  // Fondos principales (escala de oscuro a menos oscuro)
  background: '#1a1f1e',        // Fondo base de todas las pantallas
  surface: '#232b29',           // Tarjetas, inputs, barras
  surfaceElevated: '#2c3634',   // Elementos sobre surface (modales, dropdowns)
  border: '#3a4a47',            // Bordes de tarjetas e inputs

  // Verde agua — color principal de la marca
  primary: '#3d7a6f',
  primaryLight: '#4e9e90',      // Versión más brillante para textos destacados
  primaryDark: '#2d5c54',       // Versión más oscura para estados presionados
  primaryMuted: '#2a4d47',      // Fondo suave para elementos seleccionados

  // Estados de acceso
  success: '#4caf82',           // Verde: acceso permitido
  successBg: '#1a3328',         // Fondo del modal de acceso exitoso
  error: '#e05c5c',             // Rojo: acceso denegado o membresía vencida
  errorBg: '#3a1e1e',           // Fondo del modal de acceso denegado
  warning: '#e0a84a',           // Amarillo: estado de espera / procesando
  warningBg: '#3a2e1a',

  // Textos
  textPrimary: '#e8f0ee',       // Texto principal (nombres, títulos)
  textSecondary: '#8fa8a3',     // Texto secundario (subtítulos, etiquetas)
  textMuted: '#5a7470',         // Texto tenue (fechas, hints)
  textInverse: '#0f1614',       // Texto sobre fondos claros

  white: '#ffffff',
  black: '#000000',
  overlay: 'rgba(0,0,0,0.6)',   // Fondo semitransparente de modales
};

// Espaciado uniforme en toda la app
export const spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  xxl: 48,
};

// Radios de bordes redondeados
export const radius = {
  sm: 6,
  md: 12,
  lg: 18,
  xl: 24,
  full: 999,  // Crea elementos completamente circulares / píldoras
};

// Tamaños de fuente
export const fontSize = {
  xs: 11,
  sm: 13,
  md: 15,
  lg: 18,
  xl: 22,
  xxl: 28,
  xxxl: 36,
};

// Pesos de fuente como constantes tipadas para TypeScript
export const fontWeight = {
  regular: '400' as const,
  medium: '500' as const,
  semibold: '600' as const,
  bold: '700' as const,
};
