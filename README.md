<div align="center">
  <img src="https://img.icons8.com/clouds/200/wallet.png" alt="DompetKu Logo" width="120" />
  <h1>DompetKu 💸</h1>
  <p><strong>A stunning, modern, and privacy-first personal finance tracking application built with React Native (Expo).</strong></p>
</div>

---

DompetKu (My Wallet) helps you manage your income, track your daily expenses, and achieve your financial goals with an incredibly intuitive and gorgeous UI. Because it relies heavily on local SQLite databases, your financial data remains completely yours—no internet required.

![React Native](https://img.shields.io/badge/react_native-%2320232a.svg?style=for-the-badge&logo=react&logoColor=%2361DAFB)
![Expo](https://img.shields.io/badge/expo-1C1E24?style=for-the-badge&logo=expo&logoColor=#D04A37)
![SQLite](https://img.shields.io/badge/sqlite-%2307405e.svg?style=for-the-badge&logo=sqlite&logoColor=white)

## ✨ Features

- 🧠 **Intelligent Dashboard**: View your remaining monthly budget, quick actions, and time-based dynamic greetings at a glance.
- 🧮 **In-App Calculator**: Fast pop-up native calculator seamlessly integrated into all amount inputs for quick math.
- 💵 **Dynamic Currency Engine**: Full support for real-time customizable currencies, including symbols, positioning, and decimal separators across the entire app.
- 🌍 **Multi-Language Support**: Fully localized in English and Indonesian (Bahasa Indonesia).
- 🔒 **Biometric Security**: Keep your financials private with Face ID / Fingerprint App Lock with a 1-minute grace period for seamless app switching.
- 📊 **Advanced Excel Export**: Generate drop-dead gorgeous `.xlsx` files to your device containing your entire transaction history, balance sheets, and categorical pivot summaries in seconds.
- 📄 **Modern PDF Financial Report**: Export sleek A4 PDF statements with a selectable date range (This Month, Last Month, Last 3 Months, This Year, All Time), purple gradient header, KPIs, inline SVG donut chart, Account Balances, Budget vs. Actual, and Transaction Ledger.
- 🎯 **Visual Budgeting**: Set categorized monthly budgets and watch your progress visually via dynamic bars.
- 📱 **Android Home Screen Widget**: Customizable OS-level widget showing balance, quick action buttons, and recent transactions—with dark mode and multi-language support.
- 💾 **100% Offline & Private**: Data is secured strictly to your local storage. Cloud-free by design with full Backup & Restore JSON capabilities natively.
- 🔔 **Android Notification Auto-Sync**: Automatically detect GoPay, ShopeePay, Livin' by Mandiri, and Bank Jago / Jago Syariah transactions locally on-device with a Pending Transactions review inbox and built-in notification simulator.
- 💬 **Chat Quick-Entry**: Offline conversational entry supporting Indonesian/English shorthand amounts (`25k`, `1.5jt`, `Rp50.000`), multi-item messages, transfers, relative dates, balance/monthly queries, persistent chat history, and 1-tap Edit/Undo.
- 🔄 **In-App Auto-Updater**: Checks GitHub Releases for newer APKs automatically every 24h (or manually from Settings), displays release notes, downloads with live progress, and launches Android's native installer in-place.
- 🧙‍♂️ **First-Time Wizard**: Seamless onboarding flow providing default financial accounts (Cash, Bank) and basic categories you can configure at launch.

## 📜 Changelog

### v2.6.1
- **Fix**: Fixed Bottom Navbar icons being squeezed out of view on Android (`tabBarIconStyle` + fixed centered `48×28` pill) and fixed Transactions Quick Filter Chips collapsing vertically (`height: 44` container).
- **UX & UI**: Added localized **Compact Large Currency Formatting** (`Rp 1,5 jt` / `Rp 1.5M`, `Rp 2,3 M` / `Rp 2.3B` for amounts `≥ 1,000,000`) on tight summary cards (`BalanceCard` income/expense pills, Dashboard Account Strip, Statistics summary & account cards); added top-right **Settings gear** header buttons to **Transactions** and **Budget** tabs; and upgraded **CalculatorModal** to a modern Accent-themed bottom sheet with `%` percentage math (`100.000 - 15%`), long-press Backspace to clear all, and bottom safe-area padding above Android's 3-button nav bar.

### v2.6.0
- **UI Overhaul**: Custom **Accent Color Picker** in Settings (Purple, Emerald, Ocean Blue, Rose, Amber) synced live across the app & all 3 Android home screen widgets; **Crisp Slate Dark** palette (`#0B0D14` / `#141824` / `#232A3E`); flat `1px` hairline-bordered cards replacing heavy elevation shadows across Dashboard, Budget, Statistics, ChartCard, and Categories; pill active indicator in Bottom Navbar; glass-pill `BalanceCard` with decorative circles; bordered Account Strip cards with icons; and `HH:mm` bubble timestamps + pill input bar in Chat.
- **UX Upgrades (`TransactionsScreen`)**: Quick Filter Chips (`All | Expense | Income`) + removable active Account/Category pills + `Clear` pill; Swipe Right to **Duplicate** (opens `AddTransaction` pre-filled with Today's date) and Swipe Left to **Delete** with a 5-second floating **Undo Snackbar** (deferred DB delete).
- **Categories**: Expanded Category Icon Picker to **67 curated icons** across 6 themes with real-time bilingual (EN/ID) keyword search.

### v2.5.0
- **Feature**: **Subcategories & Hybrid Budgets** (DB schema v5 `parent_id`, Backup v3) — 1-level subcategories under any category, expandable parent budget cards with explicit cap + allocated/unallocated splits or auto-sum rollups, hierarchical `CategoryPicker`, parent-level rollups in Statistics & PDF charts, and `Parent › Subcategory` labels in ledgers.
- **Feature**: **Budget-Aware Chat & Help Guide** — supports `parent/sub`, `#tag`, and smart subcategory auto-matching, budget queries (`budget?`, `sisa tagihan?`), inline 80%/100% budget warnings on logged expenses, plus a `?` header button opening a read-only Chat Commands reference sheet.
- **Feature**: **2×1 Quick Chat Pill Widget & Floating Popup** (`DompetKuQuickChatWidget` + `QuickChatActivity.kt` + Headless JS task) — log transactions directly from a floating translucent popup over your home screen without opening the main app.
- **UX & Fixes**: Rearranged bottom navbar to **Dashboard | Transactions | Chat | Statistics | Budget** with Settings moved to a top-right gear icon on Dashboard and Categories beside Transfer; synced Balance Privacy across Dashboard Account Strip, Accounts, and Statistics; fixed `"Today"` text clipping and removed the duplicate Chat FAB on Transactions.

### v2.4.0
- **Feature**: Sleek Modern Fintech **PDF Financial Report** (`expo-print`) with date range picker (This Month, Last Month, Last 3 Months, This Year, All Time), inline SVG donut chart, KPIs, Account Balances, Budget vs. Actual, and Transaction Ledger — accessible from **Settings** and **Statistics**.
- **Performance (FPS)**: Instant 1-frame tab switching via `dbRevision` dirty-flag caching and attached tabs (`detachInactiveScreens={false}` + `freezeOnBlur`), Android GPU texture caching for SVG charts (`renderToHardwareTextureAndroid`), native Android stack transitions, and removed `adjustsFontSizeToFit` / per-row `overflow: 'hidden'` layout churn.
- **Fixes**: Fixed Backup/Restore FK crash (`merchant_category_rules`) and bumped Backup v2 to include merchant rules & chat history; fixed `budgetRepo.getByMonth` leaking `amount = 0` tombstones + added read-only category & Delete button in Budget edit; fixed 6-Month Trend chart dropping Expense + parallelized Statistics SQL queries + added Month Summary row; fixed Dashboard widget Balance Privacy, System Dark Mode, live transaction/settings refresh, and full-card tap; hardened `App.tsx` with Error Boundary, `SafeAreaProvider`, DB retry screen, and unmount guard.

### v2.3.0
- **Feature**: **In-App GitHub Releases Auto-Updater** for Android (`plugins/withAppUpdater.js`, `AppUpdaterModule.kt`, `appUpdateService.ts`, `UpdateModal.tsx`) — checks GitHub Releases automatically every 24h and manually via **Settings → Check for Updates**, shows release notes and APK size, downloads in-app with live progress bar, prompts for Unknown Sources permission if needed, and launches Android's native installer via `FileProvider`.

### v2.2.0
- **Feature**: Standalone **DompetKu Chat** Android home screen widget (`DompetKuChatWidget`, 4×2 default, resizable to 4×1) showing the last 2 bot confirmation replies, 1-tap auto-focus deep link (`dompetkufk://chat?autofocus=1`), Balance Privacy Mode support, System/Light/Dark theming in Widget Settings, and re-enabled `DompetKuWidget` dashboard widget.
- **Feature**: **Bank Jago / Jago Syariah** (`com.jago.digitalBanking`) Notification Auto-Sync support (Indonesian & English keywords, simulator samples, and `dari/from`-first merchant extraction for income notifications).
- **UX & UI**: Swapped **Chat** into the bottom navbar and moved **Budget** to the Dashboard quick action; removed double bottom safe-area whitespace above the navbar on Dashboard & Settings.
- **Fix**: Persisted initial account balances across app restarts/updates by creating a backing `Starting Balance` / `Saldo Awal` income transaction atomically inside `accountRepo.create()`.

### v2.1.0
- **Feature**: Offline **Chat Quick-Entry** (`ChatInputScreen`) — Indonesian/English shorthand amounts (`25k`, `25rb`, `1.5jt`, `1,5jt`, `12,5rb`, `Rp50.000`), multi-item messages, transfers, relative dates (`kemarin`/`yesterday`, `hari ini`/`today`), account matching, balance/monthly queries, persistent SQLite chat history (`chat_messages`), suggestion chips, and 1-tap **Edit** & **Undo**.
- **Feature**: Shared **Merchant → Category learning** (`merchant_category_rules`, DB schema v3/v4) across Chat & Notification Auto-Sync, plus 1-tap **Merge as Transfer** for matching opposite-direction pending notifications.
- **UX & UI**: Grouped-by-date **Transactions** (`SectionList` with daily net subtotals) + `+` & Chat FABs, persisted **Balance Privacy Toggle** (`BalanceCard` eye icon), `tabular-nums` number alignment, and subtle `expo-haptics` feedback.
- **Performance**: `enableFreeze(true)` + `freezeOnBlur`, `React.memo` on core cards/items, `InteractionManager.runAfterInteractions` focus deferrals, tuned `FlatList`/`SectionList` virtualization, and removed redundant DB queries.

### v2.0.0
- **Feature**: Android Notification Auto-Sync with Pending Transactions review inbox for **GoPay**, **ShopeePay**, and **Livin' by Mandiri** (local `NotificationListenerService`, Rupiah parser, promo filter, account mapping, and in-app simulator).
- **Feature**: Packaged the native Notification Listener as an Expo Config Plugin (`plugins/withNotificationSync.js`) and added a GitHub Actions workflow to build and attach the Android APK automatically on release tags.
- **Reliability & Database**: Atomic SQLite transactions (`withTransaction` with `SAVEPOINT` nesting), `PRAGMA foreign_keys = ON`, schema versioning (v2) with query indexes, atomic backup/restore, duplicate-safe pending transaction approval, and local-timezone ISO date storage.
- **Fixes & Polish**: Replaced `new Function` in CalculatorModal with a safe recursive-descent parser and decimal handling; fixed stale biometric/dashboard/filter closures; fixed reversed 6-month statistics bar chart and daily trend empty state; fixed onboarding duplicate starting-balance bug; blocked silent edits on default categories; switched to Hermes-safe deep-link parsing and themed NavigationContainer; initialized i18n synchronously with full EN/ID localization parity (282 keys); and added performance/stability fixes across hooks, utils, store, and widgets.

### v1.2.2
- **Fix**: Account transfer balances no longer revert after an app restart. Transfers are now properly persisted into the transaction history automatically.
- **Improvement**: Harmonized the successful transfer page navigation UI (removed the system popup).
- **Settings**: Temporarily disabled the Android Native Widget plugin while pending UI enhancements.

### v1.2.1
- **Fix**: Resolved "rendered more hooks than during the previous render" bug in `AppNavigator` caused by conditional early return before hooks.

### v1.2.0
- **Feature**: Android Home Screen Widget with customizable layout (balance, quick actions, recent transactions).
- **Feature**: Widget supports dark mode and multi-language (ID/EN) automatically.
- **Feature**: Deep link routing from widget buttons directly to Income, Expense, or Transfer screens.
- **Feature**: Biometric security grace period (1 minute) for seamless app switching.
- **Improvement**: Theme preference now persists across app restarts.
- **Improvement**: App version in Settings now reads dynamically from config.
- **Improvement**: Splash screen icon enlarged for better visibility.

### v1.1.0
- **Feature**: Added a built-in interactive Calculator safely integrated across the app (Transactions, Transfers, Budgeting, and Onboarding).
- **Update**: Improved Input components with inline action buttons structure.

## 🚀 Quick Start

Ensure you have **Node.js** and **Expo CLI** installed.

```bash
# Clone the repository
git clone https://github.com/fluffykitten/DompetKu.git

# Enter the directory
cd DompetKu

# Install dependencies
npm install

# Start the Expo development server
npx expo start
```
## 📦 Building APK

To generate a standalone `.apk` for Android, you can use Expo Application Services (EAS) which builds it in the cloud.

1. **Install EAS CLI**:
   ```bash
   npm install -g eas-cli
   ```
2. **Login to Expo Account**:
   ```bash
   eas login
   ```
3. **Trigger Cloud Build**:
   ```bash
   eas build -p android --profile preview
   ```
*Wait a few minutes, and Expo will provide a direct download link for your compiled APK!*

## 🛠 Built With
* React Native
* Expo Ecosystem
* SQLite
* React Navigation v7
* React-i18next
* Async Storage
* Zustand

<br>
<div align="center">
  <sub>Created with ♥️ by <b>fluffykitten</b></sub>
</div>
