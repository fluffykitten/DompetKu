import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TextInput,
  TouchableOpacity,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Alert,
  ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';

import { useTheme } from '../theme/ThemeContext';
import { Typography } from '../theme/typography';
import { useCurrency } from '../context/CurrencyContext';
import { MainTabParamList, RootStackParamList } from '../navigation/AppNavigator';
import { Account, Category, ChatMessage } from '../types';
import { fetchAll, withTransaction } from '../database/db';
import { chatMessageRepo } from '../database/repositories/chatMessageRepo';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { budgetRepo } from '../database/repositories/budgetRepo';
import { merchantRuleRepo } from '../database/repositories/merchantRuleRepo';
import { parseChatIntent } from '../utils/chatParser';
import { toLocalISOString } from '../utils/dateUtils';
import { hapticLight, hapticSuccess } from '../utils/haptics';
import { refreshChatWidget } from '../widgets/WidgetTaskHandler';

type NavigationProp = NativeStackNavigationProp<RootStackParamList>;

const formatCategoryLabel = (cat: Category | undefined, categories: Category[]): string => {
  if (!cat) return '—';
  if (cat.parent_name) return `${cat.parent_name} › ${cat.name}`;
  if (cat.parent_id != null) {
    const parent = categories.find((c) => c.id === cat.parent_id);
    if (parent) return `${parent.name} › ${cat.name}`;
  }
  return cat.name;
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
    const l = c.name.toLowerCase();
    return l === 'lainnya' || l === 'other' || l === 'others';
  });
  return fallback ? fallback.id : ofType[0].id;
};

const parseTxIds = (json: string | null): number[] => {
  if (!json) return [];
  try {
    const parsed = JSON.parse(json);
    return Array.isArray(parsed) ? parsed.filter((n) => typeof n === 'number') : [];
  } catch {
    return [];
  }
};

export default function ChatInputScreen() {
  const { colors } = useTheme();
  const { t } = useTranslation();
  const { formatCurrency } = useCurrency();
  const navigation = useNavigation<NavigationProp>();
  const route = useRoute<RouteProp<MainTabParamList, 'ChatTab'>>();

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [busyMsgIds, setBusyMsgIds] = useState<Record<number, boolean>>({});
  const [helpVisible, setHelpVisible] = useState(false);
  const listRef = useRef<FlatList<ChatMessage>>(null);
  const inputRef = useRef<TextInput>(null);

  useEffect(() => {
    if (!route.params?.autoFocus) return;
    const timer = setTimeout(() => {
      inputRef.current?.focus();
      (navigation as any).setParams({ autoFocus: undefined });
    }, 180);
    return () => clearTimeout(timer);
  }, [route.params?.autoFocus, navigation]);

  const loadMessages = useCallback(async () => {
    try {
      const list = await chatMessageRepo.getAll(100);
      setMessages(list);
    } catch (e) {
      console.warn('Chat load error:', e);
    }
  }, []);

  useEffect(() => {
    loadMessages();
  }, [loadMessages]);

  const handleClearChat = useCallback(() => {
    Alert.alert(t('chat.clearConfirmTitle'), t('chat.clearConfirmDesc'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: async () => {
          try {
            await chatMessageRepo.clearAll();
            setMessages([]);
            refreshChatWidget();
          } catch (e: any) {
            Alert.alert(t('common.error'), e?.message || t('common.error'));
          }
        },
      },
    ]);
  }, [t]);

  useEffect(() => {
    navigation.setOptions({
      headerRight: () => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          <TouchableOpacity
            onPress={() => setHelpVisible(true)}
            style={{ padding: 6 }}
            accessibilityLabel={t('chat.helpTitle')}
          >
            <MaterialCommunityIcons name="help-circle-outline" size={24} color={colors.primary} />
          </TouchableOpacity>
          <TouchableOpacity onPress={handleClearChat} style={{ padding: 6 }}>
            <MaterialCommunityIcons name="delete-sweep-outline" size={24} color={colors.textSecondary} />
          </TouchableOpacity>
        </View>
      ),
    });
  }, [navigation, handleClearChat, colors.primary, colors.textSecondary, t]);

  const reversedMessages = useMemo(() => [...messages].reverse(), [messages]);

  const scrollToEnd = () => {
    setTimeout(() => {
      listRef.current?.scrollToOffset({ offset: 0, animated: true });
    }, 80);
  };

  const handleSend = async (overrideText?: string) => {
    const raw = (overrideText ?? input).trim();
    if (!raw || isSending) return;

    setIsSending(true);
    if (!overrideText) setInput('');

    try {
      const userMsg = await chatMessageRepo.add('user', raw);
      setMessages((prev) => [...prev, userMsg]);
      scrollToEnd();

      const [accounts, categories] = await Promise.all([
        fetchAll<Account>('SELECT * FROM accounts ORDER BY is_default DESC, name ASC'),
        fetchAll<Category>(
          `SELECT c.*, p.name as parent_name
           FROM categories c
           LEFT JOIN categories p ON c.parent_id = p.id`
        ),
      ]);

      const intent = parseChatIntent(raw, accounts, categories);
      let botText = '';
      let txIds: number[] = [];

      if (intent.kind === 'query_balance') {
        hapticLight();
        if (intent.account) {
          botText = t('chat.balanceAccountReply', {
            account: intent.account.name,
            amount: formatCurrency(intent.account.balance),
          });
        } else {
          const total = accounts.reduce((sum, a) => sum + a.balance, 0);
          const breakdown = accounts
            .map((a) => `• ${a.name}: ${formatCurrency(a.balance)}`)
            .join('\n');
          botText = `${t('chat.balanceReply', { total: formatCurrency(total) })}${breakdown ? `\n${breakdown}` : ''}`;
        }
      } else if (intent.kind === 'query_budget') {
        hapticLight();
        const now = new Date();
        const m = now.getMonth() + 1;
        const y = now.getFullYear();
        const budgetTree = await budgetRepo.getByMonth(m, y);

        if (budgetTree.length === 0) {
          botText = t('chat.budgetEmpty');
        } else if (intent.categoryQuery) {
          const q = intent.categoryQuery.toLowerCase();
          const allNodes = budgetTree.flatMap((p) => [p, ...(p.children || [])]);
          const matched = allNodes.find(
            (b) => (b.category_name || '').toLowerCase().includes(q)
          );
          if (!matched) {
            botText = t('chat.budgetNotFound', { query: intent.categoryQuery });
          } else {
            const label = matched.parent_name
              ? `${matched.parent_name} › ${matched.category_name}`
              : (matched.category_name || '—');
            const spent = matched.spent || 0;
            const pct = matched.amount > 0 ? Math.round((spent / matched.amount) * 100) : 0;
            const rem = matched.amount - spent;
            const lines = [
              `${label}: ${formatCurrency(spent)} / ${formatCurrency(matched.amount)} (${pct}%)`,
              rem >= 0
                ? `${t('budget.remaining')}: ${formatCurrency(rem)}`
                : `${t('chat.budgetExceeded')}: ${formatCurrency(Math.abs(rem))}`,
            ];
            if (matched.children && matched.children.length > 0) {
              for (const child of matched.children) {
                const cSpent = child.spent || 0;
                const cPct = child.amount > 0 ? Math.round((cSpent / child.amount) * 100) : 0;
                lines.push(`• ${child.category_name}: ${formatCurrency(cSpent)} / ${formatCurrency(child.amount)} (${cPct}%)`);
              }
            }
            botText = lines.join('\n');
          }
        } else {
          const lines: string[] = [];
          for (const parent of budgetTree) {
            const spent = parent.spent || 0;
            const pct = parent.amount > 0 ? Math.round((spent / parent.amount) * 100) : 0;
            lines.push(`• ${parent.category_name}: ${formatCurrency(spent)} / ${formatCurrency(parent.amount)} (${pct}%)`);
            if (parent.children && parent.children.length > 0) {
              for (const child of parent.children) {
                const cSpent = child.spent || 0;
                const cPct = child.amount > 0 ? Math.round((cSpent / child.amount) * 100) : 0;
                lines.push(`  ↳ ${child.category_name}: ${formatCurrency(cSpent)} / ${formatCurrency(child.amount)} (${cPct}%)`);
              }
            }
          }
          botText = `${t('budget.title')}:\n${lines.join('\n')}`;
        }
      } else if (intent.kind === 'query_monthly') {
        hapticLight();
        const now = new Date();
        const m = now.getMonth() + 1;
        const y = now.getFullYear();
        const [income, expense] = await Promise.all([
          transactionRepo.getTotalByMonth('income', m, y),
          transactionRepo.getTotalByMonth('expense', m, y),
        ]);
        botText = t('chat.monthlyReply', {
          income: formatCurrency(income),
          expense: formatCurrency(expense),
          net: formatCurrency(income - expense),
        });
      } else if (intent.kind === 'transfer') {
        const beforeMax = (await fetchAll<{ id: number }>('SELECT MAX(id) as id FROM transactions'))[0]?.id || 0;
        await transactionRepo.transfer(intent.fromAccount.id, intent.toAccount.id, intent.amount);
        const createdRows = await fetchAll<{ id: number }>(
          'SELECT id FROM transactions WHERE id > ? ORDER BY id ASC',
          [beforeMax]
        );
        txIds = createdRows.map((r) => r.id);
        hapticSuccess();
        botText = t('chat.loggedTransfer', {
          amount: formatCurrency(intent.amount),
          from: intent.fromAccount.name,
          to: intent.toAccount.name,
        });
      } else if (intent.kind === 'transactions') {
        if (accounts.length === 0) {
          botText = t('chat.noAccounts');
        } else if (categories.length === 0) {
          botText = t('chat.noCategories');
        } else {
          const defaultAccount = accounts.find((a) => a.is_default === 1) || accounts[0];
          const summaries: string[] = [];
          const resolvedMeta: Array<{ accountName: string; categoryLabel: string; categoryId: number; parentId: number | null; type: 'income' | 'expense'; note: string; amount: number }> = [];
          let totalAmt = 0;

          await withTransaction(async () => {
            for (const item of intent.items) {
              const targetAcc = item.account || defaultAccount;
              const learnedCatId = await merchantRuleRepo.getCategoryForMerchant(item.note, item.type);
              const catId =
                item.matchedCategoryId ??
                learnedCatId ??
                resolveCategoryId(categories, item.type, item.suggestedCategoryName);
              if (!catId) continue;

              const catObj = categories.find((c) => c.id === catId);
              const catLabel = formatCategoryLabel(catObj, categories);
              const id = await transactionRepo.create({
                type: item.type,
                amount: item.amount,
                account_id: targetAcc.id,
                category_id: catId,
                date: toLocalISOString(item.date),
                note: item.note,
              });
              txIds.push(id);
              totalAmt += item.amount;
              resolvedMeta.push({
                accountName: targetAcc.name,
                categoryLabel: catLabel,
                categoryId: catId,
                parentId: catObj?.parent_id ?? null,
                type: item.type,
                note: item.note,
                amount: item.amount,
              });
              summaries.push(
                `• ${item.type === 'income' ? '+' : '-'}${formatCurrency(item.amount)} ${item.note} (${targetAcc.name} • ${catLabel})`
              );
            }
          });

          if (txIds.length === 1 && resolvedMeta.length === 1) {
            const first = resolvedMeta[0];
            botText = t('chat.loggedSingle', {
              type: first.type === 'income' ? t('common.income') : t('common.expense'),
              note: first.note,
              amount: formatCurrency(first.amount),
              account: first.accountName,
              category: first.categoryLabel,
            });
          } else {
            botText = `${t('chat.loggedMulti', {
              count: txIds.length,
              total: formatCurrency(totalAmt),
            })}\n${summaries.join('\n')}`;
          }

          // Append inline budget warnings (80% warning / >100% exceeded) for logged expenses
          const expenseTargets = new Set<number>();
          for (const m of resolvedMeta) {
            if (m.type === 'expense') {
              expenseTargets.add(m.categoryId);
              if (m.parentId != null) expenseTargets.add(m.parentId);
            }
          }
          if (expenseTargets.size > 0) {
            const now = new Date();
            const budgetTree = await budgetRepo.getByMonth(now.getMonth() + 1, now.getFullYear());
            const allBudgetNodes = budgetTree.flatMap((p) => [p, ...(p.children || [])]);
            const warnings: string[] = [];
            for (const b of allBudgetNodes) {
              if (!expenseTargets.has(b.category_id) || b.amount <= 0) continue;
              const spent = b.spent || 0;
              const pct = (spent / b.amount) * 100;
              if (pct >= 80) {
                const label = b.parent_name
                  ? `${b.parent_name} › ${b.category_name}`
                  : (b.category_name || '—');
                const tag = pct > 100 ? t('chat.budgetExceeded') : t('chat.budgetWarning');
                warnings.push(`⚠️ ${tag} ${label}: ${pct.toFixed(0)}% (${formatCurrency(spent)} / ${formatCurrency(b.amount)})`);
              }
            }
            if (warnings.length > 0) {
              botText += `\n${warnings.join('\n')}`;
            }
          }

          if (txIds.length > 0) hapticSuccess();
        }
      } else {
        botText = t('chat.unknownHint');
      }

      const botMsg = await chatMessageRepo.add('bot', botText, txIds);
      setMessages((prev) => [...prev, botMsg]);
      scrollToEnd();
      refreshChatWidget();
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    } finally {
      setIsSending(false);
    }
  };

  const handleUndo = async (msg: ChatMessage) => {
    const ids = parseTxIds(msg.tx_ids_json);
    if (ids.length === 0 || msg.is_undone === 1 || busyMsgIds[msg.id]) return;

    setBusyMsgIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      await withTransaction(async () => {
        for (const txId of ids) {
          await transactionRepo.delete(txId);
        }
        await chatMessageRepo.markUndone(msg.id);
      });
      hapticLight();
      setMessages((prev) =>
        prev.map((m) => (m.id === msg.id ? { ...m, is_undone: 1 } : m))
      );
      refreshChatWidget();
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    } finally {
      setBusyMsgIds((prev) => {
        const next = { ...prev };
        delete next[msg.id];
        return next;
      });
    }
  };

  const handleEdit = async (msg: ChatMessage) => {
    const ids = parseTxIds(msg.tx_ids_json);
    if (ids.length !== 1 || msg.is_undone === 1) return;
    try {
      const tx = await transactionRepo.getById(ids[0]);
      if (!tx) {
        Alert.alert(t('common.error'), t('transactions.emptyList'));
        return;
      }
      navigation.navigate('AddTransaction', {
        transaction: tx,
        learnMerchant: true,
      });
    } catch (e: any) {
      Alert.alert(t('common.error'), e?.message || t('common.error'));
    }
  };

  const suggestions = [
    t('chat.chipBalance'),
    t('chat.chipBudget'),
    t('chat.chipMonth'),
    t('chat.chipSampleExpense'),
    t('chat.chipSampleTransfer'),
  ];

  const renderMessage = useCallback(
    ({ item }: { item: ChatMessage }) => {
      const isUser = item.sender === 'user';
      const txIds = parseTxIds(item.tx_ids_json);
      const isUndone = item.is_undone === 1;
      const isBusy = Boolean(busyMsgIds[item.id]);

      return (
        <View style={[styles.msgRow, isUser ? styles.msgRowUser : styles.msgRowBot]}>
          <View
            style={[
              styles.bubble,
              isUser
                ? { backgroundColor: colors.primary, borderBottomRightRadius: 4 }
                : { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1, borderBottomLeftRadius: 4 },
              isUndone && { opacity: 0.6 },
            ]}
          >
            <Text
              style={[
                Typography.bodySmall,
                {
                  color: isUser ? '#fff' : colors.text,
                  lineHeight: 20,
                  textDecorationLine: isUndone ? 'line-through' : 'none',
                },
              ]}
            >
              {item.text}
            </Text>

            <Text
              style={[
                styles.timestamp,
                {
                  color: isUser ? 'rgba(255,255,255,0.72)' : colors.textLight,
                  textAlign: isUser ? 'right' : 'left',
                },
              ]}
            >
              {(() => {
                const d = new Date(item.created_at);
                if (Number.isNaN(d.getTime())) return '';
                return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
              })()}
            </Text>

            {!isUser && txIds.length > 0 && (
              <View style={[styles.actionRow, { borderTopColor: colors.borderLight }]}>
                {isUndone ? (
                  <Text style={[styles.actionText, { color: colors.textLight }]}>
                    {t('chat.undoneLabel')}
                  </Text>
                ) : (
                  <>
                    {txIds.length === 1 && (
                      <TouchableOpacity
                        style={styles.actionBtn}
                        onPress={() => handleEdit(item)}
                        disabled={isBusy}
                      >
                        <MaterialCommunityIcons name="pencil-outline" size={14} color={colors.primary} />
                        <Text style={[styles.actionText, { color: colors.primary }]}>
                          {t('common.edit')}
                        </Text>
                      </TouchableOpacity>
                    )}
                    <TouchableOpacity
                      style={styles.actionBtn}
                      onPress={() => handleUndo(item)}
                      disabled={isBusy}
                    >
                      <MaterialCommunityIcons name="undo" size={14} color={colors.expense} />
                      <Text style={[styles.actionText, { color: colors.expense }]}>
                        {t('chat.undo')}
                      </Text>
                    </TouchableOpacity>
                  </>
                )}
              </View>
            )}
          </View>
        </View>
      );
    },
    [colors, busyMsgIds, t]
  );

  return (
    <SafeAreaView edges={['left', 'right']} style={[styles.container, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 90 : 80}
      >
        <FlatList
          ref={listRef}
          data={reversedMessages}
          inverted={reversedMessages.length > 0}
          keyExtractor={(item) => item.id.toString()}
          renderItem={renderMessage}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
          ListHeaderComponent={
            messages.length === 0 ? (
              <View style={[styles.msgRow, styles.msgRowBot]}>
                <View style={[styles.bubble, { backgroundColor: colors.surface, borderColor: colors.borderLight, borderWidth: 1, borderBottomLeftRadius: 4 }]}>
                  <Text style={[Typography.bodySmall, { color: colors.text, lineHeight: 20 }]}>
                    {t('chat.welcome')}
                  </Text>
                </View>
              </View>
            ) : null
          }
        />

        {/* Suggestion Chips */}
        <View style={{ paddingBottom: 6 }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsRow}
            keyboardShouldPersistTaps="handled"
          >
            {suggestions.map((chip) => (
              <TouchableOpacity
                key={chip}
                style={[styles.chip, { backgroundColor: colors.surface, borderColor: colors.borderLight }]}
                onPress={() => handleSend(chip)}
                disabled={isSending}
              >
                <Text style={[styles.chipText, { color: colors.primary }]}>{chip}</Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>

        {/* Input Bar */}
        <View style={[styles.inputBar, { backgroundColor: colors.surface, borderTopColor: colors.borderLight }]}>
          <TextInput
            ref={inputRef}
            style={[
              styles.input,
              {
                color: colors.text,
                backgroundColor: colors.inputBackground,
              },
            ]}
            value={input}
            onChangeText={setInput}
            placeholder={t('chat.placeholder')}
            placeholderTextColor={colors.textLight}
            multiline
            maxLength={500}
            returnKeyType="send"
            onSubmitEditing={() => handleSend()}
          />
          <TouchableOpacity
            style={[
              styles.sendBtn,
              { backgroundColor: input.trim() && !isSending ? colors.primary : colors.border },
            ]}
            onPress={() => handleSend()}
            disabled={!input.trim() || isSending}
          >
            <MaterialCommunityIcons name="send" size={20} color="#fff" />
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      {/* Read-only Chat Commands Help Sheet */}
      <Modal
        visible={helpVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setHelpVisible(false)}
      >
        <View style={styles.helpOverlay}>
          <TouchableOpacity
            style={styles.helpBackdrop}
            activeOpacity={1}
            onPress={() => setHelpVisible(false)}
          />
          <View style={[styles.helpSheet, { backgroundColor: colors.surface }]}>
            <View style={[styles.helpHeader, { borderBottomColor: colors.borderLight }]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <Text style={[Typography.h4, { color: colors.text }]}>{t('chat.helpTitle')}</Text>
                <Text style={[Typography.caption, { color: colors.textSecondary, marginTop: 2 }]}>
                  {t('chat.helpSubtitle')}
                </Text>
              </View>
              <TouchableOpacity onPress={() => setHelpVisible(false)} style={{ padding: 4 }}>
                <MaterialCommunityIcons name="close" size={24} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView contentContainerStyle={styles.helpBody} showsVerticalScrollIndicator={false}>
              {[
                { icon: 'cash-plus', title: t('chat.helpExpenseIncomeTitle'), body: t('chat.helpExpenseIncomeBody') },
                { icon: 'tag-outline', title: t('chat.helpSubcategoriesTitle'), body: t('chat.helpSubcategoriesBody') },
                { icon: 'swap-horizontal', title: t('chat.helpTransfersTitle'), body: t('chat.helpTransfersBody') },
                { icon: 'calendar-clock', title: t('chat.helpMultiDateTitle'), body: t('chat.helpMultiDateBody') },
                { icon: 'magnify', title: t('chat.helpQueriesTitle'), body: t('chat.helpQueriesBody') },
                { icon: 'calculator-variant', title: t('chat.helpAmountsTitle'), body: t('chat.helpAmountsBody') },
              ].map((sec) => (
                <View
                  key={sec.title}
                  style={[
                    styles.helpCard,
                    { backgroundColor: colors.background, borderColor: colors.borderLight },
                  ]}
                >
                  <View style={styles.helpCardHeader}>
                    <MaterialCommunityIcons name={sec.icon as any} size={18} color={colors.primary} />
                    <Text style={[Typography.bodySmall, { color: colors.text, fontWeight: '700' }]}>
                      {sec.title}
                    </Text>
                  </View>
                  <Text style={[styles.helpCode, { color: colors.textSecondary }]}>
                    {sec.body}
                  </Text>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  helpOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.45)',
  },
  helpBackdrop: {
    flex: 1,
  },
  helpSheet: {
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    maxHeight: '78%',
    paddingBottom: 20,
    elevation: 16,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 10,
  },
  helpHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    borderBottomWidth: 1,
  },
  helpBody: {
    padding: 16,
    gap: 10,
  },
  helpCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
  },
  helpCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 6,
  },
  helpCode: {
    fontSize: 13,
    lineHeight: 20,
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
  },
  listContent: {
    padding: 16,
    paddingBottom: 12,
  },
  msgRow: {
    marginBottom: 10,
    flexDirection: 'row',
  },
  msgRowUser: {
    justifyContent: 'flex-end',
  },
  msgRowBot: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '84%',
    paddingHorizontal: 14,
    paddingTop: 10,
    paddingBottom: 7,
    borderRadius: 18,
  },
  timestamp: {
    fontSize: 10,
    marginTop: 4,
    fontVariant: ['tabular-nums'],
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 8,
    paddingTop: 6,
    borderTopWidth: 1,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
  },
  actionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  chipsRow: {
    paddingHorizontal: 14,
    gap: 8,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  inputBar: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    gap: 10,
  },
  input: {
    flex: 1,
    borderRadius: 24,
    paddingHorizontal: 16,
    paddingVertical: 10,
    fontSize: 15,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.2)',
  },
  sendBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
