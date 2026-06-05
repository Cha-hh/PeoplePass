// ─── PANTALLA: REGISTRO DE VISITA ─────────────────────────────────────────────
// Registra una visita de días fijos (1-30 días).
// Solo requiere el nombre del visitante.
// Genera un QR único que queda inactivo al agotar los días comprados.

import React, { useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { User } from '../types';
import { generateId, generateQrContent, nowISO, todayISO } from '../utils';
import { sendQRByEmail } from '../utils/email';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';

// Opciones rápidas de días
const DAY_PRESETS = [1, 3, 5, 7, 10, 15, 20, 30];

export default function VisitFormScreen() {
  const navigation = useNavigation<any>();
  const { addUser } = useAppStore();

  const [name, setName] = useState('');
  const [days, setDays] = useState(5);
  const [customDays, setCustomDays] = useState('');
  const [useCustom, setUseCustom] = useState(false);
  const [createdUser, setCreatedUser] = useState<User | null>(null);

  const qrShotRef = useRef<any>(null);

  const effectiveDays = useCustom
    ? Math.min(30, Math.max(1, parseInt(customDays, 10) || 1))
    : days;

  const handleSave = async () => {
    if (!name.trim()) {
      Alert.alert('Error', 'El nombre del visitante es obligatorio');
      return;
    }
    if (useCustom && (isNaN(parseInt(customDays, 10)) || effectiveDays < 1 || effectiveDays > 30)) {
      Alert.alert('Error', 'El número de días debe estar entre 1 y 30');
      return;
    }

    const now = nowISO();
    const newUser: User = {
      id: generateId(),
      name: name.trim(),
      membershipType: 'visit_pass',
      membershipStatus: 'active',
      visitDays: effectiveDays,
      paymentDay: 0,
      startDate: todayISO(),
      renewalDate: '2099-12-31', // Sin renovación — expira por días usados
      qrCode: generateQrContent(),
      createdAt: now,
      updatedAt: now,
    };

    await addUser(newUser);
    setCreatedUser(newUser);
  };

  // ── Pantalla post-registro: muestra QR con opción de enviarlo ──────────────
  if (createdUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.confirmScroll}>
          <Text style={styles.confirmTitle}>¡Visita registrada!</Text>
          <Text style={styles.confirmSub}>
            {createdUser.name} tiene acceso por {createdUser.visitDays} día
            {(createdUser.visitDays ?? 1) !== 1 ? 's' : ''}.{'\n'}
            Envía el QR al visitante para que lo tenga en su celular.
          </Text>

          {/* Badge de días */}
          <View style={styles.daysBadge}>
            <Text style={styles.daysBadgeNum}>{createdUser.visitDays}</Text>
            <Text style={styles.daysBadgeLabel}>
              {(createdUser.visitDays ?? 1) === 1 ? 'día' : 'días'}
            </Text>
          </View>

          <ViewShot ref={qrShotRef} options={{ format: 'png', quality: 1 }}>
            <View style={styles.qrWrapper}>
              <QRCode value={createdUser.qrCode} size={200} backgroundColor="#ffffff" color="#000000" />
            </View>
          </ViewShot>
          <Text style={styles.qrName}>{createdUser.name}</Text>
          <Text style={styles.qrSub}>Visita · {createdUser.visitDays} días</Text>

          <TouchableOpacity
            style={styles.emailBtn}
            onPress={async () => {
              try {
                await sendQRByEmail({
                  viewRef: qrShotRef,
                  recipientName: createdUser.name,
                  membershipLabel: 'Visita',
                  extraInfo: `Días de acceso: ${createdUser.visitDays}`,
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
          {/* Nombre */}
          <Text style={styles.sectionLabel}>Nombre del visitante</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nombre completo"
            placeholderTextColor={colors.textMuted}
            autoCapitalize="words"
          />

          {/* Selector de días */}
          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>
            Días de acceso
          </Text>
          <Text style={styles.hint}>
            El QR quedará inactivo automáticamente al agotarse los días.
          </Text>

          {/* Botones de días rápidos */}
          <View style={styles.presetsGrid}>
            {DAY_PRESETS.map((d) => (
              <TouchableOpacity
                key={d}
                style={[
                  styles.presetBtn,
                  !useCustom && days === d && styles.presetBtnSelected,
                ]}
                onPress={() => { setDays(d); setUseCustom(false); }}
              >
                <Text style={[
                  styles.presetNum,
                  !useCustom && days === d && styles.presetNumSelected,
                ]}>
                  {d}
                </Text>
                <Text style={[
                  styles.presetLabel,
                  !useCustom && days === d && styles.presetLabelSelected,
                ]}>
                  {d === 1 ? 'día' : 'días'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {/* Entrada personalizada */}
          <TouchableOpacity
            style={[styles.customToggle, useCustom && styles.customToggleActive]}
            onPress={() => setUseCustom((v) => !v)}
          >
            <Text style={[styles.customToggleText, useCustom && { color: colors.primaryLight }]}>
              {useCustom ? 'Cantidad personalizada ✓' : 'Otra cantidad (1–30)'}
            </Text>
          </TouchableOpacity>

          {useCustom && (
            <TextInput
              style={styles.input}
              value={customDays}
              onChangeText={setCustomDays}
              keyboardType="number-pad"
              placeholder="Número de días (1–30)"
              placeholderTextColor={colors.textMuted}
              maxLength={2}
            />
          )}

          {/* Resumen */}
          <View style={styles.summary}>
            <Text style={styles.summaryText}>
              Se crearán{' '}
              <Text style={styles.summaryHighlight}>{effectiveDays}</Text>
              {' '}día{effectiveDays !== 1 ? 's' : ''} de acceso para{' '}
              <Text style={styles.summaryHighlight}>{name.trim() || '…'}</Text>
            </Text>
          </View>

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Text style={styles.saveBtnText}>Registrar visita</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl },

  sectionLabel: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.primaryLight,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  hint: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginBottom: spacing.md,
    lineHeight: 18,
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
    marginBottom: spacing.sm,
  },

  // Grid de botones de días
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  presetBtn: {
    width: 70,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  presetBtnSelected: {
    borderColor: '#4e7a9e',
    backgroundColor: 'rgba(78,122,158,0.15)',
  },
  presetNum: {
    color: colors.textSecondary,
    fontSize: fontSize.lg,
    fontWeight: fontWeight.bold,
  },
  presetNumSelected: { color: '#4e7a9e' },
  presetLabel: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },
  presetLabelSelected: { color: '#4e7a9e' },

  // Toggle de cantidad personalizada
  customToggle: {
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm,
    alignSelf: 'flex-start',
  },
  customToggleActive: {
    borderColor: colors.primaryLight,
    backgroundColor: colors.primaryMuted,
  },
  customToggleText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
  },

  // Resumen
  summary: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  summaryText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    lineHeight: 22,
    textAlign: 'center',
  },
  summaryHighlight: {
    color: '#4e7a9e',
    fontWeight: fontWeight.bold,
  },

  saveBtn: {
    backgroundColor: '#4e7a9e',
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.sm,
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
    color: '#4e7a9e',
    marginBottom: spacing.sm,
  },
  confirmSub: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: spacing.lg,
  },
  daysBadge: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(78,122,158,0.15)',
    borderWidth: 2,
    borderColor: '#4e7a9e',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.lg,
  },
  daysBadgeNum: {
    color: '#4e7a9e',
    fontSize: fontSize.xxl,
    fontWeight: fontWeight.bold,
    lineHeight: 30,
  },
  daysBadgeLabel: {
    color: '#4e7a9e',
    fontSize: fontSize.xs,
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
    color: '#4e7a9e',
    marginBottom: spacing.lg,
  },
  emailBtn: {
    backgroundColor: '#4e7a9e',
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
