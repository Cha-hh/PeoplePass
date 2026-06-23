// ─── NAVEGACIÓN PRINCIPAL ─────────────────────────────────────────────────────
// iPad  → Sidebar retráctil (el estado `collapsed` vive en el navigator padre
//         para que tabBarStyle.width se actualice y RN re-calcule el layout)
// Phone → Tab bar inferior estándar

import React, { useState, useRef } from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createStackNavigator } from '@react-navigation/stack';
import {
  Text, View, TouchableOpacity, StyleSheet, Platform,
  Animated, SafeAreaView,
} from 'react-native';
import { colors, spacing, fontSize, fontWeight, radius } from '../theme';
import { NavParamList } from '../types';
import { isIPad } from '../utils/device';

import ScannerScreen    from '../screens/ScannerScreen';
import UsersScreen      from '../screens/UsersScreen';
import UserFormScreen   from '../screens/UserFormScreen';
import UserDetailScreen from '../screens/UserDetailScreen';
import VisitFormScreen  from '../screens/VisitFormScreen';
import TrialFormScreen  from '../screens/TrialFormScreen';
import AccessLogsScreen from '../screens/AccessLogsScreen';
import PaymentsScreen   from '../screens/PaymentsScreen';

const Tab   = createBottomTabNavigator();
const Stack = createStackNavigator<NavParamList>();

const SIDEBAR_EXPANDED  = 220;
const SIDEBAR_COLLAPSED = 60;

const NAV_ITEMS = [
  { name: 'Scanner',      label: 'Escanear', icon: '⬡' },
  { name: 'UsersStack',   label: 'Usuarios', icon: '👤' },
  { name: 'AccessLogs',   label: 'Accesos',  icon: '📋' },
  { name: 'Payments',     label: 'Pagos',    icon: '💰' },
];

// ── Stack de Usuarios ─────────────────────────────────────────────────────────
function UsersStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.surface },
        headerTintColor: colors.textPrimary,
        headerTitleStyle: { fontWeight: '600', fontSize: isIPad ? 20 : 17 },
        cardStyle: { backgroundColor: colors.background },
      }}
    >
      <Stack.Screen name="Users"      component={UsersScreen}      options={{ title: 'Usuarios' }} />
      <Stack.Screen name="UserDetail" component={UserDetailScreen} options={{ title: 'Detalle' }} />
      <Stack.Screen name="UserForm"   component={UserFormScreen}   options={({ route }) => ({
        title: (route.params as any)?.userId ? 'Editar Usuario' : 'Nuevo Usuario',
      })} />
      <Stack.Screen name="VisitForm"  component={VisitFormScreen}  options={{ title: 'Nueva Visita' }} />
      <Stack.Screen name="TrialForm"  component={TrialFormScreen}  options={{ title: 'QR de Prueba' }} />
    </Stack.Navigator>
  );
}

// ── Sidebar iPad ──────────────────────────────────────────────────────────────
interface SidebarProps {
  state: any;
  navigation: any;
  collapsed: boolean;
  onToggle: () => void;
}

function IPadSidebar({ state, navigation, collapsed, onToggle }: SidebarProps) {
  const labelOpacity = useRef(new Animated.Value(1)).current;
  const prevCollapsed = useRef(collapsed);

  if (prevCollapsed.current !== collapsed) {
    prevCollapsed.current = collapsed;
    Animated.timing(labelOpacity, {
      toValue: collapsed ? 0 : 1,
      duration: 160,
      useNativeDriver: true,
    }).start();
  }

  return (
    <SafeAreaView style={[styles.sidebar, { width: collapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED }]}>

      {/* ── Cabecera ── */}
      <View style={[styles.sidebarHeader, collapsed && styles.sidebarHeaderCollapsed]}>
        {!collapsed && (
          <Animated.View style={[styles.logoBlock, { opacity: labelOpacity }]}>
            <Text style={styles.logoIcon}>⬡</Text>
            <View style={{ flex: 1 }}>
              <Text style={styles.logoTitle} numberOfLines={1}>People Pass</Text>
              <Text style={styles.logoSub}  numberOfLines={1}>Control de acceso</Text>
            </View>
          </Animated.View>
        )}
        <TouchableOpacity onPress={onToggle} style={styles.toggleBtn} activeOpacity={0.7}>
          <Text style={styles.toggleIcon}>{collapsed ? '›' : '‹'}</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.divider} />

      {/* ── Items de navegación ── */}
      <View style={styles.navList}>
        {NAV_ITEMS.map((item, index) => {
          const focused = state.index === index;
          return (
            <TouchableOpacity
              key={item.name}
              style={[
                styles.navItem,
                focused && styles.navItemActive,
                collapsed && styles.navItemCollapsed,
              ]}
              onPress={() => navigation.navigate(item.name)}
              activeOpacity={0.7}
            >
              <Text style={[styles.navIcon, focused && styles.navIconActive]}>
                {item.icon}
              </Text>
              {!collapsed && (
                <Animated.Text
                  style={[styles.navLabel, focused && styles.navLabelActive, { opacity: labelOpacity }]}
                  numberOfLines={1}
                >
                  {item.label}
                </Animated.Text>
              )}
            </TouchableOpacity>
          );
        })}
      </View>

      {/* ── Versión ── */}
      {!collapsed && (
        <Animated.View style={[styles.sidebarFooter, { opacity: labelOpacity }]}>
          <Text style={styles.versionText}>People Pass  v1.0</Text>
        </Animated.View>
      )}
    </SafeAreaView>
  );
}

// ── Navegador raíz ────────────────────────────────────────────────────────────
export default function AppNavigator() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);

  const currentWidth = sidebarCollapsed ? SIDEBAR_COLLAPSED : SIDEBAR_EXPANDED;

  return (
    <NavigationContainer>
      <Tab.Navigator
        tabBar={isIPad
          ? (props) => (
              <IPadSidebar
                state={props.state}
                navigation={props.navigation}
                collapsed={sidebarCollapsed}
                onToggle={() => setSidebarCollapsed(c => !c)}
              />
            )
          : undefined
        }
        screenOptions={{
          tabBarPosition: isIPad ? 'left' : 'bottom',
          headerShown:    false,
          tabBarStyle: isIPad
            ? {
                // Este width es el que React Navigation usa para calcular el espacio
                // del contenido — al cambiar, el contenido se expande/contrae
                width:               currentWidth,
                backgroundColor:     colors.surface,
                borderRightWidth:    1,
                borderRightColor:    colors.border,
                borderTopWidth:      0,
              }
            : {
                backgroundColor: colors.surface,
                borderTopColor:  colors.border,
                borderTopWidth:  1,
                height:          Platform.OS === 'ios' ? 68 : 58,
                paddingBottom:   Platform.OS === 'ios' ? 10 : 6,
              },
          tabBarActiveTintColor:   colors.primaryLight,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarLabelStyle:        { fontSize: 11, fontWeight: '500' },
        }}
      >
        <Tab.Screen
          name="Scanner"
          component={ScannerScreen}
          options={{
            title: 'Escanear',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>⬡</Text>
            ),
          }}
        />
        <Tab.Screen
          name="UsersStack"
          component={UsersStack}
          options={{
            title: 'Usuarios',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>👤</Text>
            ),
          }}
        />
        <Tab.Screen
          name="AccessLogs"
          component={AccessLogsScreen}
          options={{
            title: 'Accesos',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>📋</Text>
            ),
            headerShown: !isIPad,
            headerTitle: 'Registro de Accesos',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.textPrimary,
          }}
        />
        <Tab.Screen
          name="Payments"
          component={PaymentsScreen}
          options={{
            title: 'Pagos',
            tabBarIcon: ({ focused }) => (
              <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.4 }}>💰</Text>
            ),
            headerShown: !isIPad,
            headerTitle: 'Registro de Pagos',
            headerStyle: { backgroundColor: colors.surface },
            headerTintColor: colors.textPrimary,
          }}
        />
      </Tab.Navigator>
    </NavigationContainer>
  );
}

// ── Estilos ───────────────────────────────────────────────────────────────────
const styles = StyleSheet.create({
  sidebar: {
    backgroundColor:  colors.surface,
    borderRightWidth: 1,
    borderRightColor: colors.border,
    overflow:         'hidden',
  },

  sidebarHeader: {
    flexDirection:    'row',
    alignItems:       'center',
    justifyContent:   'space-between',
    paddingHorizontal: spacing.sm,
    paddingTop:       spacing.xl,
    paddingBottom:    spacing.md,
  },
  sidebarHeaderCollapsed: {
    justifyContent:   'center',
  },

  logoBlock: {
    flex:          1,
    flexDirection: 'row',
    alignItems:    'center',
    gap:           spacing.sm,
    overflow:      'hidden',
    paddingLeft:   spacing.xs,
  },
  logoIcon:  { fontSize: 24, color: colors.primaryLight },
  logoTitle: { fontSize: 15, fontWeight: fontWeight.bold,  color: colors.primaryLight },
  logoSub:   { fontSize: 10, color: colors.textMuted, textTransform: 'uppercase', letterSpacing: 0.5 },

  // Botón ‹ / ›
  toggleBtn: {
    width:            32,
    height:           32,
    borderRadius:     radius.full,
    backgroundColor:  colors.surfaceElevated,
    borderWidth:      1,
    borderColor:      colors.border,
    alignItems:       'center',
    justifyContent:   'center',
    flexShrink:       0,
  },
  toggleIcon: {
    fontSize:   18,
    color:      colors.primaryLight,
    fontWeight: fontWeight.bold,
    lineHeight: 22,
  },

  divider: {
    height:            1,
    backgroundColor:   colors.border,
    marginHorizontal:  spacing.sm,
    marginBottom:      spacing.sm,
  },

  navList: {
    flex:             1,
    paddingHorizontal: spacing.xs,
    gap:              4,
    paddingTop:       spacing.xs,
  },
  navItem: {
    flexDirection:    'row',
    alignItems:       'center',
    gap:              spacing.md,
    paddingVertical:  spacing.md,
    paddingHorizontal: spacing.md,
    borderRadius:     radius.md,
    overflow:         'hidden',
  },
  navItemActive:    { backgroundColor: colors.primaryMuted },
  navItemCollapsed: { justifyContent: 'center', paddingHorizontal: 0 },

  navIcon:        { fontSize: 22, opacity: 0.45, textAlign: 'center', width: 28 },
  navIconActive:  { opacity: 1 },
  navLabel:       { fontSize: fontSize.md, color: colors.textMuted, fontWeight: fontWeight.medium, flex: 1 },
  navLabelActive: { color: colors.primaryLight, fontWeight: fontWeight.bold },

  sidebarFooter: {
    padding:       spacing.md,
    borderTopWidth:  1,
    borderTopColor:  colors.border,
  },
  versionText: { color: colors.textMuted, fontSize: 11 },
});
