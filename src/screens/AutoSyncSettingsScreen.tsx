import React, { useState, useCallback, useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Switch,
  TouchableOpacity,
  Alert,
  Modal,
  TextInput,
  AppState,
  KeyboardAvoidingView,
  Platform,
  Share,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { RootStackParamList } from '../navigation/AppNavigator';
import { useAccounts } from '../hooks/useAccounts';
import { SyncProvider } from '../types';
import { PROVIDER_LIST, SAMPLE_NOTIFICATIONS } from '../utils/notificationParser';
import { pendingTransactionRepo } from '../database/repositories/pendingTransactionRepo';
import {
  AutoSyncConfig,
  AutoSyncDebugEntry,
  autoResolveAccountMap,
  clearAutoSyncDebugLogs,
  getAutoSyncDebugLogs,
  getDebugCaptureAll,
  isListenerConnected,
  isNativeSyncAvailable,
  isNotificationPermissionGranted,
  loadAutoSyncConfig,
  openNotificationAccessSettings,
  requestListenerRebind,
  saveAutoSyncConfig,
  setDebugCaptureAll,
  simulateNotification,
  syncPendingNotifications,
} from '../services/notificationSyncService';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

export default function AutoSyncSettingsScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const navigation = useNavigation<NavigationProp>();
  const { accounts, refreshAccounts } = useAccounts();

  const [nativeAvailable] = useState(() => isNativeSyncAvailable());
  const [permissionGranted, setPermissionGranted] = useState(false);
  const [config, setConfig] = useState<AutoSyncConfig>({
    enabled: false,
    autoApproveHighConfidence: false,
    enabledProviders: {
      gopay: true,
      shopeepay: true,
      livin: true,
      jago: true,
      bca: true,
      dana: true,
      ovo: true,
      seabank: true,
      brimo: true,
      wondr: true,
    },
    accountMap: {
      gopay: null,
      shopeepay: null,
      livin: null,
      jago: null,
      bca: null,
      dana: null,
      ovo: null,
      seabank: null,
      brimo: null,
      wondr: null,
    },
  });
  const [pendingCount, setPendingCount] = useState(0);

  // Account selector modal
  const [mappingProvider, setMappingProvider] = useState<SyncProvider | null>(null);

  // Custom simulator modal
  const [simModalVisible, setSimModalVisible] = useState(false);
  const [simProvider, setSimProvider] = useState<SyncProvider>('gopay');
  const [simTitle, setSimTitle] = useState('Pembayaran QRIS berhasil');
  const [simText, setSimText] = useState('Kamu bayar Rp35.000 di Warung Nusantara');

  // Diagnostics & Debug Log
  const [diagExpanded, setDiagExpanded] = useState(false);
  const [listenerConnected, setListenerConnected] = useState(false);
  const [captureAllDebug, setCaptureAllDebug] = useState(false);
  const [debugLogs, setDebugLogs] = useState<AutoSyncDebugEntry[]>([]);
  const configRef = useRef<AutoSyncConfig>(config);
  const requestIdRef = useRef(0);
  const isFirstFocusRef = useRef(true);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  const refreshDiagnostics = useCallback(async () => {
    try {
      const [connected, capAll, logs] = await Promise.all([
        isListenerConnected(),
        getDebugCaptureAll(),
        getAutoSyncDebugLogs(),
      ]);
      setListenerConnected(connected);
      setCaptureAllDebug(capAll);
      setDebugLogs(logs);
    } catch (e) {
      console.warn('AutoSync diagnostics refresh error:', e);
    }
  }, []);

  const refreshState = useCallback(async (skipAccounts = false) => {
    const requestId = ++requestIdRef.current;
    try {
      if (!skipAccounts) {
        await refreshAccounts();
      }
      const [granted, loadedCfg] = await Promise.all([
        isNotificationPermissionGranted(),
        loadAutoSyncConfig(),
      ]);
      if (requestId !== requestIdRef.current) return;
      setPermissionGranted(granted);
      setConfig(loadedCfg);
      configRef.current = loadedCfg;
      await syncPendingNotifications();
      const count = await pendingTransactionRepo.getPendingCount();
      if (requestId !== requestIdRef.current) return;
      setPendingCount(count);
      await refreshDiagnostics();
    } catch (e: any) {
      if (requestId !== requestIdRef.current) return;
      console.warn('AutoSync refresh error:', e);
    }
  }, [refreshAccounts, refreshDiagnostics]);

  const handleRebindListener = async () => {
    const ok = await requestListenerRebind();
    setTimeout(() => {
      refreshDiagnostics();
    }, 800);
    Alert.alert(
      t('autoSync.diagTitle'),
      ok ? t('autoSync.diagRebindSent') : t('autoSync.diagRebindUnavailable')
    );
  };

  const handleToggleCaptureAll = async (val: boolean) => {
    setCaptureAllDebug(val);
    await setDebugCaptureAll(val);
  };

  const handleShareLogs = async () => {
    try {
      const lines = debugLogs.slice(0, 25).map((entry) => {
        const time = new Date(entry.timestamp).toLocaleString();
        return `[${time}] (${entry.outcome}) ${entry.packageName}\n  T: ${entry.title}\n  B: ${entry.text}`;
      });
      const summary = [
        `DompetKu Auto-Sync Diagnostics`,
        `Permission: ${permissionGranted} | Connected: ${listenerConnected} | Enabled: ${config.enabled} | CaptureAll: ${captureAllDebug}`,
        `Entries: ${debugLogs.length}`,
        '---',
        lines.length > 0 ? lines.join('\n\n') : '(empty)',
      ].join('\n');
      await Share.share({ message: summary });
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  const handleClearLogs = async () => {
    await clearAutoSyncDebugLogs();
    setDebugLogs([]);
  };

  useFocusEffect(
    useCallback(() => {
      const skipAccounts = isFirstFocusRef.current;
      isFirstFocusRef.current = false;
      refreshState(skipAccounts);
    }, [refreshState])
  );

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        refreshState();
      }
    });
    return () => sub.remove();
  }, [refreshState]);

  const resolvedMap = autoResolveAccountMap(accounts, config.accountMap);

  const persistConfig = async (updater: (prev: AutoSyncConfig) => AutoSyncConfig) => {
    const prev = configRef.current;
    const next = updater(prev);
    configRef.current = next;
    setConfig(next);
    try {
      await saveAutoSyncConfig(next);
    } catch (e: any) {
      configRef.current = prev;
      setConfig(prev);
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  const handleToggleMaster = async (value: boolean) => {
    if (value && nativeAvailable && !permissionGranted) {
      Alert.alert(t('autoSync.permissionTitle'), t('autoSync.permissionRequiredAlert'), [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('autoSync.openSettings'),
          onPress: () => {
            openNotificationAccessSettings();
          },
        },
      ]);
      return;
    }
    await persistConfig((prev) => ({ ...prev, enabled: value }));
  };

  const handleToggleProvider = async (provider: SyncProvider, value: boolean) => {
    await persistConfig((prev) => ({
      ...prev,
      enabledProviders: {
        ...prev.enabledProviders,
        [provider]: value,
      },
    }));
  };

  const handleSelectAccount = async (accountId: number | null) => {
    if (!mappingProvider) return;
    const targetProvider = mappingProvider;
    setMappingProvider(null);
    await persistConfig((prev) => ({
      ...prev,
      accountMap: {
        ...prev.accountMap,
        [targetProvider]: accountId,
      },
    }));
  };

  const handleSimulateSample = async (sample: (typeof SAMPLE_NOTIFICATIONS)[number]) => {
    try {
      const result = await simulateNotification({
        packageName: sample.packageName,
        title: sample.title,
        text: sample.text,
      });
      const count = await pendingTransactionRepo.getPendingCount();
      setPendingCount(count);

      if (result.autoApproved) {
        Alert.alert(t('common.success'), t('autoSync.testAutoApproved'));
      } else if (result.inserted) {
        Alert.alert(t('common.success'), t('autoSync.testInserted'), [
          { text: t('common.close'), style: 'cancel' },
          {
            text: t('autoSync.bannerAction'),
            onPress: () => navigation.navigate('PendingTransactions'),
          },
        ]);
      } else if (result.parsed) {
        Alert.alert(t('common.success'), t('autoSync.testDuplicate'));
      } else {
        Alert.alert(t('common.error'), t('autoSync.testIgnored'));
      }
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  const handleRunCustomSimulation = async () => {
    if (!simTitle.trim() && !simText.trim()) {
      Alert.alert(t('common.error'), t('autoSync.testIgnored'));
      return;
    }
    try {
      const providerMeta = PROVIDER_LIST.find((p) => p.id === simProvider)!;
      const result = await simulateNotification({
        packageName: providerMeta.packages[0],
        title: simTitle.trim(),
        text: simText.trim(),
      });
      const count = await pendingTransactionRepo.getPendingCount();
      setPendingCount(count);

      if (result.autoApproved) {
        setSimModalVisible(false);
        Alert.alert(t('common.success'), t('autoSync.testAutoApproved'));
      } else if (result.inserted) {
        setSimModalVisible(false);
        Alert.alert(t('common.success'), t('autoSync.testInserted'), [
          { text: t('common.close'), style: 'cancel' },
          {
            text: t('autoSync.bannerAction'),
            onPress: () => navigation.navigate('PendingTransactions'),
          },
        ]);
      } else if (result.parsed) {
        setSimModalVisible(false);
        Alert.alert(t('common.success'), t('autoSync.testDuplicate'));
      } else {
        Alert.alert(t('common.error'), t('autoSync.testIgnored'));
      }
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  const activeMappingMeta = mappingProvider
    ? PROVIDER_LIST.find((p) => p.id === mappingProvider)
    : null;

  return (
    <SafeAreaView
      edges={['bottom', 'left', 'right']}
      style={[styles.container, { backgroundColor: colors.background }]}
    >
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Pending Transactions Inbox Shortcut */}
        <TouchableOpacity
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: pendingCount > 0 ? colors.primary : colors.borderLight,
              borderWidth: pendingCount > 0 ? 1.5 : 1,
            },
          ]}
          onPress={() => navigation.navigate('PendingTransactions')}
          activeOpacity={0.8}
        >
          <View style={styles.rowBetween}>
            <View style={styles.rowLeft}>
              <View style={[styles.iconBox, { backgroundColor: colors.primary + '18' }]}>
                <MaterialCommunityIcons name="inbox-arrow-down" size={22} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                  {t('autoSync.pendingInbox')}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  {pendingCount > 0
                    ? t('autoSync.pendingInboxDesc', { count: pendingCount })
                    : t('autoSync.pendingInboxEmpty')}
                </Text>
              </View>
            </View>
            {pendingCount > 0 && (
              <View style={[styles.badge, { backgroundColor: colors.primary }]}>
                <Text style={styles.badgeText}>{pendingCount}</Text>
              </View>
            )}
            <MaterialCommunityIcons name="chevron-right" size={22} color={colors.textLight} />
          </View>
        </TouchableOpacity>

        {/* Permission Status Card */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: !nativeAvailable
                ? colors.surface
                : permissionGranted
                ? '#10B98114'
                : '#F59E0B14',
              borderColor: !nativeAvailable
                ? colors.borderLight
                : permissionGranted
                ? '#10B98140'
                : '#F59E0B40',
              borderWidth: 1,
            },
          ]}
        >
          <View style={styles.rowLeft}>
            <MaterialCommunityIcons
              name={
                !nativeAvailable
                  ? 'information-outline'
                  : permissionGranted
                  ? 'check-circle'
                  : 'shield-alert-outline'
              }
              size={24}
              color={!nativeAvailable ? colors.textSecondary : permissionGranted ? '#10B981' : '#F59E0B'}
              style={{ marginRight: 10 }}
            />
            <Text style={[Typography.body, { color: colors.text, fontWeight: '700', flex: 1 }]}>
              {t('autoSync.permissionTitle')}
            </Text>
          </View>
          <Text style={[Typography.bodySmall, { color: colors.textSecondary, marginTop: 8, lineHeight: 20 }]}>
            {!nativeAvailable
              ? t('autoSync.permissionUnavailable')
              : permissionGranted
              ? t('autoSync.permissionGranted')
              : t('autoSync.permissionNeeded')}
          </Text>
          {nativeAvailable && !permissionGranted && (
            <TouchableOpacity
              style={[styles.primaryButton, { backgroundColor: colors.primary, marginTop: 12 }]}
              onPress={() => openNotificationAccessSettings()}
            >
              <MaterialCommunityIcons name="cog-outline" size={18} color="#fff" style={{ marginRight: 6 }} />
              <Text style={styles.primaryButtonText}>{t('autoSync.openSettings')}</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Master Toggle */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1 }]}>
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                {t('autoSync.enableTitle')}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                {t('autoSync.enableDesc')}
              </Text>
            </View>
            <Switch
              value={config.enabled}
              onValueChange={handleToggleMaster}
              trackColor={{ false: colors.border, true: colors.primaryLight }}
              thumbColor={config.enabled ? colors.primary : '#f4f3f4'}
            />
          </View>
        </View>

        {/* Auto-Approve High-Confidence Toggle */}
        <View
          style={[
            styles.card,
            {
              backgroundColor: colors.surface,
              borderColor: colors.borderLight,
              borderWidth: 1,
              opacity: config.enabled ? 1 : 0.55,
            },
          ]}
        >
          <View style={styles.rowBetween}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                {t('autoSync.autoApproveTitle')}
              </Text>
              <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                {t('autoSync.autoApproveDesc')}
              </Text>
            </View>
            <Switch
              value={config.autoApproveHighConfidence}
              disabled={!config.enabled}
              onValueChange={(val) =>
                persistConfig((prev) => ({ ...prev, autoApproveHighConfidence: val }))
              }
              trackColor={{ false: colors.border, true: '#10B98188' }}
              thumbColor={config.autoApproveHighConfidence ? '#10B981' : '#f4f3f4'}
            />
          </View>
        </View>

        {/* Supported Apps & Account Mapping */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary }]}>
          {t('autoSync.supportedApps')}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: 10, paddingHorizontal: 4 }]}>
          {t('autoSync.supportedAppsDesc')}
        </Text>

        {PROVIDER_LIST.map((provider) => {
          const isEnabled = config.enabledProviders[provider.id];
          const mappedId = resolvedMap[provider.id];
          const mappedAccount = accounts.find((a) => a.id === mappedId);

          return (
            <View
              key={provider.id}
              style={[
                styles.card,
                { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1 },
              ]}
            >
              <View style={styles.rowBetween}>
                <View style={styles.rowLeft}>
                  <View style={[styles.iconBox, { backgroundColor: provider.color + '20' }]}>
                    <MaterialCommunityIcons
                      name={provider.icon as any}
                      size={22}
                      color={provider.color}
                    />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={[Typography.body, { color: colors.text, fontWeight: '700' }]}>
                      {provider.label}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textLight }]}>
                      {provider.packages.join(' • ')}
                    </Text>
                  </View>
                </View>
                <Switch
                  value={isEnabled}
                  onValueChange={(val) => handleToggleProvider(provider.id, val)}
                  trackColor={{ false: colors.border, true: provider.color + '66' }}
                  thumbColor={isEnabled ? provider.color : '#f4f3f4'}
                />
              </View>

              <TouchableOpacity
                style={[styles.mappingRow, { borderTopColor: colors.borderLight }]}
                onPress={() => setMappingProvider(provider.id)}
              >
                <Text style={[Typography.bodySmall, { color: colors.textSecondary }]}>
                  {t('autoSync.mappedAccount')}
                </Text>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <Text
                    style={[
                      Typography.bodySmall,
                      { color: mappedAccount ? colors.text : colors.textLight, fontWeight: '600' },
                    ]}
                  >
                    {mappedAccount
                      ? config.accountMap[provider.id] === null
                        ? `${mappedAccount.name} (Auto)`
                        : mappedAccount.name
                      : t('autoSync.autoMatch')}
                  </Text>
                  <MaterialCommunityIcons name="chevron-right" size={18} color={colors.textLight} />
                </View>
              </TouchableOpacity>
            </View>
          );
        })}

        {/* Simulator Section */}
        <Text style={[styles.sectionTitle, { color: colors.textSecondary, marginTop: 12 }]}>
          {t('autoSync.simulatorTitle')}
        </Text>
        <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: 10, paddingHorizontal: 4 }]}>
          {t('autoSync.simulatorDesc')}
        </Text>

        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1 }]}>
          <View style={styles.simGrid}>
            {SAMPLE_NOTIFICATIONS.map((sample) => {
              const meta = PROVIDER_LIST.find((p) => p.id === sample.provider)!;
              return (
                <TouchableOpacity
                  key={sample.label}
                  style={[
                    styles.simButton,
                    {
                      backgroundColor: meta.color + '12',
                      borderColor: meta.color + '35',
                    },
                  ]}
                  onPress={() => handleSimulateSample(sample)}
                >
                  <Text style={[styles.simButtonText, { color: meta.color }]} numberOfLines={2}>
                    {sample.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            style={[
              styles.secondaryButton,
              { borderColor: colors.primary, marginTop: 12 },
            ]}
            onPress={() => setSimModalVisible(true)}
          >
            <MaterialCommunityIcons name="flask-outline" size={18} color={colors.primary} style={{ marginRight: 6 }} />
            <Text style={{ color: colors.primary, fontWeight: '600' }}>
              {t('autoSync.customTest')}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Diagnostics & Debug Log (collapsible) */}
        <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1 }]}>
          <TouchableOpacity
            style={styles.rowBetween}
            onPress={() => {
              const next = !diagExpanded;
              setDiagExpanded(next);
              if (next) refreshDiagnostics();
            }}
            activeOpacity={0.75}
          >
            <View style={styles.rowLeft}>
              <MaterialCommunityIcons
                name="bug-outline"
                size={20}
                color={colors.textSecondary}
                style={{ marginRight: 10 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                  {t('autoSync.diagTitle')}
                </Text>
                <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 1 }]}>
                  {t('autoSync.diagSubtitle', { count: debugLogs.length })}
                </Text>
              </View>
            </View>
            <MaterialCommunityIcons
              name={diagExpanded ? 'chevron-up' : 'chevron-down'}
              size={22}
              color={colors.textLight}
            />
          </TouchableOpacity>

          {diagExpanded && (
            <View style={{ marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: colors.borderLight }}>
              {/* Live Listener Status */}
              {nativeAvailable && (
                <View style={[styles.rowBetween, { marginBottom: 10 }]}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1 }}>
                    <View
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 4,
                        backgroundColor: listenerConnected ? '#10B981' : '#F59E0B',
                      }}
                    />
                    <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '600' }]}>
                      {listenerConnected ? t('autoSync.diagConnected') : t('autoSync.diagDisconnected')}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={[styles.diagChipBtn, { borderColor: colors.primary }]}
                    onPress={handleRebindListener}
                  >
                    <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                      {t('autoSync.diagRebind')}
                    </Text>
                  </TouchableOpacity>
                </View>
              )}

              {/* Capture All Packages Debug Toggle */}
              {nativeAvailable && (
                <View style={[styles.rowBetween, { marginBottom: 12 }]}>
                  <View style={{ flex: 1, paddingRight: 10 }}>
                    <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '600' }]}>
                      {t('autoSync.diagCaptureAllTitle')}
                    </Text>
                    <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                      {t('autoSync.diagCaptureAllDesc')}
                    </Text>
                  </View>
                  <Switch
                    value={captureAllDebug}
                    onValueChange={handleToggleCaptureAll}
                    trackColor={{ false: colors.border, true: '#F59E0B88' }}
                    thumbColor={captureAllDebug ? '#F59E0B' : '#f4f3f4'}
                  />
                </View>
              )}

              {/* Action buttons */}
              <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
                <TouchableOpacity
                  style={[styles.diagChipBtn, { borderColor: colors.border, flex: 1, alignItems: 'center' }]}
                  onPress={refreshDiagnostics}
                >
                  <Text style={{ color: colors.textSecondary, fontSize: 12, fontWeight: '600' }}>
                    {t('autoSync.diagRefresh')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.diagChipBtn, { borderColor: colors.primary, flex: 1, alignItems: 'center' }]}
                  onPress={handleShareLogs}
                >
                  <Text style={{ color: colors.primary, fontSize: 12, fontWeight: '600' }}>
                    {t('autoSync.diagShare')}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.diagChipBtn, { borderColor: colors.border, flex: 1, alignItems: 'center' }]}
                  onPress={handleClearLogs}
                >
                  <Text style={{ color: colors.expense, fontSize: 12, fontWeight: '600' }}>
                    {t('autoSync.diagClear')}
                  </Text>
                </TouchableOpacity>
              </View>

              {/* Recent Log Entries */}
              {debugLogs.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textLight, textAlign: 'center', paddingVertical: 10 }]}>
                  {t('autoSync.diagEmpty')}
                </Text>
              ) : (
                <View style={{ gap: 8 }}>
                  {debugLogs.slice(0, 25).map((entry) => {
                    const isGood = entry.outcome === 'parsed_ok' || entry.outcome === 'auto_approved' || entry.outcome === 'captured';
                    const badgeColor = isGood ? '#10B981' : '#F59E0B';
                    return (
                      <View
                        key={entry.id}
                        style={[
                          styles.diagLogItem,
                          { backgroundColor: colors.background, borderColor: colors.borderLight },
                        ]}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={[Typography.caption, { color: colors.textSecondary, fontWeight: '700', flex: 1 }]} numberOfLines={1}>
                            {entry.packageName}
                          </Text>
                          <Text style={{ fontSize: 10, fontWeight: '700', color: badgeColor, marginLeft: 8 }}>
                            {entry.outcome}
                          </Text>
                        </View>
                        {(entry.title || entry.text) ? (
                          <Text style={[Typography.caption, { color: colors.text, marginTop: 2 }]} numberOfLines={2}>
                            {entry.title}{entry.title && entry.text ? ' — ' : ''}{entry.text}
                          </Text>
                        ) : null}
                        <Text style={{ fontSize: 10, color: colors.textLight, marginTop: 2 }}>
                          {new Date(entry.timestamp).toLocaleString()} · {entry.source}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </View>

        {/* Privacy note */}
        <View style={styles.privacyRow}>
          <MaterialCommunityIcons name="lock-outline" size={16} color={colors.textLight} style={{ marginRight: 6 }} />
          <Text style={[Typography.caption, { color: colors.textLight, flex: 1 }]}>
            {t('autoSync.privacyNote')}
          </Text>
        </View>
      </ScrollView>

      {/* Account Mapping Modal */}
      <Modal
        visible={mappingProvider !== null}
        transparent
        animationType="fade"
        onRequestClose={() => setMappingProvider(null)}
      >
        <View style={styles.modalOverlay}>
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.h4, { color: colors.text, marginBottom: 12 }]}>
              {t('autoSync.selectAccount', { app: activeMappingMeta?.label || '' })}
            </Text>
            <ScrollView style={{ maxHeight: 320 }}>
              <TouchableOpacity
                style={[styles.modalOption, { borderBottomColor: colors.borderLight }]}
                onPress={() => handleSelectAccount(null)}
              >
                <Text style={[Typography.body, { color: colors.textSecondary }]}>
                  {t('autoSync.autoMatch')}
                </Text>
                {mappingProvider && config.accountMap[mappingProvider] === null && (
                  <MaterialCommunityIcons name="check" size={20} color={colors.primary} />
                )}
              </TouchableOpacity>
              {accounts.map((acc) => {
                const selected = mappingProvider && config.accountMap[mappingProvider] === acc.id;
                return (
                  <TouchableOpacity
                    key={acc.id}
                    style={[styles.modalOption, { borderBottomColor: colors.borderLight }]}
                    onPress={() => handleSelectAccount(acc.id)}
                  >
                    <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                      <View
                        style={{
                          width: 12,
                          height: 12,
                          borderRadius: 6,
                          backgroundColor: acc.color,
                          marginRight: 10,
                        }}
                      />
                      <Text style={[Typography.body, { color: colors.text }]}>{acc.name}</Text>
                    </View>
                    {selected && (
                      <MaterialCommunityIcons name="check" size={20} color={colors.primary} />
                    )}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
            <TouchableOpacity
              style={[styles.secondaryButton, { borderColor: colors.border, marginTop: 12 }]}
              onPress={() => setMappingProvider(null)}
            >
              <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>{t('common.cancel')}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* Custom Notification Simulator Modal */}
      <Modal
        visible={simModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setSimModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <Text style={[Typography.h4, { color: colors.text, marginBottom: 12 }]}>
              {t('autoSync.customTest')}
            </Text>

            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginBottom: 12, gap: 8 }}>
              {PROVIDER_LIST.map((p) => {
                const active = simProvider === p.id;
                return (
                  <TouchableOpacity
                    key={p.id}
                    style={[
                      styles.providerChip,
                      {
                        backgroundColor: active ? p.color : colors.background,
                        borderColor: active ? p.color : colors.border,
                      },
                    ]}
                    onPress={() => setSimProvider(p.id)}
                  >
                    <Text
                      style={{
                        color: active ? '#fff' : colors.text,
                        fontSize: 12,
                        fontWeight: '600',
                      }}
                    >
                      {p.label.split(' ')[0]}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: 4 }]}>
              {t('autoSync.customTestTitle')}
            </Text>
            <TextInput
              style={[
                styles.input,
                { color: colors.text, borderColor: colors.border, backgroundColor: colors.background },
              ]}
              value={simTitle}
              onChangeText={setSimTitle}
              placeholder={t('autoSync.customTestTitle')}
              placeholderTextColor={colors.textLight}
            />

            <Text style={[Typography.caption, { color: colors.textSecondary, marginBottom: 4, marginTop: 10 }]}>
              {t('autoSync.customTestText')}
            </Text>
            <TextInput
              style={[
                styles.input,
                {
                  color: colors.text,
                  borderColor: colors.border,
                  backgroundColor: colors.background,
                  minHeight: 72,
                  textAlignVertical: 'top',
                },
              ]}
              value={simText}
              onChangeText={setSimText}
              multiline
              placeholder={t('autoSync.customTestText')}
              placeholderTextColor={colors.textLight}
            />

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16 }}>
              <TouchableOpacity
                style={[styles.secondaryButton, { flex: 1, borderColor: colors.border }]}
                onPress={() => setSimModalVisible(false)}
              >
                <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>{t('common.cancel')}</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.primaryButton, { flex: 1, backgroundColor: colors.primary }]}
                onPress={handleRunCustomSimulation}
              >
                <Text style={styles.primaryButtonText}>{t('autoSync.runTest')}</Text>
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  scrollContent: { padding: 16, paddingBottom: 32 },
  card: {
    borderRadius: 16,
    padding: 14,
    marginBottom: 12,
  },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  badge: {
    minWidth: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 6,
    marginRight: 6,
  },
  badgeText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '700',
  },
  sectionTitle: {
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: 8,
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  mappingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  primaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
  },
  primaryButtonText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 14,
  },
  secondaryButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  simGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  simButton: {
    width: '48%',
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  simButtonText: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  diagChipBtn: {
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
  },
  diagLogItem: {
    padding: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  privacyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 6,
    marginTop: 4,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'center',
    padding: 20,
  },
  modalContent: {
    borderRadius: 20,
    padding: 18,
  },
  modalOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 12,
    borderBottomWidth: 1,
  },
  providerChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
  },
  input: {
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
  },
});
