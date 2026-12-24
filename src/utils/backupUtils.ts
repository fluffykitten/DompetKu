import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
import { Alert } from 'react-native';
import i18n from '../i18n';

import { fetchAll, executeSql, withTransaction } from '../database/db';
import { bumpDbRevision } from '../database/dbRevision';
import { refreshChatWidget, refreshMainWidget } from '../widgets/WidgetTaskHandler';

// ============================================================
// Backup & Restore Utilities
// ============================================================

interface BackupData {
  version: number;
  createdAt: string;
  app: string;
  tables: {
    accounts: any[];
    categories: any[];
    transactions: any[];
    budgets: any[];
    quick_buttons: any[];
    settings: any[];
    merchant_category_rules?: any[];
    chat_messages?: any[];
  };
}

const BACKUP_VERSION = 3;

/**
 * Export seluruh data database ke file JSON dan share
 */
export const backupData = async (): Promise<boolean> => {
  try {
    // Query semua data dari setiap tabel
    const [
      accounts,
      categories,
      transactions,
      budgets,
      quickButtons,
      settings,
      merchantRules,
      chatMessages,
    ] = await Promise.all([
      fetchAll('SELECT * FROM accounts'),
      fetchAll('SELECT * FROM categories'),
      fetchAll('SELECT * FROM transactions'),
      fetchAll('SELECT * FROM budgets'),
      fetchAll('SELECT * FROM quick_buttons'),
      fetchAll('SELECT * FROM settings'),
      fetchAll('SELECT * FROM merchant_category_rules'),
      fetchAll('SELECT * FROM chat_messages'),
    ]);

    const backup: BackupData = {
      version: BACKUP_VERSION,
      createdAt: new Date().toISOString(),
      app: 'DompetKu',
      tables: {
        accounts,
        categories,
        transactions,
        budgets,
        quick_buttons: quickButtons,
        settings,
        merchant_category_rules: merchantRules,
        chat_messages: chatMessages,
      },
    };

    const jsonStr = JSON.stringify(backup, null, 2);

    // Tulis file
    const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const fileName = `DompetKu_Backup_${timestamp}.json`;
    const file = new File(Paths.cache, fileName);
    file.write(jsonStr);

    // Share
    const isSharingAvailable = await Sharing.isAvailableAsync();
    if (isSharingAvailable) {
      await Sharing.shareAsync(file.uri, {
        mimeType: 'application/json',
        dialogTitle: i18n.t('settings.backupData', {defaultValue: 'Simpan Backup DompetKu'}),
      });
    } else {
      Alert.alert(i18n.t('common.success'), i18n.t('settings.backupDataDesc', {defaultValue: 'File backup berhasil dibuat.'}));
    }

    return true;
  } catch (error) {
    console.error('Backup Error:', error);
    Alert.alert(i18n.t('common.error'), i18n.t('settings.backupDataDesc') + ': ' + String(error));
    return false;
  }
};

/**
 * Restore data dari file JSON backup
 */
export const restoreData = async (): Promise<boolean> => {
  try {
    // Buka file picker (include fallback MIME types so Android managers don't grey out .json)
    const result = await DocumentPicker.getDocumentAsync({
      type: ['application/json', 'text/plain', '*/*'],
      copyToCacheDirectory: true,
    });

    if (result.canceled || !result.assets || result.assets.length === 0) {
      return false;
    }

    const asset = result.assets[0];
    
    // Baca file
    const file = new File(asset.uri);
    const jsonStr = await file.text();

    // Parse & validasi
    let backup: BackupData;
    try {
      backup = JSON.parse(jsonStr);
    } catch {
      Alert.alert(i18n.t('common.error'), i18n.t('settings.invalidBackupFile'));
      return false;
    }

    // Validasi struktur
    if (!backup || backup.app !== 'DompetKu' || !backup.tables || typeof backup.tables !== 'object') {
      Alert.alert(i18n.t('common.error'), i18n.t('settings.invalidBackupFile'));
      return false;
    }

    if (
      !Array.isArray(backup.tables.accounts) ||
      !Array.isArray(backup.tables.categories) ||
      !Array.isArray(backup.tables.transactions)
    ) {
      Alert.alert(i18n.t('common.error'), i18n.t('settings.invalidBackupFile'));
      return false;
    }

    // Konfirmasi user
    return new Promise((resolve) => {
      const locale = i18n.language === 'id' ? 'id-ID' : 'en-US';
      const backupDate = backup.createdAt
        ? new Date(backup.createdAt).toLocaleDateString(locale, {
            day: 'numeric', month: 'long', year: 'numeric',
            hour: '2-digit', minute: '2-digit',
          })
        : i18n.t('common.unknown');

      const totalTx = backup.tables.transactions.length;
      const totalAcc = backup.tables.accounts.length;

      Alert.alert(
        i18n.t('settings.restoreData'),
        `${i18n.t('settings.backupFrom')}: ${backupDate}\n\n` +
        `• ${totalAcc} ${i18n.t('common.account')}\n` +
        `• ${totalTx} ${i18n.t('transactions.title')}\n\n` +
        `⚠️ ${i18n.t('settings.resetConfirmWarning')}`,
        [
          { text: i18n.t('common.cancel'), style: 'cancel', onPress: () => resolve(false) },
          {
            text: i18n.t('common.yes'),
            style: 'destructive',
            onPress: async () => {
              try {
                await performRestore(backup);
                Alert.alert(i18n.t('common.success'), i18n.t('settings.restoreSuccess'));
                resolve(true);
              } catch (err) {
                console.error('Restore Error:', err);
                Alert.alert(i18n.t('common.error'), String(err));
                resolve(false);
              }
            },
          },
        ]
      );
    });
  } catch (error) {
    console.error('Restore Error:', error);
    Alert.alert(i18n.t('common.error'), String(error));
    return false;
  }
};

/**
 * Lakukan restore data dari backup object (internal)
 */
const performRestore = async (backup: BackupData): Promise<void> => {
  await withTransaction(async () => {
    // 1. Delete existing data in FK-safe order
    await executeSql('DELETE FROM chat_messages');
    await executeSql('DELETE FROM merchant_category_rules');
    await executeSql('DELETE FROM pending_transactions');
    await executeSql('DELETE FROM quick_buttons');
    await executeSql('DELETE FROM budgets');
    await executeSql('DELETE FROM transactions');
    await executeSql('DELETE FROM categories');
    await executeSql('DELETE FROM accounts');
    await executeSql('DELETE FROM settings');

    // Reset auto-increment counters
    await executeSql("DELETE FROM sqlite_sequence WHERE name IN ('accounts','categories','transactions','budgets','quick_buttons','pending_transactions','chat_messages')");

    // 2. Insert data from backup
    for (const acc of backup.tables.accounts) {
      await executeSql(
        `INSERT INTO accounts (id, name, type, icon, color, balance, is_default) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [acc.id, acc.name, acc.type, acc.icon, acc.color, acc.balance, acc.is_default]
      );
    }

    // Insert parent categories before subcategories to satisfy self-referencing FK
    const sortedCategories = [...backup.tables.categories].sort((a, b) => {
      const aChild = a.parent_id != null ? 1 : 0;
      const bChild = b.parent_id != null ? 1 : 0;
      return aChild - bChild;
    });
    for (const cat of sortedCategories) {
      await executeSql(
        `INSERT INTO categories (id, name, icon, color, type, is_default, parent_id) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [cat.id, cat.name, cat.icon, cat.color, cat.type, cat.is_default, cat.parent_id ?? null]
      );
    }

    for (const tx of backup.tables.transactions) {
      await executeSql(
        `INSERT INTO transactions (id, type, amount, category_id, account_id, date, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [tx.id, tx.type, tx.amount, tx.category_id, tx.account_id, tx.date, tx.note, tx.created_at]
      );
    }

    if (Array.isArray(backup.tables.budgets)) {
      for (const b of backup.tables.budgets) {
        await executeSql(
          `INSERT INTO budgets (id, category_id, amount, month, year) VALUES (?, ?, ?, ?, ?)`,
          [b.id, b.category_id, b.amount, b.month, b.year]
        );
      }
    }

    if (Array.isArray(backup.tables.quick_buttons)) {
      for (const qb of backup.tables.quick_buttons) {
        await executeSql(
          `INSERT INTO quick_buttons (id, name, amount, type, category_id, icon, color, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [qb.id, qb.name, qb.amount, qb.type, qb.category_id, qb.icon, qb.color, qb.sort_order]
        );
      }
    }

    if (Array.isArray(backup.tables.merchant_category_rules)) {
      for (const rule of backup.tables.merchant_category_rules) {
        await executeSql(
          `INSERT OR REPLACE INTO merchant_category_rules (merchant_key, category_id, type, updated_at) VALUES (?, ?, ?, ?)`,
          [rule.merchant_key, rule.category_id, rule.type, rule.updated_at]
        );
      }
    }

    if (Array.isArray(backup.tables.chat_messages)) {
      for (const msg of backup.tables.chat_messages) {
        await executeSql(
          `INSERT INTO chat_messages (id, sender, text, tx_ids_json, is_undone, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
          [msg.id, msg.sender, msg.text, msg.tx_ids_json, msg.is_undone ?? 0, msg.created_at]
        );
      }
    }

    if (Array.isArray(backup.tables.settings)) {
      for (const s of backup.tables.settings) {
        await executeSql(
          `INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)`,
          [s.key, s.value]
        );
      }
    }
  });

  bumpDbRevision();
  refreshMainWidget();
  refreshChatWidget();
};
