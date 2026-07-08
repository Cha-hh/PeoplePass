import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity, Switch,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { isIPad } from '../utils/device';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as Speech from 'expo-speech';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { isMembershipExpired, buildAccessLog, todayISO, getPeriodStart } from '../utils';
import { AccessLog, MembershipType } from '../types';
import { getUserAccessToday, getUserAccessDaysThisPeriod, getVisitDaysUsed } from '../database';
import AccessModal from '../components/AccessModal';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

type ScanResult = {
  user?: { name: string; membershipType: MembershipType; renewalDate: string } | null;
  status: 'granted' | 'denied';
  deniedReason?: AccessLog['deniedReason'] | 'already_today' | 'monthly_limit' | 'visit_expired';
  membershipType: MembershipType;
  alreadyAccessedAt?: string;
  monthlyUsed?: number;
  monthlyLimit?: number;
  visitDaysUsed?: number;
  visitDaysTotal?: number;
} | null;

const USB_MODE_KEY = 'scanner_usb_mode';

// Saludo según la hora del día
function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour >= 5  && hour < 12) return 'Buenos días';
  if (hour >= 12 && hour < 19) return 'Buenas tardes';
  return 'Buenas noches';
}

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [scanResult, setScanResult]     = useState<ScanResult>(null);
  const [usbInput, setUsbInput]         = useState('');
  const [usbMode, setUsbMode]           = useState(false);
  const [lastRaw, setLastRaw]           = useState<string | null>(null);
  const [usbDebug, setUsbDebug]         = useState<string>('');
  const [now, setNow]                   = useState(new Date());

  const usbRef      = useRef<TextInput>(null);
  const cooldownRef = useRef(false);
  const usbValueRef = useRef(''); // ref síncrono para no depender del estado async

  const { getUserByQr, addAccessLog } = useAppStore();

  // Reloj en tiempo real — actualiza cada 30 segundos
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(USB_MODE_KEY).then((v) => {
      if (v === 'true') setUsbMode(true);
    });
  }, []);

  const toggleUsbMode = (value: boolean) => {
    setUsbMode(value);
    AsyncStorage.setItem(USB_MODE_KEY, value ? 'true' : 'false');
  };

  // ── Lógica de escaneo ────────────────────────────────────────────────────
  const processQr = useCallback(async (data: string) => {
    if (cooldownRef.current) return;
    cooldownRef.current = true;

    const clean = data.replace(/[^\x20-\x7E]/g, '').trim();
    setLastRaw(clean || data);
    setTimeout(() => setLastRaw(null), 4000);

    if (clean.length < 3) { cooldownRef.current = false; return; }

    const user = await getUserByQr(clean);

    if (!user) {
      await addAccessLog(buildAccessLog({ membershipType: 'full_pass', status: 'denied', deniedReason: 'unknown_qr' }));
      setScanResult({ status: 'denied', deniedReason: 'unknown_qr', membershipType: 'full_pass' });
      speak('denied_unknown');

    } else if (isMembershipExpired(user)) {
      await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'denied', deniedReason: 'expired' }));
      setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'denied', deniedReason: 'expired', membershipType: user.membershipType });
      speak(user.membershipType === 'trial_pass' ? 'denied_trial_period' : 'denied_expired');

    } else {
      const accessToday = await getUserAccessToday(user.id, todayISO());
      if (accessToday) {
        setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'denied', deniedReason: 'already_today' as any, membershipType: user.membershipType, alreadyAccessedAt: accessToday.accessTime });
        speak('denied_today');

      } else if (user.membershipType === '3_pass' || user.membershipType === '2_pass') {
        const monthLimit = user.membershipType === '3_pass' ? 12 : 8;
        const daysUsed   = await getUserAccessDaysThisPeriod(user.id, getPeriodStart(user.renewalDate));
        if (daysUsed >= monthLimit) {
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'denied', deniedReason: 'monthly_limit', membershipType: user.membershipType, monthlyUsed: daysUsed, monthlyLimit: monthLimit });
          speak('denied_monthly');
        } else {
          await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'granted' }));
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'granted', membershipType: user.membershipType, monthlyUsed: daysUsed + 1, monthlyLimit: monthLimit });
          speak('granted');
        }

      } else if (user.membershipType === 'visit_pass') {
        const totalDays = user.visitDays ?? 1;
        const daysUsed  = await getVisitDaysUsed(user.id);
        if (daysUsed >= totalDays) {
          await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'denied', deniedReason: 'expired' }));
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'denied', deniedReason: 'visit_expired', membershipType: user.membershipType, visitDaysUsed: daysUsed, visitDaysTotal: totalDays });
          speak('denied_visit');
        } else {
          await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'granted' }));
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'granted', membershipType: user.membershipType, visitDaysUsed: daysUsed + 1, visitDaysTotal: totalDays });
          speak('granted');
        }

      } else if (user.membershipType === 'trial_pass') {
        const daysUsed  = await getVisitDaysUsed(user.id);
        const totalDays = user.visitDays ?? 3;
        if (daysUsed >= totalDays) {
          await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'denied', deniedReason: 'expired' }));
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'denied', deniedReason: 'visit_expired', membershipType: user.membershipType, visitDaysUsed: daysUsed, visitDaysTotal: totalDays });
          speak('denied_trial_days');
        } else {
          await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'granted' }));
          setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'granted', membershipType: user.membershipType, visitDaysUsed: daysUsed + 1, visitDaysTotal: totalDays });
          speak('granted');
        }

      } else {
        await addAccessLog(buildAccessLog({ userId: user.id, userName: user.name, membershipType: user.membershipType, status: 'granted' }));
        setScanResult({ user: { name: user.name, membershipType: user.membershipType, renewalDate: user.renewalDate }, status: 'granted', membershipType: user.membershipType });
        speak('granted');
      }
    }

    setTimeout(() => {
      cooldownRef.current = false;
      setScanResult(null);
      setUsbInput('');
      usbRef.current?.focus();
    }, 3500);
  }, [getUserByQr, addAccessLog]);

  const handleUsbChange = (text: string) => {
    usbValueRef.current = text;
    // Debug: muestra hex de caracteres especiales para diagnóstico
    const hex = Array.from(text).map(c => c.charCodeAt(0) < 32 || c.charCodeAt(0) > 126
      ? `[${c.charCodeAt(0)}]` : c).join('');
    setUsbDebug(hex);

    if (text.includes('\r') || text.includes('\n') || text.includes('\t')) {
      const trimmed = text.replace(/[^\x20-\x7E]/g, '').trim();
      if (trimmed.length > 2) processQr(trimmed);
      setUsbInput('');
      usbValueRef.current = '';
    } else {
      setUsbInput(text);
    }
  };

  const handleUsbSubmit = () => {
    const raw     = usbValueRef.current || usbInput;
    const trimmed = raw.replace(/[^\x20-\x7E]/g, '').trim();
    setUsbDebug(`SUBMIT→"${trimmed}"`);
    if (trimmed.length > 2) processQr(trimmed);
    setUsbInput('');
    usbValueRef.current = '';
  };

  useEffect(() => {
    const interval = setInterval(() => {
      if (!cooldownRef.current) usbRef.current?.focus();
    }, 2000);
    return () => clearInterval(interval);
  }, []);

  const SPEECH_MESSAGES: Record<string, string> = {
    granted:             'Bienvenido',
    denied_expired:      'Membresía vencida',
    denied_trial_period: 'Período de prueba vencido',
    denied_visit:        'Días de visita agotados',
    denied_trial_days:   'Días de prueba agotados',
    denied_today:        'Ya registrado hoy',
    denied_monthly:      'Límite mensual alcanzado',
    denied_unknown:      'Código no reconocido',
  };

  const speak = (key: string) => {
    Speech.stop();
    Speech.speak(SPEECH_MESSAGES[key] ?? key, { language: 'es-MX', rate: 0.95, pitch: key === 'granted' ? 1.1 : 0.85 });
  };

  const isBlocked = cooldownRef.current;

  // Datos para la cabecera de bienvenida
  const greeting  = getGreeting();
  const timeStr   = format(now, 'HH:mm');
  const dateStr   = format(now, "EEEE d 'de' MMMM", { locale: es });
  // Capitaliza primera letra
  const dateCap   = dateStr.charAt(0).toUpperCase() + dateStr.slice(1);

  // Tamaños del marco QR según dispositivo
  const FRAME_SIZE   = isIPad ? 300 : 210;
  const CORNER_SIZE  = isIPad ? 32  : 22;
  const CORNER_WIDTH = isIPad ? 4   : 3;

  // Componente de cámara / USB reutilizable
  const CameraPanel = (
    <View style={styles.cameraBox}>
      {usbMode ? (
        <View style={styles.usbPanel}>
          <Text style={styles.usbGlyph}>⬡</Text>
          <Text style={styles.usbReady}>{isBlocked ? 'Procesando...' : 'Escáner listo'}</Text>
          <Text style={styles.usbHint}>Acerca el código QR al escáner</Text>
          <View style={styles.statusPill}>
            <View style={[styles.statusDot, { backgroundColor: isBlocked ? colors.warning : colors.success }]} />
            <Text style={styles.statusText}>{isBlocked ? 'Procesando...' : 'Esperando escaneo'}</Text>
          </View>
        </View>
      ) : permission?.granted ? (
        <View style={styles.cameraWrapper}>
          <CameraView
            style={StyleSheet.absoluteFill}
            facing="back"
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={({ data }) => processQr(data)}
          />
          <View style={styles.overlay}>
            <View style={[styles.frame, { width: FRAME_SIZE, height: FRAME_SIZE }]}>
              <View style={[styles.corner, styles.cornerTL, { width: CORNER_SIZE, height: CORNER_SIZE, borderTopWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH }]} />
              <View style={[styles.corner, styles.cornerTR, { width: CORNER_SIZE, height: CORNER_SIZE, borderTopWidth: CORNER_WIDTH, borderRightWidth: CORNER_WIDTH }]} />
              <View style={[styles.corner, styles.cornerBL, { width: CORNER_SIZE, height: CORNER_SIZE, borderBottomWidth: CORNER_WIDTH, borderLeftWidth: CORNER_WIDTH }]} />
              <View style={[styles.corner, styles.cornerBR, { width: CORNER_SIZE, height: CORNER_SIZE, borderBottomWidth: CORNER_WIDTH, borderRightWidth: CORNER_WIDTH }]} />
            </View>
            <Text style={styles.scanHint}>{isBlocked ? 'Procesando...' : 'Apunta el QR al recuadro'}</Text>
          </View>
        </View>
      ) : (
        <View style={styles.noCameraPanel}>
          <Text style={styles.noCameraIcon}>📷</Text>
          <Text style={styles.noCameraTitle}>Cámara no disponible</Text>
          <TouchableOpacity style={styles.permBtn} onPress={requestPermission}>
            <Text style={styles.permBtnText}>Permitir acceso</Text>
          </TouchableOpacity>
        </View>
      )}
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* Input oculto para escáner USB */}
      <TextInput
        ref={usbRef}
        style={styles.hiddenInput}
        value={usbInput}
        onChangeText={handleUsbChange}
        onSubmitEditing={handleUsbSubmit}
        blurOnSubmit={false}
        autoCorrect={false}
        autoCapitalize="none"
        autoComplete="off"
        spellCheck={false}
        showSoftInputOnFocus={false}
      />

      {isIPad ? (
        /* ══════════════════════════════════════════════
           LAYOUT iPad: dos columnas
           Izquierda (60%) → bienvenida grande
           Derecha  (40%) → cámara compacta
           ══════════════════════════════════════════════ */
        <View style={styles.ipadLayout}>

          {/* Columna izquierda — bienvenida */}
          <View style={styles.ipadWelcomeCol}>
            {/* Hora grande */}
            <Text style={styles.ipadClock}>{timeStr}</Text>
            <Text style={styles.ipadDate}>{dateCap}</Text>

            {/* Separador */}
            <View style={styles.ipadDivider} />

            {/* Saludo */}
            <Text style={styles.ipadGreeting}>{greeting} 👋</Text>
            <Text style={styles.ipadInstruction}>
              {usbMode
                ? 'Acerca tu QR al escáner para registrar tu acceso'
                : 'Coloca tu código QR frente a la cámara para registrar tu acceso'}
            </Text>

            {/* Estado del sistema */}
            <View style={[styles.statusPill, { marginTop: spacing.xl }]}>
              <View style={[styles.statusDot, { backgroundColor: isBlocked ? colors.warning : colors.success }]} />
              <Text style={styles.statusText}>
                {isBlocked ? 'Procesando acceso...' : 'Sistema listo'}
              </Text>
            </View>

            {lastRaw && (
              <View style={[styles.debugChip, { marginTop: spacing.sm }]}>
                <Text style={styles.debugLabel}>QR: </Text>
                <Text style={styles.debugValue} numberOfLines={1}>
                  {lastRaw.length > 30 ? lastRaw.substring(0, 30) + '…' : lastRaw}
                </Text>
              </View>
            )}
            {usbDebug !== '' && (
              <View style={[styles.debugChip, { marginTop: spacing.xs }]}>
                <Text style={styles.debugLabel}>USB: </Text>
                <Text style={styles.debugValue} numberOfLines={2}>
                  {usbDebug.length > 60 ? usbDebug.substring(0, 60) + '…' : usbDebug}
                </Text>
              </View>
            )}
          </View>

          {/* Columna derecha — cámara + toggle */}
          <View style={styles.ipadCameraCol}>
            {/* Toggle en la esquina superior */}
            <View style={styles.toggleRow}>
              <Text style={[styles.modeLabel, !usbMode ? styles.modeLabelActive : styles.modeLabelInactive]}>📷 Cámara</Text>
              <Switch
                value={usbMode}
                onValueChange={toggleUsbMode}
                trackColor={{ false: colors.primaryMuted, true: 'rgba(78,122,158,0.4)' }}
                thumbColor={usbMode ? '#4e7a9e' : colors.primaryLight}
              />
              <Text style={[styles.modeLabel, usbMode ? styles.modeLabelActive : styles.modeLabelInactive]}>🔌 USB</Text>
            </View>

            {/* Cámara */}
            {CameraPanel}
          </View>
        </View>

      ) : (
        /* ══════════════════════════════════════════════
           LAYOUT iPhone: columna vertical
           ══════════════════════════════════════════════ */
        <>
          <View style={styles.welcomeHeader}>
            <View style={styles.welcomeLeft}>
              <Text style={styles.greeting}>{greeting} 👋</Text>
              <Text style={styles.instruction}>
                {usbMode ? 'Acerca el QR al escáner' : 'Coloca el QR frente a la cámara'}
              </Text>
            </View>
            <View style={styles.welcomeRight}>
              <Text style={styles.clock}>{timeStr}</Text>
              <Text style={styles.date}>{dateCap}</Text>
              <View style={styles.modeToggle}>
                <Text style={[styles.modeLabel, !usbMode ? styles.modeLabelActive : styles.modeLabelInactive]}>📷</Text>
                <Switch
                  value={usbMode}
                  onValueChange={toggleUsbMode}
                  trackColor={{ false: colors.primaryMuted, true: 'rgba(78,122,158,0.4)' }}
                  thumbColor={usbMode ? '#4e7a9e' : colors.primaryLight}
                  style={{ transform: [{ scale: 0.75 }] }}
                />
                <Text style={[styles.modeLabel, usbMode ? styles.modeLabelActive : styles.modeLabelInactive]}>🔌</Text>
              </View>
            </View>
          </View>

          <View style={styles.centerArea}>
            {CameraPanel}
          </View>

          <View style={styles.footer}>
            <View style={styles.statusPill}>
              <View style={[styles.statusDot, { backgroundColor: isBlocked ? colors.warning : colors.success }]} />
              <Text style={styles.statusText}>{isBlocked ? 'Procesando...' : 'Listo para escanear'}</Text>
            </View>
            {lastRaw && (
              <View style={styles.debugChip}>
                <Text style={styles.debugLabel}>QR: </Text>
                <Text style={styles.debugValue} numberOfLines={1}>
                  {lastRaw.length > 36 ? lastRaw.substring(0, 36) + '…' : lastRaw}
                </Text>
              </View>
            )}
          </View>
        </>
      )}

      {scanResult && (
        <AccessModal result={scanResult} onClose={() => setScanResult(null)} />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:   { flex: 1, backgroundColor: colors.background },
  hiddenInput: { position: 'absolute', width: 1, height: 1, opacity: 0, top: -100 }, // debug: cambia opacity:0 a opacity:1 y top:-100 a top:10 para ver input

  // ══════════════════════════════════════════════════════════════════════════
  // LAYOUT iPAD — dos columnas
  // ══════════════════════════════════════════════════════════════════════════
  ipadLayout: {
    flex: 1,
    flexDirection: 'row',
    paddingHorizontal: spacing.xl,
    paddingVertical:   spacing.lg,
    gap: spacing.xl,
  },

  // Columna izquierda: bienvenida grande (60%)
  ipadWelcomeCol: {
    flex: 6,
    justifyContent: 'center',
    paddingRight: spacing.lg,
  },
  ipadClock: {
    fontSize:      88,
    fontWeight:    fontWeight.bold,
    color:         colors.primaryLight,
    letterSpacing: 2,
    lineHeight:    96,
  },
  ipadDate: {
    fontSize:   18,
    color:      colors.textMuted,
    marginTop:  4,
    textTransform: 'capitalize',
    letterSpacing: 0.5,
  },
  ipadDivider: {
    height:            1,
    backgroundColor:   colors.border,
    marginVertical:    spacing.xl,
    width:             80,
  },
  ipadGreeting: {
    fontSize:      48,
    fontWeight:    fontWeight.bold,
    color:         colors.textPrimary,
    letterSpacing: 0.3,
    lineHeight:    56,
    marginBottom:  spacing.md,
  },
  ipadInstruction: {
    fontSize:   22,
    color:      colors.textMuted,
    lineHeight: 32,
    maxWidth:   420,
  },

  // Columna derecha: cámara compacta (40%)
  ipadCameraCol: {
    flex: 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
  },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    alignSelf: 'center',
  },

  // Caja de la cámara (usada en ambos layouts)
  cameraBox: {
    width:  '100%',
    aspectRatio: 1,           // cuadrada
    maxWidth: 340,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: colors.surface,
  },

  // ══════════════════════════════════════════════════════════════════════════
  // LAYOUT PHONE — columna vertical
  // ══════════════════════════════════════════════════════════════════════════
  welcomeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    paddingHorizontal: spacing.lg,
    paddingTop:        spacing.md,
    paddingBottom:     spacing.sm,
  },
  welcomeLeft:  { flex: 1, gap: 4 },
  welcomeRight: { alignItems: 'flex-end', gap: 4 },
  greeting: {
    fontSize:      22,
    fontWeight:    fontWeight.bold,
    color:         colors.textPrimary,
    letterSpacing: 0.3,
  },
  instruction: {
    fontSize:  13,
    color:     colors.textMuted,
    lineHeight: 18,
    maxWidth:  220,
  },
  clock: {
    fontSize:      28,
    fontWeight:    fontWeight.bold,
    color:         colors.primaryLight,
    letterSpacing: 1,
    lineHeight:    34,
  },
  date: {
    fontSize: 11,
    color:    colors.textMuted,
    textTransform: 'capitalize',
  },
  modeToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeLabel:         { fontSize: 14, color: colors.textMuted },
  modeLabelActive:   { color: colors.primaryLight, fontWeight: fontWeight.semibold },
  modeLabelInactive: { color: colors.textSecondary },

  centerArea: {
    flex: 1,
    marginHorizontal: spacing.md,
    marginBottom:     spacing.sm,
    borderRadius:     16,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // ── Cámara ──────────────────────────────────────────────────────────────
  cameraWrapper: { flex: 1, width: '100%' },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.50)',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 20,
  },
  frame:    { position: 'relative' },
  corner:   { position: 'absolute', borderColor: colors.primaryLight, borderRadius: 3 },
  cornerTL: { top: 0,    left: 0 },
  cornerTR: { top: 0,    right: 0 },
  cornerBL: { bottom: 0, left: 0 },
  cornerBR: { bottom: 0, right: 0 },
  scanHint: {
    color:         'rgba(255,255,255,0.75)',
    fontSize:      14,
    letterSpacing: 0.3,
    textAlign:     'center',
  },

  // ── Panel USB ────────────────────────────────────────────────────────────
  usbPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  usbGlyph: { fontSize: 64, opacity: 0.15 },
  usbReady: { fontSize: 20, fontWeight: fontWeight.bold, color: colors.primaryLight },
  usbHint:  { fontSize: 13, color: colors.textMuted, textAlign: 'center' },

  // ── Sin cámara ───────────────────────────────────────────────────────────
  noCameraPanel: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    padding: spacing.xl,
  },
  noCameraIcon:  { fontSize: 48, opacity: 0.3 },
  noCameraTitle: { fontSize: 17, fontWeight: fontWeight.semibold, color: colors.textSecondary },
  permBtn:       { backgroundColor: colors.primary, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.full },
  permBtnText:   { color: colors.white, fontWeight: fontWeight.semibold, fontSize: 14 },

  // ── Footer ───────────────────────────────────────────────────────────────
  footer: {
    paddingVertical:   spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    gap: spacing.xs,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusDot:  { width: 8, height: 8, borderRadius: 4 },
  statusText: { color: colors.textSecondary, fontSize: 13 },
  debugChip: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: 3,
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.border,
    maxWidth: 340,
  },
  debugLabel: { color: colors.textMuted, fontSize: 11 },
  debugValue: { color: colors.primaryLight, fontSize: 11, flex: 1 },

});
