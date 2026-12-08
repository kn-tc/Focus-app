# Cozy Focus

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

## Quick Start (Development)

**Prerequisites:** Node.js `v20+` (tested on `v24.21.0`) and `npm`.

```bash
# Install dependencies
npm install

# Run Electron + Vite in development mode
npm run dev

# Typecheck renderer and electron TypeScript projects
npm run typecheck
```

---

## Building Installers & Packages

### Windows (`Setup.exe` & `Portable.exe`)
```bash
npm run dist:win
```
Outputs to `release/`:
- `Cozy Focus-1.0.0-Setup.exe` (NSIS installer)
- `Cozy Focus-1.0.0-Portable.exe` (Portable executable)

*(Note: `Sound/` is excluded via `electron-builder.yml` so local audio mixes never bloat the installers.)*

### macOS (`.dmg` & `.zip` — requires macOS)
```bash
npm install
npm run dist:mac
```

### Android (`.apk` — requires JDK 17+ & Android SDK / Android Studio)
```bash
npm run cap:sync:android
# Build via Gradle:
npm run dist:apk
# Or open ./android in Android Studio -> Build -> Build APK(s)
```

### Automated Multi-OS Builds (GitHub Actions)
Push to `main` (or trigger manually via **Actions → Build Cozy Focus**) using [`.github/workflows/build.yml`](.github/workflows/build.yml) to build Windows `.exe`, macOS `.dmg`/`.zip`, and Android `app-debug.apk` artifacts automatically.
