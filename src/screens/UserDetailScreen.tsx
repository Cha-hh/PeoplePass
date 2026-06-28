// ─── PANTALLA: DETALLE DE USUARIO ────────────────────────────────────────────
// Muestra toda la información de un usuario específico:
//   - Nombre, email, teléfono
//   - Estado de membresía (activa/vencida) con colores
//   - Fecha de renovación y día de pago
//   - Código QR generado para acceso
//   - Últimos 10 registros de acceso del usuario
//   - Botones para editar o eliminar

import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
  Modal, TextInput, KeyboardAvoidingView, Platform,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { MEMBERSHIP_LABELS, Payment, PaymentMethod } from '../types';
import { parseISO } from 'date-fns';
import { isMembershipExpired, getMembershipColor, formatDate, formatDateTime, getPaymentStatus, calculateRenewalDate, nowISO, generateId } from '../utils';
import { getAccessLogsByUser, getVisitDaysUsed, updateUser } from '../database';
import { AccessLog } from '../types';
import QRCard from '../components/QRCard';

const DEFAULT_AMOUNTS: Record<string, string> = {
  full_pass: '1350',
  '3_pass':  '1200',
  '2_pass':  '1100',
};

export default function UserDetailScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const userId = route.params?.userId as string;

  const { users, deleteUser, loadUsers, addPayment } = useAppStore();
  const user = users.find((u) => u.id === userId);

  const [recentLogs, setRecentLogs]     = useState<AccessLog[]>([]);
  const [visitUsed, setVisitUsed]       = useState<number>(0);
  const [payModal, setPayModal]         = useState(false);
  const [payAmount, setPayAmount]       = useState('');
  const [payMethod, setPayMethod]       = useState<PaymentMethod>('cash');
  const [payMembership, setPayMembership] = useState<string>('');
  const [paying, setPaying] = useState(false);

  useEffect(() => {
    if (!userId) return;
    getAccessLogsByUser(userId).then((logs) => setRecentLogs(logs.slice(0, 10)));
    // Para visit_pass y trial_pass: cargar cuántos días ha usado
    if (user?.membershipType === 'visit_pass' || user?.membershipType === 'trial_pass') {
      getVisitDaysUsed(userId).then(setVisitUsed);
    }
  }, [userId]);

  // Seguridad: si el usuario fue eliminado mientras se veía el detalle
  if (!user) {
    return (
      <SafeAreaView style={styles.container} edges={['top']}>
        <Text style={styles.notFound}>Usuario no encontrado</Text>
      </SafeAreaView>
    );
  }

  const expired = isMembershipExpired(user);
  const paymentStatus = getPaymentStatus(user);

  const openPayModal = () => {
    setPayMembership(user.membershipType);
    setPayAmount(DEFAULT_AMOUNTS[user.membershipType] ?? '');
    setPayMethod('cash');
    setPayModal(true);
  };

  const handleConfirmPayment = async () => {
    if (paying) return;
    const amount = parseFloat(payAmount);
    if (isNaN(amount) || amount <= 0) {
      Alert.alert('Monto inválido', 'Ingresa un monto mayor a 0.');
      return;
    }
    setPaying(true);
    try {
      // Siempre 30 días desde HOY (fecha del pago), nunca acumula
      const now        = nowISO();
      const newRenewal = calculateRenewalDate(new Date());
      const membership = (payMembership || user.membershipType) as typeof user.membershipType;

      const payment: Payment = {
        id: generateId(),
        userId: user.id,
        userName: user.name,
        membershipType: membership,
        amount,
        paymentMethod: payMethod,
        renewalDate: newRenewal,
        paidAt: now,
      };

      const updated = {
        ...user,
        membershipType: membership,
        renewalDate: newRenewal,
        paymentDay: new Date().getDate(),
        membershipStatus: 'active' as const,
        updatedAt: now,
      };

      await updateUser(updated);
      await addPayment(payment);
      await loadUsers();
      setPayModal(false);
      Alert.alert('✅ Pago registrado', `Membresía activa hasta ${formatDate(newRenewal)}`);
    } finally {
      setPaying(false);
    }
  };

  // Confirmación antes de eliminar para evitar borrados accidentales
  const handleDelete = () => {
    Alert.alert(
      'Eliminar usuario',
      `¿Estás seguro de eliminar a ${user.name}?`,
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Eliminar',
          style: 'destructive',
          onPress: async () => {
            await deleteUser(userId);
            navigation.goBack();
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll}>

        {/* Banner de alerta de pago próximo / hoy */}
        {paymentStatus === 'today' && (
          <View style={styles.payAlertToday}>
            <Text style={styles.payAlertTodayText}>⚠  PAGO VENCE HOY — {formatDate(user.renewalDate)}</Text>
          </View>
        )}
        {paymentStatus === 'soon' && (
          <View style={styles.payAlertSoon}>
            <Text style={styles.payAlertSoonText}>⏰  Pago próximo · {formatDate(user.renewalDate)}</Text>
          </View>
        )}

        {/* Encabezado con badge de membresía y datos de contacto */}
        <View style={styles.header}>
          <View style={[styles.memberBadge, { backgroundColor: getMembershipColor(user.membershipType) }]}>
            <Text style={styles.memberBadgeText}>{MEMBERSHIP_LABELS[user.membershipType]}</Text>
          </View>
          <Text style={styles.name}>{user.name}</Text>
          {user.email ? <Text style={styles.sub}>{user.email}</Text> : null}
          {user.phone ? <Text style={styles.sub}>{user.phone}</Text> : null}
        </View>

        {/* Tarjeta de estado: distinto según tipo de membresía */}
        {user.membershipType === 'visit_pass' ? (
          (() => {
            const total     = user.visitDays ?? 1;
            const remaining = Math.max(0, total - visitUsed);
            const exhausted = visitUsed >= total;
            return (
              <View style={[styles.statusCard, {
                backgroundColor: exhausted ? colors.errorBg : colors.successBg,
                borderColor: exhausted ? colors.error : '#4e7a9e',
              }]}>
                <Text style={[styles.statusText, { color: exhausted ? colors.error : '#4e7a9e' }]}>
                  {exhausted ? 'Días AGOTADOS' : 'Visita ACTIVA'}
                </Text>
                <Text style={styles.statusSub}>
                  {visitUsed} de {total} día{total !== 1 ? 's' : ''} usados
                </Text>
                <Text style={styles.statusSub}>
                  {remaining} día{remaining !== 1 ? 's' : ''} restante{remaining !== 1 ? 's' : ''}
                </Text>
              </View>
            );
          })()
        ) : user.membershipType === 'trial_pass' ? (
          (() => {
            const total     = user.visitDays ?? 3;
            const remaining = Math.max(0, total - visitUsed);
            const exhausted = visitUsed >= total;
            const trialColor = '#b06820';
            return (
              <View style={[styles.statusCard, {
                backgroundColor: expired || exhausted ? colors.errorBg : colors.successBg,
                borderColor: expired || exhausted ? colors.error : trialColor,
              }]}>
                <Text style={[styles.statusText, {
                  color: expired || exhausted ? colors.error : trialColor,
                }]}>
                  {exhausted ? 'Visitas AGOTADAS' : expired ? 'Prueba VENCIDA' : 'Prueba ACTIVA'}
                </Text>
                <Text style={styles.statusSub}>
                  {visitUsed} de {total} visita{total !== 1 ? 's' : ''} usadas
                </Text>
                {!exhausted && (
                  <Text style={styles.statusSub}>
                    {remaining} visita{remaining !== 1 ? 's' : ''} restante{remaining !== 1 ? 's' : ''}
                  </Text>
                )}
                <Text style={styles.statusSub}>
                  {expired ? 'Venció el' : 'Válido hasta'} {formatDate(user.renewalDate)}
                </Text>
              </View>
            );
          })()
        ) : (
          <View style={[styles.statusCard, {
            backgroundColor: expired ? colors.errorBg : colors.successBg,
            borderColor: expired ? colors.error : colors.success,
          }]}>
            <Text style={[styles.statusText, { color: expired ? colors.error : colors.success }]}>
              {expired ? 'Membresía VENCIDA' : 'Membresía ACTIVA'}
            </Text>
            <Text style={styles.statusSub}>
              {expired ? 'Venció el' : 'Renueva el'} {formatDate(user.renewalDate)}
            </Text>
            <Text style={styles.statusSub}>Membresía de 30 días</Text>
          </View>
        )}

        {/* QR con botón de envío por correo */}
        <QRCard
          qrValue={user.qrCode}
          userName={user.name}
          membershipType={user.membershipType}
          extraInfo={
            user.membershipType === 'visit_pass'
              ? `Visita · ${user.visitDays} días de acceso`
              : user.membershipType === 'trial_pass'
              ? `Prueba · ${user.visitDays} visitas · Vence: ${formatDate(user.renewalDate)}`
              : `Fecha de renovación: ${formatDate(user.renewalDate)} · Día de pago: ${user.paymentDay}`
          }
        />

        {/* Botón de renovación — solo para membresías mensuales */}
        {!['visit_pass', 'trial_pass', 'wellhub', 'fitness_pass'].includes(user.membershipType) && (
          <TouchableOpacity
            style={[styles.renewBtn, expired ? styles.renewBtnUrgent : styles.renewBtnReady]}
            onPress={openPayModal}
          >
            <Text style={styles.renewBtnText}>
              {expired ? '⚠ Membresía vencida — Registrar pago' : '✓ Pago recibido — Renovar membresía'}
            </Text>
          </TouchableOpacity>
        )}

        {/* Modal de registro de pago */}
        <Modal visible={payModal} transparent animationType="fade" onRequestClose={() => setPayModal(false)}>
          <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.modalOverlay}>
            <View style={styles.modalBox}>
              <Text style={styles.modalTitle}>Registrar pago</Text>
              <Text style={styles.modalSub}>{user.name}</Text>

              <Text style={styles.modalLabel}>Membresía</Text>
              <View style={styles.methodRow}>
                {(['full_pass', '3_pass', '2_pass'] as const).map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.methodBtn, payMembership === t && styles.methodBtnActive]}
                    onPress={() => {
                      setPayMembership(t);
                      setPayAmount(DEFAULT_AMOUNTS[t] ?? '');
                    }}
                  >
                    <Text style={[styles.methodBtnText, payMembership === t && styles.methodBtnTextActive]}>
                      {MEMBERSHIP_LABELS[t]}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={styles.modalLabel}>Monto ($)</Text>
              <TextInput
                style={styles.modalInput}
                value={payAmount}
                onChangeText={setPayAmount}
                keyboardType="numeric"
                placeholder="0"
                placeholderTextColor={colors.textMuted}
                selectTextOnFocus
              />

              <Text style={styles.modalLabel}>Forma de pago</Text>
              <View style={styles.methodRow}>
                <TouchableOpacity
                  style={[styles.methodBtn, payMethod === 'cash' && styles.methodBtnActive]}
                  onPress={() => setPayMethod('cash')}
                >
                  <Text style={[styles.methodBtnText, payMethod === 'cash' && styles.methodBtnTextActive]}>
                    💵 Efectivo
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.methodBtn, payMethod === 'card' && styles.methodBtnActive]}
                  onPress={() => setPayMethod('card')}
                >
                  <Text style={[styles.methodBtnText, payMethod === 'card' && styles.methodBtnTextActive]}>
                    💳 Tarjeta
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.modalActions}>
                <TouchableOpacity style={styles.modalCancel} onPress={() => setPayModal(false)}>
                  <Text style={styles.modalCancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.modalConfirm, paying && { opacity: 0.5 }]}
                  onPress={handleConfirmPayment}
                  disabled={paying}
                >
                  <Text style={styles.modalConfirmText}>{paying ? 'Guardando...' : 'Confirmar pago'}</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </Modal>

        {/* Botones de acciones */}
        <View style={styles.actions}>
          <TouchableOpacity
            style={styles.editBtn}
            onPress={() => navigation.navigate('UserForm', { userId: user.id })}
          >
            <Text style={styles.editBtnText}>Editar usuario</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.deleteBtn} onPress={handleDelete}>
            <Text style={styles.deleteBtnText}>Eliminar</Text>
          </TouchableOpacity>
        </View>

        {/* Contacto de emergencia */}
        {(user.emergencyContactName || user.emergencyContactPhone) && (
          <View style={styles.emergencyCard}>
            <Text style={styles.emergencyTitle}>🆘 Contacto de emergencia</Text>
            {user.emergencyContactName ? (
              <Text style={styles.emergencyRow}>👤 {user.emergencyContactName}</Text>
            ) : null}
            {user.emergencyContactPhone ? (
              <Text style={styles.emergencyRow}>📞 {user.emergencyContactPhone}</Text>
            ) : null}
          </View>
        )}

        {/* Historial de los últimos 10 accesos del usuario */}
        {recentLogs.length > 0 && (
          <View style={styles.logsSection}>
            <Text style={styles.logsTitle}>Últimos accesos</Text>
            {recentLogs.map((log) => (
              <View key={log.id} style={styles.logRow}>
                {/* Punto de color: verde = permitido, rojo = denegado */}
                <View style={[styles.logDot, { backgroundColor: log.status === 'granted' ? colors.success : colors.error }]} />
                <Text style={styles.logTime}>{formatDateTime(log.accessTime)}</Text>
                {log.deniedReason === 'expired' && (
                  <Text style={styles.logDenied}>Vencida</Text>
                )}
              </View>
            ))}
          </View>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl },
  notFound: { color: colors.textSecondary, textAlign: 'center', marginTop: spacing.xxl, fontSize: fontSize.md },

  // Banners de alerta de pago
  payAlertToday: {
    backgroundColor: 'rgba(230,168,23,0.15)',
    borderWidth: 1.5,
    borderColor: '#e6a817',
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    alignItems: 'center',
  },
  payAlertTodayText: { color: '#e6a817', fontWeight: fontWeight.bold, fontSize: fontSize.md },
  payAlertSoon: {
    backgroundColor: 'rgba(200,144,10,0.10)',
    borderWidth: 1,
    borderColor: '#c8900a',
    borderRadius: radius.md,
    padding: spacing.sm,
    marginBottom: spacing.sm,
    alignItems: 'center',
  },
  payAlertSoonText: { color: '#c8900a', fontWeight: fontWeight.semibold, fontSize: fontSize.sm },

  // Contacto de emergencia
  emergencyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginTop: spacing.md,
    gap: spacing.xs,
  },
  emergencyTitle: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: spacing.xs,
  },
  emergencyRow: { color: colors.textPrimary, fontSize: fontSize.md },

  header: { alignItems: 'center', paddingVertical: spacing.lg, gap: spacing.sm },
  memberBadge: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderRadius: radius.full,
  },
  memberBadgeText: { color: colors.white, fontWeight: fontWeight.bold, fontSize: fontSize.sm },
  name: { fontSize: fontSize.xxl, fontWeight: fontWeight.bold, color: colors.textPrimary, textAlign: 'center' },
  sub: { color: colors.textSecondary, fontSize: fontSize.md },
  statusCard: {
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.xs,
  },
  statusText: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  statusSub: { color: colors.textSecondary, fontSize: fontSize.sm },
  // Botón de renovación de membresía
  renewBtn: {
    borderRadius: radius.md,
    paddingVertical: spacing.md + 2,
    alignItems: 'center',
    marginTop: spacing.md,
    borderWidth: 1.5,
  },
  renewBtnUrgent: {
    backgroundColor: 'rgba(230,168,23,0.12)',
    borderColor: '#e6a817',
  },
  renewBtnReady: {
    backgroundColor: 'rgba(45,212,191,0.10)',
    borderColor: colors.primaryLight,
  },
  renewBtnText: {
    color: colors.primaryLight,
    fontWeight: fontWeight.bold,
    fontSize: fontSize.md,
  },

  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md },
  editBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  editBtnText: { color: colors.white, fontWeight: fontWeight.semibold, fontSize: fontSize.md },
  deleteBtn: {
    backgroundColor: colors.errorBg,
    borderRadius: radius.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.error,
  },
  deleteBtnText: { color: colors.error, fontWeight: fontWeight.semibold, fontSize: fontSize.md },
  logsSection: { marginTop: spacing.xl },
  logsTitle: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.semibold,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  logDot: { width: 8, height: 8, borderRadius: 4 },
  logTime: { color: colors.textSecondary, fontSize: fontSize.sm, flex: 1 },
  logDenied: { color: colors.error, fontSize: fontSize.xs },

  // Modal de pago
  modalOverlay: {
    flex: 1, backgroundColor: 'rgba(0,0,0,0.6)',
    justifyContent: 'center', alignItems: 'center', padding: spacing.xl,
  },
  modalBox: {
    backgroundColor: colors.surface, borderRadius: radius.lg,
    padding: spacing.xl, width: '100%', maxWidth: 400, gap: spacing.md,
    borderWidth: 1, borderColor: colors.border,
  },
  modalTitle: { color: colors.textPrimary, fontSize: fontSize.xl, fontWeight: fontWeight.bold },
  modalSub: { color: colors.textSecondary, fontSize: fontSize.md, marginTop: -spacing.sm },
  modalLabel: { color: colors.textSecondary, fontSize: fontSize.sm, fontWeight: fontWeight.semibold, textTransform: 'uppercase', letterSpacing: 0.6 },
  modalInput: {
    backgroundColor: colors.background, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border,
    paddingHorizontal: spacing.md, paddingVertical: spacing.sm,
    color: colors.textPrimary, fontSize: fontSize.xl, fontWeight: fontWeight.bold,
  },
  methodRow: { flexDirection: 'row', gap: spacing.sm },
  methodBtn: {
    flex: 1, paddingVertical: spacing.md, borderRadius: radius.md,
    borderWidth: 1.5, borderColor: colors.border,
    alignItems: 'center', backgroundColor: colors.background,
  },
  methodBtnActive: { borderColor: colors.primaryLight, backgroundColor: 'rgba(45,212,191,0.10)' },
  methodBtnText: { color: colors.textMuted, fontWeight: fontWeight.semibold, fontSize: fontSize.md },
  methodBtnTextActive: { color: colors.primaryLight },
  modalActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.sm },
  modalCancel: {
    flex: 1, paddingVertical: spacing.md, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
  },
  modalCancelText: { color: colors.textSecondary, fontWeight: fontWeight.semibold },
  modalConfirm: {
    flex: 2, paddingVertical: spacing.md, borderRadius: radius.md,
    backgroundColor: colors.primary, alignItems: 'center',
  },
  modalConfirmText: { color: colors.white, fontWeight: fontWeight.bold, fontSize: fontSize.md },
});
