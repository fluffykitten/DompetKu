import { File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import AsyncStorage from '@react-native-async-storage/async-storage';
import i18n from '../i18n';
import { CurrencySetting, defaultCurrency } from '../context/CurrencyContext';
import { formatCurrencyWithSetting } from './formatCurrency';
import { transactionRepo } from '../database/repositories/transactionRepo';
import { accountRepo } from '../database/repositories/accountRepo';
import { budgetRepo } from '../database/repositories/budgetRepo';
import { Account, Budget, Transaction } from '../types';

export type PdfReportRange =
  | 'this_month'
  | 'last_month'
  | 'last_3_months'
  | 'this_year'
  | 'all_time';

const PROFILE_NAME_KEY = '@dompetku_profile_name';
const CURRENCY_KEY = '@dompetku_currency_setting';

const escapeHtml = (value: string): string =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const getCurrencySetting = async (): Promise<CurrencySetting> => {
  try {
    const saved = await AsyncStorage.getItem(CURRENCY_KEY);
    if (saved) {
      const parsed = JSON.parse(saved);
      if (parsed && typeof parsed === 'object') {
        return { ...defaultCurrency, ...parsed };
      }
    }
  } catch {
    // Fallback to default currency
  }
  return defaultCurrency;
};

const pad2 = (n: number): string => n.toString().padStart(2, '0');

const toDatePrefix = (d: Date): string =>
  `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;

interface RangeWindow {
  startDate: string | null;
  endDate: string | null;
  label: string;
  slug: string;
  budgetMonth: number;
  budgetYear: number;
}

const getRangeWindow = (range: PdfReportRange, now: Date, isId: boolean): RangeWindow => {
  const locale = isId ? 'id-ID' : 'en-US';
  const y = now.getFullYear();
  const m = now.getMonth();

  switch (range) {
    case 'this_month': {
      const start = new Date(y, m, 1);
      const end = new Date(y, m + 1, 0);
      return {
        startDate: toDatePrefix(start),
        endDate: toDatePrefix(end),
        label: start.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
        slug: `${y}-${pad2(m + 1)}`,
        budgetMonth: m + 1,
        budgetYear: y,
      };
    }
    case 'last_month': {
      const start = new Date(y, m - 1, 1);
      const end = new Date(y, m, 0);
      return {
        startDate: toDatePrefix(start),
        endDate: toDatePrefix(end),
        label: start.toLocaleDateString(locale, { month: 'long', year: 'numeric' }),
        slug: `${start.getFullYear()}-${pad2(start.getMonth() + 1)}`,
        budgetMonth: start.getMonth() + 1,
        budgetYear: start.getFullYear(),
      };
    }
    case 'last_3_months': {
      const start = new Date(y, m - 2, 1);
      const end = new Date(y, m + 1, 0);
      const startLbl = start.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
      const endLbl = end.toLocaleDateString(locale, { month: 'short', year: 'numeric' });
      return {
        startDate: toDatePrefix(start),
        endDate: toDatePrefix(end),
        label: `${startLbl} – ${endLbl}`,
        slug: 'last-3-months',
        budgetMonth: m + 1,
        budgetYear: y,
      };
    }
    case 'this_year': {
      return {
        startDate: `${y}-01-01`,
        endDate: `${y}-12-31`,
        label: `${y}`,
        slug: `${y}`,
        budgetMonth: m + 1,
        budgetYear: y,
      };
    }
    case 'all_time':
    default:
      return {
        startDate: null,
        endDate: null,
        label: isId ? 'Semua Waktu' : 'All Time',
        slug: 'all-time',
        budgetMonth: m + 1,
        budgetYear: y,
      };
  }
};

interface CategoryBreakdownItem {
  name: string;
  color: string;
  total: number;
}

const buildCategoryDonutSvg = (
  items: CategoryBreakdownItem[],
  totalExpense: number,
  centerLabel: string,
  centerValue: string
): string => {
  const size = 160;
  const cx = size / 2;
  const cy = size / 2;
  const r = 58;
  const strokeWidth = 22;
  const circumference = 2 * Math.PI * r;

  if (totalExpense <= 0 || items.length === 0) {
    return `
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#E5E7EB" stroke-width="${strokeWidth}" />
        <text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" fill="#9CA3AF" font-family="sans-serif">—</text>
      </svg>
    `;
  }

  let offset = 0;
  const segments = items
    .map((item) => {
      const fraction = Math.max(0, item.total / totalExpense);
      const length = fraction * circumference;
      const seg = `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${escapeHtml(
        item.color || '#6C63FF'
      )}" stroke-width="${strokeWidth}" stroke-dasharray="${length.toFixed(2)} ${circumference.toFixed(
        2
      )}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${cx} ${cy})" />`;
      offset += length;
      return seg;
    })
    .join('\n');

  return `
    <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" xmlns="http://www.w3.org/2000/svg">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="#F3F4F6" stroke-width="${strokeWidth}" />
      ${segments}
      <text x="${cx}" y="${cy - 5}" text-anchor="middle" font-size="9" font-weight="600" fill="#6B7280" font-family="sans-serif" letter-spacing="0.4">${escapeHtml(
        centerLabel.toUpperCase()
      )}</text>
      <text x="${cx}" y="${cy + 12}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#1A1A2E" font-family="sans-serif">${escapeHtml(
        centerValue
      )}</text>
    </svg>
  `;
};

const formatCompact = (value: number): string => {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) return `${(value / 1_000_000_000).toFixed(1)}B`;
  if (abs >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (abs >= 1_000) return `${(value / 1_000).toFixed(0)}K`;
  return value.toFixed(0);
};

interface BuildHtmlArgs {
  isId: boolean;
  locale: string;
  profileName: string;
  windowInfo: RangeWindow;
  generatedAt: Date;
  currency: CurrencySetting;
  totalBalance: number;
  totalIncome: number;
  totalExpense: number;
  accounts: Account[];
  expenseCategories: CategoryBreakdownItem[];
  budgets: Budget[];
  transactions: Transaction[];
}

const buildReportHtml = (args: BuildHtmlArgs): string => {
  const {
    isId,
    locale,
    profileName,
    windowInfo,
    generatedAt,
    currency,
    totalBalance,
    totalIncome,
    totalExpense,
    accounts,
    expenseCategories,
    budgets,
    transactions,
  } = args;

  const fmt = (val: number) => formatCurrencyWithSetting(val, currency);
  const netCashflow = totalIncome - totalExpense;
  const savingsRate =
    totalIncome > 0 ? Math.max(-999, (netCashflow / totalIncome) * 100) : 0;

  const labels = isId
    ? {
        reportTitle: 'Laporan Keuangan',
        preparedFor: 'Disiapkan untuk',
        generatedOn: 'Dibuat pada',
        totalBalance: 'Total Saldo',
        income: 'Pemasukan',
        expense: 'Pengeluaran',
        netCashflow: 'Arus Kas Bersih',
        savingsRate: 'Rasio Tabungan',
        accountsTitle: 'Saldo Akun',
        accountTypes: { cash: 'Tunai', bank: 'Bank', ewallet: 'E-Wallet' },
        categoryTitle: 'Pengeluaran per Kategori',
        noExpenseData: 'Tidak ada pengeluaran pada periode ini.',
        other: 'Lainnya',
        budgetTitle: 'Anggaran vs Realisasi',
        onTrack: 'Aman',
        warning: 'Waspada',
        overBudget: 'Melebihi',
        ledgerTitle: 'Riwayat Transaksi',
        txCount: `${transactions.length} transaksi`,
        noTx: 'Tidak ada transaksi pada periode ini.',
        colDate: 'Tanggal',
        colCategory: 'Kategori',
        colAccount: 'Akun',
        colNote: 'Catatan',
        colAmount: 'Jumlah',
        footerText: 'Dibuat secara otomatis & offline oleh DompetKu',
        total: 'Total',
      }
    : {
        reportTitle: 'Financial Report',
        preparedFor: 'Prepared for',
        generatedOn: 'Generated on',
        totalBalance: 'Total Balance',
        income: 'Income',
        expense: 'Expense',
        netCashflow: 'Net Cashflow',
        savingsRate: 'Savings Rate',
        accountsTitle: 'Account Balances',
        accountTypes: { cash: 'Cash', bank: 'Bank', ewallet: 'E-Wallet' },
        categoryTitle: 'Spending by Category',
        noExpenseData: 'No expenses recorded in this period.',
        other: 'Other',
        budgetTitle: 'Budget vs. Actual',
        onTrack: 'On Track',
        warning: 'Warning',
        overBudget: 'Over Budget',
        ledgerTitle: 'Transaction Ledger',
        txCount: `${transactions.length} transaction${transactions.length === 1 ? '' : 's'}`,
        noTx: 'No transactions recorded in this period.',
        colDate: 'Date',
        colCategory: 'Category',
        colAccount: 'Account',
        colNote: 'Note',
        colAmount: 'Amount',
        footerText: 'Generated locally & offline by DompetKu',
        total: 'Total',
      };

  // Top 6 categories + "Other" bucket for clean donut chart
  let chartItems = expenseCategories;
  if (expenseCategories.length > 6) {
    const top = expenseCategories.slice(0, 6);
    const restTotal = expenseCategories.slice(6).reduce((s, c) => s + c.total, 0);
    chartItems = [...top, { name: labels.other, color: '#9CA3AF', total: restTotal }];
  }

  const donutSvg = buildCategoryDonutSvg(
    chartItems,
    totalExpense,
    labels.total,
    `${currency.symbol} ${formatCompact(totalExpense)}`
  );

  const accountCardsHtml = accounts
    .map((acc) => {
      const typeLabel =
        labels.accountTypes[acc.type as keyof typeof labels.accountTypes] || acc.type;
      return `
        <div class="account-card">
          <div class="account-top">
            <span class="account-dot" style="background:${escapeHtml(acc.color || '#6C63FF')}"></span>
            <span class="account-name">${escapeHtml(acc.name)}</span>
            <span class="account-badge">${escapeHtml(typeLabel)}</span>
          </div>
          <div class="account-balance">${escapeHtml(fmt(acc.balance))}</div>
        </div>
      `;
    })
    .join('\n');

  const categoryRowsHtml =
    expenseCategories.length === 0
      ? `<div class="empty-state">${escapeHtml(labels.noExpenseData)}</div>`
      : chartItems
          .map((item) => {
            const pct = totalExpense > 0 ? (item.total / totalExpense) * 100 : 0;
            return `
              <div class="cat-row">
                <div class="cat-meta">
                  <span class="cat-name">
                    <span class="cat-dot" style="background:${escapeHtml(item.color || '#6C63FF')}"></span>
                    ${escapeHtml(item.name)}
                  </span>
                  <span class="cat-values">
                    <span class="cat-amount">${escapeHtml(fmt(item.total))}</span>
                    <span class="cat-pct">${pct.toFixed(1)}%</span>
                  </span>
                </div>
                <div class="bar-track">
                  <div class="bar-fill" style="width:${Math.min(100, Math.max(2, pct)).toFixed(1)}%;background:${escapeHtml(item.color || '#6C63FF')}"></div>
                </div>
              </div>
            `;
          })
          .join('\n');

  const budgetSectionHtml =
    budgets.length === 0
      ? ''
      : `
        <section class="section">
          <div class="section-header">
            <h2>${escapeHtml(labels.budgetTitle)}</h2>
            <span class="section-meta">${escapeHtml(
              new Date(windowInfo.budgetYear, windowInfo.budgetMonth - 1).toLocaleDateString(
                locale,
                { month: 'long', year: 'numeric' }
              )
            )}</span>
          </div>
          <div class="card budget-grid">
            ${budgets
              .map((b) => {
                const spent = b.spent || 0;
                const limit = b.amount || 0;
                const ratio = limit > 0 ? (spent / limit) * 100 : 0;
                const isOver = spent > limit;
                const isWarn = !isOver && ratio >= 80;
                const statusClass = isOver ? 'status-danger' : isWarn ? 'status-warn' : 'status-ok';
                const statusLabel = isOver
                  ? labels.overBudget
                  : isWarn
                  ? labels.warning
                  : labels.onTrack;
                const barColor = isOver ? '#FF6B6B' : isWarn ? '#F59E0B' : '#00C897';
                return `
                  <div class="budget-item">
                    <div class="budget-top">
                      <span class="budget-name">${escapeHtml(
                        b.parent_name ? `${b.parent_name} › ${b.category_name || '—'}` : (b.category_name || '—')
                      )}</span>
                      <span class="status-pill ${statusClass}">${escapeHtml(statusLabel)}</span>
                    </div>
                    <div class="bar-track" style="margin:6px 0 4px;">
                      <div class="bar-fill" style="width:${Math.min(100, Math.max(0, ratio)).toFixed(1)}%;background:${barColor}"></div>
                    </div>
                    <div class="budget-nums">
                      <span>${escapeHtml(fmt(spent))} / ${escapeHtml(fmt(limit))}</span>
                      <span>${ratio.toFixed(0)}%</span>
                    </div>
                  </div>
                `;
              })
              .join('\n')}
          </div>
        </section>
      `;

  const ledgerRowsHtml =
    transactions.length === 0
      ? `<tr><td colspan="5" class="empty-cell">${escapeHtml(labels.noTx)}</td></tr>`
      : transactions
          .map((tx) => {
            const d = new Date(tx.date);
            const dateStr = Number.isNaN(d.getTime())
              ? tx.date.slice(0, 10)
              : d.toLocaleDateString(locale, { day: '2-digit', month: 'short', year: 'numeric' });
            const isIncome = tx.type === 'income';
            const sign = isIncome ? '+' : '-';
            const catLabel = tx.parent_category_name
              ? `${tx.parent_category_name} › ${tx.category_name || '—'}`
              : (tx.category_name || '—');
            return `
              <tr>
                <td class="col-date">${escapeHtml(dateStr)}</td>
                <td>${escapeHtml(catLabel)}</td>
                <td>${escapeHtml(tx.account_name || '—')}</td>
                <td class="col-note">${escapeHtml(tx.note || '—')}</td>
                <td class="col-amount ${isIncome ? 'amt-in' : 'amt-out'}">${sign} ${escapeHtml(fmt(tx.amount))}</td>
              </tr>
            `;
          })
          .join('\n');

  const generatedStr = generatedAt.toLocaleString(locale, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return `<!DOCTYPE html>
<html lang="${isId ? 'id' : 'en'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style>
    @page {
      size: A4;
      margin: 12mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    body {
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1A1A2E;
      background: #FFFFFF;
      font-size: 11px;
      line-height: 1.45;
    }
    .hero {
      background: linear-gradient(135deg, #6C63FF 0%, #8B85FF 100%);
      color: #FFFFFF;
      border-radius: 16px;
      padding: 22px 24px;
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 16px;
      break-inside: avoid;
    }
    .brand {
      font-size: 11px;
      font-weight: 700;
      letter-spacing: 1.2px;
      text-transform: uppercase;
      opacity: 0.9;
      margin-bottom: 4px;
    }
    .hero h1 {
      margin: 0 0 6px;
      font-size: 24px;
      font-weight: 800;
      letter-spacing: -0.3px;
    }
    .hero-sub {
      font-size: 11.5px;
      opacity: 0.92;
    }
    .hero-right {
      text-align: right;
    }
    .range-pill {
      display: inline-block;
      background: rgba(255, 255, 255, 0.22);
      border: 1px solid rgba(255, 255, 255, 0.35);
      padding: 5px 12px;
      border-radius: 999px;
      font-size: 11px;
      font-weight: 700;
      margin-bottom: 8px;
    }
    .hero-date {
      font-size: 10px;
      opacity: 0.85;
    }
    .kpi-grid {
      display: flex;
      gap: 10px;
      margin-bottom: 18px;
      break-inside: avoid;
    }
    .kpi-card {
      flex: 1;
      background: #F8F9FE;
      border: 1px solid #E5E7EB;
      border-radius: 12px;
      padding: 12px 14px;
    }
    .kpi-label {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      color: #6B7280;
      margin-bottom: 6px;
    }
    .kpi-value {
      font-size: 14.5px;
      font-weight: 800;
      font-variant-numeric: tabular-nums;
      color: #1A1A2E;
      word-break: break-word;
    }
    .kpi-sub {
      font-size: 9.5px;
      color: #6B7280;
      margin-top: 3px;
      font-variant-numeric: tabular-nums;
    }
    .kpi-income { color: #00A87E; }
    .kpi-expense { color: #E85555; }
    .kpi-primary { color: #5A52E0; }
    .section {
      margin-bottom: 18px;
    }
    .section-header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      margin-bottom: 8px;
    }
    .section-header h2 {
      margin: 0;
      font-size: 13.5px;
      font-weight: 800;
      color: #1A1A2E;
      letter-spacing: -0.2px;
    }
    .section-meta {
      font-size: 10px;
      color: #6B7280;
      font-weight: 600;
    }
    .card {
      background: #FFFFFF;
      border: 1px solid #E5E7EB;
      border-radius: 12px;
      padding: 14px;
      break-inside: avoid;
    }
    .accounts-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
    }
    .account-card {
      width: calc(50% - 5px);
      background: #F8F9FE;
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      padding: 10px 12px;
      break-inside: avoid;
    }
    .account-top {
      display: flex;
      align-items: center;
      gap: 6px;
      margin-bottom: 4px;
    }
    .account-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      flex-shrink: 0;
    }
    .account-name {
      font-size: 11px;
      font-weight: 700;
      color: #1A1A2E;
      flex: 1;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    .account-badge {
      font-size: 8.5px;
      font-weight: 700;
      text-transform: uppercase;
      color: #6B7280;
      background: #E5E7EB;
      padding: 2px 6px;
      border-radius: 999px;
    }
    .account-balance {
      font-size: 13px;
      font-weight: 800;
      color: #1A1A2E;
      font-variant-numeric: tabular-nums;
      padding-left: 14px;
    }
    .cat-layout {
      display: flex;
      align-items: center;
      gap: 20px;
    }
    .cat-chart {
      flex-shrink: 0;
      display: flex;
      justify-content: center;
      align-items: center;
    }
    .cat-list {
      flex: 1;
      min-width: 0;
    }
    .cat-row {
      margin-bottom: 8px;
    }
    .cat-row:last-child {
      margin-bottom: 0;
    }
    .cat-meta {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 3px;
      gap: 8px;
    }
    .cat-name {
      display: flex;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      font-size: 10.5px;
      color: #1A1A2E;
    }
    .cat-dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      display: inline-block;
    }
    .cat-values {
      display: flex;
      align-items: center;
      gap: 8px;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }
    .cat-amount {
      font-weight: 700;
      font-size: 10.5px;
      color: #1A1A2E;
    }
    .cat-pct {
      font-size: 9.5px;
      color: #6B7280;
      min-width: 34px;
      text-align: right;
    }
    .bar-track {
      height: 6px;
      background: #F3F4F6;
      border-radius: 999px;
      overflow: hidden;
    }
    .bar-fill {
      height: 100%;
      border-radius: 999px;
    }
    .budget-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
    }
    .budget-item {
      width: calc(50% - 6px);
      break-inside: avoid;
    }
    .budget-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }
    .budget-name {
      font-weight: 700;
      font-size: 10.5px;
      color: #1A1A2E;
    }
    .status-pill {
      font-size: 8.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 999px;
    }
    .status-ok { background: #E8FFF8; color: #00A87E; }
    .status-warn { background: #FEF3C7; color: #B45309; }
    .status-danger { background: #FFF0F0; color: #E85555; }
    .budget-nums {
      display: flex;
      justify-content: space-between;
      font-size: 9.5px;
      color: #6B7280;
      font-variant-numeric: tabular-nums;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 10px;
      border: 1px solid #E5E7EB;
      border-radius: 10px;
      overflow: hidden;
    }
    thead {
      display: table-header-group;
      background: #F3F4F6;
    }
    th {
      text-align: left;
      padding: 8px 10px;
      font-size: 9px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      color: #6B7280;
      border-bottom: 1px solid #E5E7EB;
    }
    th.col-amount {
      text-align: right;
    }
    tbody tr {
      break-inside: avoid;
      border-bottom: 1px solid #F3F4F6;
    }
    tbody tr:nth-child(even) {
      background: #FAFAFD;
    }
    td {
      padding: 7px 10px;
      vertical-align: top;
      color: #1A1A2E;
    }
    .col-date {
      white-space: nowrap;
      color: #6B7280;
      font-variant-numeric: tabular-nums;
    }
    .col-note {
      color: #4B5563;
      max-width: 180px;
      word-break: break-word;
    }
    .col-amount {
      text-align: right;
      font-weight: 700;
      white-space: nowrap;
      font-variant-numeric: tabular-nums;
    }
    .amt-in { color: #00A87E; }
    .amt-out { color: #E85555; }
    .empty-state, .empty-cell {
      text-align: center;
      color: #9CA3AF;
      padding: 16px;
      font-style: italic;
    }
    .footer {
      margin-top: 20px;
      padding-top: 10px;
      border-top: 1px solid #E5E7EB;
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #9CA3AF;
    }
  </style>
</head>
<body>
  <header class="hero">
    <div>
      <div class="brand">DOMPETKU</div>
      <h1>${escapeHtml(labels.reportTitle)}</h1>
      ${
        profileName
          ? `<div class="hero-sub">${escapeHtml(labels.preparedFor)} <strong>${escapeHtml(profileName)}</strong></div>`
          : ''
      }
    </div>
    <div class="hero-right">
      <div class="range-pill">${escapeHtml(windowInfo.label)}</div>
      <div class="hero-date">${escapeHtml(labels.generatedOn)}<br/>${escapeHtml(generatedStr)}</div>
    </div>
  </header>

  <div class="kpi-grid">
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(labels.totalBalance)}</div>
      <div class="kpi-value kpi-primary">${escapeHtml(fmt(totalBalance))}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(labels.income)}</div>
      <div class="kpi-value kpi-income">+ ${escapeHtml(fmt(totalIncome))}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(labels.expense)}</div>
      <div class="kpi-value kpi-expense">- ${escapeHtml(fmt(totalExpense))}</div>
    </div>
    <div class="kpi-card">
      <div class="kpi-label">${escapeHtml(labels.netCashflow)}</div>
      <div class="kpi-value ${netCashflow >= 0 ? 'kpi-income' : 'kpi-expense'}">${netCashflow >= 0 ? '+' : '-'} ${escapeHtml(fmt(Math.abs(netCashflow)))}</div>
      <div class="kpi-sub">${escapeHtml(labels.savingsRate)}: ${savingsRate.toFixed(1)}%</div>
    </div>
  </div>

  <section class="section">
    <div class="section-header">
      <h2>${escapeHtml(labels.accountsTitle)}</h2>
      <span class="section-meta">${accounts.length}</span>
    </div>
    <div class="accounts-grid">
      ${accountCardsHtml}
    </div>
  </section>

  <section class="section">
    <div class="section-header">
      <h2>${escapeHtml(labels.categoryTitle)}</h2>
      <span class="section-meta">${escapeHtml(fmt(totalExpense))}</span>
    </div>
    <div class="card">
      <div class="cat-layout">
        <div class="cat-chart">${donutSvg}</div>
        <div class="cat-list">${categoryRowsHtml}</div>
      </div>
    </div>
  </section>

  ${budgetSectionHtml}

  <section class="section">
    <div class="section-header">
      <h2>${escapeHtml(labels.ledgerTitle)}</h2>
      <span class="section-meta">${escapeHtml(labels.txCount)}</span>
    </div>
    <table>
      <thead>
        <tr>
          <th>${escapeHtml(labels.colDate)}</th>
          <th>${escapeHtml(labels.colCategory)}</th>
          <th>${escapeHtml(labels.colAccount)}</th>
          <th>${escapeHtml(labels.colNote)}</th>
          <th class="col-amount">${escapeHtml(labels.colAmount)}</th>
        </tr>
      </thead>
      <tbody>
        ${ledgerRowsHtml}
      </tbody>
    </table>
  </section>

  <footer class="footer">
    <span>${escapeHtml(labels.footerText)}</span>
    <span>DompetKu • ${escapeHtml(windowInfo.label)}</span>
  </footer>
</body>
</html>`;
};

export const exportToPdf = async (
  range: PdfReportRange = 'this_month'
): Promise<void> => {
  const now = new Date();
  const isId = i18n.language === 'id';
  const locale = isId ? 'id-ID' : 'en-US';
  const windowInfo = getRangeWindow(range, now, isId);

  const [allTx, accounts, budgets, currency, profileNameRaw] = await Promise.all([
    transactionRepo.getAll(100000, 0),
    accountRepo.getAll(),
    budgetRepo.getByMonth(windowInfo.budgetMonth, windowInfo.budgetYear),
    getCurrencySetting(),
    AsyncStorage.getItem(PROFILE_NAME_KEY).catch(() => null),
  ]);

  const transactions = allTx.filter((tx) => {
    const day = tx.date.slice(0, 10);
    if (windowInfo.startDate && day < windowInfo.startDate) return false;
    if (windowInfo.endDate && day > windowInfo.endDate) return false;
    return true;
  });

  const totalBalance = accounts.reduce((sum, a) => sum + a.balance, 0);
  const totalIncome = transactions
    .filter((tx) => tx.type === 'income')
    .reduce((sum, tx) => sum + tx.amount, 0);
  const totalExpense = transactions
    .filter((tx) => tx.type === 'expense')
    .reduce((sum, tx) => sum + tx.amount, 0);

  const catMap = new Map<string, CategoryBreakdownItem>();
  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    // Roll up subcategory expenses into their parent category for a clean donut chart
    const name = tx.parent_category_name || tx.category_name || (isId ? 'Lainnya' : 'Other');
    const existing = catMap.get(name);
    if (existing) {
      existing.total += tx.amount;
    } else {
      catMap.set(name, {
        name,
        color: tx.category_color || '#6C63FF',
        total: tx.amount,
      });
    }
  }
  const expenseCategories = Array.from(catMap.values()).sort((a, b) => b.total - a.total);

  const html = buildReportHtml({
    isId,
    locale,
    profileName: (profileNameRaw || '').trim(),
    windowInfo,
    generatedAt: now,
    currency,
    totalBalance,
    totalIncome,
    totalExpense,
    accounts,
    expenseCategories,
    budgets,
    transactions,
  });

  const { uri } = await Print.printToFileAsync({ html, base64: false });

  let shareUri = uri;
  try {
    const stamp = toDatePrefix(now);
    const targetFile = new File(Paths.cache, `DompetKu_Report_${windowInfo.slug}_${stamp}.pdf`);
    if (targetFile.exists) {
      targetFile.delete();
    }
    const generatedFile = new File(uri);
    generatedFile.copy(targetFile);
    shareUri = targetFile.uri;
  } catch {
    // Fall back to original expo-print URI if rename/copy fails
  }

  await Sharing.shareAsync(shareUri, {
    mimeType: 'application/pdf',
    dialogTitle: i18n.t('pdf.shareTitle'),
    UTI: 'com.adobe.pdf',
  });
};
