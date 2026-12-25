import React, { useState, useMemo } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity,
  Modal, TextInput, KeyboardAvoidingView, Platform, Alert
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCategories } from '../hooks/useCategories';
import { CATEGORY_ICON_GROUPS } from '../constants/categoryIcons';
import { Category, TransactionType } from '../types';
import { useTranslation } from 'react-i18next';

const INITIAL_COLORS = [
  '#F44336', '#E91E63', '#9C27B0', '#673AB7', '#3F51B5',
  '#2196F3', '#03A9F4', '#00BCD4', '#009688', '#4CAF50',
  '#8BC34A', '#CDDC39', '#FFEB3B', '#FFC107', '#FF9800', '#FF5722',
];

export default function CategoriesScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();

  const [activeTab, setActiveTab] = useState<TransactionType>('expense');
  const { categories, addCategory, updateCategory, deleteCategory } = useCategories(activeTab);

  // Form State
  const [modalVisible, setModalVisible] = useState(false);
  const [editId, setEditId] = useState<number | null>(null);
  const [parentCat, setParentCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState('help-circle');
  const [catColor, setCatColor] = useState(INITIAL_COLORS[0]);
  const [iconQuery, setIconQuery] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filteredIconGroups = useMemo(() => {
    const q = iconQuery.trim().toLowerCase();
    if (!q) return CATEGORY_ICON_GROUPS;
    return CATEGORY_ICON_GROUPS.map((group) => ({
      ...group,
      icons: group.icons.filter(
        (icon) => icon.name.toLowerCase().includes(q) || icon.tags.toLowerCase().includes(q)
      ),
    })).filter((group) => group.icons.length > 0);
  }, [iconQuery]);

  const grouped = useMemo(() => {
    const parents: Category[] = [];
    const childrenMap = new Map<number, Category[]>();
    for (const cat of categories) {
      if (cat.parent_id == null) {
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

  const handleOpenAdd = (parent: Category | null = null) => {
    setEditId(null);
    setParentCat(parent);
    setCatName('');
    setCatIcon(parent ? parent.icon : 'help-circle');
    setCatColor(parent ? parent.color : INITIAL_COLORS[0]);
    setIconQuery('');
    setModalVisible(true);
  };

  const handleOpenEdit = (category: Category) => {
    if (category.is_default === 1) {
      Alert.alert(t('common.error'), t('categories.defaultReadonly'));
      return;
    }
    const parent =
      category.parent_id != null
        ? categories.find((c) => c.id === category.parent_id) || null
        : null;
    setEditId(category.id);
    setParentCat(parent);
    setCatName(category.name);
    setCatIcon(category.icon);
    setCatColor(category.color);
    setIconQuery('');
    setModalVisible(true);
  };

  const handleDelete = (category: Category) => {
    if (category.is_default === 1) {
      Alert.alert(t('common.error'), t('categories.defaultReadonly'));
      return;
    }

    Alert.alert(
      t('categories.deleteCategory'),
      `${category.name}: ${t('categories.deleteConfirm')}`,
      [
        { text: t('common.cancel'), style: 'cancel' },
        {
          text: t('common.delete'),
          style: 'destructive',
          onPress: async () => {
            try {
              await deleteCategory(category.id);
            } catch (error: any) {
              Alert.alert(t('common.error'), error?.message || t('common.error'));
            }
          },
        },
      ]
    );
  };

  const handleSave = async () => {
    if (!catName.trim()) {
      Alert.alert(t('common.error'), t('categories.nameRequired'));
      return;
    }

    setIsSubmitting(true);
    try {
      if (editId) {
        await updateCategory(editId, {
          name: catName.trim(),
          icon: catIcon,
          color: catColor,
        });
      } else {
        await addCategory({
          name: catName.trim(),
          icon: catIcon,
          color: catColor,
          type: activeTab,
          parent_id: parentCat ? parentCat.id : null,
        });
      }
      setModalVisible(false);
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || t('common.error'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const modalTitle = editId
    ? t('categories.editCategory')
    : parentCat
    ? `${parentCat.name} › ${t('categories.addSubcategory')}`
    : t('categories.addCategory');

  return (
    <SafeAreaView edges={['bottom', 'left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      {/* Type Toggle Tabs */}
      <View style={[styles.tabContainer, { backgroundColor: colors.surface }]}>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'expense' && { borderBottomColor: colors.expense, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('expense')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color: activeTab === 'expense' ? colors.expense : colors.textSecondary,
                fontWeight: activeTab === 'expense' ? 'bold' : 'normal',
              },
            ]}
          >
            {t('common.expense')}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[
            styles.tabBtn,
            activeTab === 'income' && { borderBottomColor: colors.income, borderBottomWidth: 3 },
          ]}
          onPress={() => setActiveTab('income')}
        >
          <Text
            style={[
              styles.tabText,
              {
                color: activeTab === 'income' ? colors.income : colors.textSecondary,
                fontWeight: activeTab === 'income' ? 'bold' : 'normal',
              },
            ]}
          >
            {t('common.income')}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView contentContainerStyle={styles.listContent} showsVerticalScrollIndicator={false}>
        {grouped.map(({ parent, children }) => (
          <View key={parent.id} style={[styles.parentCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <TouchableOpacity
              style={styles.parentRow}
              onPress={() => handleOpenEdit(parent)}
              onLongPress={() => handleDelete(parent)}
              activeOpacity={0.75}
            >
              <View style={[styles.iconWrapper, { backgroundColor: parent.color + '20' }]}>
                <MaterialCommunityIcons name={parent.icon as any} size={24} color={parent.color} />
              </View>
              <View style={{ flex: 1 }}>
                <View style={styles.nameRow}>
                  <Text style={[styles.parentName, { color: colors.text }]} numberOfLines={1}>
                    {parent.name}
                  </Text>
                  {parent.is_default === 1 && (
                    <MaterialCommunityIcons
                      name="lock"
                      size={13}
                      color={colors.textLight}
                      style={{ marginLeft: 6 }}
                    />
                  )}
                </View>
                {children.length > 0 && (
                  <Text style={[Typography.caption, { color: colors.textSecondary }]}>
                    {t('categories.subcategoriesCount', { count: children.length })}
                  </Text>
                )}
              </View>
              <TouchableOpacity
                style={[styles.addSubBtn, { backgroundColor: colors.primary + '14', borderColor: colors.primary + '35' }]}
                onPress={() => handleOpenAdd(parent)}
                activeOpacity={0.75}
              >
                <MaterialCommunityIcons name="plus" size={14} color={colors.primary} />
                <Text style={[styles.addSubText, { color: colors.primary }]}>Sub</Text>
              </TouchableOpacity>
            </TouchableOpacity>

            {children.length > 0 && (
              <View style={[styles.childrenRow, { borderTopColor: colors.borderLight }]}>
                {children.map((sub) => (
                  <TouchableOpacity
                    key={sub.id}
                    style={[
                      styles.subChip,
                      { backgroundColor: colors.background, borderColor: colors.border },
                    ]}
                    onPress={() => handleOpenEdit(sub)}
                    onLongPress={() => handleDelete(sub)}
                    activeOpacity={0.75}
                  >
                    <MaterialCommunityIcons name={sub.icon as any} size={15} color={sub.color} />
                    <Text style={[styles.subChipText, { color: colors.text }]} numberOfLines={1}>
                      {sub.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
          </View>
        ))}
        <View style={{ height: 80 }} />
      </ScrollView>

      {/* Add Parent Category FAB */}
      <TouchableOpacity
        style={[styles.fab, { backgroundColor: colors.primary }]}
        onPress={() => handleOpenAdd(null)}
        activeOpacity={0.85}
      >
        <MaterialCommunityIcons name="plus" size={28} color="#fff" />
      </TouchableOpacity>

      {/* Add/Edit Modal */}
      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent={true}
        onRequestClose={() => { if (!isSubmitting) setModalVisible(false); }}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => { if (!isSubmitting) setModalVisible(false); }}
          />
          <View style={[styles.modalContent, { backgroundColor: colors.surface }]}>
            <View style={[styles.modalHeader, { borderBottomColor: colors.borderLight }]}>
              <Text style={[Typography.h4, { color: colors.text, flex: 1, paddingRight: 8 }]} numberOfLines={1}>
                {modalTitle}
              </Text>
              <TouchableOpacity
                onPress={() => { if (!isSubmitting) setModalVisible(false); }}
                disabled={isSubmitting}
              >
                <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              <View style={styles.previewContainer}>
                <View style={[styles.previewIcon, { backgroundColor: catColor + '20' }]}>
                  <MaterialCommunityIcons name={catIcon as any} size={36} color={catColor} />
                </View>
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>
                {parentCat ? t('categories.subcategory') : t('common.category')}
              </Text>
              <TextInput
                style={[styles.input, { color: colors.text, backgroundColor: colors.inputBackground }]}
                value={catName}
                onChangeText={setCatName}
                placeholder={t('categories.namePlaceholder')}
                placeholderTextColor={colors.textLight}
                maxLength={30}
              />

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('categories.color')}</Text>
              <View style={styles.colorsGrid}>
                {INITIAL_COLORS.map((c) => (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorCircle,
                      { backgroundColor: c },
                      catColor === c && styles.selectedColorCircle,
                    ]}
                    onPress={() => setCatColor(c)}
                  >
                    {catColor === c && (
                      <MaterialCommunityIcons name="check" size={16} color="#fff" />
                    )}
                  </TouchableOpacity>
                ))}
              </View>

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('categories.icon')}</Text>
              <View style={[styles.iconSearchWrap, { backgroundColor: colors.inputBackground, borderColor: colors.border }]}>
                <MaterialCommunityIcons name="magnify" size={18} color={colors.textLight} style={{ marginRight: 8 }} />
                <TextInput
                  style={[styles.iconSearchInput, { color: colors.text }]}
                  value={iconQuery}
                  onChangeText={setIconQuery}
                  placeholder={t('categories.searchIcons')}
                  placeholderTextColor={colors.textLight}
                  autoCapitalize="none"
                  autoCorrect={false}
                />
                {iconQuery.length > 0 && (
                  <TouchableOpacity onPress={() => setIconQuery('')}>
                    <MaterialCommunityIcons name="close-circle" size={18} color={colors.textLight} />
                  </TouchableOpacity>
                )}
              </View>

              {filteredIconGroups.length === 0 ? (
                <Text style={[Typography.caption, { color: colors.textLight, paddingVertical: 12, textAlign: 'center' }]}>
                  {t('categories.noIconsFound')}
                </Text>
              ) : (
                filteredIconGroups.map((group) => (
                  <View key={group.labelKey} style={styles.iconGroupBlock}>
                    <Text style={[styles.iconGroupTitle, { color: colors.textLight }]}>
                      {t(group.labelKey)}
                    </Text>
                    <View style={styles.iconsGrid}>
                      {group.icons.map((item) => (
                        <TouchableOpacity
                          key={item.name}
                          style={[
                            styles.iconChoice,
                            {
                              backgroundColor: catIcon === item.name ? catColor + '25' : colors.inputBackground,
                              borderColor: catIcon === item.name ? catColor : 'transparent',
                            },
                          ]}
                          onPress={() => setCatIcon(item.name)}
                        >
                          <MaterialCommunityIcons
                            name={item.name as any}
                            size={24}
                            color={catIcon === item.name ? catColor : colors.textSecondary}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                ))
              )}

              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.primary }, isSubmitting && { opacity: 0.6 }]}
                onPress={handleSave}
                disabled={isSubmitting}
              >
                <Text style={styles.saveBtnText}>
                  {isSubmitting ? '...' : t('common.save')}
                </Text>
              </TouchableOpacity>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  tabContainer: {
    flexDirection: 'row',
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
  },
  tabBtn: {
    flex: 1,
    paddingVertical: 14,
    alignItems: 'center',
  },
  tabText: {
    fontSize: 15,
  },
  listContent: {
    padding: 16,
    gap: 12,
  },
  parentCard: {
    borderRadius: 14,
    overflow: 'hidden',
    borderWidth: 1,
  },
  parentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 14,
  },
  iconWrapper: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  parentName: {
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
  },
  addSubBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
    marginLeft: 8,
  },
  addSubText: {
    fontSize: 12,
    fontWeight: '700',
  },
  childrenRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderTopWidth: 1,
  },
  subChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: 1,
  },
  subChipText: {
    fontSize: 13,
    fontWeight: '500',
    maxWidth: 140,
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.25,
    shadowRadius: 5,
  },
  modalOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.5)',
  },
  modalBackdrop: { flex: 1 },
  modalContent: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '88%',
    paddingBottom: 24,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalBody: { padding: 20 },
  previewContainer: {
    alignItems: 'center',
    marginBottom: 16,
  },
  previewIcon: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
    marginTop: 12,
  },
  input: {
    padding: 14,
    borderRadius: 12,
    fontSize: 16,
  },
  colorsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  colorCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selectedColorCircle: {
    borderWidth: 3,
    borderColor: '#FFFFFF',
    elevation: 4,
  },
  iconSearchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  iconSearchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  iconGroupBlock: {
    marginBottom: 12,
  },
  iconGroupTitle: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 8,
  },
  iconsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  iconChoice: {
    width: 46,
    height: 46,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  saveBtn: {
    marginTop: 24,
    marginBottom: 12,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  saveBtnText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
});
