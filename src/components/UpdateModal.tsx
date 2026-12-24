import React, { useEffect, useState } from 'react';
import {
  Linking,
  Modal,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import {
  DownloadProgress,
  UpdateInfo,
  downloadAndInstallApk,
  openUnknownSourcesSettings,
  skipUpdateVersion,
} from '../services/appUpdateService';

interface UpdateModalProps {
  visible: boolean;
  updateInfo: UpdateInfo | null;
  onClose: () => void;
}

const formatMegabytes = (bytes: number): string => {
  if (!bytes || bytes <= 0) return '—';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

export const UpdateModal: React.FC<UpdateModalProps> = ({
  visible,
  updateInfo,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [isDownloading, setIsDownloading] = useState(false);
  const [progress, setProgress] = useState<DownloadProgress>({ ratio: 0, written: 0, total: 0 });
  const [permissionRequired, setPermissionRequired] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) {
      setIsDownloading(false);
      setProgress({ ratio: 0, written: 0, total: 0 });
      setPermissionRequired(false);
      setErrorMsg(null);
    }
  }, [visible, updateInfo?.latestVersion]);

  if (!updateInfo) return null;

  const handleUpdateNow = async () => {
    if (!updateInfo.apkUrl || !updateInfo.apkName) {
      setErrorMsg(t('updater.noApkFound'));
      return;
    }

    setErrorMsg(null);
    setPermissionRequired(false);
    setIsDownloading(true);
    setProgress({ ratio: 0, written: 0, total: updateInfo.apkSize });

    try {
      const outcome = await downloadAndInstallApk(
        updateInfo.apkUrl,
        updateInfo.apkName,
        (p) => setProgress(p)
      );

      if (outcome === 'permission_required') {
        setPermissionRequired(true);
        setIsDownloading(false);
        return;
      }

      setIsDownloading(false);
      if (outcome === 'opened_browser') {
        onClose();
      }
    } catch (e: any) {
      setIsDownloading(false);
      setErrorMsg(e?.message || t('updater.downloadError'));
    }
  };

  const handleOpenBrowser = async () => {
    const url = updateInfo.apkUrl || updateInfo.releaseUrl;
    if (url) {
      await Linking.openURL(url).catch(() => {});
    }
  };

  const handleSkip = async () => {
    await skipUpdateVersion(updateInfo.latestVersion).catch(() => {});
    onClose();
  };

  const percent = Math.round(progress.ratio * 100);
  const totalBytes = progress.total > 0 ? progress.total : updateInfo.apkSize;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={isDownloading ? undefined : onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackground }]}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primary + '1A' }]}>
              <MaterialCommunityIcons
                name="cellphone-arrow-down"
                size={28}
                color={colors.primary}
              />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.h4, { color: colors.text }]}>
                {t('updater.title')}
              </Text>
              <View style={styles.metaRow}>
                <View style={[styles.versionBadge, { backgroundColor: colors.primary + '18' }]}>
                  <Text style={[styles.versionText, { color: colors.primary }]}>
                    v{updateInfo.currentVersion} → v{updateInfo.latestVersion}
                  </Text>
                </View>
                {updateInfo.apkSize > 0 && (
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {formatMegabytes(updateInfo.apkSize)}
                  </Text>
                )}
              </View>
            </View>
          </View>

          {updateInfo.releaseNotes ? (
            <View style={styles.notesSection}>
              <Text
                style={[
                  Typography.label,
                  { color: colors.textSecondary, marginBottom: 6 },
                ]}
              >
                {t('updater.whatsNew')}
              </Text>
              <ScrollView
                style={[
                  styles.notesBox,
                  {
                    backgroundColor: colors.background,
                    borderColor: colors.border,
                  },
                ]}
                contentContainerStyle={{ padding: 12 }}
                showsVerticalScrollIndicator
              >
                <Text style={[Typography.bodySmall, { color: colors.text, lineHeight: 20 }]}>
                  {updateInfo.releaseNotes}
                </Text>
              </ScrollView>
            </View>
          ) : null}

          {permissionRequired && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: colors.warning + '1A',
                  borderColor: colors.warning + '50',
                },
              ]}
            >
              <MaterialCommunityIcons
                name="shield-alert-outline"
                size={20}
                color={colors.warning}
                style={{ marginRight: 8, marginTop: 2 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '700' }]}>
                  {t('updater.permissionRequiredTitle')}
                </Text>
                <Text
                  style={[
                    Typography.caption,
                    { color: colors.textSecondary, marginTop: 2, marginBottom: 8 },
                  ]}
                >
                  {t('updater.permissionRequiredDesc')}
                </Text>
                <TouchableOpacity
                  style={[styles.inlineBtn, { backgroundColor: colors.warning }]}
                  onPress={() => openUnknownSourcesSettings()}
                  activeOpacity={0.8}
                >
                  <Text style={styles.inlineBtnText}>{t('updater.openSettings')}</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          {isDownloading && (
            <View style={styles.progressSection}>
              <View style={styles.progressLabelRow}>
                <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '600' }]}>
                  {t('updater.downloading')}
                </Text>
                <Text style={[Typography.bodySmall, { color: colors.primary, fontWeight: '700' }]}>
                  {percent}%
                </Text>
              </View>
              <View style={[styles.progressTrack, { backgroundColor: colors.borderLight }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      backgroundColor: colors.primary,
                      width: `${Math.max(percent, 2)}%`,
                    },
                  ]}
                />
              </View>
              <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 4 }]}>
                {formatMegabytes(progress.written)} / {formatMegabytes(totalBytes)}
              </Text>
            </View>
          )}

          {errorMsg && (
            <View
              style={[
                styles.banner,
                {
                  backgroundColor: colors.danger + '14',
                  borderColor: colors.danger + '40',
                },
              ]}
            >
              <MaterialCommunityIcons
                name="alert-circle-outline"
                size={18}
                color={colors.danger}
                style={{ marginRight: 8, marginTop: 2 }}
              />
              <View style={{ flex: 1 }}>
                <Text style={[Typography.caption, { color: colors.danger }]}>{errorMsg}</Text>
                <TouchableOpacity
                  style={[styles.inlineBtn, { backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, marginTop: 8 }]}
                  onPress={handleOpenBrowser}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.inlineBtnText, { color: colors.text }]}>
                    {t('updater.openBrowser')}
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                { borderColor: colors.border, opacity: isDownloading ? 0.5 : 1 },
              ]}
              onPress={onClose}
              disabled={isDownloading}
              activeOpacity={0.8}
            >
              <Text style={[Typography.body, { color: colors.textSecondary, fontWeight: '600' }]}>
                {t('updater.later')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: isDownloading ? 0.7 : 1 },
              ]}
              onPress={handleUpdateNow}
              disabled={isDownloading}
              activeOpacity={0.85}
            >
              <Text style={[Typography.body, { color: '#FFFFFF', fontWeight: '700' }]}>
                {isDownloading ? `${percent}%` : t('updater.updateNow')}
              </Text>
            </TouchableOpacity>
          </View>

          {!isDownloading && (
            <TouchableOpacity style={styles.skipBtn} onPress={handleSkip} activeOpacity={0.7}>
              <Text style={[Typography.caption, { color: colors.textLight }]}>
                {t('updater.skipVersion')}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    borderRadius: 20,
    padding: 20,
    elevation: 10,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.2,
    shadowRadius: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconCircle: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
    flexWrap: 'wrap',
  },
  versionBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 8,
  },
  versionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  notesSection: {
    marginBottom: 14,
  },
  notesBox: {
    maxHeight: 220,
    borderRadius: 12,
    borderWidth: 1,
  },
  banner: {
    flexDirection: 'row',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 14,
  },
  inlineBtn: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 8,
  },
  inlineBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '700',
  },
  progressSection: {
    marginBottom: 14,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  progressTrack: {
    height: 8,
    borderRadius: 4,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 4,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  secondaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  skipBtn: {
    marginTop: 12,
    alignItems: 'center',
    paddingVertical: 4,
  },
});
