// ─── MODAL DE RESULTADO DE ACCESO ────────────────────────────────────────────
// Aparece sobre la pantalla de escaneo después de procesar un QR.
// Muestra el resultado de forma clara y grande para que sea visible desde lejos:
//   ✓ Verde  → acceso permitido (nombre del usuario + tipo de membresía)
//   ✕ Rojo   → acceso denegado (motivo: vencida, QR desconocido)
//
// Se cierra automáticamente después de 3.5s (controlado desde ScannerScreen)
// o manualmente al presionar "Cerrar".

import React from 'react';
import { View, Text, StyleSheet, Modal, TouchableOpacity } from 'react-native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { AccessLog, MembershipType, MEMBERSHIP_LABELS } from '../types';
import { formatDate, formatTime } from '../utils';

interface Props {
  result: {
    user?: { name: string; membershipType: MembershipType; renewalDate: string } | null;
    status: 'granted' | 'denied';
    deniedReason?: AccessLog['deniedReason'] | 'already_today' | 'monthly_limit' | 'visit_expired';
    membershipType: MembershipType;
    isGeneric?: boolean;
    genericLabel?: string;
    alreadyAccessedAt?: string;
    monthlyUsed?: number;
    monthlyLimit?: number;
    visitDaysUsed?: number;
    visitDaysTotal?: number;
  };
  onClose: () => void;
}

export default function AccessModal({ result, onClose }: Props) {
  const isGranted = result.status === 'granted';

  // Colores cambian completamente según si se permite o deniega el acceso
  const bg = isGranted ? colors.successBg : colors.errorBg;
  const borderColor = isGranted ? colors.success : colors.error;
  const iconColor = isGranted ? colors.success : colors.error;

  const icon = isGranted ? '✓' : '✕';
  const title = isGranted ? 'Acceso Permitido' : 'Acceso Denegado';

  const getMessage = () => {
    // Membresía externa (Wellhub / Fitness Pass)
    if (result.isGeneric) return `${result.genericLabel} registrado correctamente`;

    if (!result.user) return 'QR no reconocido en el sistema';

    // QR de prueba: período de 7 días vencido
    if (result.deniedReason === 'expired' && result.membershipType === 'trial_pass') {
      return `Período de prueba vencido\nEl acceso era válido hasta el ${formatDate(result.user.renewalDate)}.`;
    }

    // Membresía vencida (resto de tipos)
    if (result.deniedReason === 'expired') {
      return `Membresía vencida\nVenció el ${formatDate(result.user.renewalDate)}`;
    }

    // Ya entró hoy — reset a medianoche
    if (result.deniedReason === 'already_today') {
      const hora = result.alreadyAccessedAt ? formatTime(result.alreadyAccessedAt) : '';
      return `Ya registró su acceso hoy${hora ? ` a las ${hora}` : ''}.\nPuede volver mañana.`;
    }

    // Agotó sus días del mes (2-pass o 3-pass)
    if (result.deniedReason === 'monthly_limit') {
      return `Límite mensual alcanzado\nYa usó sus ${result.monthlyLimit} días de este período.\nSe renueva el ${formatDate(result.user.renewalDate)}.`;
    }

    // QR de prueba: días agotados (ya usó sus 3 visitas)
    if (result.deniedReason === 'visit_expired' && result.membershipType === 'trial_pass') {
      return `Días de prueba agotados\nYa usó sus ${result.visitDaysTotal} visitas de acceso.`;
    }

    // Visit pass: días agotados
    if (result.deniedReason === 'visit_expired') {
      return `Días de visita agotados\nYa usó sus ${result.visitDaysTotal} día${(result.visitDaysTotal ?? 1) !== 1 ? 's' : ''} de acceso.`;
    }

    // Acceso exitoso con límite mensual → muestra días restantes
    if (result.monthlyLimit !== undefined && result.monthlyUsed !== undefined) {
      const restantes = result.monthlyLimit - result.monthlyUsed;
      return `${MEMBERSHIP_LABELS[result.user.membershipType]}\n${restantes} día${restantes !== 1 ? 's' : ''} restante${restantes !== 1 ? 's' : ''} este mes`;
    }

    // QR de prueba: acceso válido → muestra visitas restantes
    if (result.membershipType === 'trial_pass' && result.visitDaysTotal !== undefined && result.visitDaysUsed !== undefined) {
      const restantes = result.visitDaysTotal - result.visitDaysUsed;
      return `Prueba\n${restantes} visita${restantes !== 1 ? 's' : ''} restante${restantes !== 1 ? 's' : ''} de ${result.visitDaysTotal}`;
    }

    // Visit pass: acceso válido → muestra días usados / total
    if (result.visitDaysTotal !== undefined && result.visitDaysUsed !== undefined) {
      const restantes = result.visitDaysTotal - result.visitDaysUsed;
      return `Visita\n${restantes} día${restantes !== 1 ? 's' : ''} restante${restantes !== 1 ? 's' : ''} de ${result.visitDaysTotal}`;
    }

    // Full Pass: sin límite
    return MEMBERSHIP_LABELS[result.user.membershipType];
  };

  return (
    // transparent: el fondo del modal es el overlay oscuro definido abajo
    // statusBarTranslucent: el modal cubre también la barra de estado del iPad
    <Modal transparent animationType="fade" visible statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={[styles.card, { backgroundColor: bg, borderColor }]}>

          {/* Ícono grande central: ✓ o ✕ */}
          <View style={[styles.iconCircle, { borderColor: iconColor }]}>
            <Text style={[styles.icon, { color: iconColor }]}>{icon}</Text>
          </View>

          {/* Título principal */}
          <Text style={[styles.title, { color: iconColor }]}>{title}</Text>

          {/* Nombre del usuario (si aplica) */}
          {result.user && (
            <Text style={styles.name}>{result.user.name}</Text>
          )}

          {/* Mensaje descriptivo del resultado */}
          <Text style={styles.message}>{getMessage()}</Text>

          {/* Botón manual para cerrar sin esperar el cierre automático */}
          <TouchableOpacity style={[styles.closeBtn, { borderColor }]} onPress={onClose}>
            <Text style={[styles.closeBtnText, { color: iconColor }]}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // Fondo semitransparente que cubre toda la pantalla
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
  },
  // Tarjeta central con el resultado
  card: {
    width: '100%',
    maxWidth: 380,
    borderRadius: radius.xl,
    borderWidth: 2,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  iconCircle: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 3,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  icon: {
    fontSize: 36,
    fontWeight: fontWeight.bold,
  },
  title: {
    fontSize: fontSize.xl,
    fontWeight: fontWeight.bold,
  },
  name: {
    fontSize: fontSize.lg,
    fontWeight: fontWeight.semibold,
    color: colors.textPrimary,
  },
  message: {
    fontSize: fontSize.md,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 22,
  },
  closeBtn: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1.5,
  },
  closeBtnText: {
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
});
