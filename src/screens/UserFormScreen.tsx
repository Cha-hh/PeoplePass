// ─── PANTALLA: FORMULARIO DE USUARIO ─────────────────────────────────────────
// Sirve para dos casos con el mismo componente:
//   CREAR: se llega sin userId → genera nuevo ID, QR y fecha de alta
//   EDITAR: se llega con userId → carga datos existentes y los actualiza
//
// Al guardar, calcula automáticamente la fecha de renovación
// según el día de pago configurado por el usuario.

import React, { useEffect, useState, useRef } from 'react';
import {
  View, Text, StyleSheet, TextInput, TouchableOpacity,
  ScrollView, Alert, KeyboardAvoidingView, Platform, Keyboard,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { User, MembershipType, MEMBERSHIP_LABELS } from '../types';
import { generateId, generateQrContent, calculateRenewalDate, nowISO, todayISO } from '../utils';
import { sendQRByEmail } from '../utils/email';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';

// Solo se permiten membresías mensuales en el formulario (Wellhub y Fitness Pass no se asignan a usuarios)
const MEMBERSHIP_OPTIONS: MembershipType[] = ['full_pass', '3_pass', '2_pass'];

export default function UserFormScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const userId = route.params?.userId as string | undefined;
  const isEdit = !!userId;  // True si se está editando, false si es nuevo

  const { users, addUser, updateUser } = useAppStore();

  // Si es edición, busca el usuario actual en el estado global
  const existing = isEdit ? users.find((u) => u.id === userId) : null;

  // Estado del formulario, pre-llenado si es edición
  const [name, setName] = useState(existing?.name ?? '');
  const [email, setEmail] = useState(existing?.email ?? '');
  const [phone, setPhone] = useState(existing?.phone ?? '');
  const [membershipType, setMembershipType] = useState<MembershipType>(existing?.membershipType ?? 'full_pass');
  const [emergencyContactName, setEmergencyContactName] = useState(existing?.emergencyContactName ?? '');
  const [emergencyContactPhone, setEmergencyContactPhone] = useState(existing?.emergencyContactPhone ?? '');
  const [createdUser, setCreatedUser] = useState<User | null>(null);
  const qrShotRef = useRef<any>(null);

  const handleSave = async () => {
    // Validaciones básicas antes de guardar
    if (!name.trim()) {
      Alert.alert('Error', 'El nombre es obligatorio');
      return;
    }

    const now = nowISO();
    // Membresía válida por 30 días exactos desde hoy
    const renewal = calculateRenewalDate();

    if (isEdit && existing) {
      // EDICIÓN: conserva el QR original y la fecha de alta, solo actualiza los campos del formulario
      const updated: User = {
        ...existing,
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        membershipType,
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        updatedAt: now,
      };
      await updateUser(updated);
    } else {
      // CREACIÓN: genera nuevos IDs, QR único y registra la fecha de hoy como inicio
      const newUser: User = {
        id: generateId(),
        name: name.trim(),
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        membershipType,
        membershipStatus: 'active',
        paymentDay: new Date().getDate(), // día del mes en que se registró (referencia)
        startDate: todayISO(),
        renewalDate: renewal,             // hoy + 30 días exactos
        qrCode: generateQrContent(),
        emergencyContactName: emergencyContactName.trim() || undefined,
        emergencyContactPhone: emergencyContactPhone.trim() || undefined,
        createdAt: now,
        updatedAt: now,
      };
      await addUser(newUser);
      // Al crear, muestra el QR en pantalla con opción de enviarlo antes de volver
      setCreatedUser(newUser);
      return; // No navega aún — espera que el usuario envíe o descarte
    }
    navigation.goBack();
  };

  // Pantalla post-creación: muestra el QR con opción de enviarlo por correo
  if (createdUser) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <ScrollView contentContainerStyle={styles.confirmScroll}>
          <Text style={styles.confirmTitle}>¡Usuario registrado!</Text>
          <Text style={styles.confirmSub}>
            El QR de {createdUser.name} fue generado. Puedes enviarlo por correo ahora o hacerlo después desde su perfil.
          </Text>

          <ViewShot ref={qrShotRef} options={{ format: 'png', quality: 1 }}>
            <View style={styles.qrWrapper}>
              <QRCode value={createdUser.qrCode} size={200} backgroundColor="#ffffff" color="#000000" />
            </View>
          </ViewShot>
          <Text style={styles.qrName}>{createdUser.name}</Text>
          <Text style={styles.qrMembership}>{MEMBERSHIP_LABELS[createdUser.membershipType]}</Text>

          <TouchableOpacity
            style={styles.emailBtn}
            onPress={async () => {
              try {
                await sendQRByEmail({
                  viewRef: qrShotRef,
                  recipientName: createdUser.name,
                  membershipLabel: MEMBERSHIP_LABELS[createdUser.membershipType],
                  extraInfo: `Día de pago: ${createdUser.paymentDay} de cada mes`,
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

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* KeyboardAvoidingView empuja el contenido hacia arriba cuando aparece el teclado.
          iOS: 'padding' — Android: 'height' — ambos comportamientos son correctos en cada plataforma */}
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1 }}>
        {/* Botón para ocultar el teclado manualmente */}
        <TouchableOpacity style={styles.dismissBar} onPress={Keyboard.dismiss} activeOpacity={0.7}>
          <Text style={styles.dismissText}>Ocultar teclado  ⌄</Text>
        </TouchableOpacity>
        {/* keyboardDismissMode: al deslizar hacia abajo también se oculta el teclado */}
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">

          <Text style={styles.sectionLabel}>Información personal</Text>

          <Text style={styles.label}>Nombre *</Text>
          <TextInput
            style={styles.input}
            value={name}
            onChangeText={setName}
            placeholder="Nombre completo"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Email</Text>
          <TextInput
            style={styles.input}
            value={email}
            onChangeText={setEmail}
            placeholder="correo@ejemplo.com"
            placeholderTextColor={colors.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
          />

          <Text style={styles.label}>Teléfono</Text>
          <TextInput
            style={styles.input}
            value={phone}
            onChangeText={setPhone}
            placeholder="+52 000 000 0000"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
          />

          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>Membresía</Text>

          {/* Selector visual de tipo de membresía (botones tipo toggle) */}
          <View style={styles.optionsRow}>
            {MEMBERSHIP_OPTIONS.map((type) => (
              <TouchableOpacity
                key={type}
                style={[styles.option, membershipType === type && styles.optionSelected]}
                onPress={() => setMembershipType(type)}
              >
                <Text style={[styles.optionText, membershipType === type && styles.optionTextSelected]}>
                  {MEMBERSHIP_LABELS[type]}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={styles.infoBadge}>
            <Text style={styles.infoBadgeText}>📅 Membresía válida por 30 días desde el registro</Text>
          </View>

          <Text style={[styles.sectionLabel, { marginTop: spacing.lg }]}>Contacto de emergencia</Text>

          <Text style={styles.label}>Nombre del contacto</Text>
          <TextInput
            style={styles.input}
            value={emergencyContactName}
            onChangeText={setEmergencyContactName}
            placeholder="Nombre completo"
            placeholderTextColor={colors.textMuted}
          />

          <Text style={styles.label}>Teléfono del contacto</Text>
          <TextInput
            style={styles.input}
            value={emergencyContactPhone}
            onChangeText={setEmergencyContactPhone}
            placeholder="+52 000 000 0000"
            placeholderTextColor={colors.textMuted}
            keyboardType="phone-pad"
          />

          <TouchableOpacity style={styles.saveBtn} onPress={handleSave}>
            <Text style={styles.saveBtnText}>{isEdit ? 'Guardar cambios' : 'Registrar usuario'}</Text>
          </TouchableOpacity>

        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  dismissBar: {
    backgroundColor: colors.surfaceElevated,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    alignItems: 'flex-end',
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  dismissText: {
    color: colors.primaryLight,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
  },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl },
  sectionLabel: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    color: colors.primaryLight,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
    marginTop: spacing.sm,
  },
  label: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginBottom: spacing.xs,
    marginTop: spacing.md,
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
  },
  optionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.sm,
    flexWrap: 'wrap',
  },
  option: {
    flex: 1,
    minWidth: 90,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    backgroundColor: colors.surface,
  },
  // Estilo cuando la opción está seleccionada
  optionSelected: {
    borderColor: colors.primaryLight,
    backgroundColor: colors.primaryMuted,
  },
  optionText: {
    color: colors.textSecondary,
    fontWeight: fontWeight.medium,
    fontSize: fontSize.sm,
  },
  optionTextSelected: {
    color: colors.primaryLight,
    fontWeight: fontWeight.bold,
  },
  infoBadge: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
    alignItems: 'center',
  },
  infoBadgeText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
  },
  saveBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
    marginTop: spacing.xl,
  },
  saveBtnText: {
    color: colors.white,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
  },
  // Estilos de la pantalla post-creación
  confirmScroll: { padding: spacing.lg, alignItems: 'center', paddingBottom: spacing.xxl },
  confirmTitle: { fontSize: fontSize.xl, fontWeight: fontWeight.bold, color: colors.success, marginBottom: spacing.sm },
  confirmSub: { color: colors.textSecondary, fontSize: fontSize.sm, textAlign: 'center', marginBottom: spacing.lg, lineHeight: 20 },
  qrWrapper: { padding: spacing.md, backgroundColor: colors.white, borderRadius: radius.md, marginBottom: spacing.md },
  qrName: { fontSize: fontSize.lg, fontWeight: fontWeight.bold, color: colors.textPrimary },
  qrMembership: { fontSize: fontSize.sm, color: colors.textSecondary, marginBottom: spacing.lg },
  emailBtn: { backgroundColor: colors.primary, paddingHorizontal: spacing.xl, paddingVertical: spacing.md, borderRadius: radius.full, marginBottom: spacing.md, minWidth: 220, alignItems: 'center' },
  emailBtnText: { color: colors.white, fontWeight: fontWeight.semibold, fontSize: fontSize.md },
  doneBtn: { paddingVertical: spacing.sm },
  doneBtnText: { color: colors.textMuted, fontSize: fontSize.sm },
});
