// ─── PANTALLA: REGISTRO DE ACCESOS ────────────────────────────────────────────
// Filtros: Hoy · Ayer · Todos
// Hoy/Ayer: muestra la fecha consultada + contadores + botón de correo
// Todos: secciones colapsables por día, cada una con email propio y "Enviar todo"

import React, { useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, SectionList, TouchableOpacity, Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect } from '@react-navigation/native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { AccessLog, MEMBERSHIP_LABELS } from '../types';
import { formatDateTime, formatDate, todayISO } from '../utils';
import { getAccessLogsByDate } from '../database';
import { sendAccessLogsByEmail } from '../utils/email';
import { format, subDays } from 'date-fns';
import { es } from 'date-fns/locale';

type FilterMode = 'today' | 'yesterday' | 'all';

// Sección de un día (para SectionList)
type DaySection = {
  title: string;        // Texto legible: "Martes 6 de mayo 2026"
  dateKey: string;      // Clave de fecha: "2026-05-06"
  data: AccessLog[];    // Registros visibles (vacíos si está colapsado)
  allData: AccessLog[]; // Registros reales del día (para email aunque esté colapsado)
  count: number;
  granted: number;
  denied: number;
};

// Convierte "2026-05-06" en un Date local sin ambigüedades de zona horaria
function localDateFromKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day, 12, 0, 0); // mediodía local → sin riesgo de cambio de día
}

// Título legible de un día: "martes 6 de mayo 2026"
function dayTitle(dateKey: string): string {
  return format(localDateFromKey(dateKey), "EEEE d 'de' MMMM yyyy", { locale: es });
}

export default function AccessLogsScreen() {
  const { accessLogs, loadAccessLogs } = useAppStore();
  const [filter, setFilter] = useState<FilterMode>('today');

  // Registros del día específico (cargados por fecha)
  const [todayLogs, setTodayLogs]         = useState<AccessLog[]>([]);
  const [yesterdayLogs, setYesterdayLogs] = useState<AccessLog[]>([]);

  // Cadenas de fecha que se están consultando (para mostrar en header y debug)
  const [todayStr, setTodayStr]         = useState('');
  const [yesterdayStr, setYesterdayStr] = useState('');

  // Fechas con sección colapsada en el modo "Todos"
  const [collapsedDates, setCollapsedDates] = useState<Set<string>>(new Set());

  // 'all' | dateKey | null — qué botón de email está enviando
  const [sendingEmail, setSendingEmail] = useState<string | null>(null);

  // Recarga todo cada vez que el usuario entra a esta pantalla
  useFocusEffect(
    useCallback(() => {
      const today = todayISO();
      const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

      // Guardar en estado para mostrar en la cabecera (permite verificar la fecha consultada)
      setTodayStr(today);
      setYesterdayStr(yesterday);

      loadAccessLogs();
      getAccessLogsByDate(today).then(setTodayLogs);
      getAccessLogsByDate(yesterday).then(setYesterdayLogs);
    }, [])
  );

  // ── Colapsar / expandir sección ───────────────────────────────────────────
  const toggleDate = (dateKey: string) => {
    setCollapsedDates((prev) => {
      const next = new Set(prev);
      if (next.has(dateKey)) next.delete(dateKey);
      else next.add(dateKey);
      return next;
    });
  };

  // ── Construir secciones del modo "Todos" ──────────────────────────────────
  const buildAllSections = (logs: AccessLog[]): DaySection[] => {
    const groups: Record<string, AccessLog[]> = {};
    for (const log of logs) {
      const day = log.accessTime.substring(0, 10); // 'yyyy-MM-dd'
      if (!groups[day]) groups[day] = [];
      groups[day].push(log);
    }
    return Object.entries(groups)
      .sort(([a], [b]) => b.localeCompare(a)) // más reciente primero
      .map(([dateKey, data]) => ({
        title: dayTitle(dateKey),
        dateKey,
        data: collapsedDates.has(dateKey) ? [] : data, // vacío si colapsado
        allData: data,                                   // siempre completo (para email)
        count: data.length,
        granted: data.filter((l) => l.status === 'granted').length,
        denied: data.filter((l) => l.status === 'denied').length,
      }));
  };

  // ── Enviar registros por correo ────────────────────────────────────────────
  const handleSendEmail = async (logs: AccessLog[], title: string, key: string) => {
    if (!logs.length) {
      Alert.alert('Sin registros', 'No hay registros para enviar en este período');
      return;
    }
    setSendingEmail(key);
    try {
      await sendAccessLogsByEmail({ logs, title });
    } catch (e: any) {
      Alert.alert('Error al enviar', e.message);
    } finally {
      setSendingEmail(null);
    }
  };

  // ── Datos activos según filtro ─────────────────────────────────────────────
  const activeLogs =
    filter === 'today'     ? todayLogs :
    filter === 'yesterday' ? yesterdayLogs :
    accessLogs;

  // Secciones para SectionList (una sección para Hoy/Ayer, múltiples para Todos)
  const sections: DaySection[] =
    filter === 'all'
      ? buildAllSections(accessLogs)
      : [{
          title: filter === 'today'
            ? `Hoy — ${todayStr ? format(localDateFromKey(todayStr), "d 'de' MMMM yyyy", { locale: es }) : ''}`
            : `Ayer — ${yesterdayStr ? format(localDateFromKey(yesterdayStr), "d 'de' MMMM yyyy", { locale: es }) : ''}`,
          dateKey: filter === 'today' ? todayStr : yesterdayStr,
          data: activeLogs,
          allData: activeLogs,
          count: activeLogs.length,
          granted: activeLogs.filter((l) => l.status === 'granted').length,
          denied: activeLogs.filter((l) => l.status === 'denied').length,
        }];

  // ── Renderizado de cada fila de acceso ─────────────────────────────────────
  const renderLog = ({ item }: { item: AccessLog }) => {
    const isGranted = item.status === 'granted';
    return (
      <View style={styles.row}>
        <View style={[styles.dot, { backgroundColor: isGranted ? colors.success : colors.error }]} />
        <View style={styles.rowContent}>
          <Text style={styles.rowName}>
            {item.userName ?? MEMBERSHIP_LABELS[item.membershipType]}
          </Text>
          <Text style={styles.rowSub}>
            {MEMBERSHIP_LABELS[item.membershipType]} · {formatDateTime(item.accessTime)}
          </Text>
          {item.deniedReason && (
            <Text style={styles.rowDenied}>
              {item.deniedReason === 'expired'    ? 'Membresía vencida' :
               item.deniedReason === 'unknown_qr' ? 'QR desconocido'   : item.deniedReason}
            </Text>
          )}
        </View>
        <Text style={[styles.statusTag, { color: isGranted ? colors.success : colors.error }]}>
          {isGranted ? 'OK' : 'NO'}
        </Text>
      </View>
    );
  };

  // ── Encabezado de sección ──────────────────────────────────────────────────
  // En Hoy/Ayer: muestra la fecha y contadores (sin colapsar)
  // En Todos: colapsable + botón de correo por día
  const renderSectionHeader = ({ section }: { section: DaySection }) => {
    const isCollapsible = filter === 'all';
    const isCollapsed   = collapsedDates.has(section.dateKey);
    const isSending     = sendingEmail === section.dateKey;

    return (
      <View style={styles.sectionHeader}>
        {/* Zona izquierda: título + contadores (toca para colapsar en modo Todos) */}
        <TouchableOpacity
          style={styles.sectionHeaderLeft}
          onPress={isCollapsible ? () => toggleDate(section.dateKey) : undefined}
          activeOpacity={isCollapsible ? 0.7 : 1}
        >
          <View style={styles.sectionTitleRow}>
            <Text style={styles.sectionDate}>{section.title}</Text>
            {isCollapsible && (
              <Text style={styles.chevron}>{isCollapsed ? '▶' : '▼'}</Text>
            )}
          </View>
          <View style={styles.sectionCounts}>
            <Text style={[styles.sectionCount, { color: colors.success }]}>
              {section.granted} OK
            </Text>
            <Text style={styles.sectionCountSep}>·</Text>
            <Text style={[styles.sectionCount, { color: colors.error }]}>
              {section.denied} NO
            </Text>
            <Text style={styles.sectionCountSep}>·</Text>
            <Text style={[styles.sectionCount, { color: colors.textMuted }]}>
              {section.count} total
            </Text>
          </View>
        </TouchableOpacity>

        {/* Botón de correo del día */}
        <TouchableOpacity
          style={[styles.emailDayBtn, isSending && { opacity: 0.4 }]}
          onPress={() => handleSendEmail(
            section.allData,
            `Accesos ${section.title}`,
            section.dateKey,
          )}
          disabled={!!sendingEmail}
        >
          <Text style={styles.emailDayIcon}>{isSending ? '…' : '✉'}</Text>
        </TouchableOpacity>
      </View>
    );
  };

  const DAY_OPTIONS: { label: string; value: FilterMode }[] = [
    { label: 'Hoy',   value: 'today'     },
    { label: 'Ayer',  value: 'yesterday' },
    { label: 'Todos', value: 'all'       },
  ];

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* Barra de filtro + botón "Enviar todo" */}
      <View style={styles.filterRow}>
        {DAY_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.value}
            style={[styles.filterBtn, filter === opt.value && styles.filterBtnActive]}
            onPress={() => setFilter(opt.value)}
          >
            <Text style={[styles.filterText, filter === opt.value && styles.filterTextActive]}>
              {opt.label}
            </Text>
          </TouchableOpacity>
        ))}

        {/* "Enviar todo" solo aparece en modo Todos */}
        {filter === 'all' && (
          <TouchableOpacity
            style={[styles.emailAllBtn, sendingEmail === 'all' && { opacity: 0.4 }]}
            onPress={() => handleSendEmail(accessLogs, 'Todos los accesos', 'all')}
            disabled={!!sendingEmail}
          >
            <Text style={styles.emailAllText}>
              {sendingEmail === 'all' ? '…' : '✉ Todo'}
            </Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Lista con secciones */}
      <SectionList
        sections={sections}
        keyExtractor={(item) => item.id}
        renderItem={renderLog}
        renderSectionHeader={renderSectionHeader}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Sin registros para este período</Text>
          </View>
        }
        stickySectionHeadersEnabled={filter === 'all'}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  // ── Barra de filtro ─────────────────────────────────────────────────────────
  filterRow: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  filterBtn: {
    flex: 1,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  filterBtnActive: {
    backgroundColor: colors.primaryMuted,
    borderColor: colors.primaryLight,
  },
  filterText: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
  },
  filterTextActive: {
    color: colors.primaryLight,
    fontWeight: fontWeight.bold,
  },

  // Botón "✉ Todo" al lado de los filtros
  emailAllBtn: {
    backgroundColor: colors.primaryMuted,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.primaryLight,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emailAllText: {
    color: colors.primaryLight,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.semibold,
  },

  // ── Encabezado de sección ───────────────────────────────────────────────────
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.xs,
    marginTop: spacing.xs,
  },
  sectionHeaderLeft: {
    flex: 1,
  },
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  sectionDate: {
    color: colors.primaryLight,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    textTransform: 'capitalize', // "Martes" con M mayúscula
    flex: 1,
  },
  chevron: {
    color: colors.textMuted,
    fontSize: 10,
  },
  sectionCounts: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: 2,
  },
  sectionCount: {
    fontSize: fontSize.xs,
    fontWeight: fontWeight.medium,
  },
  sectionCountSep: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
  },

  // Botón de correo por día (✉)
  emailDayBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: spacing.sm,
  },
  emailDayIcon: {
    fontSize: 16,
  },

  // ── Filas de acceso ─────────────────────────────────────────────────────────
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  dot: { width: 10, height: 10, borderRadius: 5, flexShrink: 0 },
  rowContent: { flex: 1 },
  rowName: {
    color: colors.textPrimary,
    fontSize: fontSize.md,
    fontWeight: fontWeight.semibold,
  },
  rowSub: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  rowDenied: {
    color: colors.error,
    fontSize: fontSize.xs,
    marginTop: 2,
  },
  statusTag: {
    fontSize: fontSize.sm,
    fontWeight: fontWeight.bold,
    minWidth: 28,
    textAlign: 'right',
  },
  empty: { alignItems: 'center', paddingTop: spacing.xxl },
  emptyText: { color: colors.textMuted, fontSize: fontSize.md },
});
