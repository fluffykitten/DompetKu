import { NativeEventEmitter, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Account, Category, RawNotificationPayload, SyncProvider } from '../types';
import { fetchAll } from '../database/db';
import { pendingTransactionRepo } from '../database/repositories/pendingTransactionRepo';
import { merchantRuleRepo } from '../database/repositories/merchantRuleRepo';
import {
  PROVIDER_LIST,
  SUPPORTED_PROVIDERS,
  parseNotification,
  parseNotificationWithReason,
} from '../utils/notificationParser';

const STORAGE_KEY = '@dompetku_auto_sync_config';
const DEBUG_LOG_KEY = '@dompetku_auto_sync_debug_log';
const MAX_DEBUG_LOGS = 30;
const EVENT_NAME = 'DompetKuNotificationReceived';

export interface AutoSyncDebugEntry {
  id: string;
  source: 'native' | 'js';
  packageName: string;
  title: string;
  text: string;
  timestamp: number;
  outcome: string;
}

export interface AutoSyncConfig {
  enabled: boolean;
  autoApproveHighConfidence: boolean;
  enabledProviders: Record<SyncProvider, boolean>;
  accountMap: Record<SyncProvider, number | null>;
}

const DEFAULT_CONFIG: AutoSyncConfig = {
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
};

interface NativeNotificationSyncInterface {
  isPermissionGranted(): Promise<boolean>;
  isListenerConnected?(): Promise<boolean>;
  requestRebind?(): Promise<boolean>;
  openNotificationAccessSettings(): Promise<boolean>;
  setSyncConfig(enabled: boolean, allowedPackages: string[]): Promise<boolean>;
  getSyncConfig(): Promise<{ enabled: boolean; allowedPackages: string[] }>;
  peekPendingNotifications?(): Promise<string>;
  acknowledgePendingNotifications?(ids: string[]): Promise<number>;
  drainPendingNotifications(): Promise<string>;
  setDebugCaptureAll?(enabled: boolean): Promise<boolean>;
  getDebugCaptureAll?(): Promise<boolean>;
  getDebugLogs?(): Promise<string>;
  clearDebugLogs?(): Promise<boolean>;
  addListener(eventName: string): void;
  removeListeners(count: number): void;
}

const getNativeModule = (): NativeNotificationSyncInterface | null => {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.NotificationSync as NativeNotificationSyncInterface | undefined) ?? null;
};

export const isNativeSyncAvailable = (): boolean => getNativeModule() !== null;

export const isNotificationPermissionGranted = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native) return false;
  try {
    return await native.isPermissionGranted();
  } catch {
    return false;
  }
};

export const openNotificationAccessSettings = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native) return false;
  try {
    return await native.openNotificationAccessSettings();
  } catch {
    return false;
  }
};

const getAllowedPackagesFromConfig = (config: AutoSyncConfig): string[] => {
  const packages: string[] = [];
  for (const meta of PROVIDER_LIST) {
    if (config.enabledProviders[meta.id]) {
      packages.push(...meta.packages);
    }
  }
  return packages;
};

const pushConfigToNative = async (config: AutoSyncConfig): Promise<void> => {
  const native = getNativeModule();
  if (!native) return;
  try {
    const allowedPackages = getAllowedPackagesFromConfig(config);
    await native.setSyncConfig(config.enabled, allowedPackages);
  } catch (e) {
    console.warn('Failed to push auto-sync config to native:', e);
  }
};

export const loadAutoSyncConfig = async (): Promise<AutoSyncConfig> => {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CONFIG, enabledProviders: { ...DEFAULT_CONFIG.enabledProviders }, accountMap: { ...DEFAULT_CONFIG.accountMap } };
    const parsed = JSON.parse(raw) as Partial<AutoSyncConfig>;
    return {
      enabled: Boolean(parsed.enabled),
      autoApproveHighConfidence: Boolean(parsed.autoApproveHighConfidence),
      enabledProviders: {
        ...DEFAULT_CONFIG.enabledProviders,
        ...(parsed.enabledProviders || {}),
      },
      accountMap: {
        ...DEFAULT_CONFIG.accountMap,
        ...(parsed.accountMap || {}),
      },
    };
  } catch {
    return { ...DEFAULT_CONFIG, enabledProviders: { ...DEFAULT_CONFIG.enabledProviders }, accountMap: { ...DEFAULT_CONFIG.accountMap } };
  }
};

export const saveAutoSyncConfig = async (config: AutoSyncConfig): Promise<void> => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(config));
  await pushConfigToNative(config);
};

export const autoResolveAccountMap = (
  accounts: Account[],
  currentMap: Record<SyncProvider, number | null>
): Record<SyncProvider, number | null> => {
  const next: Record<SyncProvider, number | null> = { ...currentMap };
  for (const meta of PROVIDER_LIST) {
    if (next[meta.id] !== null && accounts.some((a) => a.id === next[meta.id])) {
      continue;
    }
    const matched = accounts.find((acc) => {
      const nameLower = acc.name.toLowerCase();
      return meta.accountMatchKeywords.some((kw) => nameLower.includes(kw));
    });
    next[meta.id] = matched ? matched.id : null;
  }
  return next;
};

const resolveCategoryId = (
  categories: Category[],
  type: 'income' | 'expense',
  suggestedName: string
): number | null => {
  const ofType = categories.filter((c) => c.type === type);
  if (ofType.length === 0) return null;

  const exact = ofType.find((c) => c.name.toLowerCase() === suggestedName.toLowerCase());
  if (exact) return exact.id;

  const fallback = ofType.find((c) => {
    const lower = c.name.toLowerCase();
    return lower === 'lainnya' || lower === 'other' || lower === 'others';
  });
  return fallback ? fallback.id : ofType[0].id;
};

const hasRecentMatchingTransaction = async (
  amount: number,
  accountId: number | null,
  dateIso: string
): Promise<boolean> => {
  if (!accountId) return false;
  const targetTs = new Date(dateIso).getTime();
  if (!Number.isFinite(targetTs)) return false;

  const minDay = new Date(targetTs - 86_400_000).toISOString().slice(0, 10);
  const rows = await fetchAll<{ date: string }>(
    `SELECT date FROM transactions WHERE account_id = ? AND ABS(amount - ?) < 0.01 AND date >= ?`,
    [accountId, amount, minDay]
  );

  return rows.some((r) => {
    const ts = new Date(r.date).getTime();
    return Number.isFinite(ts) && Math.abs(ts - targetTs) <= 600_000;
  });
};

const matchJagoPocket = (
  pocketName: string,
  type: 'income' | 'expense',
  accounts: Account[],
  categories: Category[]
): { accountId: number | null; categoryId: number | null } => {
  const pocketLower = pocketName.trim().toLowerCase();
  if (!pocketLower || /^(utama|main|kantong utama|main pocket)$/.test(pocketLower)) {
    return { accountId: null, categoryId: null };
  }

  // 1) Try matching Pocket name to a DompetKu Account first
  const accMatch = accounts.find((a) => {
    const nameLower = a.name.toLowerCase();
    return nameLower === pocketLower || nameLower.includes(pocketLower) || pocketLower.includes(nameLower);
  });
  if (accMatch) {
    return { accountId: accMatch.id, categoryId: null };
  }

  // 2) Otherwise try matching Pocket name to a Category / Subcategory (subcategories first)
  const orderedCats = [...categories]
    .filter((c) => c.type === type)
    .sort((a, b) => (b.parent_id != null ? 1 : 0) - (a.parent_id != null ? 1 : 0));

  const catMatch = orderedCats.find((c) => {
    const nameLower = c.name.toLowerCase();
    return nameLower.length >= 3 && (nameLower === pocketLower || pocketLower.includes(nameLower) || nameLower.includes(pocketLower));
  });

  return { accountId: null, categoryId: catMatch?.id ?? null };
};

const appendJsDebugLog = async (entry: Omit<AutoSyncDebugEntry, 'id' | 'source'>): Promise<void> => {
  try {
    const raw = await AsyncStorage.getItem(DEBUG_LOG_KEY);
    const list: AutoSyncDebugEntry[] = raw ? JSON.parse(raw) : [];
    const safeList = Array.isArray(list) ? list : [];
    safeList.push({
      id: `js_${entry.timestamp}_${Math.random().toString(36).slice(2, 7)}`,
      source: 'js',
      packageName: entry.packageName,
      title: (entry.title || '').slice(0, 80),
      text: (entry.text || '').slice(0, 140),
      timestamp: entry.timestamp,
      outcome: entry.outcome,
    });
    const trimmed = safeList.slice(-MAX_DEBUG_LOGS);
    await AsyncStorage.setItem(DEBUG_LOG_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore debug log write errors
  }
};

export const isListenerConnected = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native || typeof native.isListenerConnected !== 'function') return false;
  try {
    return await native.isListenerConnected();
  } catch {
    return false;
  }
};

export const requestListenerRebind = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native || typeof native.requestRebind !== 'function') return false;
  try {
    return await native.requestRebind();
  } catch {
    return false;
  }
};

export const getDebugCaptureAll = async (): Promise<boolean> => {
  const native = getNativeModule();
  if (!native || typeof native.getDebugCaptureAll !== 'function') return false;
  try {
    return await native.getDebugCaptureAll();
  } catch {
    return false;
  }
};

export const setDebugCaptureAll = async (enabled: boolean): Promise<void> => {
  const native = getNativeModule();
  if (!native || typeof native.setDebugCaptureAll !== 'function') return;
  try {
    await native.setDebugCaptureAll(enabled);
  } catch {
    // Ignore on older native builds
  }
};

export const getAutoSyncDebugLogs = async (): Promise<AutoSyncDebugEntry[]> => {
  const merged: AutoSyncDebugEntry[] = [];
  try {
    const jsRaw = await AsyncStorage.getItem(DEBUG_LOG_KEY);
    if (jsRaw) {
      const parsed = JSON.parse(jsRaw);
      if (Array.isArray(parsed)) merged.push(...parsed);
    }
  } catch {
    // Ignore
  }

  const native = getNativeModule();
  if (native && typeof native.getDebugLogs === 'function') {
    try {
      const natRaw = await native.getDebugLogs();
      const parsed = JSON.parse(natRaw);
      if (Array.isArray(parsed)) merged.push(...parsed);
    } catch {
      // Ignore
    }
  }

  merged.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
  return merged.slice(0, MAX_DEBUG_LOGS);
};

export const clearAutoSyncDebugLogs = async (): Promise<void> => {
  try {
    await AsyncStorage.removeItem(DEBUG_LOG_KEY);
  } catch {
    // Ignore
  }
  const native = getNativeModule();
  if (native && typeof native.clearDebugLogs === 'function') {
    try {
      await native.clearDebugLogs();
    } catch {
      // Ignore
    }
  }
};

export const processRawNotificationsDetailed = async (
  rawItems: RawNotificationPayload[]
): Promise<{ pendingInserted: number; autoApproved: number }> => {
  if (!rawItems.length) return { pendingInserted: 0, autoApproved: 0 };

  const [config, accounts, categories] = await Promise.all([
    loadAutoSyncConfig(),
    fetchAll<Account>('SELECT * FROM accounts'),
    fetchAll<Category>('SELECT * FROM categories'),
  ]);

  const resolvedMap = autoResolveAccountMap(accounts, config.accountMap);
  let pendingInserted = 0;
  let autoApproved = 0;

  for (const raw of rawItems) {
    try {
      const { parsed, reason } = parseNotificationWithReason(raw);
      if (!parsed) {
        await appendJsDebugLog({
          packageName: raw.packageName,
          title: raw.title,
          text: raw.text,
          timestamp: raw.timestamp || Date.now(),
          outcome: reason,
        });
        continue;
      }

      const pocketMatch =
        parsed.source_app === 'jago' && parsed.pocketName
          ? matchJagoPocket(parsed.pocketName, parsed.type, accounts, categories)
          : { accountId: null, categoryId: null };

      const mappedAccountId = pocketMatch.accountId ?? resolvedMap[parsed.source_app];
      const suggestedAccountId =
        mappedAccountId ??
        accounts.find((a) => a.is_default === 1)?.id ??
        accounts[0]?.id ??
        null;

      const learned = await merchantRuleRepo.getCategoryForMerchantWithSource(
        parsed.merchant,
        parsed.type
      );

      const suggestedCategoryId =
        learned?.categoryId ??
        pocketMatch.categoryId ??
        resolveCategoryId(categories, parsed.type, parsed.suggestedCategoryName);

      const inserted = await pendingTransactionRepo.insertIfNotExists({
        notif_hash: parsed.notif_hash,
        source_app: parsed.source_app,
        package_name: parsed.package_name,
        type: parsed.type,
        amount: parsed.amount,
        merchant: parsed.merchant,
        raw_title: parsed.raw_title,
        raw_text: parsed.raw_text,
        suggested_account_id: suggestedAccountId,
        suggested_category_id: suggestedCategoryId,
        date: parsed.date,
      });

      if (!inserted) {
        await appendJsDebugLog({
          packageName: raw.packageName,
          title: raw.title,
          text: raw.text,
          timestamp: raw.timestamp || Date.now(),
          outcome: 'duplicate_hash',
        });
        continue;
      }

      // Strict Auto-Approve: learned rule/history + explicitly mapped account + not a duplicate + not transfer-like
      const canAutoApprove =
        config.autoApproveHighConfidence &&
        Boolean(learned) &&
        Boolean(mappedAccountId) &&
        Boolean(suggestedCategoryId) &&
        !parsed.isTransferLike &&
        !(await hasRecentMatchingTransaction(parsed.amount, mappedAccountId, parsed.date));

      if (canAutoApprove) {
        const txId = await pendingTransactionRepo.approveByNotifHash(parsed.notif_hash);
        if (txId) {
          autoApproved += 1;
          await appendJsDebugLog({
            packageName: raw.packageName,
            title: raw.title,
            text: raw.text,
            timestamp: raw.timestamp || Date.now(),
            outcome: 'auto_approved',
          });
        } else {
          pendingInserted += 1;
          await appendJsDebugLog({
            packageName: raw.packageName,
            title: raw.title,
            text: raw.text,
            timestamp: raw.timestamp || Date.now(),
            outcome: 'parsed_ok',
          });
        }
      } else {
        pendingInserted += 1;
        await appendJsDebugLog({
          packageName: raw.packageName,
          title: raw.title,
          text: raw.text,
          timestamp: raw.timestamp || Date.now(),
          outcome: 'parsed_ok',
        });
      }
    } catch (itemErr) {
      console.warn('Skipping failed notification item:', itemErr);
    }
  }

  return { pendingInserted, autoApproved };
};

export const processRawNotifications = async (
  rawItems: RawNotificationPayload[]
): Promise<number> => {
  const { pendingInserted, autoApproved } = await processRawNotificationsDetailed(rawItems);
  return pendingInserted + autoApproved;
};

let isSyncing = false;
let resyncRequested = false;
let hasSyncedConfigToNative = false;
let cachedEmitter: NativeEventEmitter | null = null;

const ensureNativeConfigSynced = async (): Promise<void> => {
  if (hasSyncedConfigToNative) return;
  const native = getNativeModule();
  if (!native) return;
  hasSyncedConfigToNative = true;
  try {
    const cfg = await loadAutoSyncConfig();
    await pushConfigToNative(cfg);
  } catch (e) {
    hasSyncedConfigToNative = false;
    console.warn('Failed to sync initial auto-sync config to native:', e);
  }
};

export const syncPendingNotifications = async (): Promise<number> => {
  const native = getNativeModule();
  if (!native) return 0;

  if (isSyncing) {
    resyncRequested = true;
    return 0;
  }

  isSyncing = true;
  let totalInserted = 0;
  try {
    await ensureNativeConfigSynced();
    do {
      resyncRequested = false;
      const canPeekAck =
        typeof native.peekPendingNotifications === 'function' &&
        typeof native.acknowledgePendingNotifications === 'function';

      const rawJson = canPeekAck
        ? await native.peekPendingNotifications!()
        : await native.drainPendingNotifications();

      if (!rawJson || rawJson === '[]') continue;
      const rawItems = JSON.parse(rawJson) as RawNotificationPayload[];
      if (Array.isArray(rawItems) && rawItems.length > 0) {
        totalInserted += await processRawNotifications(rawItems);
        if (canPeekAck) {
          const ackIds = rawItems.map((item) => item.id).filter(Boolean);
          if (ackIds.length > 0) {
            await native.acknowledgePendingNotifications!(ackIds);
          }
        }
      }
    } while (resyncRequested);
    return totalInserted;
  } catch (e) {
    console.warn('Error syncing pending notifications:', e);
    return totalInserted;
  } finally {
    isSyncing = false;
  }
};

export const simulateNotification = async (
  payload: Omit<RawNotificationPayload, 'id' | 'timestamp'> & {
    id?: string;
    timestamp?: number;
  }
): Promise<{ parsed: boolean; inserted: boolean; autoApproved: boolean }> => {
  const fullPayload: RawNotificationPayload = {
    id: payload.id || `sim_${payload.packageName}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
    packageName: payload.packageName,
    title: payload.title,
    text: payload.text,
    timestamp: payload.timestamp || Date.now(),
  };

  const parsed = parseNotification(fullPayload);
  if (!parsed) {
    return { parsed: false, inserted: false, autoApproved: false };
  }

  const { pendingInserted, autoApproved } = await processRawNotificationsDetailed([fullPayload]);
  return {
    parsed: true,
    inserted: pendingInserted > 0,
    autoApproved: autoApproved > 0,
  };
};

export const subscribeToRealtimeNotifications = (
  onSynced: (insertedCount: number) => void
): (() => void) => {
  const native = getNativeModule();
  if (!native) return () => {};

  if (!cachedEmitter) {
    cachedEmitter = new NativeEventEmitter(native as any);
  }
  const sub = cachedEmitter.addListener(EVENT_NAME, async () => {
    const count = await syncPendingNotifications();
    onSynced(count);
  });

  return () => {
    sub.remove();
  };
};

export const getProviderMeta = (provider: SyncProvider) => SUPPORTED_PROVIDERS[provider];
