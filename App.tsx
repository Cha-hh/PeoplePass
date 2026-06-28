// Debe ser la primera importación para que el gesture handler se inicialice correctamente
import 'react-native-gesture-handler';
import React, { useEffect, useState, useRef } from 'react';
import { View, Text, StyleSheet, StatusBar, AppState, AppStateStatus } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { initDatabase } from './src/database';
import AppNavigator from './src/navigation';
import { colors } from './src/theme';
import { pullFromSupabase, initialSync } from './src/database/sync';

export default function App() {
  const [ready, setReady] = useState(false);
  const [loadingMsg, setLoadingMsg] = useState('Iniciando...');
  const [error, setError] = useState<string | null>(null);
  const appState = useRef<AppStateStatus>(AppState.currentState);

  useEffect(() => {
    (async () => {
      try {
        await initDatabase();
        setLoadingMsg('Sincronizando datos...');
        await pullFromSupabase();
        setReady(true);
        initialSync();
      } catch (e) {
        setError(String(e));
      }
    })();
  }, []);

  // Re-sincroniza automáticamente cada vez que la app vuelve al primer plano
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next: AppStateStatus) => {
      if (appState.current.match(/inactive|background/) && next === 'active') {
        pullFromSupabase().catch(() => {});
        initialSync().catch(() => {});
      }
      appState.current = next;
    });
    return () => sub.remove();
  }, []);

  if (error) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>Error al iniciar: {error}</Text>
      </View>
    );
  }

  if (!ready) {
    return (
      <View style={styles.center}>
        <Text style={styles.loadingText}>People Pass</Text>
        <Text style={styles.loadingSub}>{loadingMsg}</Text>
      </View>
    );
  }

  return (
    // SafeAreaProvider es obligatorio para que react-native-safe-area-context
    // funcione correctamente en ambas plataformas (iOS y Android)
    <SafeAreaProvider>
      <StatusBar barStyle="light-content" backgroundColor={colors.background} />
      <AppNavigator />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  center: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    color: colors.primaryLight,
    fontSize: 28,
    fontWeight: '700',
    letterSpacing: 1,
  },
  loadingSub: {
    color: colors.textMuted,
    fontSize: 14,
  },
  errorText: {
    color: colors.error,
    fontSize: 14,
    textAlign: 'center',
    padding: 24,
  },
});
