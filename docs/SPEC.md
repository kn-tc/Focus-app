# PRODUCT & ENGINEERING SPECIFICATION: COZY FOCUS (WINDOWS PRODUCTIVITY EDITION)

> **Instructions for AI Agent (Antigravity):**
> Read this specification completely before scaffolding. Execute strictly in the **5 Phases** defined in Section 8. Verify acceptance criteria at the end of each phase before moving to the next. Do NOT introduce native C++ dependencies (`better-sqlite3`, `active-win`, etc.) so the app builds cleanly on any Windows x64 machine without Visual Studio Build Tools.

---

## 1. Product Vision & Core Principles
**Cozy Focus** is an offline-first, 100% free-to-earn Windows desktop productivity application. It combines **evidence-based cognitive focus mechanics** with a **minimalist cozy companion (Knitting Bean)** to provide gentle *Body Doubling* without becoming a distraction itself.

* **Zero Fluff / Productivity First:** No ads, no real-money IAP, no login, no ARG/story gimmicks, no distracting mini-games.
* **Target Platform:** Windows 10/11 (x64), packaged as both **NSIS Installer (`Setup.exe`)** and **Portable (`Portable.exe`)**.
* **UI Philosophy:** Warm, low-contrast, eye-friendly palette (`#FAF6F0` cream canvas, `#E6D5B8` warm oak, `#A3B18A` sage, `#E07A5F` terracotta CTA, `#F2CC8F` honey gold). Bundled offline fonts (`@fontsource/quicksand`, `@fontsource/nunito`).

---

## 2. Tech Stack & Architecture
* **Desktop Shell:** Electron 33+ (TypeScript), `contextIsolation: true`, `nodeIntegration: false`, Single Instance Lock (`app.requestSingleInstanceLock()`), System Tray support.
* **Frontend:** React 19 + Vite + TypeScript + Tailwind CSS v4 + Framer Motion + Zustand + Lucide Icons.
* **Database:** `sql.js` (WASM SQLite — zero native build) with **Atomic File Writes** (`.tmp` $\rightarrow$ `fs.renameSync`).
  * *NSIS Install Path:* `%APPDATA%/Cozy Focus/cozyfocus.sqlite`
  * *Portable Path:* `<PORTABLE_EXECUTABLE_DIR>/data/cozyfocus.sqlite` (auto-detected via `process.env.PORTABLE_EXECUTABLE_DIR`).
* **Audio & Music Engine:** Procedural Web Audio API (full 8-color noise spectrum + environmental foley + generative Lo-fi chords) + Local Audio Folder player (via `media://` Custom Protocol for `.mp3`/`.ogg`/`.wav`) + Distraction-free YouTube Audio-Only Streamer (via hidden IFrame with Electron `webRequest` `Referer` injection; no audio BLOBs stored in SQLite).
* **Deep Focus Monitor:** Single persistent hidden PowerShell Win32 `GetForegroundWindow` daemon (UTF-16LE `-EncodedCommand`, UTF-8 stdout).
* **Packaging:** `electron-builder` with `asarUnpack: ["**/sql-wasm.wasm"]`.

---

## 3. Evidence-Based Productivity Features (Core Value)

### 3.1. Dual Focus Modes (Protecting Flow State)
1. **Countdown Mode (Pomodoro / Deep Work):**
   * Selectable from **5 to 120 minutes** (5-min steps + quick presets: `25m`, `45m`, `90m`).
   * Optional auto-start Pomodoro Break (`5m`, `10m`, `15m`).
2. **Flowtime Mode (Count-up / Uninterrupted Flow):**
   * Counts **up** continuously while the user stays in Flow (capped at 120 minutes).
   * When the user manually clicks **Finish**, the app calculates earned rewards and suggests a proportional break at a **1:5 ratio** (e.g., 50m work $\rightarrow$ 10m break; 90m work $\rightarrow$ 18m break).

### 3.2. Pre-Focus Ritual (Zero Attention Residue)
Inside the compact `FocusSetupSheet`:
* **Focus Tag:** Selectable/creatable category chips (*Coding, Study, Writing, Reading, Design*) with color hex.
* **1-Line Micro-Intention (Optional):** Single text input (*"What is the one concrete thing to finish?"*). If the user triggers a Deep Focus violation, this exact sentence is shown on the Shield Overlay to pull them back.
* **Quick Brain Dump (Optional):** Collapsible scratchpad to park distracting thoughts before starting; saved locally and accessible after the session.

### 3.3. Windows Deep Focus Shield & Integrity Telemetry
* Polls active Windows foreground process & window title every `1.5s`.
* **Smart Browser Filtering:** Supports blocking full `.exe` processes (e.g., `LeagueClient.exe`) OR specific browser tabs via Regex on window title (e.g., `chrome.exe` matching `YouTube|Facebook|TikTok|Instagram|Reddit`), allowing users to keep documentation tabs open.
* **3-Second Debounce:** Requires 2 consecutive violation ticks (`3.0s`) before triggering, preventing false alarms during quick `Alt+Tab` switching.
* **Soft Shield Overlay:** Displays an Always-on-Top gentle warning with the Bean, the user's 1-line intention, and a **10-second grace countdown** to switch back before the session is marked `FAILED`.
* **Focus Integrity Score (0–100):** Tracks `context_switches` (non-blocked app switches) and `violation_incidents` during the session to measure fragmentation (*Attention Residue*). Formula: `clamp(100 - 2 * max(0, context_switches - 2) - 12 * violation_incidents, 0, 100)`.
* **Cancel & Streak Rules:**
  * `GRACE` (first **30s**): Penalty-free abort; does not consume daily `MINDFUL_ABORT` and leaves `current_streak` unchanged.
  * `GIVE_UP` (after 30s): Marks session `FAILED` and forfeits rewards, keeping `current_streak` unchanged.
  * **Mindful Abort (Emergency Stop):** Available once per day; forfeits session rewards cleanly without breaking the user's daily streak.

### 3.4. Restorative Break & Full Acoustic / Music Engine (`src/core/soundEngine.ts`)
* **Soft Fascination Break:** During `BREAK_TIMER`, offers a calm 1-minute guided breathing mode (`4-4-6` rhythm) over the room scenery instead of high-stimulation distractions.
* **Multi-Layer Sound Mixer (All layers independently mixable with smooth anti-click volume ramps & saved Soundscape Presets):**
  1. **Full 8-Color Acoustic Noise Spectrum (100% Offline Procedural Web Audio API):**
     * **White Noise:** Flat frequency spectrum ($0\text{ dB/octave}$) — masks sudden sharp office/street noises.
     * **Pink Noise:** $-3\text{ dB/octave}$ — balanced acoustic floor, gentle waterfall/rain feel.
     * **Brown Noise (Red):** $-6\text{ dB/octave}$ — deep, warm rumble; ideal for coding & ADHD focus.
     * **Green Noise:** Bandpass-filtered around `500 Hz` — mimics calm forest wind/nature.
     * **Black Noise (Deep Dark Rumble):** Ultra-lowpass sub-bass (`< 120 Hz`) with near-silent high floor for subtle acoustic grounding without hiss.
     * **Grey Noise:** Psychoacoustically equal-loudness weighted (A-weighted inverse curve) — perceived as completely even across all human hearing frequencies.
     * **Blue Noise:** $+3\text{ dB/octave}$ (high-pass gentle hiss) — crisp acoustic masking for drowsy afternoon sessions.
     * **Violet Noise:** $+6\text{ dB/octave}$ — very crisp high-frequency shimmer (kept at low max gain for tinnitus masking / alertness).
  2. **Cozy Environmental & Cognitive Layers (Procedural / Lightweight):**
     * **Slow Rain on Window** (filtered pink noise + subtle droplet modulation).
     * **Fireplace Crackle** (warm brown noise + occasional soft pop impulses).
     * **Ocean Waves** (slow LFO-modulated pink/brown noise swell every `8–12s`).
     * **Distant Café Murmur** (bandpass-filtered low-level room tone without intelligible speech to protect the *Phonological Loop*).
     * **Night Train Ride** (rhythmic low-frequency rail pulse + soft brown noise).
     * **Binaural Beats (Optional, `-28 dB`, stereo headphones):** `Off`, `14Hz Beta` (logical problem-solving), `40Hz Gamma` (deep synthesis).
     * **Micro-Interaction SFX:** Humanized **Knitting Click** synced to focus state + **Kalimba Chime** on completion.
  3. **Music Player (3-Tier Distraction-Free Support):**
     * **Tier 1 — Built-in Offline Generative Lo-fi Synth:** Lightweight Web Audio electric piano (Rhodes-style warm 7th/9th chords at `70 BPM` + subtle vinyl crackle) so cozy instrumental music works *100% offline* out of the box.
     * **Tier 2 — Local Music Folder:** Users can drop `.mp3`/`.ogg`/`.wav` files into `<AppData>/music/` (or pick any Windows folder) with shuffle and 2-second crossfade.
     * **Tier 3 — Distraction-Free YouTube Audio-Only Streamer (`YouTubeAudioBridge.tsx`):** Allows pasting any YouTube URL/mix. Plays via hidden/audio-only YouTube IFrame embed with play/pause/volume/seek controls—**zero video feed, zero thumbnails, zero recommendations**—and mixes seamlessly with all noise/ambient sliders.
     * **Pre-loaded Curated Music Presets (Seeded in DB):**
       1. `LnF51Ku4OQ0` — *Rainy Day Lofi Focused Flow Mix (4H)* (Default)
       2. `jfKfPfyJRdk` — *Lofi Hip Hop Radio — Beats to Relax/Study to*
       3. `4xDzrJKXOOY` — *Synthwave Radio — Beats to Chill/Game/Code to*
       4. `4oStw0r33so` — *Peaceful Piano & Soft Rain for Deep Reading*
       5. `S_MOd40zlYU` — *Dark Ambient / Deep Space Focus Drone*

### 3.5. Deep Work Analytics Dashboard (`StatsModal.tsx`)
* **KPI Cards:** Total Focus Hours (Today / Week / All-time), Current Streak, Average Focus Integrity Score.
* **Charts (Clean SVG/Recharts):**
  * 7-Day / 30-Day Focus Duration Bar Chart.
  * **Tag Distribution** (hours per category).
  * **Peak Focus Hours Heatmap** (identifies which hours of the day the user achieves highest Integrity).
  * Session History Log with micro-intention, duration, mode, and integrity score.

---

## 4. Streamlined Cozy Companion & Economy (Motivation Layer)
* **Timing Integrity:** Monotonic timer in Electron Main Process (`process.hrtime.bigint()` + `powerMonitor` suspend/resume handling) + SQLite checkpoint every 10s.
* **Currencies (100% Free-to-Earn):**
  * **Socks (Basic):** `1 focused minute = 1 Sock`. Streak multiplier `+10%/day` (max `+50%`).
  * **Scarves (Deep Work Mastery):** `1 Scarf` per continuous `45-minute` block (`Math.floor(minutes / 45)`), plus `+5 Scarves` for completing a room's standard set.
* **Bean Companion (`BeanActor.tsx`):** Modular SVG with 5 animated states (`IDLE`, `KNITTING`, `SAD`, `HAPPY`, `SLEEP`), 3 accessory layers (`head`, `face`, `body`), and yarn ball shrinking proportionally as the knitted sock grows.
* **Compact Room Progression:** 4 core rooms to start cleanly (extensible via `catalog.ts`):
  1. **Office** (Unlocked by default — 8 core slots)
  2. **Living Room** (600 Socks — 8 slots)
  3. **Garden** (1,500 Socks — 8 slots)
  4. **Café Corner** (3,000 Socks — 8 slots)
* **Window Modes:**
  1. **Main Window (`1100 × 720`, frameless custom titlebar):** Room Canvas + Top HUD (Balances, Room selector, Sound Mixer quick toggle, Analytics, Settings) + Bottom Action Dock (`Wardrobe`, `Focus CTA`, `Shop/Decorate`).
  2. **Mini Focus Widget (`280 × 140`, frameless, rounded, Always-on-Top, draggable):** Shows Bean knitting, yarn progress bar, timer, quick mute, and expand button.
  3. **Eco Idle Mode:** Automatically pauses decorative SVG/particle animations when minimized to tray or hidden (`document.hidden`).

---

## 5. SQLite Database Schema (`electron/services/database.ts`)

```sql
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS user_profile (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  bean_name TEXT NOT NULL DEFAULT 'Bean',
  socks_balance INTEGER NOT NULL DEFAULT 100,
  scarves_balance INTEGER NOT NULL DEFAULT 0,
  current_room_id TEXT NOT NULL DEFAULT 'office',
  equipped_skin_id TEXT NOT NULL DEFAULT 'skin_pinto',
  equipped_head_id TEXT,
  equipped_face_id TEXT,
  equipped_body_id TEXT,
  current_streak INTEGER NOT NULL DEFAULT 0,
  longest_streak INTEGER NOT NULL DEFAULT 0,
  last_focus_date TEXT,
  last_mindful_abort_date TEXT,
  total_focus_minutes INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS unlocked_rooms (
  room_id TEXT PRIMARY KEY,
  unlocked_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
  completion_reward_claimed INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS user_inventory (
  item_id TEXT PRIMARY KEY,
  item_type TEXT NOT NULL CHECK (item_type IN ('furniture', 'skin', 'accessory')),
  purchased_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS room_placements (
  room_id TEXT NOT NULL,
  slot_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  PRIMARY KEY (room_id, slot_id),
  FOREIGN KEY (item_id) REFERENCES user_inventory(item_id)
);

CREATE TABLE IF NOT EXISTS focus_tags (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  color_hex TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS focus_sessions (
  session_id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('COUNTDOWN', 'FLOWTIME')),
  tag_id TEXT,
  micro_intention TEXT,
  planned_minutes INTEGER NOT NULL,
  actual_minutes INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('COMPLETED', 'FAILED', 'MINDFUL_ABORT')),
  deep_focus_enabled INTEGER NOT NULL DEFAULT 0,
  context_switches INTEGER NOT NULL DEFAULT 0,
  violation_incidents INTEGER NOT NULL DEFAULT 0,
  integrity_score INTEGER NOT NULL DEFAULT 100,
  socks_earned INTEGER NOT NULL DEFAULT 0,
  scarves_earned INTEGER NOT NULL DEFAULT 0,
  started_at TEXT NOT NULL,
  ended_at TEXT NOT NULL,
  local_date TEXT NOT NULL,
  start_hour INTEGER NOT NULL,
  FOREIGN KEY (tag_id) REFERENCES focus_tags(id)
);

CREATE TABLE IF NOT EXISTS brain_dumps (
  id TEXT PRIMARY KEY,
  content TEXT NOT NULL,
  is_resolved INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS blocked_apps (
  process_name TEXT PRIMARY KEY,
  display_name TEXT NOT NULL,
  match_window_title_regex TEXT,
  is_enabled INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS custom_music_presets (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('YOUTUBE', 'LOCAL_FOLDER', 'GENERATIVE_LOFI')),
  source_uri TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
);

CREATE TABLE IF NOT EXISTS soundscape_presets (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  mixer_json TEXT NOT NULL -- Stores levels for all 8 noise colors + ambient layers + binaural
);

CREATE TABLE IF NOT EXISTS app_settings (
  key TEXT PRIMARY KEY,
  value_json TEXT NOT NULL
);

-- Seed default blocked_apps templates (disabled by default)
INSERT OR IGNORE INTO blocked_apps (process_name, display_name, match_window_title_regex, is_enabled) VALUES
  ('chrome.exe', 'Chrome Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 0),
  ('msedge.exe', 'Edge Distraction Tabs', 'YouTube|Facebook|TikTok|Instagram|Reddit', 0),
  ('LeagueClient.exe', 'League of Legends', NULL, 0);

-- Seed default Curated Music Presets
INSERT OR IGNORE INTO custom_music_presets (id, title, source_type, source_uri) VALUES
  ('preset_rainy_lofi', 'Rainy Day Lofi Focused Flow Mix (4H)', 'YOUTUBE', 'LnF51Ku4OQ0'),
  ('preset_lofi_girl', 'Lofi Hip Hop Radio — Study Beats', 'YOUTUBE', 'jfKfPfyJRdk'),
  ('preset_synthwave', 'Synthwave Radio — Chill Coding', 'YOUTUBE', '4xDzrJKXOOY'),
  ('preset_piano_rain', 'Peaceful Piano & Soft Rain', 'YOUTUBE', '4oStw0r33so'),
  ('preset_deep_space', 'Dark Ambient / Deep Space Focus', 'YOUTUBE', 'S_MOd40zlYU'),
  ('preset_offline_gen', 'Offline Cozy Rhodes Lo-fi (Built-in)', 'GENERATIVE_LOFI', 'builtin:rhodes_70bpm');
```

---

## 6. Directory Structure & IPC Contract

```text
./ (Workspace Root: c:\Chuyên ngành\Python\Focus app\)
├── package.json
├── electron-builder.yml
├── vite.config.ts
├── tsconfig.json
├── tsconfig.electron.json
├── electron/
│   ├── main.ts                      # App lifecycle, SingleInstanceLock, Tray, Windows
│   ├── preload.ts                   # contextBridge exposing window.focusApi
│   └── services/
│       ├── database.ts              # sql.js wrapper, atomic save, JSON backup export/import
│       ├── timerService.ts          # Monotonic FSM (Countdown + Flowtime) & Rewards
│       └── appMonitorWindows.ts     # PowerShell Win32 Foreground Monitor + Integrity Telemetry
└── src/
    ├── main.tsx
    ├── App.tsx                      # Routes Main View vs #/mini Widget vs #/shield Overlay
    ├── core/
    │   ├── types.ts
    │   ├── store.ts                 # Zustand state synced with IPC
    │   └── soundEngine.ts           # 8-Color Noise + 5 Ambient Foley + Binaural + Gen Lo-fi
    ├── data/
    │   └── catalog.ts               # 4 Rooms, 32 Furniture items, 6 Skins, 9 Accessories
    └── components/
        ├── CustomTitleBar.tsx
        ├── audio/
        │   ├── SoundMixerPopover.tsx # Sliders for 8 Noise Colors + Ambient + Music Player
        │   └── YouTubeAudioBridge.tsx # Hidden audio-only YouTube IFrame player (no video UI)
        ├── diorama/
        │   ├── RoomCanvas.tsx       # Circadian lighting + subtle mouse parallax + furniture slots
        │   └── BeanActor.tsx        # 5-state SVG Bean + 3-layer accessories + knitting progress
        ├── sheets/
        │   ├── FocusSetupSheet.tsx  # Countdown/Flowtime, Tags, 1-Line Intention, Brain Dump
        │   ├── ShopDecorateSheet.tsx
        │   ├── WardrobeSheet.tsx
        │   ├── StatsModal.tsx       # Deep Work Analytics & Integrity Charts
        │   └── SettingsModal.tsx    # Deep Focus App Rules, Music Presets, JSON Backup
        ├── mini/MiniWidgetView.tsx
        └── shield/ShieldOverlayView.tsx
```

**Preload IPC Interface (`window.focusApi`):**
* `getBootstrapState()` / `getAnalytics(rangeDays: 7 | 30)`
* `startSession(input)` / `finishFlowtime()` / `cancelSession(mode: 'GRACE' | 'GIVE_UP' | 'MINDFUL_ABORT')` / `skipBreak()`
* `onFocusTick(cb)` / `onShieldUpdate(cb)`
* `unlockRoom(roomId)` / `switchRoom(roomId)` / `buyItem(itemId)` / `equipFurniture(roomId, slotId, itemId)` / `equipBeanStyle(patch)`
* `listOpenApps()` / `saveBlockedApps(rules)` / `saveBrainDump(text)` / `toggleBrainDump(id)`
* `selectLocalMusicFolder()` / `saveMusicPreset(preset)` / `deleteMusicPreset(id)` / `saveSoundscapePreset(preset)`
* `toggleMiniMode(enable)` / `windowControl(action)` / `exportBackup()` / `importBackup()`

---

## 7. Packaging Configuration (`electron-builder.yml`)
* `asar: true` and `asarUnpack: ["**/sql-wasm.wasm"]`.
* Windows `x64` targets: `nsis` (`oneClick: false`, `allowToChangeInstallationDirectory: true`, Desktop & Start Menu shortcuts) and `portable` (`${productName}-${version}-Portable.exe`).

---

## 8. Phased Implementation Plan (Execute Sequentially)

* **Phase 1 — Foundation & Persistence:**
  * Initialize Vite + React + TypeScript + Tailwind v4 + Electron.
  * Implement `database.ts` (`sql.js` + atomic write + Portable path detection + JSON backup) and `main.ts` (SingleInstanceLock, Custom Titlebar, Tray).
  * *Acceptance:* `npm run dev` launches frameless window cleanly and persists profile across restarts.
* **Phase 2 — Productivity Engine & Windows Deep Focus:**
  * Implement `timerService.ts` (Countdown + Flowtime + Monotonic clock + Suspend/Resume + Mindful Abort + Socks/Scarves rewards).
  * Implement `appMonitorWindows.ts` (PowerShell Win32 daemon, 3s debounce, browser title regex, Focus Integrity telemetry) and `ShieldOverlayView.tsx`.
  * *Acceptance:* Starting a session with Deep Focus blocks a configured browser tab (e.g., YouTube) with the Shield Overlay showing the 1-line intention, and restores cleanly when switching away.
* **Phase 3 — Cozy Diorama, Bean & Full Acoustic/Music Engine:**
  * Implement `catalog.ts`, `BeanActor.tsx` (5 states + 3 accessory layers), `RoomCanvas.tsx` (circadian lighting + Eco Idle Mode).
  * Implement `soundEngine.ts` (8-Color Noise + 5 Ambient Foley + Binaural + Offline Generative Lo-fi), `SoundMixerPopover.tsx`, and `YouTubeAudioBridge.tsx` (pre-loaded with `LnF51Ku4OQ0` and curated presets).
  * *Acceptance:* All 8 noise colors, environmental layers, offline Lo-fi synth, and YouTube audio-only streams play and mix smoothly without clicks or video clutter.
* **Phase 4 — Productivity UI, Analytics & Mini Widget:**
  * Implement `FocusSetupSheet.tsx` (Intention + Brain Dump), `StatsModal.tsx` (Integrity & Peak Hours charts), `ShopDecorateSheet.tsx`, `WardrobeSheet.tsx`, `SettingsModal.tsx`, and `MiniWidgetView.tsx`.
  * *Acceptance:* Full user loop works end-to-end (Setup $\rightarrow$ Mix Sound/Music $\rightarrow$ Focus $\rightarrow$ Mini Mode $\rightarrow$ Complete $\rightarrow$ Analytics updates $\rightarrow$ Buy & place furniture).
* **Phase 5 — Polish & Windows Distribution:**
  * Verify `npm run typecheck` passes with 0 errors.
  * Run `npm run dist:win` and confirm both `Setup.exe` and `Portable.exe` are generated in `release/` and boot cleanly without missing `sql-wasm.wasm`.