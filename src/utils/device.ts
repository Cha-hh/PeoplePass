// ─── DETECCIÓN DE DISPOSITIVO ─────────────────────────────────────────────────
// Utilidades para adaptar layouts según si es iPad o iPhone.

import { Platform, Dimensions } from 'react-native';

const { width, height } = Dimensions.get('window');

// true en iPad, false en iPhone/Android
export const isIPad = Platform.OS === 'ios' && Platform.isPad;

// Dimensiones de pantalla
export const screenWidth  = width;
export const screenHeight = height;

// Ancho del sidebar de navegación en iPad
export const SIDEBAR_WIDTH = 220;

// Columnas de la grilla de usuarios según dispositivo
export const USER_GRID_COLUMNS = isIPad ? 2 : 1;

// Devuelve un valor distinto según si es iPad o no
export function ifIPad<T>(ipadValue: T, phoneValue: T): T {
  return isIPad ? ipadValue : phoneValue;
}
