import { NativeModules } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n, { loadSavedLanguage } from '../i18n';
import { initDb } from '../database/migrations';
import { fetchAll, withTransaction } from '../database/db';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { budgetRepo } from '../database/repositories/budgetRepo';
import { chatMessageRepo } from '../database/repositories/chatMessageRepo';
import { merchantRuleRepo } from '../database/repositories/merchantRuleRepo';
import { parseChatIntent } from '../utils/chatParser';
import { toLocalISOString } from '../utils/dateUtils';
import { formatCurrencyWithSetting } from '../utils/formatCurrency';
import { CurrencySetting, defaultCurrency } from '../context/CurrencyContext';
import { Account, Category } from '../types';
import { refreshChatWidget, refreshMainWidget } from '../widgets/WidgetTaskHandler';

const CURRENCY_STORAGE_KEY = '@dompetku_currency_setting';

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

const loadCurrency = async (): Promise<CurrencySetting> => {
  try {
    const raw = await AsyncStorage.getItem(CURRENCY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return { ...defaultCurrency, ...parsed };
      }
    }
  } catch {
    // Use default currency
  }
  return defaultCurrency;
};

export async function processQuickChatMessage(
  rawText: string
): Promise<{ ok: boolean; reply: string }> {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return { ok: false, reply: i18n.t('chat.unknownHint') };
  }

  await Promise.all([initDb(), loadSavedLanguage()]);
  const [accounts, categories, currency] = await Promise.all([
    fetchAll<Account>('SELECT * FROM accounts ORDER BY is_default DESC, name ASC'),
    fetchAll<Category>(
      `SELECT c.*, p.name as parent_name
       FROM categories c
       LEFT JOIN categories p ON c.parent_id = p.id`
    ),
    loadCurrency(),
  ]);

  const fmt = (val: number) => formatCurrencyWithSetting(val, currency);
  const intent = parseChatIntent(trimmed, accounts, categories);

  // Floating Quick Chat is strictly for logging transactions (no queries or follow-up edits)
  if (
    intent.kind === 'query_balance' ||
    intent.kind === 'query_monthly' ||
    intent.kind === 'query_budget' ||
    intent.kind === 'query_category_spending' ||
    intent.kind === 'query_compare_months' ||
    intent.kind === 'followup_undo' ||
    intent.kind === 'followup_edit'
  ) {
    return { ok: false, reply: i18n.t('chat.quickChatTxOnly') };
  }

  if (intent.kind === 'unknown') {
    return { ok: false, reply: i18n.t('chat.unknownHint') };
  }

  await chatMessageRepo.add('user', trimmed);
  let botText = '';
  let txIds: number[] = [];

  if (intent.kind === 'transfer') {
    const beforeMax =
      (await fetchAll<{ id: number }>('SELECT MAX(id) as id FROM transactions'))[0]?.id || 0;
    await transactionRepo.transfer(
      intent.fromAccount.id,
      intent.toAccount.id,
      intent.amount,
      toLocalISOString(intent.date)
    );
    const createdRows = await fetchAll<{ id: number }>(
      'SELECT id FROM transactions WHERE id > ? ORDER BY id ASC',
      [beforeMax]
    );
    txIds = createdRows.map((r) => r.id);
    botText = i18n.t('chat.loggedTransfer', {
      amount: fmt(intent.amount),
      from: intent.fromAccount.name,
      to: intent.toAccount.name,
    });
  } else if (intent.kind === 'transactions') {
    if (accounts.length === 0) {
      return { ok: false, reply: i18n.t('chat.noAccounts') };
    }
    if (categories.length === 0) {
      return { ok: false, reply: i18n.t('chat.noCategories') };
    }

    const defaultAccount = accounts.find((a) => a.is_default === 1) || accounts[0];
    const summaries: string[] = [];
    const resolvedMeta: Array<{
      accountName: string;
      categoryLabel: string;
      categoryId: number;
      parentId: number | null;
      type: 'income' | 'expense';
      note: string;
      amount: number;
    }> = [];
    let totalAmt = 0;

    await withTransaction(async () => {
      for (const item of intent.items) {
        const preferredAccId = !item.account
          ? await merchantRuleRepo.getPreferredAccountForMerchant(item.note, item.type)
          : null;
        const targetAcc =
          item.account ||
          (preferredAccId ? accounts.find((a) => a.id === preferredAccId) : undefined) ||
          defaultAccount;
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
          `• ${item.type === 'income' ? '+' : '-'}${fmt(item.amount)} ${item.note} (${targetAcc.name} • ${catLabel})`
        );
      }
    });

    if (txIds.length === 1 && resolvedMeta.length === 1) {
      const first = resolvedMeta[0];
      botText = i18n.t('chat.loggedSingle', {
        type: first.type === 'income' ? i18n.t('common.income') : i18n.t('common.expense'),
        note: first.note,
        amount: fmt(first.amount),
        account: first.accountName,
        category: first.categoryLabel,
      });
    } else {
      botText = `${i18n.t('chat.loggedMulti', {
        count: txIds.length,
        total: fmt(totalAmt),
      })}\n${summaries.join('\n')}`;
    }

    // Append inline 80% / >100% budget warnings for logged expenses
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
      const allNodes = budgetTree.flatMap((p) => [p, ...(p.children || [])]);
      const warnings: string[] = [];
      for (const b of allNodes) {
        if (!expenseTargets.has(b.category_id) || b.amount <= 0) continue;
        const spent = b.spent || 0;
        const pct = (spent / b.amount) * 100;
        if (pct >= 80) {
          const label = b.parent_name
            ? `${b.parent_name} › ${b.category_name}`
            : (b.category_name || '—');
          const tag = pct > 100 ? i18n.t('chat.budgetExceeded') : i18n.t('chat.budgetWarning');
          warnings.push(`⚠️ ${tag} ${label}: ${pct.toFixed(0)}% (${fmt(spent)} / ${fmt(b.amount)})`);
        }
      }
      if (warnings.length > 0) {
        botText += `\n${warnings.join('\n')}`;
      }
    }
  }

  await chatMessageRepo.add('bot', botText, txIds);
  refreshMainWidget();
  refreshChatWidget();
  return { ok: txIds.length > 0, reply: botText };
}

export async function quickChatHeadlessTask(taskData?: {
  requestId?: string;
  text?: string;
}): Promise<void> {
  const requestId = taskData?.requestId;
  const text = taskData?.text || '';
  const native = NativeModules.QuickChat;

  try {
    const result = await processQuickChatMessage(text);
    if (requestId && native?.deliverResult) {
      native.deliverResult(requestId, result.ok, result.reply);
    }
  } catch (e: any) {
    if (requestId && native?.deliverResult) {
      native.deliverResult(requestId, false, e?.message || 'Failed to save transaction.');
    }
  }
}
