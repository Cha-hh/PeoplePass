// ─── PANTALLA: LISTA DE USUARIOS ──────────────────────────────────────────────
// Muestra todos los usuarios registrados con:
//   - Barra de búsqueda por nombre, email o teléfono
//   - Badge de color según tipo de membresía
//   - Estado de la membresía (activa o vencida)
//   - Botón para registrar nuevo usuario
// Al tocar una fila navega al detalle del usuario.

import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, FlatList, TouchableOpacity, TextInput, Alert, ActivityIndicator,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { colors, spacing, fontSize, radius, fontWeight } from '../theme';
import { useAppStore } from '../store';
import { User, MEMBERSHIP_LABELS } from '../types';
import { isMembershipExpired, getMembershipColor, formatDate, getPaymentStatus } from '../utils';
import { isIPad } from '../utils/device';
import { pullFromSupabase, initialSync } from '../database/sync';

export default function UsersScreen() {
  const navigation = useNavigation<any>();
  const { users, loadUsers } = useAppStore();
  const [search, setSearch] = useState('');
  const [syncing, setSyncing] = useState(false);
  const [filter, setFilter] = useState<'all' | 'active' | 'soon' | 'expired'>('all');

  useEffect(() => {
    loadUsers();
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await Promise.all([pullFromSupabase(), initialSync()]);
      await loadUsers();
      Alert.alert('Sincronización', `${users.length} usuarios cargados desde Supabase.`);
    } catch (e) {
      Alert.alert('Error', 'No se pudo conectar con Supabase. Verifica la conexión a internet.');
    } finally {
      setSyncing(false);
    }
  };

  const daysLeft = (u: User) =>
    Math.ceil((new Date(u.renewalDate).getTime() - Date.now()) / 86400000);

  const counts = {
    all:     users.length,
    active:  users.filter(u => !isMembershipExpired(u) && daysLeft(u) > 7).length,
    soon:    users.filter(u => !isMembershipExpired(u) && daysLeft(u) >= 0 && daysLeft(u) <= 7).length,
    expired: users.filter(u => isMembershipExpired(u)).length,
  };

  const filtered = users.filter((u) => {
    const matchSearch =
      u.name.toLowerCase().includes(search.toLowerCase()) ||
      u.email?.toLowerCase().includes(search.toLowerCase()) ||
      u.phone?.includes(search);
    if (!matchSearch) return false;
    if (filter === 'active')  return !isMembershipExpired(u) && daysLeft(u) > 7;
    if (filter === 'soon')    return !isMembershipExpired(u) && daysLeft(u) >= 0 && daysLeft(u) <= 7;
    if (filter === 'expired') return isMembershipExpired(u);
    return true;
  });

  // Renderiza cada fila de usuario en la lista
  const renderUser = ({ item }: { item: User }) => {
    const expired = isMembershipExpired(item);
    const paymentStatus = getPaymentStatus(item);
    return (
      <TouchableOpacity
        style={[
          styles.card,
          paymentStatus === 'today' && styles.cardPayToday,
          paymentStatus === 'soon'  && styles.cardPaySoon,
        ]}
        onPress={() => navigation.navigate('UserDetail', { userId: item.id })}
        activeOpacity={0.75}
      >
        {/* Badge con color según tipo de membresía */}
        <View style={[styles.badge, { backgroundColor: getMembershipColor(item.membershipType) }]}>
          <Text style={styles.badgeText}>{MEMBERSHIP_LABELS[item.membershipType]}</Text>
        </View>

        <View style={styles.cardContent}>
          <Text style={styles.userName}>{item.name}</Text>
          {item.email ? <Text style={styles.userSub}>{item.email}</Text> : null}
          {item.phone ? <Text style={styles.userSub}>{item.phone}</Text> : null}
          {/* Para visitas/prueba: muestra días. Para los demás: fecha de renovación */}
          {item.membershipType === 'visit_pass' ? (
            <Text style={styles.renewal}>
              {item.visitDays} día{(item.visitDays ?? 1) !== 1 ? 's' : ''} de acceso
            </Text>
          ) : item.membershipType === 'trial_pass' ? (
            <Text style={[styles.renewal, isMembershipExpired(item) && styles.renewalExpired]}>
              {isMembershipExpired(item)
                ? 'Prueba vencida'
                : `Prueba · vence ${formatDate(item.renewalDate)}`}
            </Text>
          ) : expired ? (
            <Text style={[styles.renewal, styles.renewalExpired]}>Vencida</Text>
          ) : paymentStatus === 'today' ? (
            <Text style={[styles.renewal, styles.renewalToday]}>⚠ Pago vence HOY</Text>
          ) : paymentStatus === 'soon' ? (
            <Text style={[styles.renewal, styles.renewalSoon]}>
              ⏰ Pago próximo · {formatDate(item.renewalDate)}
            </Text>
          ) : (
            <Text style={styles.renewal}>Renueva: {formatDate(item.renewalDate)}</Text>
          )}
        </View>

        {/* Flecha decorativa que indica que es tocable */}
        <Text style={styles.arrow}>›</Text>
      </TouchableOpacity>
    );
  };

  return (
    <SafeAreaView style={styles.container} edges={['top']}>
      {/* Barra superior: búsqueda + botones */}
      <View style={styles.topBar}>
        <TextInput
          style={styles.search}
          placeholder="Buscar..."
          placeholderTextColor={colors.textMuted}
          value={search}
          onChangeText={setSearch}
        />
        <TouchableOpacity
          style={styles.syncBtn}
          onPress={handleSync}
          disabled={syncing}
        >
          {syncing
            ? <ActivityIndicator size="small" color={colors.primaryLight} />
            : <Text style={styles.syncBtnText}>⟳</Text>
          }
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.trialBtn}
          onPress={() => navigation.navigate('TrialForm')}
        >
          <Text style={styles.trialBtnText}>+ Prueba</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.visitBtn}
          onPress={() => navigation.navigate('VisitForm')}
        >
          <Text style={styles.visitBtnText}>+ Visita</Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.addBtn}
          onPress={() => navigation.navigate('UserForm', {})}
        >
          <Text style={styles.addBtnText}>+ Usuario</Text>
        </TouchableOpacity>
      </View>

      {/* Filtros */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.filterBar}
      >
        {([
          ['all',     'Todos',       counts.all],
          ['active',  'Activos',     counts.active],
          ['soon',    'Por vencer',  counts.soon],
          ['expired', 'Vencidos',    counts.expired],
        ] as const).map(([key, label, count]) => (
          <TouchableOpacity
            key={key}
            style={[styles.filterChip, filter === key && styles.filterChipActive]}
            onPress={() => setFilter(key)}
            activeOpacity={0.7}
          >
            <Text style={[styles.filterChipText, filter === key && styles.filterChipTextActive]}>
              {label} ({count})
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {/* Lista de usuarios con scroll — 2 columnas en iPad */}
      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        renderItem={renderUser}
        numColumns={isIPad ? 2 : 1}
        key={isIPad ? 'grid' : 'list'}
        columnWrapperStyle={isIPad ? styles.gridRow : undefined}
        contentContainerStyle={styles.list}
        ListEmptyComponent={
          <View style={styles.empty}>
            <Text style={styles.emptyText}>No hay usuarios registrados</Text>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: colors.background },
  topBar: {
    flexDirection: 'row',
    padding: spacing.md,
    gap: spacing.sm,
    alignItems: 'center',
  },
  search: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    color: colors.textPrimary,
    fontSize: fontSize.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  syncBtn: {
    width: 36,
    height: 36,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceElevated,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  syncBtnText: {
    color: colors.primaryLight,
    fontSize: 20,
    fontWeight: fontWeight.bold,
  },
  trialBtn: {
    backgroundColor: 'rgba(176,104,32,0.15)',
    borderWidth: 1,
    borderColor: '#b06820',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  trialBtnText: {
    color: '#b06820',
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  visitBtn: {
    backgroundColor: 'rgba(78,122,158,0.2)',
    borderWidth: 1,
    borderColor: '#4e7a9e',
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  visitBtnText: {
    color: '#4e7a9e',
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  addBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  addBtnText: {
    color: colors.white,
    fontWeight: fontWeight.semibold,
    fontSize: fontSize.sm,
  },
  list: { paddingHorizontal: spacing.md, paddingBottom: spacing.xl },
  gridRow: { gap: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: isIPad ? spacing.lg : spacing.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
    flex: isIPad ? 1 : undefined,
  },
  badge: {
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.sm,
    minWidth: 70,
    alignItems: 'center',
  },
  badgeText: {
    color: colors.white,
    fontSize: fontSize.xs,
    fontWeight: fontWeight.bold,
  },
  cardContent: { flex: 1 },
  userName: {
    color: colors.textPrimary,
    fontSize: isIPad ? fontSize.lg : fontSize.md,
    fontWeight: fontWeight.semibold,
  },
  userSub: {
    color: colors.textSecondary,
    fontSize: fontSize.sm,
    marginTop: 2,
  },
  renewal: {
    color: colors.textMuted,
    fontSize: fontSize.xs,
    marginTop: spacing.xs,
  },
  renewalExpired: { color: colors.error },
  renewalToday:   { color: '#e6a817', fontWeight: fontWeight.bold },
  renewalSoon:    { color: '#c8900a' },
  cardPayToday: {
    borderColor: '#e6a817',
    borderWidth: 1.5,
    backgroundColor: 'rgba(230,168,23,0.07)',
  },
  cardPaySoon: {
    borderColor: '#c8900a',
    borderWidth: 1,
    backgroundColor: 'rgba(200,144,10,0.04)',
  },
  arrow: { color: colors.textMuted, fontSize: 22 },
  empty: { alignItems: 'center', paddingTop: spacing.xxl },
  emptyText: { color: colors.textMuted, fontSize: fontSize.md },
  filterBar: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    gap: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterChip: {
    paddingHorizontal: spacing.md,
    paddingVertical: isIPad ? 8 : 6,
    borderRadius: radius.full ?? 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    minWidth: isIPad ? 110 : 90,
    alignItems: 'center',
  },
  filterChipActive: {
    borderColor: colors.primary,
    backgroundColor: 'rgba(13,148,136,0.12)',
  },
  filterChipText: {
    color: colors.textMuted,
    fontSize: fontSize.sm,
    fontWeight: fontWeight.medium,
    textAlign: 'center',
  },
  filterChipTextActive: {
    color: colors.primary,
    fontWeight: fontWeight.semibold,
  },
});
