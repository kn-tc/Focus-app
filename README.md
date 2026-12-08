# Cozy Focus

**English** | **[Tiếng Việt](#cozy-focus-tiếng-việt)**

An **offline-first, free-to-earn** productivity desktop and mobile application combining evidence-based cognitive focus mechanics with a minimalist companion (**Bean**) and a full procedural acoustic & local music studio.

- **Zero Fluff:** No ads, no real-money IAP, no login, no distracting mini-games.
- **Cross-Platform:** Windows (`Setup.exe` & `Portable.exe`), macOS (`.dmg` / `.zip`), and Android (`.apk` via Capacitor).

---

## Core Features

### 1. Evidence-Based Focus Engine
- **Dual Focus Modes:**
  - **Countdown Mode:** 5–120 minutes (`25m`, `45m`, `90m` presets) with optional auto-start breaks.
  - **Flowtime Mode:** Count-up timer capped at 120 minutes with a customizable proportional break ratio (default `1:5`).
- **Pre-Focus Ritual:** Focus Tags, 1-line Micro-Intention shown on the Shield Overlay, and a collapsible Quick Brain Dump scratchpad.
- **Timing Integrity:** Monotonic clock (`process.hrtime.bigint()` on desktop with `powerMonitor` suspend/resume handling + 10s SQLite checkpoints; `performance.now()` + `@capacitor/app` state tracking on mobile).
- **Cancel & Streak Rules:** Penalty-free **30s Grace Window**, once-per-day **Mindful Abort**, and `Give Up` without breaking your streak.

### 2. Deep Focus Shield & Strict Mode
- **Windows (`appMonitorWindows.ts`):** Hidden Win32 foreground monitor (`GetForegroundWindow` + `QueryFullProcessImageName`, 1.5s poll, 3s debounce) supporting full `.exe` blocks and browser tab title Regex filtering, plus a first-launch UAC elevation prompt for elevated apps/games.
- **macOS (`appMonitorMac.ts`):** AppleScript / `System Events` foreground process + Chrome/Safari/Edge/Brave tab title monitoring.
- **Strict Mode (Type 1 — Default ON):** Automatically minimizes/hides blocked windows (`ShowWindow(SW_MINIMIZE)` on Windows, `System Events` hide on macOS) without force-killing browsers or losing open tabs. Can be toggled to a Soft 10s Grace Shield in **Settings → Deep Focus**.
- **Mobile (`mobilePlatformApi.ts`):** Detects leaving the app during active focus sessions via `@capacitor/app` and `visibilitychange`.
- **Focus Integrity Score (0–100):** Tracks non-blocked context switches and violation incidents (`100 - 2 * max(0, contextSwitches - 2) - 12 * violationIncidents`).

### 3. 100% Offline Acoustic & Music Studio (`src/core/soundEngine.ts`)
- **8-Color Procedural Noise Spectrum:** White, Pink, Brown, Green, Black (`<120 Hz`), Grey (inverse A-weighted), Blue, and Violet.
- **5 Environmental Foley Layers:** Slow Rain, Fireplace Crackle, Ocean Waves, Distant Café Murmur, and Night Train Ride.
- **Binaural Beats & Micro-SFX:** Stereo `14Hz Beta` / `40Hz Gamma` (`-28 dB`), humanized Knitting Clicks synced to focus, and Kalimba completion chimes.
- **2-Tier Offline Music Player:**
  - **Tier 1 (Default):** Built-in Offline Cozy Rhodes Lo-fi Synth (`60–90 BPM` adjustable + vinyl warmth).
  - **Tier 2:** Local Music Folder streamer (`.mp3`, `.ogg`, `.wav`, `.m4a`) using low-RAM HTTP Byte-Range `media://` streaming on desktop and `URL.createObjectURL` on mobile, with shuffle and 2-second crossfade.

### 4. Cozy Companion, Diorama & Analytics
- **4 Unlockable Rooms & 32 Furniture Items:** *Office*, *Living Room*, *Garden*, and *Café Corner* with 5-period circadian lighting, mouse parallax, Soft Fascination `4-4-6` breathing break overlay, and Eco Idle Mode.
- **Bean Companion (`BeanActor.tsx`):** 5 animated states (`IDLE`, `KNITTING`, `SAD`, `HAPPY`, `SLEEP`), 6 skins, 9 accessories across 3 layers (`head`, `face`, `body`), and proportional yarn/sock progress.
- **Analytics (`StatsModal.tsx`):** Today/Week/All-time focus KPIs, 7d/30d bar chart, Tag distribution, 24h Peak Focus Hours heatmap, and session history.
- **Personalize & Admin Lock (`SettingsModal.tsx`):** Customize Bean name, default Focus/Break durations, Flowtime ratio, circadian lighting override, and Lo-fi BPM. Economy overrides (`Socks`, `Scarves`, `Streak`) are protected by Admin PIN (`4117`).

---

## Tech Stack

- **Desktop:** Electron 35 + TypeScript (`contextIsolation: true`, `nodeIntegration: false`)
- **Frontend:** React 19 + Vite 6 + Tailwind CSS v4 + Framer Motion + Zustand + Lucide Icons
- **Persistence:** `sql.js` (WASM SQLite — zero native C++ build tools required)
  - Windows Installed: `%APPDATA%/Cozy Focus/cozyfocus.sqlite`
  - Windows Portable: `<PORTABLE_EXECUTABLE_DIR>/data/cozyfocus.sqlite`
  - Mobile / Web: `IndexedDB` (`cozy-focus-storage`)
- **Mobile Wrapper:** Capacitor (`@capacitor/core`, `@capacitor/app`, `@capacitor/android`)

---

## Quick Start & Building Installers

**Prerequisites:** Node.js `v24+` and `npm`.

```bash
npm install
npm run dev         # Run Electron + Vite in dev mode
npm run typecheck   # Typecheck renderer + electron
npm run dist:win    # Build Windows Setup.exe & Portable.exe in release/
npm run dist:mac    # Build macOS .dmg & .zip (requires macOS)
npm run dist:apk    # Build Android app-debug.apk (requires JDK 17+ & Android SDK)
```

Push to `main` or trigger **Actions → Build Cozy Focus** in [`.github/workflows/build.yml`](.github/workflows/build.yml) to build Windows `.exe`, macOS `.dmg`/`.zip`, and Android `app-debug.apk` automatically.

---

# Cozy Focus (Tiếng Việt)

Ứng dụng năng suất **100% offline-first, cày chay hoàn toàn miễn phí** cho desktop và mobile, kết hợp các cơ chế tập trung dựa trên khoa học nhận thức cùng người bạn đồng hành tối giản (**Bean**) và phòng thu âm thanh/nhạc offline đầy đủ.

- **Không chiêu trò:** Không quảng cáo, không nạp tiền (IAP), không cần đăng nhập, không mini-game gây xao nhãng.
- **Đa nền tảng:** Windows (`Setup.exe` & `Portable.exe`), macOS (`.dmg` / `.zip`), và Android (`.apk` qua Capacitor).

---

## Tính Năng Chính

### 1. Động Cơ Tập Trung Theo Khoa Học
- **2 Chế độ Focus:**
  - **Countdown (Đếm ngược):** 5–120 phút (mức nhanh `25p`, `45p`, `90p`) kèm tự động nghỉ giải lao.
  - **Flowtime (Đếm xuôi):** Tối đa 120 phút, tự tính thời gian nghỉ tỉ lệ theo năng lượng đã làm (mặc định `1:5`, tùy chỉnh được).
- **Nghi thức trước khi Focus:** Gắn Tag chủ đề, viết **Mục tiêu 1 dòng** (hiện lại trên Shield Overlay khi bị xao nhãng), và sổ nháp **Quick Brain Dump** để cất suy nghĩ vẩn vơ.
- **Độ chính xác thời gian:** Đồng hồ đơn điệu (`process.hrtime.bigint()` trên desktop, xử lý ngủ/thức máy và lưu checkpoint SQLite mỗi 10s; `performance.now()` + `@capacitor/app` trên mobile).
- **Quy tắc hủy phiên:** Miễn phạt **30 giây đầu (`GRACE`)**, **1 lượt `Mindful Abort`/ngày** và `Give Up` không làm gãy chuỗi ngày (`streak`).

### 2. Deep Focus Shield & Strict Mode
- **Windows (`appMonitorWindows.ts`):** Tiến trình nền Win32 (`GetForegroundWindow` + `QueryFullProcessImageName`, quét 1.5s, chống báo nhầm 3s) hỗ trợ chặn cả `.exe` hoặc chỉ chặn tab trình duyệt theo Regex tiêu đề, kèm hộp thoại xin quyền Admin (UAC) lần đầu.
- **macOS (`appMonitorMac.ts`):** Giám sát app đang mở & tiêu đề tab Chrome/Safari/Edge/Brave qua AppleScript / `System Events`.
- **Strict Mode (Kiểu 1 — Mặc định BẬT):** Tự động thu nhỏ/ẩn cửa sổ ứng dụng bị chặn (`ShowWindow(SW_MINIMIZE)` trên Windows, ẩn process trên macOS) mà **không** tắt trình duyệt hay làm mất các tab đang mở. Có thể chuyển về Soft Shield 10s trong **Settings → Deep Focus**.
- **Mobile (`mobilePlatformApi.ts`):** Phát hiện khi người dùng rời khỏi app trong phiên tập trung qua `@capacitor/app` và `visibilitychange`.
- **Điểm toàn vẹn tập trung (0–100):** Đo độ phân mảnh chú ý theo số lần chuyển cửa sổ và số lần vi phạm.

### 3. Hệ Thống Âm Thanh & Nhạc 100% Offline (`src/core/soundEngine.ts`)
- **8 Màu Nhiễu (Procedural Web Audio):** White, Pink, Brown, Green, Black (`<120 Hz`), Grey, Blue và Violet.
- **5 Lớp Âm Thanh Môi Trường:** Mưa rơi cửa sổ, Lò sưởi tách tách, Sóng biển, Tiếng quán cà phê xa (không lời thoại), và Tàu đêm.
- **Binaural Beats & Hiệu ứng nhỏ:** `14Hz Beta` / `40Hz Gamma` (`-28 dB`), tiếng đan len khi Focus và chuông Kalimba khi hoàn thành.
- **Trình Phát Nhạc Offline 2 Tầng:**
  - **Tầng 1 (Mặc định):** Nhạc Lo-fi Rhodes tổng hợp trực tiếp offline (`60–90 BPM` tự chỉnh + tiếng vinyl ấm).
  - **Tầng 2:** Phát thư mục nhạc cục bộ (`.mp3`, `.ogg`, `.wav`, `.m4a`) bằng công nghệ stream Byte-Range `media://` siêu nhẹ RAM trên desktop và `URL.createObjectURL` trên mobile, hỗ trợ trộn bài & crossfade 2 giây.

### 4. Bạn Đồng Hành Bean, Phòng Ốc & Thống Kê
- **4 Phòng & 32 Nội Thất:** *Office*, *Living Room*, *Garden*, và *Café Corner* với ánh sáng tự đổi theo 5 khung giờ trong ngày, parallax nhẹ, chế độ nghỉ thở `4-4-6` và Eco Idle Mode tiết kiệm pin.
- **Bean (`BeanActor.tsx`):** 5 trạng thái hoạt họa (`IDLE`, `KNITTING`, `SAD`, `HAPPY`, `SLEEP`), 6 màu da, 9 phụ kiện 3 lớp (`head`, `face`, `body`), cuộn len nhỏ dần khi chiếc tất dài lên.
- **Thống Kê (`StatsModal.tsx`):** Tổng giờ Focus (Hôm nay / Tuần / Tổng), biểu đồ 7/30 ngày, phân bổ Tag, Heatmap 24 giờ vàng tập trung và lịch sử phiên.
- **Tùy Chỉnh & Khóa Admin (`SettingsModal.tsx`):** Tự chỉnh tên Bean, thời gian Focus/Break mặc định, tỉ lệ nghỉ Flowtime, ánh sáng phòng và Lo-fi BPM. Phần chỉnh `Socks`, `Scarves`, `Streak` được khóa bằng **mã PIN Admin (`4117`)**.

---

## Cài Đặt & Đóng Gói Nhanh

**Yêu cầu:** Node.js `v24+` và `npm`.

```bash
npm install
npm run dev         # Chạy thử Electron + Vite
npm run typecheck   # Kiểm tra lỗi TypeScript toàn dự án
npm run dist:win    # Đóng gói Setup.exe & Portable.exe trong release/
npm run dist:mac    # Đóng gói macOS .dmg & .zip (cần máy Mac)
npm run dist:apk    # Build Android app-debug.apk (cần JDK 17+ & Android SDK)
```

Chỉ cần đẩy code lên nhánh `main` (hoặc chạy tay ở tab **Actions → Build Cozy Focus** theo [`.github/workflows/build.yml`](.github/workflows/build.yml)) để GitHub tự động xuất sẵn Windows `.exe`, macOS `.dmg`/`.zip` và Android `app-debug.apk`.
