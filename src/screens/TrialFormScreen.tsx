// ─── PANTALLA: QR DE PRUEBA ────────────────────────────────────────────────────
// Genera un QR de acceso temporal con reglas fijas:
//   - Máximo 3 visitas en total
//   - Válido durante 7 días desde el registro
//   - Solo 1 acceso por día (igual que todas las membresías)
//   - Solo requiere nombre, sin email ni teléfono
// Al agotar los días o vencer el período el QR queda inactivo automáticamente.

import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { format, addDays } from 'date-fns';
import { es } from 'date-fns/locale';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { User } from '../types';
import { generateId, generateQrContent, nowISO, todayISO, formatDate } from '../utils';
import { sendQRByEmail } from '../utils/email';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';

const TRIAL_COLOR   = '#b06820';
const TRIAL_DAYS    = 3;   // accesos máximos
const TRIAL_PERIOD  = 7;   // días de vigencia

export default function TrialFormScreen() {
  const navigation = useNavigation<any>();
  const { addUser } = useAppStore();

  const [name, setName] = useState('');
  const [saving, setSaving] = useState(false);
  const [createdUser, setCreatedUser] = useState<User | null>(null);

  const qrShotRef = useRef<any>(null);

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'El nombre es obligatorio');
      return;
    }

    setSaving(true);

    // renewalDate = hoy + 7 días → isMembershipExpired lo usará para el vencimiento
    const renewalDate = format(addDays(new Date(), TRIAL_PERIOD), 'yyyy-MM-dd');
    const now = nowISO();

    const newUser: User = {
      id:               generateId(),
      name:             name.trim(),
      membershipType:   'trial_pass',
      membershipStatus: 'active',
      visitDays:        TRIAL_DAYS,   // 3 visitas máximas
      paymentDay:       0,
      startDate:        todayISO(),
      renewalDate,                    // vence en 7 días
      qrCode:           generateQrContent(),
      createdAt:        now,
      updatedAt:        now,
    };

    await addUser(newUser);
    setSaving(false);
    setCreatedUser(newUser);
  };

  // ── Pantalla post-registro: muestra el QR con opción de enviarlo ───────────
  if (createdUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.confirmScroll}>
          <Text style={styles.confirmTitle}>¡QR de Prueba listo!</Text>
          <Text style={styles.confirmSub}>
            {createdUser.name} tiene acceso por{' '}
            <Text style={{ color: TRIAL_COLOR, fontWeight: fontWeight.bold }}>
              {TRIAL_DAYS} visitas
            </Text>
            {' '}en{' '}
            <Text style={{ color: TRIAL_COLOR, fontWeight: fontWeight.bold }}>
              {TRIAL_PERIOD} días
            </Text>
            .{'\n'}Envía el QR para que lo tenga en su celular.
          </Text>

          {/* Resumen visual de las reglas */}
          <View style={styles.rulesBadge}>
            <View style={styles.ruleItem}>
              <Text style={styles.ruleNum}>{TRIAL_DAYS}</Text>
              <Text style={styles.ruleLabel}>visitas{'\n'}máx.</Text>
            </View>
            <View style={styles.ruleDivider} />
            <View style={styles.ruleItem}>
              <Text style={styles.ruleNum}>{TRIAL_PERIOD}</Text>
              <Text style={styles.ruleLabel}>días de{'\n'}vigencia</Text>
            </View>
            <View style={styles.ruleDivider} />
            <View style={styles.ruleItem}>
              <Text style={styles.ruleNum}>1</Text>
              <Text style={styles.ruleLabel}>acceso{'\n'}por día</Text>
            </View>
          </View>

          <Text style={styles.expiryNote}>
            Vence el {formatDate(createdUser.renewalDate)}
          </Text>

          <ViewShot ref={qrShotRef} options={{ format: 'png', quality: 1 }}>
            <View style={styles.qrWrapper}>
              <QRCode
                value={createdUser.qrCode}
                size={200}
                backgroundColor="#ffffff"
                color="#000000"
              />
            </View>
          </ViewShot>

          <Text style={styles.qrName}>{createdUser.name}</Text>
          <Text style={styles.qrSub}>
            Prueba · {TRIAL_DAYS} visitas · {TRIAL_PERIOD} días
          </Text>

          <TouchableOpacity
            style={styles.emailBtn}
            onPress={async () => {
              try {
                await sendQRByEmail({
                  viewRef: qrShotRef,
                  recipientName: createdUser.name,
                  membershipLabel: 'Prueba',
                  extraInfo: `${TRIAL_DAYS} visitas en ${TRIAL_PERIOD} días · Vence: ${formatDate(createdUser.renewalDate)}`,
                });
              } catch (e: any) {
                Alert.alert('Error', e.message);
              }
            }}
          >
            <Text style={styles.emailBtnText}>✉  Enviar QR por correo</Text>
          </TouchableOpacity>

          <TouchableOpacity style={styles.doneBtn} onPress={() => navigation.goBack()}>
            <Text style={styles.doneBtnText}>Continuar sin enviar</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  }

  // ── Formulario de registro ─────────────────────────────────────────────────
  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{ flex: 1 }}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
        >
          {/* Encabezado con reglas */}
          <View style={styles.header}>
            <View style={styles.headerBadge}>
              <Text style={styles.headerBadgeText}>QR de Prueba</Text>
            </View>
            <Text style={styles.headerTitle}>Acceso temporal</Text>
          </View>

          {/* Tarjeta de reglas fijas */}
          <View style={styles.rulesCard}>
            <Text style={styles.rulesTitle}>Condiciones del QR</Text>
            <View style={styles.ruleRow}>
              <Text style={styles.ruleCheck}>✓</Text>
              <Text style={styles.ruleText}>
                Máximo{' '}
                <Text style={styles.ruleHighlight}>{TRIAL_DAYS} accesos</Text>
                {' '}en total
              </Text>
            </View>
            <View style={styles.ruleRow}>
              <Text style={styles.ruleCheck}>✓</Text>
              <Text style={styles.ruleText}>
                Válido por{' '}
                <Text style={styles.ruleHighlight}>{TRIAL_PERIOD} días</Text>
                {' '}desde hoy
              </Text>
            </View>
            <View style={styles.ruleRow}>
              <Text style={styles.ruleCheck}>✓</Text>
              <Text style={styles.ruleText}>Solo 1 acceso por día calendario</Text>
            </View>
            <View style={styles.ruleRow}>
              <Text style={styles.ruleX}>✗</Text>
              <Text style={styles.ruleText}>QR inactivo al agotar días o tiempo</Text>
            </View>
          </View>

          {/* Nombre */}
          <Text style={styles.fieldLabel}>Nombre</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nombre completo"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
            autoFocus
            returnKeyType="done"
            onSubmitEditing={handleSave}
          />

          <TouchableOpacity
            style={[styles.saveBtn, { opacity: name.trim() && !saving ? 1 : 0.5 }]}
            onPress={handleSave}
            disabled={!name.trim() || saving}
          >
            <Text style={styles.saveBtnText}>
              {saving ? 'Generando QR...' : 'Generar QR de Prueba'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl },

  header: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.sm },
  headerBadge: {
    backgroundColor: TRIAL_COLOR,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  headerBadgeText: {
    color: colors.white,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
  },
  headerTitle: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
  },

  rulesCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: TRIAL_COLOR,
    padding: spacing.md,
    marginBottom: spacing.lg,
    gap: spacing.sm,
  },
  rulesTitle: {
    color: TRIAL_COLOR,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.sm,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
  },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  ruleCheck: { color: colors.success, fontWeight: fontWeight.bold, fontSize: fontSize.md },
  ruleX:     { color: colors.error,   fontWeight: fontWeight.bold, fontSize: fontSize.md },
  ruleText:  { color: colors.textSecondary, fontSize: fontSize.sm, flex: 1 },
  ruleHighlight: { color: TRIAL_COLOR, fontWeight: fontWeight.bold },

  fieldLabel: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: TRIAL_COLOR,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  input: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    color: colors.textPrimary,
    fontSize: fontSize.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.lg,
  },

  saveBtn: {
    backgroundColor: TRIAL_COLOR,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  saveBtnText: {
    color: colors.white,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },

  // Post-registro
  confirmScroll: { padding: spacing.lg, alignItems: 'center', paddingBottom: spacing.xxl },
  confirmTitle: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
    color: TRIAL_COLOR,
    marginBottom: spacing.sm,
  },
  confirmSub: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },

  rulesBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: TRIAL_COLOR,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.sm,
    gap: spacing.md,
  },
  ruleItem: { alignItems: 'center', flex: 1 },
  ruleNum: {
    color: TRIAL_COLOR,
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    lineHeight: 30,
  },
  ruleLabel: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    textAlign: 'center',
    lineHeight: 14,
  },
  ruleDivider: {
    width: 1,
    height: 40,
    backgroundColor: colors.border,
  },

  expiryNote: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    marginBottom: spacing.lg,
  },

  qrWrapper: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.md,
    marginBottom: spacing.md,
  },
  qrName: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
    color: colors.textPrimary,
  },
  qrSub: {
    fontSize: fontSize.sm,
    color: TRIAL_COLOR,
    marginBottom: spacing.lg,
  },
  emailBtn: {
    backgroundColor: TRIAL_COLOR,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
    marginBottom: spacing.md,
    minWidth: 220,
    alignItems: 'center',
  },
  emailBtnText: { color: colors.white, fontWeight: fontWeight.semibold, fontSize: fontSize.md },
  doneBtn: { paddingVertical: spacing.sm },
  doneBtnText: { color: colors.textMuted, fontSize: fontSize.sm },
});
