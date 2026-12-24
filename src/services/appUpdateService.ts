import { Linking, NativeModules, Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { cacheDirectory, createDownloadResumable } from 'expo-file-system/legacy';

const LATEST_RELEASE_URL =
  'https://api.github.com/repos/fluffykitten/DompetKu/releases/latest';
const LAST_CHECK_KEY = '@dompetku_update_last_check';
const SKIPPED_VERSION_KEY = '@dompetku_update_skipped_version';
const CHECK_INTERVAL_MS = 24 * 60 * 60 * 1000;

interface NativeAppUpdaterInterface {
  canInstallPackages(): Promise<boolean>;
  openUnknownSourcesSettings(): Promise<boolean>;
  installApk(filePath: string): Promise<boolean>;
}

const getNativeUpdater = (): NativeAppUpdaterInterface | null => {
  if (Platform.OS !== 'android') return null;
  return (NativeModules.AppUpdater as NativeAppUpdaterInterface | undefined) ?? null;
};

export interface UpdateInfo {
  hasUpdate: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseName: string;
  releaseNotes: string;
  releaseUrl: string;
  apkUrl: string | null;
  apkName: string | null;
  apkSize: number;
  publishedAt: string | null;
}

export interface DownloadProgress {
  ratio: number;
  written: number;
  total: number;
}

export const isNativeUpdaterAvailable = (): boolean => getNativeUpdater() !== null;

export const getCurrentAppVersion = (): string =>
  Constants.expoConfig?.version || '1.0.0';

export const parseVersion = (version: string): number[] => {
  const cleaned = version.trim().replace(/^v\.?/i, '');
  return cleaned
    .split('.')
    .map((part) => {
      const m = part.match(/^\d+/);
      return m ? parseInt(m[0], 10) : 0;
    });
};

export const compareVersions = (a: string, b: string): number => {
  const pa = parseVersion(a);
  const pb = parseVersion(b);
  const maxLen = Math.max(pa.length, pb.length);
  for (let i = 0; i < maxLen; i++) {
    const va = pa[i] ?? 0;
    const vb = pb[i] ?? 0;
    if (va > vb) return 1;
    if (va < vb) return -1;
  }
  return 0;
};

const normalizeTagVersion = (tag: string): string =>
  tag.trim().replace(/^v\.?/i, '');

export const skipUpdateVersion = async (version: string): Promise<void> => {
  await AsyncStorage.setItem(SKIPPED_VERSION_KEY, normalizeTagVersion(version));
};

export const canInstallApk = async (): Promise<boolean> => {
  const native = getNativeUpdater();
  if (!native) return false;
  try {
    return await native.canInstallPackages();
  } catch {
    return false;
  }
};

export const openUnknownSourcesSettings = async (): Promise<boolean> => {
  const native = getNativeUpdater();
  if (!native) return false;
  try {
    return await native.openUnknownSourcesSettings();
  } catch {
    return false;
  }
};

export const checkForUpdate = async (
  options: { force?: boolean } = {}
): Promise<UpdateInfo | null> => {
  const { force = false } = options;

  if (!force) {
    try {
      const lastRaw = await AsyncStorage.getItem(LAST_CHECK_KEY);
      if (lastRaw) {
        const lastTs = parseInt(lastRaw, 10);
        if (Number.isFinite(lastTs) && Date.now() - lastTs < CHECK_INTERVAL_MS) {
          return null;
        }
      }
    } catch {
      // Proceed if reading cache fails
    }
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch(LATEST_RELEASE_URL, {
      headers: { Accept: 'application/vnd.github+json' },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`GitHub API returned ${response.status}`);
    }

    const data = await response.json();
    const currentVersion = getCurrentAppVersion();
    const rawTag = String(data?.tag_name || '');
    const latestVersion = normalizeTagVersion(rawTag);

    await AsyncStorage.setItem(LAST_CHECK_KEY, String(Date.now())).catch(() => {});

    if (!latestVersion) {
      return null;
    }

    const assets: Array<{ name?: string; browser_download_url?: string; size?: number }> =
      Array.isArray(data?.assets) ? data.assets : [];
    const apkAsset = assets.find(
      (asset) => typeof asset?.name === 'string' && asset.name.toLowerCase().endsWith('.apk')
    );

    const isNewer = compareVersions(latestVersion, currentVersion) > 0;
    const info: UpdateInfo = {
      hasUpdate: isNewer,
      currentVersion,
      latestVersion,
      releaseName: String(data?.name || `DompetKu v${latestVersion}`),
      releaseNotes: String(data?.body || '').trim(),
      releaseUrl: String(data?.html_url || ''),
      apkUrl: apkAsset?.browser_download_url || null,
      apkName: apkAsset?.name || null,
      apkSize: typeof apkAsset?.size === 'number' ? apkAsset.size : 0,
      publishedAt: data?.published_at ? String(data.published_at) : null,
    };

    if (!force && info.hasUpdate) {
      const skipped = await AsyncStorage.getItem(SKIPPED_VERSION_KEY).catch(() => null);
      if (skipped && skipped === latestVersion) {
        return { ...info, hasUpdate: false };
      }
    }

    return info;
  } finally {
    clearTimeout(timeout);
  }
};

export const downloadAndInstallApk = async (
  apkUrl: string,
  apkName: string,
  onProgress?: (progress: DownloadProgress) => void
): Promise<'installed' | 'permission_required' | 'opened_browser'> => {
  const native = getNativeUpdater();
  if (Platform.OS !== 'android' || !native || !cacheDirectory) {
    await Linking.openURL(apkUrl);
    return 'opened_browser';
  }

  const allowed = await canInstallApk();
  if (!allowed) {
    return 'permission_required';
  }

  const safeName = apkName.replace(/[^a-zA-Z0-9._-]/g, '_') || 'DompetKu-update.apk';
  const targetUri = `${cacheDirectory}${safeName}`;

  const downloadResumable = createDownloadResumable(
    apkUrl,
    targetUri,
    {},
    (progressData) => {
      if (!onProgress) return;
      const total = progressData.totalBytesExpectedToWrite;
      const written = progressData.totalBytesWritten;
      const ratio = total > 0 ? Math.min(Math.max(written / total, 0), 1) : 0;
      onProgress({ ratio, written, total });
    }
  );

  const result = await downloadResumable.downloadAsync();
  if (!result || !result.uri) {
    throw new Error('Download did not return a file URI');
  }

  await native.installApk(result.uri);
  return 'installed';
};
