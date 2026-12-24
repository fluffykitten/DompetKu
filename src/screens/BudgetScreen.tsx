import React, { useState, useEffect, useRef } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
  Modal, TextInput, KeyboardAvoidingView, Platform, RefreshControl
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useBudgets } from '../hooks/useBudgets';
import { useCategories } from '../hooks/useCategories';
import { useCurrency } from '../context/CurrencyContext';
import { useTranslation } from 'react-i18next';

import BudgetProgressBar from '../components/BudgetProgressBar';
import CategoryPicker from '../components/CategoryPicker';
import CalculatorModal from '../components/CalculatorModal';

export default function BudgetScreen() {
  const { colors } = useTheme();
  const navigation = useNavigation();
  const { t, i18n } = useTranslation();
  const { currency, formatCurrency } = useCurrency();
  const formatLocale = currency.groupSeparator === ',' ? 'en-US' : 'id-ID';

  const [currentMonth, setCurrentMonth] = useState(new Date().getMonth() + 1);
  const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
  
  const {
    budgets,
    totalBudget,
    totalSpent,
    loading: budgetsLoading,
    refreshBudgets,
    saveBudget,
  } = useBudgets(currentMonth, currentYear);
  
  // Budgets only apply to expenses
  const { categories } = useCategories('expense');

  // Modal State
  const [modalVisible, setModalVisible] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [selectedCategoryId, setSelectedCategoryId] = useState<number | null>(null);
  const [amountInput, setAmountInput] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showCalculator, setShowCalculator] = useState(false);
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});
  const isFirstFocusRef = useRef(true);

  const toggleExpand = (categoryId: number) => {
    setExpandedIds((prev) => ({ ...prev, [categoryId]: !prev[categoryId] }));
  };
  
  // Refresh on focus (skip initial mount since useBudgets already fetches)
  useEffect(() => {
    const unsubscribe = navigation.addListener('focus', () => {
      if (isFirstFocusRef.current) {
        isFirstFocusRef.current = false;
        return;
      }
      refreshBudgets();
    });
    return unsubscribe;
  }, [navigation, refreshBudgets]);

  const changeMonth = (delta: number) => {
    let newMonth = currentMonth + delta;
    let newYear = currentYear;
    
    if (newMonth > 12) {
      newMonth = 1;
      newYear++;
    } else if (newMonth < 1) {
      newMonth = 12;
      newYear--;
    }
    
    setCurrentMonth(newMonth);
    setCurrentYear(newYear);
  };

  const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
  const formattedMonth = new Date(currentYear, currentMonth - 1).toLocaleDateString(locale, { 
    month: 'long', 
    year: 'numeric' 
  });

  const handleOpenAddModal = () => {
    setIsEditing(false);
    setSelectedCategoryId(null);
    setAmountInput('');
    setModalVisible(true);
  };

  const handleOpenEditModal = (categoryId: number, currentAmount: number) => {
    setIsEditing(true);
    setSelectedCategoryId(categoryId);
    setAmountInput(currentAmount.toString());
    setModalVisible(true);
  };

  const formatAmountInput = (text: string) => {
    const sep = currency.decimalSeparator;
    const grp = currency.groupSeparator;
    let cleaned = grp ? text.split(grp).join('') : text;
    if (sep && sep !== '.') {
      cleaned = cleaned.replace(sep, '.');
    }
    cleaned = cleaned.replace(/[^0-9.]/g, '');
    const firstDot = cleaned.indexOf('.');
    if (firstDot !== -1) {
      cleaned = cleaned.slice(0, firstDot + 1) + cleaned.slice(firstDot + 1).replace(/\./g, '');
    }
    setAmountInput(cleaned);
  };

  const displayAmount = (() => {
    if (!amountInput) return '';
    const [intPart, decPart] = amountInput.split('.');
    const formattedInt = intPart ? new Intl.NumberFormat(formatLocale).format(Number(intPart)) : '0';
    return decPart !== undefined ? `${formattedInt}${currency.decimalSeparator}${decPart}` : formattedInt;
  })();

  const handleSaveBudget = async () => {
    if (!selectedCategoryId || isSubmitting) return;
    const parsedAmount = Number(amountInput || 0);
    if (!Number.isFinite(parsedAmount) || parsedAmount < 0) return;
    
    setIsSubmitting(true);
    try {
      await saveBudget({
        category_id: selectedCategoryId,
        amount: parsedAmount,
        month: currentMonth,
        year: currentYear
      });
      setModalVisible(false);
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || t('budget.saveFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteBudget = async () => {
    if (!selectedCategoryId || isSubmitting) return;
    setIsSubmitting(true);
    try {
      await saveBudget({
        category_id: selectedCategoryId,
        amount: 0,
        month: currentMonth,
        year: currentYear,
      });
      setModalVisible(false);
    } catch (error: any) {
      Alert.alert(t('common.error'), error?.message || t('budget.saveFailed'));
    } finally {
      setIsSubmitting(false);
    }
  };

  const selectedCategory = categories.find((c) => c.id === selectedCategoryId);

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      
      {/* Month Navigation */}
      <View style={[styles.header, { backgroundColor: colors.surface }]}>
        <TouchableOpacity onPress={() => changeMonth(-1)} style={styles.navBtn}>
          <MaterialCommunityIcons name="chevron-left" size={28} color={colors.text} />
        </TouchableOpacity>
        <Text style={[styles.monthTitle, Typography.h3, { color: colors.text }]}>
          {formattedMonth}
        </Text>
        <TouchableOpacity onPress={() => changeMonth(1)} style={styles.navBtn}>
          <MaterialCommunityIcons name="chevron-right" size={28} color={colors.text} />
        </TouchableOpacity>
      </View>

      <ScrollView 
        contentContainerStyle={styles.scrollContent}
        refreshControl={<RefreshControl refreshing={budgetsLoading} onRefresh={refreshBudgets} />}
      >
        {/* Total Overview */}
        <View style={[styles.overviewCard, { backgroundColor: colors.surface }]}>
          <Text style={[Typography.h4, { color: colors.text, marginBottom: 16 }]}>
            {t('budget.title')}
          </Text>
          <BudgetProgressBar
            label=""
            spent={totalSpent}
            total={totalBudget}
            color={colors.primary}
          />
        </View>

        {/* Categories List */}
        <View style={styles.listSection}>
          <View style={styles.listHeader}>
            <Text style={[Typography.h4, { color: colors.text }]}>
              {t('budget.subtitle')}
            </Text>
            <TouchableOpacity onPress={handleOpenAddModal}>
              <MaterialCommunityIcons name="plus-circle" size={28} color={colors.primary} />
            </TouchableOpacity>
          </View>

          {budgets.length === 0 && !budgetsLoading ? (
            <View style={styles.emptyContainer}>
              <MaterialCommunityIcons name="piggy-bank" size={48} color={colors.borderLight} />
              <Text style={{ color: colors.textSecondary, marginTop: 10 }}>
                {t('budget.noBudgets')}
              </Text>
            </View>
          ) : (
            budgets.map((budget) => {
              const hasChildren = Boolean(budget.children && budget.children.length > 0);
              const isExpanded = expandedIds[budget.category_id] ?? true;
              const allocated = budget.allocated || 0;
              const unallocated = budget.unallocated ?? (budget.amount - allocated);
              const isOverAllocated = !budget.is_virtual && hasChildren && unallocated < 0;

              return (
                <View
                  key={budget.id}
                  style={[styles.budgetCard, { backgroundColor: colors.surface }]}
                >
                  <TouchableOpacity
                    style={styles.budgetCardHeader}
                    onPress={() => handleOpenEditModal(budget.category_id, budget.is_virtual ? 0 : budget.amount)}
                    activeOpacity={0.75}
                  >
                    <View style={[styles.categoryInfo, { flex: 1 }]}>
                      <View style={[styles.iconWrapper, { backgroundColor: (budget.category_color || colors.primary) + '20' }]}>
                        <MaterialCommunityIcons
                          name={(budget.category_icon as any) || 'help-circle'}
                          size={20}
                          color={budget.category_color}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]} numberOfLines={1}>
                          {budget.category_name}
                        </Text>
                        {budget.is_virtual && (
                          <Text style={[Typography.caption, { color: colors.textLight }]}>
                            {t('budget.autoSumLabel')}
                          </Text>
                        )}
                      </View>
                    </View>
                    <View style={styles.cardHeaderActions}>
                      {hasChildren && (
                        <TouchableOpacity
                          onPress={() => toggleExpand(budget.category_id)}
                          style={{ padding: 4, marginRight: 4 }}
                        >
                          <MaterialCommunityIcons
                            name={isExpanded ? 'chevron-up' : 'chevron-down'}
                            size={22}
                            color={colors.textSecondary}
                          />
                        </TouchableOpacity>
                      )}
                      <MaterialCommunityIcons name="pencil" size={16} color={colors.textLight} />
                    </View>
                  </TouchableOpacity>

                  <BudgetProgressBar
                    label=""
                    spent={budget.spent || 0}
                    total={budget.amount}
                    color={budget.category_color}
                  />

                  {hasChildren && !budget.is_virtual && (
                    <View style={[styles.allocRow, { borderTopColor: colors.borderLight }]}>
                      <Text style={[styles.allocText, { color: colors.textSecondary }]}>
                        {t('budget.allocated')}: {formatCurrency(allocated)}
                      </Text>
                      <Text
                        style={[
                          styles.allocText,
                          {
                            color: isOverAllocated ? colors.danger : colors.income,
                            fontWeight: '600',
                          },
                        ]}
                      >
                        {isOverAllocated
                          ? `${t('budget.overAllocated')}: ${formatCurrency(Math.abs(unallocated))}`
                          : `${t('budget.unallocated')}: ${formatCurrency(unallocated)}`}
                      </Text>
                    </View>
                  )}

                  {hasChildren && isExpanded && (
                    <View style={[styles.childrenContainer, { borderTopColor: colors.borderLight }]}>
                      {budget.children!.map((sub) => (
                        <TouchableOpacity
                          key={sub.id}
                          style={styles.subBudgetItem}
                          onPress={() => handleOpenEditModal(sub.category_id, sub.amount)}
                          activeOpacity={0.75}
                        >
                          <View style={styles.subBudgetHeader}>
                            <View style={styles.categoryInfo}>
                              <View
                                style={[
                                  styles.subIconWrapper,
                                  { backgroundColor: (sub.category_color || colors.primary) + '20' },
                                ]}
                              >
                                <MaterialCommunityIcons
                                  name={(sub.category_icon as any) || 'help-circle'}
                                  size={14}
                                  color={sub.category_color}
                                />
                              </View>
                              <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '600' }]}>
                                {sub.category_name}
                              </Text>
                            </View>
                            <MaterialCommunityIcons name="pencil" size={14} color={colors.textLight} />
                          </View>
                          <BudgetProgressBar
                            label=""
                            spent={sub.spent || 0}
                            total={sub.amount}
                            color={sub.category_color}
                          />
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>
              );
            })
          )}
        </View>

      </ScrollView>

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
            <View style={[styles.modalHeaderBorder, { borderBottomColor: colors.borderLight }]}>
              <Text style={[Typography.h4, { color: colors.text }]}>
                {isEditing ? t('budget.editBudget') : t('budget.addBudget')}
              </Text>
              <TouchableOpacity onPress={() => { if (!isSubmitting) setModalVisible(false); }} disabled={isSubmitting}>
                <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              {isEditing && selectedCategory ? (
                <View style={{ marginBottom: 16 }}>
                  <Text style={[styles.label, { color: colors.textSecondary }]}>{t('common.category')}</Text>
                  <View
                    style={[
                      styles.readonlyCategory,
                      { backgroundColor: colors.inputBackground, borderColor: colors.border },
                    ]}
                  >
                    <View
                      style={[
                        styles.iconWrapper,
                        { backgroundColor: (selectedCategory.color || colors.primary) + '20' },
                      ]}
                    >
                      <MaterialCommunityIcons
                        name={(selectedCategory.icon as any) || 'help-circle'}
                        size={20}
                        color={selectedCategory.color || colors.primary}
                      />
                    </View>
                    <Text style={[Typography.body, { color: colors.text, fontWeight: '600' }]}>
                      {selectedCategory.name}
                    </Text>
                  </View>
                </View>
              ) : (
                <CategoryPicker 
                  categories={categories}
                  selectedCategoryId={selectedCategoryId}
                  onSelect={(cat) => setSelectedCategoryId(cat.id)}
                  label={t('common.category')}
                />
              )}

              <Text style={[styles.label, { color: colors.textSecondary }]}>{t('common.amount')}</Text>
              <View style={[styles.inputContainer, { backgroundColor: colors.inputBackground }]}>
                <Text style={[Typography.h3, { color: colors.textSecondary, marginRight: 8 }]}>{currency.symbol}</Text>
                <TextInput
                  style={[Typography.h3, styles.amountInput, { color: colors.text }]}
                  value={displayAmount}
                  onChangeText={formatAmountInput}
                  keyboardType="numeric"
                  placeholder="0"
                  placeholderTextColor={colors.textLight}
                  maxLength={15}
                />
                <TouchableOpacity 
                  style={{ padding: 8 }} 
                  onPress={() => setShowCalculator(true)}
                >
                  <MaterialCommunityIcons name="calculator" size={28} color={colors.primary} />
                </TouchableOpacity>
              </View>
              <Text style={[Typography.caption, { color: colors.textLight, marginTop: 4 }]}>
                {t('budget.deleteHint')}
              </Text>

              <TouchableOpacity 
                style={[
                  styles.saveBtn, 
                  { backgroundColor: colors.primary },
                  (!selectedCategoryId || isSubmitting) && { opacity: 0.5 }
                ]}
                onPress={handleSaveBudget}
                disabled={!selectedCategoryId || isSubmitting}
              >
                <Text style={{ color: '#fff', fontWeight: 'bold', fontSize: 16 }}>
                  {isSubmitting ? '...' : t('common.save')}
                </Text>
              </TouchableOpacity>

              {isEditing && (
                <TouchableOpacity
                  style={[
                    styles.deleteBtn,
                    { borderColor: colors.danger, opacity: isSubmitting ? 0.5 : 1 },
                  ]}
                  onPress={handleDeleteBudget}
                  disabled={isSubmitting}
                >
                  <MaterialCommunityIcons name="trash-can-outline" size={18} color={colors.danger} />
                  <Text style={{ color: colors.danger, fontWeight: '600', fontSize: 15 }}>
                    {t('common.delete')}
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <CalculatorModal 
        visible={showCalculator}
        onClose={() => setShowCalculator(false)}
        onSubmit={(val) => setAmountInput(val.toString())}
        initialValue={amountInput}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(150,150,150,0.2)',
  },
  navBtn: {
    padding: 8,
  },
  monthTitle: {
    flex: 1,
    textAlign: 'center',
  },
  scrollContent: {
    padding: 16,
  },
  overviewCard: {
    padding: 20,
    borderRadius: 16,
    marginBottom: 24,
    elevation: 2,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 5,
  },
  listSection: {},
  listHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  budgetCard: {
    padding: 16,
    paddingBottom: 20,
    borderRadius: 16,
    marginBottom: 16,
    elevation: 1,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 3,
  },
  budgetCardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
  },
  categoryInfo: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconWrapper: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  emptyContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    padding: 40,
  },
  
  // Modal Styles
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
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.1,
    shadowRadius: 10,
    elevation: 20,
    paddingBottom: 40,
  },
  modalHeaderBorder: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  modalBody: {
    padding: 20,
  },
  label: {
    fontSize: 14,
    fontWeight: '500',
    marginBottom: 8,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 12,
  },
  amountInput: {
    flex: 1,
  },
  saveBtn: {
    marginTop: 24,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  deleteBtn: {
    marginTop: 10,
    padding: 14,
    borderRadius: 12,
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  readonlyCategory: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderRadius: 12,
    borderWidth: 1,
  },
  cardHeaderActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  allocRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
    paddingTop: 10,
    marginTop: 4,
    borderTopWidth: 1,
  },
  allocText: {
    fontSize: 11.5,
    fontVariant: ['tabular-nums'],
  },
  childrenContainer: {
    marginTop: 12,
    paddingTop: 12,
    paddingLeft: 12,
    borderTopWidth: 1,
  },
  subBudgetItem: {
    marginBottom: 8,
  },
  subBudgetHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  subIconWrapper: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
  },
});
