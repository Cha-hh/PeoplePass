// ─── PANTALLA: CONFIGURACIÓN ──────────────────────────────────────────────────
// Sección 1: QRs genéricos de Wellhub y Fitness Pass para distribución.
// Sección 2: Palabras clave que permiten detectar si un QR escaneado
//            pertenece a Wellhub o Fitness Pass.

import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  TextInput, Alert, Keyboard, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import QRCode from 'react-native-qrcode-svg';
import ViewShot from 'react-native-view-shot';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { sendQRByEmail } from '../utils/email';
import { WELLHUB_QR_CONTENT, FITNESS_PASS_QR_CONTENT } from '../config';

const DEFAULT_WELLHUB = ['wellhub', 'gympass'];
const DEFAULT_FITNESS_PASS = ['fitpass', 'fitnesspass', 'fitness_pass'];
const STORAGE_KEY_WH = 'patterns_wellhub';
const STORAGE_KEY_FP = 'patterns_fitnesspass';

export default function SettingsScreen() {
  const [wellhubPatterns, setWellhubPatterns] = useState<string[]>(DEFAULT_WELLHUB);
  const [fitnessPatterns, setFitnessPatterns] = useState<string[]>(DEFAULT_FITNESS_PASS);
  const [newWellhub, setNewWellhub] = useState('');
  const [newFitness, setNewFitness] = useState('');

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY_WH).then((v) => { if (v) setWellhubPatterns(JSON.parse(v)); });
    AsyncStorage.getItem(STORAGE_KEY_FP).then((v) => { if (v) setFitnessPatterns(JSON.parse(v)); });
  }, []);

  const save = async (wh: string[], fp: string[]) => {
    await AsyncStorage.setItem(STORAGE_KEY_WH, JSON.stringify(wh));
    await AsyncStorage.setItem(STORAGE_KEY_FP, JSON.stringify(fp));
  };

  const addPattern = (type: 'wh' | 'fp') => {
    const raw = type === 'wh' ? newWellhub : newFitness;
    const val = raw.trim().toLowerCase();
    if (!val) return;
    const current = type === 'wh' ? wellhubPatterns : fitnessPatterns;
    if (current.includes(val)) { Alert.alert('Ya existe', 'Esa palabra ya está en la lista'); return; }
    const updated = [...current, val];
    if (type === 'wh') { setWellhubPatterns(updated); save(updated, fitnessPatterns); setNewWellhub(''); }
    else { setFitnessPatterns(updated); save(wellhubPatterns, updated); setNewFitness(''); }
    Keyboard.dismiss();
  };

  const removePattern = (type: 'wh' | 'fp', pattern: string) => {
    const current = type === 'wh' ? wellhubPatterns : fitnessPatterns;
    if (current.length === 1) { Alert.alert('No permitido', 'Debe quedar al menos una palabra'); return; }
    const updated = current.filter((p) => p !== pattern);
    if (type === 'wh') { setWellhubPatterns(updated); save(updated, fitnessPatterns); }
    else { setFitnessPatterns(updated); save(wellhubPatterns, updated); }
  };

  const resetDefaults = () =>
    Alert.alert('Restaurar', '¿Restaurar las palabras clave originales?', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Restaurar', onPress: () => { setWellhubPatterns(DEFAULT_WELLHUB); setFitnessPatterns(DEFAULT_FITNESS_PASS); save(DEFAULT_WELLHUB, DEFAULT_FITNESS_PASS); } },
    ]);

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      <ScrollView contentContainerStyle={styles.scroll} keyboardDismissMode="on-drag">

        {/* ── Sección 1: QRs genéricos para distribución ── */}
        <Text style={styles.sectionTitle}>QRs para distribución</Text>
        <Text style={styles.sectionDesc}>
          Estos QRs los puedes enviar por correo a los miembros de Wellhub y Fitness Pass. Al escanearlos en la entrada queda registrado su acceso.
        </Text>

        <GenericQRBlock label="Wellhub" qrValue={WELLHUB_QR_CONTENT} color="#7a6f9e" />
        <GenericQRBlock label="Fitness Pass" qrValue={FITNESS_PASS_QR_CONTENT} color="#9e7a3d" />

        {/* ── Sección 2: Palabras clave de detección ── */}
        <Text style={[styles.sectionTitle, { marginTop: spacing.xl }]}>Detección automática de QRs</Text>
        <View style={styles.infoCard}>
          <Text style={styles.infoText}>
            Cuando se escanea un QR, el sistema revisa si el texto que contiene incluye alguna de las palabras clave de abajo. Si coincide, se registra el acceso sin necesitar usuario registrado.
          </Text>
          <Text style={[styles.infoText, { marginTop: spacing.sm, color: colors.primaryLight }]}>
            ¿Cuándo agregar una palabra? Si el QR de un cliente no es reconocido, anota el texto que aparece y agrega aquí la parte que identifica a la app.
          </Text>
        </View>

        {/* Wellhub */}
        <View style={styles.patternCard}>
          <View style={styles.patternHeader}>
            <View style={[styles.colorDot, { backgroundColor: '#7a6f9e' }]} />
            <Text style={styles.patternCardTitle}>Wellhub</Text>
          </View>
          <Text style={styles.patternHint}>
            Si el texto del QR contiene alguna de estas palabras → se registra como Wellhub
          </Text>
          <View style={styles.chipRow}>
            {wellhubPatterns.map((p) => (
              <View key={p} style={[styles.chip, { borderColor: '#7a6f9e' }]}>
                <Text style={[styles.chipText, { color: '#7a6f9e' }]}>{p}</Text>
                <TouchableOpacity onPress={() => removePattern('wh', p)}>
                  <Text style={styles.chipRemove}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              value={newWellhub}
              onChangeText={setNewWellhub}
              placeholder="Nueva palabra clave..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => addPattern('wh')}
              returnKeyType="done"
            />
            <TouchableOpacity style={[styles.addBtn, { backgroundColor: '#7a6f9e' }]} onPress={() => addPattern('wh')}>
              <Text style={styles.addBtnText}>Agregar</Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Fitness Pass */}
        <View style={styles.patternCard}>
          <View style={styles.patternHeader}>
            <View style={[styles.colorDot, { backgroundColor: '#9e7a3d' }]} />
            <Text style={styles.patternCardTitle}>Fitness Pass</Text>
          </View>
          <Text style={styles.patternHint}>
            Si el texto del QR contiene alguna de estas palabras → se registra como Fitness Pass
          </Text>
          <View style={styles.chipRow}>
            {fitnessPatterns.map((p) => (
              <View key={p} style={[styles.chip, { borderColor: '#9e7a3d' }]}>
                <Text style={[styles.chipText, { color: '#9e7a3d' }]}>{p}</Text>
                <TouchableOpacity onPress={() => removePattern('fp', p)}>
                  <Text style={styles.chipRemove}>✕</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
          <View style={styles.addRow}>
            <TextInput
              style={styles.addInput}
              value={newFitness}
              onChangeText={setNewFitness}
              placeholder="Nueva palabra clave..."
              placeholderTextColor={colors.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              onSubmitEditing={() => addPattern('fp')}
              returnKeyType="done"
            />
            <TouchableOpacity style={[styles.addBtn, { backgroundColor: '#9e7a3d' }]} onPress={() => addPattern('fp')}>
              <Text style={styles.addBtnText}>Agregar</Text>
            </TouchableOpacity>
          </View>
        </View>

        <TouchableOpacity style={styles.resetBtn} onPress={resetDefaults}>
          <Text style={styles.resetBtnText}>Restaurar palabras predeterminadas</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

// ─── QR genérico con ViewShot para poder enviarlo por correo ──────────────────
function GenericQRBlock({ label, qrValue, color }: { label: string; qrValue: string; color: string }) {
  const viewShotRef = useRef<any>(null);
  const [sending, setSending] = useState(false);

  const handleSend = async () => {
    setSending(true);
    try {
      await sendQRByEmail({ viewRef: viewShotRef, recipientName: label, membershipLabel: label });
    } catch (e: any) {
      Alert.alert('Error', e.message);
    } finally {
      setSending(false);
    }
  };

  return (
    <View style={[styles.genericBlock, { borderColor: color }]}>
      <Text style={[styles.genericLabel, { color }]}>{label}</Text>

      {/* ViewShot captura este QR como imagen para el correo */}
      <ViewShot ref={viewShotRef} options={{ format: 'png', quality: 1 }}>
        <View style={styles.genericQrBg}>
          <QRCode value={qrValue} size={150} backgroundColor="#ffffff" color="#000000" />
        </View>
      </ViewShot>

      <Text style={styles.genericCode}>{qrValue}</Text>

      <TouchableOpacity
        style={[styles.genericEmailBtn, { backgroundColor: color, opacity: sending ? 0.6 : 1 }]}
        onPress={handleSend}
        disabled={sending}
      >
        {sending
          ? <ActivityIndicator size="small" color="#fff" />
          : <Text style={styles.genericEmailBtnText}>✉  Enviar por correo</Text>
        }
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  scroll: { padding: spacing.md, paddingBottom: spacing.xxl },
  sectionTitle: {
    color: colors.primaryLight,
    fontSize: fontSize.md,
    fontWeight: fontWeight.bold,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: spacing.sm,
  },
  sectionDesc: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    lineHeight: 20,
    marginBottom: spacing.md,
  },
  // QR genérico
  genericBlock: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1.5,
    padding: spacing.md,
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  genericLabel: { fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  genericQrBg: { padding: spacing.md, backgroundColor: colors.white, borderRadius: radius.md },
  genericCode: { color: colors.textMuted, fontSize: fontSize.xs, fontFamily: 'monospace' },
  genericEmailBtn: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    minWidth: 200,
    alignItems: 'center',
  },
  genericEmailBtnText: { color: colors.white, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  // Info card
  infoCard: {
    backgroundColor: colors.surfaceElevated,
    borderRadius: radius.md,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.md,
  },
  infoText: { color: colors.textSecondary, fontSize: fontSize.sm, lineHeight: 20 },
  // Tarjeta de patrones
  patternCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  patternHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  colorDot: { width: 12, height: 12, borderRadius: 6 },
  patternCardTitle: { color: colors.textPrimary, fontSize: fontSize.md, fontWeight: fontWeight.bold },
  patternHint: { color: colors.textMuted, fontSize: fontSize.xs, lineHeight: 18 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderRadius: radius.full,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
  },
  chipText: { fontSize: fontSize.sm, fontWeight: fontWeight.medium, fontFamily: 'monospace' },
  chipRemove: { color: colors.textMuted, fontSize: fontSize.xs, paddingHorizontal: 2 },
  addRow: { flexDirection: 'row', gap: spacing.sm, alignItems: 'center' },
  addInput: {
    flex: 1,
    backgroundColor: colors.background,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontSize: fontSize.sm,
    borderWidth: 1,
    borderColor: colors.border,
    fontFamily: 'monospace',
  },
  addBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  addBtnText: { color: colors.white, fontSize: fontSize.sm, fontWeight: fontWeight.semibold },
  resetBtn: {
    marginTop: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  resetBtnText: { color: colors.textMuted, fontSize: fontSize.sm },
});
