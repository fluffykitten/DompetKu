import React, { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { exportToPdf, PdfReportRange } from '../utils/pdfExportUtils';

interface PdfExportModalProps {
  visible: boolean;
  onClose: () => void;
}

const RANGE_OPTIONS: Array<{ key: PdfReportRange; labelKey: string; icon: string }> = [
  { key: 'this_month', labelKey: 'pdf.rangeThisMonth', icon: 'calendar-month' },
  { key: 'last_month', labelKey: 'pdf.rangeLastMonth', icon: 'calendar-arrow-left' },
  { key: 'last_3_months', labelKey: 'pdf.rangeLast3Months', icon: 'calendar-range' },
  { key: 'this_year', labelKey: 'pdf.rangeThisYear', icon: 'calendar-text' },
  { key: 'all_time', labelKey: 'pdf.rangeAllTime', icon: 'calendar-clock' },
];

export const PdfExportModal: React.FC<PdfExportModalProps> = ({
  visible,
  onClose,
}) => {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [selectedRange, setSelectedRange] = useState<PdfReportRange>('this_month');
  const [isGenerating, setIsGenerating] = useState(false);

  const handleGenerate = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      await exportToPdf(selectedRange);
      onClose();
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('pdf.exportError'));
    } finally {
      setIsGenerating(false);
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={isGenerating ? undefined : onClose}
    >
      <View style={[styles.backdrop, { backgroundColor: colors.modalBackground }]}>
        <View style={[styles.card, { backgroundColor: colors.surface }]}>
          <View style={styles.header}>
            <View style={[styles.iconCircle, { backgroundColor: colors.primary + '1A' }]}>
              <MaterialCommunityIcons name="file-pdf-box" size={28} color={colors.primary} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={[Typography.h4, { color: colors.text }]}>{t('pdf.modalTitle')}</Text>
              <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                {t('pdf.modalSubtitle')}
              </Text>
            </View>
          </View>

          <Text style={[Typography.label, { color: colors.textSecondary, marginBottom: 8 }]}>
            {t('pdf.selectRange')}
          </Text>

          <View style={styles.optionsList}>
            {RANGE_OPTIONS.map((opt) => {
              const isActive = selectedRange === opt.key;
              return (
                <TouchableOpacity
                  key={opt.key}
                  style={[
                    styles.optionRow,
                    {
                      backgroundColor: isActive ? colors.primary + '14' : colors.background,
                      borderColor: isActive ? colors.primary : colors.border,
                    },
                  ]}
                  onPress={() => setSelectedRange(opt.key)}
                  disabled={isGenerating}
                  activeOpacity={0.75}
                >
                  <MaterialCommunityIcons
                    name={opt.icon as any}
                    size={20}
                    color={isActive ? colors.primary : colors.textSecondary}
                    style={{ marginRight: 10 }}
                  />
                  <Text
                    style={[
                      Typography.body,
                      {
                        flex: 1,
                        color: isActive ? colors.primary : colors.text,
                        fontWeight: isActive ? '700' : '500',
                      },
                    ]}
                  >
                    {t(opt.labelKey)}
                  </Text>
                  <MaterialCommunityIcons
                    name={isActive ? 'radiobox-marked' : 'radiobox-blank'}
                    size={20}
                    color={isActive ? colors.primary : colors.textLight}
                  />
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.actions}>
            <TouchableOpacity
              style={[
                styles.secondaryBtn,
                { borderColor: colors.border, opacity: isGenerating ? 0.5 : 1 },
              ]}
              onPress={onClose}
              disabled={isGenerating}
              activeOpacity={0.8}
            >
              <Text style={[Typography.body, { color: colors.textSecondary, fontWeight: '600' }]}>
                {t('common.cancel')}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.primaryBtn,
                { backgroundColor: colors.primary, opacity: isGenerating ? 0.8 : 1 },
              ]}
              onPress={handleGenerate}
              disabled={isGenerating}
              activeOpacity={0.85}
            >
              {isGenerating ? (
                <View style={styles.loadingRow}>
                  <ActivityIndicator size="small" color="#FFFFFF" />
                  <Text style={[Typography.bodySmall, { color: '#FFFFFF', fontWeight: '700' }]}>
                    {t('pdf.generating')}
                  </Text>
                </View>
              ) : (
                <Text style={[Typography.bodySmall, { color: '#FFFFFF', fontWeight: '700' }]}>
                  {t('pdf.generateBtn')}
                </Text>
              )}
            </TouchableOpacity>
          </View>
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
  optionsList: {
    gap: 8,
    marginBottom: 18,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
  },
  secondaryBtn: {
    flex: 0.85,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtn: {
    flex: 1.4,
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
});
