# DompetKu Showcase — Drop-In Shot List

Both the **Interactive Slide Deck** (`showcase/deck/index.html`) and the **9:16 Vertical Demo Video** (`showcase/video/`) share the same `showcase/assets/` folder.

Right now, polished light-mode fallback UI mockups render automatically so everything looks complete out of the box. Whenever you capture real screenshots or screen recordings from your phone, drop them into `showcase/assets/` using the filenames below — both the deck and video will automatically pick them up!

---

## Screenshot / Clip Slots

Supported extensions: `.png`, `.jpg`, `.jpeg`, `.webp` (screenshots) or `.mp4` (screen recordings — great for the video!).

| Slot Filename | Recommended Capture | What to Show | Tip |
| :--- | :--- | :--- | :--- |
| `01-dashboard` | Screenshot (`.png`) or short clip (`.mp4`) | Dashboard screen with balance card, accounts strip, and recent transactions | Tap the eye icon if recording a clip to show Balance Privacy! |
| `02-transactions` | Screenshot (`.png`) or short clip (`.mp4`) | Transactions screen with quick filter chips or Calculator modal open | Swipe a row gently to show Duplicate / Delete + Undo. |
| `03-chat` | Screenshot (`.png`) or short clip (`.mp4`) | Chat Quick-Entry with a few messages (e.g. `"kopi 28k gopay"`, `"gaji 8jt bca"`) | Shows how natural & fast logging feels. |
| `04-widget` | Screenshot (`.png`) or short clip (`.mp4`) | Android home screen showing the 2×1 Quick-Chat Pill Widget (or tapping it) | Light wallpaper looks cleanest with the theme. |
| `05-autosync` | Screenshot (`.png`) or short clip (`.mp4`) | Auto-Sync Pending Inbox or Settings (GoPay, ShopeePay, Livin', Bank Jago) | Include a detected transfer merge card if you have one! |
| `06-budgets` | Screenshot (`.png`) or short clip (`.mp4`) | Budget screen showing a parent budget expanded into subcategories (e.g. Bills → Electricity, Internet) | Great if one category is near 80% warning. |
| `07-stats-pdf` | Screenshot (`.png`) or short clip (`.mp4`) | Statistics tab (6-month Income vs. Expense trend + Pie chart) or an exported PDF report page | Shows both insights and sleek reporting. |

> **Tip:** Before capturing, turn on **Light Mode** in DompetKu settings so your real screens blend seamlessly into the Clean Light Minimal presentation & video (dark mode works too if you prefer the contrast!). Hide sensitive balances or use test data if sharing widely.

---

## Background Music

An original, subtle ambient lo-fi track is already generated at `showcase/assets/music.wav` (copyright-free).

To swap in your own music:
1. Drop your track as `showcase/assets/music.mp3` (takes priority over `music.wav`), **or** replace `showcase/assets/music.wav`.
2. Re-render the video (see below).

---

## How to Use

### 1. View the Interactive Slide Deck
Open `showcase/deck/index.html` directly in Chrome, Edge, or any modern browser (no server needed).

- **Navigate:** Arrow keys (`←` / `→`), `Space`, swipe on touchscreens, or click the Prev/Next buttons.
- **Overview grid:** Press `O`.
- **Fullscreen:** Press `F`.
- **Export as PDF:** Press `Ctrl+P` → Save as PDF (landscape, Background graphics ON).

> Note: In the slide deck, image slots (`.png`, `.jpg`, `.jpeg`, `.webp`) load automatically with fallback UI cards if missing. Video clips (`.mp4`) are used in the video render; for the deck, keep a matching `.png` screenshot if you want a real capture on that slide.

### 2. Re-Render the 9:16 Vertical Demo Video (MP4)
After dropping your real screenshots, clips, or custom music into `showcase/assets/`:

```powershell
cd e:\VibeCoding\DompetKu\showcase\video
npm run render
```

The new MP4 will be saved to `showcase/video/out/dompetku-demo.mp4` (`1080×1920`, 30 fps, ~52s — ready for WhatsApp Status, Instagram Reels, or YouTube Shorts).

To tweak captions, timing, or preview live in your browser:

```powershell
cd e:\VibeCoding\DompetKu\showcase\video
npm run studio
```
