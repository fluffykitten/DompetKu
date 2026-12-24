import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, Modal,
  ScrollView, useWindowDimensions
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { Category } from '../types';
import { useTranslation } from 'react-i18next';

interface CategoryPickerProps {
  categories: Category[];
  selectedCategoryId: number | null;
  onSelect: (category: Category) => void;
  label?: string;
  error?: string;
}

export default function CategoryPicker({
  categories,
  selectedCategoryId,
  onSelect,
  label,
  error
}: CategoryPickerProps) {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { height } = useWindowDimensions();
  const [modalVisible, setModalVisible] = useState(false);

  const selectedCategory = categories.find(c => c.id === selectedCategoryId);
  const selectedLabel = selectedCategory
    ? selectedCategory.parent_name
      ? `${selectedCategory.parent_name} › ${selectedCategory.name}`
      : selectedCategory.name
    : null;

  const grouped = useMemo(() => {
    const parents: Category[] = [];
    const childrenMap = new Map<number, Category[]>();
    const knownIds = new Set(categories.map((c) => c.id));

    for (const cat of categories) {
      if (cat.parent_id == null || !knownIds.has(cat.parent_id)) {
        parents.push(cat);
      } else {
        const list = childrenMap.get(cat.parent_id) || [];
        list.push(cat);
        childrenMap.set(cat.parent_id, list);
      }
    }

    return parents.map((parent) => ({
      parent,
      children: childrenMap.get(parent.id) || [],
    }));
  }, [categories]);

  const handleSelect = (category: Category) => {
    onSelect(category);
    setModalVisible(false);
  };

  return (
    <View style={styles.container}>
      {(label || t('common.category')) && (
        <Text style={[styles.label, { color: colors.textSecondary }]}>
          {label || t('common.category')}
        </Text>
      )}

      <TouchableOpacity
        style={[
          styles.selector,
          {
            backgroundColor: colors.inputBackground,
            borderColor: error ? colors.danger : 'transparent',
            borderWidth: error ? 1 : 0,
          },
        ]}
        onPress={() => setModalVisible(true)}
      >
        {selectedCategory ? (
          <View style={styles.selectedContent}>
            <View style={[styles.iconWrapper, { backgroundColor: selectedCategory.color + '20' }]}>
              <MaterialCommunityIcons
                name={selectedCategory.icon as any}
                size={20}
                color={selectedCategory.color}
              />
            </View>
            <Text style={[styles.selectedText, { color: colors.text }]} numberOfLines={1}>
              {selectedLabel}
            </Text>
          </View>
        ) : (
          <Text style={[styles.placeholder, { color: colors.textLight }]}>
            {t('common.category')}
          </Text>
        )}
        <MaterialCommunityIcons name="chevron-down" size={24} color={colors.textSecondary} />
      </TouchableOpacity>

      {error && <Text style={[styles.errorText, { color: colors.danger }]}>{error}</Text>}

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => setModalVisible(false)}
      >
        <SafeAreaView style={styles.modalOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setModalVisible(false)}
          />
          <View style={[styles.modalContent, { backgroundColor: colors.surface, maxHeight: height * 0.72 }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderLight }]}>
              <Text style={[styles.modalTitle, Typography.h4, { color: colors.text }]}>
                {t('common.category')}
              </Text>
              <TouchableOpacity onPress={() => setModalVisible(false)}>
                <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
              {grouped.map(({ parent, children }) => {
                const isParentSelected = selectedCategoryId === parent.id;
                return (
                  <View key={parent.id ?? 'null-id'} style={styles.groupBlock}>
                    <TouchableOpacity
                      style={[
                        styles.parentRow,
                        {
                          backgroundColor: isParentSelected ? parent.color + '18' : 'transparent',
                          borderColor: isParentSelected ? parent.color : 'transparent',
                        },
                      ]}
                      onPress={() => handleSelect(parent)}
                      activeOpacity={0.75}
                    >
                      <View style={[styles.rowIcon, { backgroundColor: parent.color + '20' }]}>
                        <MaterialCommunityIcons name={parent.icon as any} size={22} color={parent.color} />
                      </View>
                      <Text style={[styles.parentText, { color: colors.text }]} numberOfLines={1}>
                        {parent.name}
                      </Text>
                      {isParentSelected && (
                        <MaterialCommunityIcons name="check-circle" size={20} color={parent.color} />
                      )}
                    </TouchableOpacity>

                    {children.length > 0 && (
                      <View style={styles.childrenWrap}>
                        {children.map((sub) => {
                          const isSubSelected = selectedCategoryId === sub.id;
                          return (
                            <TouchableOpacity
                              key={sub.id}
                              style={[
                                styles.subChip,
                                {
                                  backgroundColor: isSubSelected ? sub.color + '22' : colors.inputBackground,
                                  borderColor: isSubSelected ? sub.color : colors.border,
                                },
                              ]}
                              onPress={() => handleSelect(sub)}
                              activeOpacity={0.75}
                            >
                              <MaterialCommunityIcons
                                name={sub.icon as any}
                                size={16}
                                color={sub.color}
                              />
                              <Text
                                style={[
                                  styles.subChipText,
                                  {
                                    color: isSubSelected ? sub.color : colors.text,
                                    fontWeight: isSubSelected ? '700' : '500',
                                  },
                                ]}
                                numberOfLines={1}
                              >
                                {sub.name}
                              </Text>
                            </TouchableOpacity>
                          );
                        })}
                      </View>
                    )}
                  </View>
                );
              })}
            </ScrollView>
          </View>
        </SafeAreaView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    minHeight: 56,
  },
  selectedContent: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    paddingRight: 8,
  },
  iconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  selectedText: {
    fontSize: 16,
    fontWeight: '500',
    flexShrink: 1,
  },
  placeholder: {
    fontSize: 16,
    marginLeft: 4,
  },
  errorText: {
    fontSize: 12,
    marginTop: 4,
    marginLeft: 4,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalBackdrop: {
    flex: 1,
  },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingBottom: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalTitle: {
    fontWeight: 'bold',
  },
  listContent: {
    padding: 16,
    paddingBottom: 28,
  },
  groupBlock: {
    marginBottom: 8,
  },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  parentText: {
    fontSize: 15,
    fontWeight: '600',
    flex: 1,
  },
  childrenWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingLeft: 46,
    paddingTop: 6,
    paddingBottom: 4,
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 7,
    paddingHorizontal: 11,
    borderRadius: 10,
    borderWidth: 1,
  },
  subChipText: {
    fontSize: 13,
    maxWidth: 140,
  },
});
