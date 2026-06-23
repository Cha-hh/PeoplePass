import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { Payment } from '../types';
import { MEMBERSHIP_LABELS } from '../types';
import { startOfWeek, endOfWeek, startOfMonth, endOfMonth, format, parseISO } from 'date-fns';
import { es } from 'date-fns/locale';

type Range = 'week' | 'month' | 'all';

function formatMoney(n: number) {
  return `$${n.toLocaleString('es-MX', { minimumFractionDigits: 0 })}`;
}

function formatPayDate(iso: string) {
  try { return format(parseISO(iso), "d MMM yyyy · HH:mm", { locale: es }); }
  catch { return iso; }
}

export default function PaymentsScreen() {
  const { payments, loadPayments, getPaymentsByRange } = useAppStore();
  const [range, setRange]       = useState<Range>('month');
  const [filtered, setFiltered] = useState<Payment[]>([]);

  useEffect(() => { loadPayments(); }, []);

  useEffect(() => {
    if (range === 'all') {
      setFiltered(payments);
      return;
    }
    const now   = new Date();
    const from  = range === 'week'
      ? format(startOfWeek(now, { weekStartsOn: 1 }), 'yyyy-MM-dd')
      : format(startOfMonth(now), 'yyyy-MM-dd');
    const to    = range === 'week'
      ? format(endOfWeek(now,   { weekStartsOn: 1 }), 'yyyy-MM-dd')
      : format(endOfMonth(now), 'yyyy-MM-dd');
    getPaymentsByRange(from, to).then(setFiltered);
  }, [range, payments]);

  const cashTotal  = filtered.filter(p => p.paymentMethod === 'cash').reduce((s, p) => s + p.amount, 0);
  const cardTotal  = filtered.filter(p => p.paymentMethod === 'card').reduce((s, p) => s + p.amount, 0);
  const grandTotal = cashTotal + cardTotal;

  const renderItem = ({ item }: { item: Payment }) => (
    <View style={styles.row}>
      <View style={[styles.methodBadge, item.paymentMethod === 'cash' ? styles.cashBadge : styles.cardBadge]}>
        <Text style={styles.methodIcon}>{item.paymentMethod === 'cash' ? '💵' : '💳'}</Text>
      </View>
      <View style={styles.rowInfo}>
        <Text style={styles.rowName} numberOfLines={1}>{item.userName}</Text>
        <Text style={styles.rowSub}>{MEMBERSHIP_LABELS[item.membershipType]} · {formatPayDate(item.paidAt)}</Text>
      </View>
      <Text style={styles.rowAmount}>{formatMoney(item.amount)}</Text>
    </View>
  );

  return (
    <SafeAreaView style={styles.container} edges={['top']}>

      {/* Filtros de rango */}
      <View style={styles.filters}>
        {(['week', 'month', 'all'] as Range[]).map((r) => (
          <TouchableOpacity
            key={r}
            style={[styles.filterBtn, range === r && styles.filterBtnActive]}
            onPress={() => setRange(r)}
          >
            <Text style={[styles.filterText, range === r && styles.filterTextActive]}>
              {r === 'week' ? 'Esta semana' : r === 'month' ? 'Este mes' : 'Todo'}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Tarjetas de resumen */}
      <View style={styles.summary}>
        <View style={[styles.summaryCard, styles.cashCard]}>
          <Text style={styles.summaryIcon}>💵</Text>
          <Text style={styles.summaryLabel}>Efectivo</Text>
          <Text style={styles.summaryAmount}>{formatMoney(cashTotal)}</Text>
        </View>
        <View style={[styles.summaryCard, styles.cardCard]}>
          <Text style={styles.summaryIcon}>💳</Text>
          <Text style={styles.summaryLabel}>Tarjeta</Text>
          <Text style={styles.summaryAmount}>{formatMoney(cardTotal)}</Text>
        </View>
        <View style={[styles.summaryCard, styles.totalCard]}>
          <Text style={styles.summaryIcon}>💰</Text>
          <Text style={styles.summaryLabel}>Total</Text>
          <Text style={[styles.summaryAmount, styles.totalAmount]}>{formatMoney(grandTotal)}</Text>
        </View>
      </View>

      {/* Lista de pagos */}
      <FlatList
        data={filtered}
        keyExtractor={(p) => p.id}
        renderItem={renderItem}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>Sin pagos registrados en este período</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },

  filters: {
    flexDirection: 'row', gap: spacing.sm,
    padding: spacing.md,
  },
  filterBtn: {
    flex: 1, paddingVertical: spacing.sm, borderRadius: radius.md,
    borderWidth: 1, borderColor: colors.border, alignItems: 'center',
    backgroundColor: colors.surface,
  },
  filterBtnActive: { borderColor: colors.primaryLight, backgroundColor: 'rgba(45,212,191,0.10)' },
  filterText: { color: colors.textMuted, fontSize: fontSize.sm, fontWeight: fontWeight.medium },
  filterTextActive: { color: colors.primaryLight, fontWeight: fontWeight.bold },

  summary: {
    flexDirection: 'row', gap: spacing.sm,
    paddingHorizontal: spacing.md, marginBottom: spacing.sm,
  },
  summaryCard: {
    flex: 1, borderRadius: radius.md, padding: spacing.md,
    alignItems: 'center', gap: 4,
    borderWidth: 1,
  },
  cashCard:  { backgroundColor: 'rgba(34,197,94,0.08)',  borderColor: 'rgba(34,197,94,0.3)' },
  cardCard:  { backgroundColor: 'rgba(59,130,246,0.08)', borderColor: 'rgba(59,130,246,0.3)' },
  totalCard: { backgroundColor: 'rgba(45,212,191,0.08)', borderColor: 'rgba(45,212,191,0.3)' },
  summaryIcon:   { fontSize: 20 },
  summaryLabel:  { color: colors.textMuted, fontSize: fontSize.xs, textTransform: 'uppercase', letterSpacing: 0.5 },
  summaryAmount: { color: colors.textPrimary, fontSize: fontSize.lg, fontWeight: fontWeight.bold },
  totalAmount:   { color: colors.primaryLight },

  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: spacing.md,
    backgroundColor: colors.surface, borderRadius: radius.md,
    padding: spacing.md, marginBottom: spacing.sm,
    borderWidth: 1, borderColor: colors.border,
  },
  methodBadge: { width: 40, height: 40, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  cashBadge:   { backgroundColor: 'rgba(34,197,94,0.15)' },
  cardBadge:   { backgroundColor: 'rgba(59,130,246,0.15)' },
  methodIcon:  { fontSize: 20 },
  rowInfo:     { flex: 1 },
  rowName:     { color: colors.textPrimary, fontSize: fontSize.md, fontWeight: fontWeight.semibold },
  rowSub:      { color: colors.textMuted, fontSize: fontSize.xs, marginTop: 2 },
  rowAmount:   { color: colors.primaryLight, fontSize: fontSize.lg, fontWeight: fontWeight.bold },

  empty:     { alignItems: 'center', paddingTop: spacing.xxl },
  emptyText: { color: colors.textMuted, fontSize: fontSize.md },
});
