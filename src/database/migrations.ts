import { executeSql, fetchAll, fetchOne, withTransaction } from './db';
import { bumpDbRevision } from './dbRevision';

// DB versioning
const DB_VERSION = 5;

export const initDb = async (): Promise<void> => {
  console.log('Initializing database...');
  
  // Create settings table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT
    );
  `);

  // Create accounts table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      balance REAL DEFAULT 0,
      is_default INTEGER DEFAULT 0
    );
  `);

  // Create categories table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      type TEXT NOT NULL,
      is_default INTEGER DEFAULT 0,
      parent_id INTEGER REFERENCES categories (id)
    );
  `);

  // Create transactions table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      category_id INTEGER NOT NULL,
      account_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      note TEXT,
      created_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id),
      FOREIGN KEY (account_id) REFERENCES accounts (id)
    );
  `);

  // Create budgets table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category_id INTEGER NOT NULL,
      amount REAL NOT NULL,
      month INTEGER NOT NULL,
      year INTEGER NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id),
      UNIQUE(category_id, month, year)
    );
  `);

  // Create quick_buttons table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS quick_buttons (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      amount REAL NOT NULL,
      type TEXT NOT NULL,
      category_id INTEGER NOT NULL,
      icon TEXT NOT NULL,
      color TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    );
  `);

  // Create pending_transactions table for Notification Auto-Sync
  await executeSql(`
    CREATE TABLE IF NOT EXISTS pending_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      notif_hash TEXT UNIQUE NOT NULL,
      source_app TEXT NOT NULL,
      package_name TEXT NOT NULL,
      type TEXT NOT NULL,
      amount REAL NOT NULL,
      merchant TEXT NOT NULL DEFAULT '',
      raw_title TEXT NOT NULL DEFAULT '',
      raw_text TEXT NOT NULL DEFAULT '',
      suggested_account_id INTEGER,
      suggested_category_id INTEGER,
      date TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at TEXT NOT NULL,
      FOREIGN KEY (suggested_account_id) REFERENCES accounts (id),
      FOREIGN KEY (suggested_category_id) REFERENCES categories (id)
    );
  `);
  
  // Create merchant -> category learning rules table
  await executeSql(`
    CREATE TABLE IF NOT EXISTS merchant_category_rules (
      merchant_key TEXT PRIMARY KEY,
      category_id INTEGER NOT NULL,
      type TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      FOREIGN KEY (category_id) REFERENCES categories (id)
    );
  `);

  // Create chat_messages table for Chat Quick-Entry history
  await executeSql(`
    CREATE TABLE IF NOT EXISTS chat_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      sender TEXT NOT NULL,
      text TEXT NOT NULL,
      tx_ids_json TEXT,
      is_undone INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL
    );
  `);

  // Create indexes for faster lookups
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_account_id ON transactions(account_id);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_category_id ON transactions(category_id);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_type_date ON transactions(type, date);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_transactions_acc_amt_date ON transactions(account_id, amount, date);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_budgets_year_month ON budgets(year, month);`);
  await executeSql(`CREATE INDEX IF NOT EXISTS idx_pending_transactions_status ON pending_transactions(status);`);
  
  await runMigrations();
  await seedInitialData();
  
  console.log('Database initialized successfully');
};

const runMigrations = async (): Promise<void> => {
  const versionRow = await fetchOne<{ value: string }>(
    `SELECT value FROM settings WHERE key = 'version'`
  );
  const currentVersion = versionRow ? parseInt(versionRow.value, 10) || 1 : 1;

  if (currentVersion < 2) {
    // Remap references before deleting duplicate rows so nothing is orphaned
    await cleanupDuplicates();
    await executeSql(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('version', ?)`,
      [DB_VERSION.toString()]
    );
  }

  if (currentVersion < 3) {
    await executeSql(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('version', ?)`,
      [DB_VERSION.toString()]
    );
  }

  if (currentVersion < 4) {
    await executeSql(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('version', ?)`,
      [DB_VERSION.toString()]
    );
  }

  if (currentVersion < 5) {
    const cols = await fetchAll<{ name: string }>(`PRAGMA table_info(categories)`);
    const hasParentId = cols.some((c) => c.name === 'parent_id');
    if (!hasParentId) {
      await executeSql(
        `ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories (id)`
      );
    }
    await executeSql(
      `INSERT OR REPLACE INTO settings (key, value) VALUES ('version', ?)`,
      [DB_VERSION.toString()]
    );
  }

  await executeSql(`CREATE INDEX IF NOT EXISTS idx_categories_parent_id ON categories(parent_id);`);

  // Ensure that balances in accounts perfectly mirror the sums of all related transactions
  await recalculateBalances();
};

const recalculateBalances = async (): Promise<void> => {
  await executeSql(`
    UPDATE accounts 
    SET balance = (
      SELECT 
        COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) -
        COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0)
      FROM transactions 
      WHERE account_id = accounts.id
    )
  `);
};

// Remove duplicate rows safely by remapping references to the kept MIN(id) first
const cleanupDuplicates = async (): Promise<void> => {
  await withTransaction(async () => {
    // Remap account references to the canonical MIN(id) per (name, type)
    await executeSql(`
      UPDATE transactions
      SET account_id = (
        SELECT MIN(a2.id)
        FROM accounts a1
        JOIN accounts a2 ON a1.name = a2.name AND a1.type = a2.type
        WHERE a1.id = transactions.account_id
      )
      WHERE account_id IN (
        SELECT id FROM accounts WHERE id NOT IN (SELECT MIN(id) FROM accounts GROUP BY name, type)
      )
    `);
    await executeSql(`
      UPDATE pending_transactions
      SET suggested_account_id = (
        SELECT MIN(a2.id)
        FROM accounts a1
        JOIN accounts a2 ON a1.name = a2.name AND a1.type = a2.type
        WHERE a1.id = pending_transactions.suggested_account_id
      )
      WHERE suggested_account_id IN (
        SELECT id FROM accounts WHERE id NOT IN (SELECT MIN(id) FROM accounts GROUP BY name, type)
      )
    `);

    // Deduplicate accounts by name+type
    await executeSql(`
      DELETE FROM accounts
      WHERE id NOT IN (
        SELECT MIN(id) FROM accounts GROUP BY name, type
      )
    `);

    // Remap category references to the canonical MIN(id) per (name, type)
    await executeSql(`
      UPDATE transactions
      SET category_id = (
        SELECT MIN(c2.id)
        FROM categories c1
        JOIN categories c2 ON c1.name = c2.name AND c1.type = c2.type
        WHERE c1.id = transactions.category_id
      )
      WHERE category_id IN (
        SELECT id FROM categories WHERE id NOT IN (SELECT MIN(id) FROM categories GROUP BY name, type)
      )
    `);
    await executeSql(`
      UPDATE quick_buttons
      SET category_id = (
        SELECT MIN(c2.id)
        FROM categories c1
        JOIN categories c2 ON c1.name = c2.name AND c1.type = c2.type
        WHERE c1.id = quick_buttons.category_id
      )
      WHERE category_id IN (
        SELECT id FROM categories WHERE id NOT IN (SELECT MIN(id) FROM categories GROUP BY name, type)
      )
    `);
    await executeSql(`
      UPDATE pending_transactions
      SET suggested_category_id = (
        SELECT MIN(c2.id)
        FROM categories c1
        JOIN categories c2 ON c1.name = c2.name AND c1.type = c2.type
        WHERE c1.id = pending_transactions.suggested_category_id
      )
      WHERE suggested_category_id IN (
        SELECT id FROM categories WHERE id NOT IN (SELECT MIN(id) FROM categories GROUP BY name, type)
      )
    `);
    // Remove duplicate budget rows that would conflict after remapping
    await executeSql(`
      DELETE FROM budgets
      WHERE category_id IN (
        SELECT id FROM categories WHERE id NOT IN (SELECT MIN(id) FROM categories GROUP BY name, type)
      )
    `);

    // Deduplicate categories by name+type
    await executeSql(`
      DELETE FROM categories
      WHERE id NOT IN (
        SELECT MIN(id) FROM categories GROUP BY name, type
      )
    `);
  });
};

const seedInitialData = async (): Promise<void> => {
  // Correctly check if accounts already exist using fetchOne with COUNT
  const accountCount = await fetchOne<{ count: number }>(
    'SELECT COUNT(*) as count FROM accounts'
  );
  
  // Only seed if no accounts exist yet
  if (!accountCount || accountCount.count === 0) {
    // Seed Accounts
    await executeSql(`INSERT INTO accounts (name, type, icon, color, balance, is_default) VALUES 
      ('Tunai', 'cash', 'cash', '#10B981', 0, 1),
      ('BCA', 'bank', 'bank', '#3B82F6', 0, 0),
      ('GoPay', 'ewallet', 'wallet', '#00AED6', 0, 0)
    `);

    // Seed Categories - Income
    const incomeCategories = [
      { name: 'Gaji', icon: 'cash-multiple', color: '#00C897' },
      { name: 'Freelance', icon: 'laptop', color: '#3B82F6' },
      { name: 'Investasi', icon: 'chart-line', color: '#8B5CF6' },
      { name: 'Bonus', icon: 'gift', color: '#F59E0B' },
      { name: 'Lainnya', icon: 'dots-horizontal', color: '#6B7280' },
    ];
    
    for (const cat of incomeCategories) {
      await executeSql(
        `INSERT INTO categories (name, icon, color, type, is_default) VALUES (?, ?, ?, 'income', 1)`,
        [cat.name, cat.icon, cat.color]
      );
    }

    // Seed Categories - Expense
    const expenseCategories = [
      { name: 'Makanan', icon: 'food', color: '#FF6B6B' },
      { name: 'Transport', icon: 'car', color: '#F59E0B' },
      { name: 'Belanja', icon: 'shopping', color: '#EC4899' },
      { name: 'Tagihan', icon: 'receipt', color: '#8B5CF6' },
      { name: 'Hiburan', icon: 'gamepad-variant', color: '#3B82F6' },
      { name: 'Kesehatan', icon: 'medical-bag', color: '#10B981' },
      { name: 'Pendidikan', icon: 'school', color: '#6366F1' },
      { name: 'Lainnya', icon: 'dots-horizontal', color: '#6B7280' },
    ];

    for (const cat of expenseCategories) {
      await executeSql(
        `INSERT INTO categories (name, icon, color, type, is_default) VALUES (?, ?, ?, 'expense', 1)`,
        [cat.name, cat.icon, cat.color]
      );
    }

    // Seed Default Settings
    await executeSql(`INSERT OR REPLACE INTO settings (key, value) VALUES ('currency', 'IDR')`);
    await executeSql(`INSERT OR REPLACE INTO settings (key, value) VALUES ('theme', 'system')`);
    await executeSql(`INSERT OR REPLACE INTO settings (key, value) VALUES ('version', ?)`, [DB_VERSION.toString()]);
    
    console.log('Initial data seeded successfully');
  }
};

// Export for use in Settings reset button
export const resetAllData = async (): Promise<void> => {
  console.log('Resetting all data...');
  await withTransaction(async () => {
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

    // Re-seed fresh data
    await seedInitialData();
  });
  bumpDbRevision();
  console.log('App data has been reset.');
};

