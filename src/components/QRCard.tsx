import React, { useRef, useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, ActivityIndicator } from 'react-native';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { sendQRByEmail } from '../utils/email';
import { MembershipType, MEMBERSHIP_LABELS } from '../types';

interface Props {
  qrValue: string;
  userName: string;
  membershipType?: MembershipType;
  extraInfo?: string;
  showEmailButton?: boolean;
}

export default function QRCard({ qrValue, userName, membershipType, extraInfo, showEmailButton = true }: Props) {
  // ViewShot captura el área del QR como imagen para adjuntar al correo
  const viewShotRef = useRef<any>(null);
  const [sending, setSending] = useState(false);

  const handleSendEmail = async () => {
    setSending(true);
    try {
      const result = await sendQRByEmail({
        viewRef: viewShotRef,
        recipientName: userName,
        membershipLabel: membershipType ? MEMBERSHIP_LABELS[membershipType] : 'Acceso',
        extraInfo,
      });
      if (result === 'sent') Alert.alert('Enviado', 'El correo fue enviado correctamente.');
      else if (result === 'saved') Alert.alert('Guardado', 'El correo quedó en borradores.');
    } catch (e: any) {
      Alert.alert('Error al enviar', e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={styles.card}>
      <Text style={styles.label}>Código QR de acceso</Text>

      {/* ViewShot envuelve el QR para poder capturarlo como imagen */}
      <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 1 }}>
        <View style={styles.qrWrapper}>
          <QRCode value={qrValue} size={200} backgroundColor="#ffffff" color="#000000" />
        </View>
      </ViewShot>

      <Text style={styles.userName}>{userName}</Text>
      {membershipType && <Text style={styles.membership}>{MEMBERSHIP_LABELS[membershipType]}</Text>}
      <Text style={styles.code}>{qrValue}</Text>

      {showEmailButton && (
        <TouchableOpacity
          style={[styles.emailBtn, sending && styles.disabled]}
          onPress={handleSendEmail}
          disabled={sending}
        >
          {sending
            ? <ActivityIndicator size="small" color={colors.white} />
            : <Text style={styles.emailBtnText}>✉  Enviar por correo</Text>
          }
        </TouchableOpacity>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    marginVertical: spacing.md,
    gap: spacing.md,
  },
  label: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    textTransform: 'uppercase',
    letterSpacing: 1,
  },
  qrWrapper: {
    padding: spacing.md,
    backgroundColor: colors.white,
    borderRadius: radius.md,
  },
  userName: { color: colors.textPrimary, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  membership: { color: colors.textSecondary, fontSize: fontSize.sm },
  code: { color: colors.textMuted, fontSize: fontSize.xs, fontFamily: 'monospace' },
  emailBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    minWidth: 190,
    alignItems: 'center',
  },
  disabled: { opacity: 0.6 },
  emailBtnText: { color: colors.white, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
});
