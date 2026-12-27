// ============================================================
// DompetKu - Type Definitions
// ============================================================

export type TransactionType = 'income' | 'expense';
export type AccountType = 'cash' | 'bank' | 'ewallet';
export type ThemeMode = 'light' | 'dark';
export type SyncProvider =
  | 'gopay'
  | 'shopeepay'
  | 'livin'
  | 'jago'
  | 'bca'
  | 'dana'
  | 'ovo'
  | 'seabank'
  | 'brimo'
  | 'wondr';
export type PendingTransactionStatus = 'pending' | 'approved' | 'dismissed';
export type ChatSender = 'user' | 'bot';

export interface ChatMessage {
  id: number;
  sender: ChatSender;
  text: string;
  tx_ids_json: string | null;
  is_undone: number;
  created_at: string;
}

export interface RawNotificationPayload {
  id: string;
  packageName: string;
  title: string;
  text: string;
  timestamp: number;
}

export interface PendingTransaction {
  id: number;
  notif_hash: string;
  source_app: SyncProvider;
  package_name: string;
  type: TransactionType;
  amount: number;
  merchant: string;
  raw_title: string;
  raw_text: string;
  suggested_account_id: number | null;
  suggested_category_id: number | null;
  date: string;
  status: PendingTransactionStatus;
  created_at: string;
  // Joined fields
  account_name?: string | null;
  account_color?: string | null;
  category_name?: string | null;
  category_icon?: string | null;
  category_color?: string | null;
  is_possible_duplicate?: boolean;
}

export interface Account {
  id: number;
  name: string;
  type: AccountType;
  icon: string;
  color: string;
  balance: number;
  is_default: number;
}

export interface Category {
  id: number;
  name: string;
  icon: string;
  color: string;
  type: TransactionType;
  is_default: number;
  parent_id?: number | null;
  // Joined fields
  parent_name?: string | null;
}

export interface Transaction {
  id: number;
  type: TransactionType;
  amount: number;
  category_id: number;
  account_id: number;
  date: string;
  note: string;
  created_at: string;
  // Joined fields
  category_name?: string;
  category_icon?: string;
  category_color?: string;
  parent_category_name?: string | null;
  account_name?: string;
  account_icon?: string;
  account_color?: string;
}

export interface Budget {
  id: number;
  category_id: number;
  amount: number;
  month: number;
  year: number;
  // Joined / computed fields
  category_name?: string;
  category_icon?: string;
  category_color?: string;
  spent?: number;
  parent_id?: number | null;
  parent_name?: string | null;
  is_virtual?: boolean;
  children?: Budget[];
  allocated?: number;
  unallocated?: number;
}

export interface QuickButton {
  id: number;
  name: string;
  amount: number;
  type: TransactionType;
  category_id: number;
  icon: string;
  color: string;
  sort_order: number;
  // Joined fields
  category_name?: string;
}

export interface Setting {
  key: string;
  value: string;
}

export interface MonthlyStats {
  month: number;
  year: number;
  income: number;
  expense: number;
}

export interface CategoryStats {
  category_id: number;
  category_name: string;
  category_icon: string;
  category_color: string;
  total: number;
  percentage: number;
}

export interface AccountStats {
  account_id: number;
  account_name: string;
  account_type: AccountType;
  account_icon: string;
  account_color: string;
  balance: number;
  income: number;
  expense: number;
}
