# Cozy Focus

**English** | **[Tiếng Việt](#cozy-focus-tiếng-việt)**

An **offline-first, free-to-earn** productivity desktop and mobile application combining evidence-based cognitive focus mechanics with a minimalist companion (**Bean**) and a full procedural acoustic & local music studio.

- **Zero Fluff:** No ads, no real-money IAP, no login, no distracting mini-games.
- **Cross-Platform:** Windows (`Setup.exe` & `Portable.exe`), macOS **Universal** (`.dmg` / `.zip` for both Apple Silicon & Intel), and Android (`.apk` via Capacitor).

---

## Download & Installation Guide

### Option 1: From GitHub Releases (Recommended — No GitHub Login Needed)
Open the **[Releases](https://github.com/kn-tc/Focus-app/releases)** page (published when a version tag like `v1.1.0` is pushed) and download the file for your device:
- **Windows:**
  - **`Cozy Focus-1.1.0-Portable.exe`** *(No install required)* — put it in any folder (or USB/OneDrive) and double-click to run. Data is saved right beside it in `data/cozyfocus.sqlite`.
  - **`Cozy Focus-1.1.0-Setup.exe`** *(Installer)* — double-click to install with Desktop & Start Menu shortcuts. Data is saved in `%APPDATA%/Cozy Focus/cozyfocus.sqlite`.
  - *If Windows SmartScreen appears ("Windows protected your PC"):* click **More info → Run anyway** (normal for unsigned local/open-source builds).
- **macOS (Universal — Apple Silicon `M1–M4` & Intel `x64`):**
  - Download **`Cozy Focus-1.1.0-universal-mac.dmg`** (single Universal build for both Apple Silicon and Intel Macs).
  - Open the `.dmg` and drag **Cozy Focus** into **Applications**.
  - *First launch on macOS Sequoia 15+ (unsigned open-source app — bypass Gatekeeper):*
    1. Open **Terminal** and clear the quarantine attribute once:
       ```bash
       xattr -cr "/Applications/Cozy Focus.app"
       ```
    2. Or open **System Settings → Privacy & Security**, scroll to the Security section, and click **Open Anyway** next to *Cozy Focus*.
    3. Allow **Automation** access when prompted if using Deep Focus browser tab monitoring.
- **Android:**
  - Download `Cozy-Focus-Android.apk` (or `app-debug.apk`), tap to open, and allow **Install from unknown sources** if prompted.

### Option 2: From GitHub Actions Artifacts (Latest Commit Builds)
1. Open **[Actions](https://github.com/kn-tc/Focus-app/actions)** (requires a GitHub login) and click the latest green workflow run.
2. Scroll to **Artifacts** and download:
   - `cozy-focus-windows` (contains both `Setup.exe` and `Portable.exe`)
   - `cozy-focus-macos` (contains Universal `.dmg` & `.zip` for Apple Silicon & Intel)
   - `cozy-focus-android-apk` (contains `app-debug.apk`)

---

## User Guide

1. **Start a Focus Session:**
   - Click **Focus** at the bottom dock.
   - Pick **Countdown** (`5–120m` + optional auto-break) or **Flowtime** (counts up to `120m`, suggests proportional break at `1:5` ratio, customizable `1:3`–`1:8`).
   - Add a **Tag**, optional **1-line Micro-Intention**, and park distracting thoughts in **Quick Brain Dump**.
2. **Deep Focus Shield, Soft/Strict Mode & Rule Commitment Economy:**
   - Default distraction rules (`chrome.exe` / `msedge.exe` matching `YouTube|Facebook|TikTok|Instagram|Reddit`, and `LeagueClient.exe`) start **enabled by default**.
   - **Soft Mode (Default):** Shows a gentle 10-second Always-on-Top Shield with your 1-line intention so you can switch back smoothly. You can optionally enable **Strict Mode** in **Settings (⚙️) → Deep Focus** to auto-minimize blocked apps immediately.
   - **Commitment Friction (`2,000 Socks` + 3-Day Grace + `500 Socks/day` Upkeep):**
     - Adding new apps or appending new keywords to an existing browser rule is always **FREE**.
     - Disabling/deleting a rule or removing a keyword chip costs **`2,000 Socks`** to protect your willpower from impulsive edits.
     - Disabling a **default rule** or removing a **default keyword** stays **free for 3 days**, then costs **`500 Socks/day`** upkeep; if your Socks balance cannot cover upkeep, Cozy Focus automatically restores the default protection for free! You can also click **Restore** anytime for **FREE**.
   - **Windows Elevated Apps:** On first launch, click **Grant System Access** (UAC) if you want the Shield to monitor and minimize elevated apps/games.
   - **Android:** Deep Focus detects when you leave Cozy Focus during an active session.
3. **100% Offline Sound & Music:**
   - Click **Sound** in the Top HUD to mix **8 Noise Colors**, **5 Environmental Foley layers**, **Binaural Beats** (`14Hz`/`40Hz`), and **Offline Rhodes Lo-fi** (default music mode, adjustable `60–90 BPM`).
   - To play your own `.mp3` / `.ogg` / `.wav` / `.m4a` collection, switch to **Local Folder** and click **Pick Folder** (streams large mixes with minimal RAM and 2s crossfade).
4. **Personalize Atmosphere & Admin PIN (`4117`):**
   - Open **Settings (⚙️) → Personalize** to edit Bean's name, default Focus/Break minutes, Flowtime ratio, circadian lighting (`Auto` / `Dawn` / `Morning` / `Afternoon` / `Golden` / `Night`), **Animated Room Weather** (`Auto`, `Clear`, `Rain`, `Snow`, `Sakura Petals`, `Fireflies`), and Lo-fi BPM.
   - Editing **Socks**, **Scarves**, or **Streak** manually is locked behind Admin PIN **`4117`**.
5. **Rewards, 20 Skins, 7 Cozy Rooms & Moving Devices:**
   - Earn **Socks** (`1/min` + up to `+50%` streak bonus) and **Scarves** (`1` per `45m` block + `+5` per completed 8-slot room) to unlock **7 Cozy Rooms** (*Office, Living Room, Garden, Café Corner, Cozy Library, Rainy Rooftop Loft, Sakura Courtyard*), **56 Furniture items**, **20 Bean Skins** (6 base skins + **`Skin 01`–`Skin 12`** Chinese Zodiacs + **`Skin 13`** Fighter + **`Skin 14`** Blindfolded Monk), and **9 Accessories** (`Wardrobe` / `Shop`).
   - Move progress between PCs easily by using **`Portable.exe`** or **Settings → Data & Backup → Export / Import JSON**.

---

## Tech Stack & Developer Build

- **Desktop:** Electron 35 + TypeScript (`contextIsolation: true`, `nodeIntegration: false`)
- **Frontend:** React 19 + Vite 6 + Tailwind CSS v4 + Framer Motion + Zustand + Lucide Icons
- **Persistence:** `sql.js` (WASM SQLite — zero native C++ build tools required; `IndexedDB` on mobile)
- **Mobile:** Capacitor 9 (`@capacitor/core`, `@capacitor/app`, `@capacitor/android`)

```bash
npm install         # Requires Node.js v24+
npm run dev         # Run Electron + Vite in dev mode
npm run typecheck   # Typecheck renderer + electron
npm run dist:win    # Build Windows Setup.exe & Portable.exe
npm run dist:mac    # Build macOS Universal .dmg & .zip (requires macOS)
npm run dist:apk    # Build Android app-debug.apk (requires JDK 17+ & Android SDK)
```

*Specification:* See [docs/SPEC.md](docs/SPEC.md).

---

# Cozy Focus (Tiếng Việt)

Ứng dụng năng suất **100% offline-first, cày chay hoàn toàn miễn phí** cho desktop và mobile, kết hợp các cơ chế tập trung dựa trên khoa học nhận thức cùng người bạn đồng hành tối giản (**Bean**) và phòng thu âm thanh/nhạc offline đầy đủ.

- **Không chiêu trò:** Không quảng cáo, không nạp tiền (IAP), không cần đăng nhập, không mini-game gây xao nhãng.
- **Đa nền tảng:** Windows (`Setup.exe` & `Portable.exe`), macOS **Universal** (`.dmg` / `.zip` dùng chung cho cả Apple Silicon & Intel), và Android (`.apk` qua Capacitor).

---

## Hướng Dẫn Tải & Cài Đặt

### Cách 1: Tải Từ GitHub Releases (Khuyên Dùng — Không Cần Đăng Nhập GitHub)
Mở trang **[Releases](https://github.com/kn-tc/Focus-app/releases)** (được tạo khi đẩy tag phiên bản như `v1.1.0`) và tải đúng file cho máy của bạn:
- **Windows:**
  - **`Cozy Focus-1.1.0-Portable.exe`** *(Không cần cài đặt)* — đặt ở bất kỳ thư mục nào (hoặc USB/OneDrive) và nháy đúp để chạy. Dữ liệu tự lưu ngay cạnh file tại `data/cozyfocus.sqlite`.
  - **`Cozy Focus-1.1.0-Setup.exe`** *(Bộ cài chuẩn)* — nháy đúp để cài vào máy kèm shortcut Desktop & Start Menu. Dữ liệu lưu ở `%APPDATA%/Cozy Focus/cozyfocus.sqlite`.
  - *Nếu Windows SmartScreen hiện cảnh báo ("Windows protected your PC"):* bấm **More info → Run anyway** (bình thường với app build cục bộ chưa ký chứng chỉ số).
- **macOS (Universal — Dùng Chung Apple Silicon `M1–M4` & Intel `x64`):**
  - Tải **`Cozy Focus-1.1.0-universal-mac.dmg`** (1 file duy nhất chạy mượt trên cả chip M và chip Intel).
  - Mở file `.dmg` rồi kéo **Cozy Focus** vào thư mục **Applications**.
  - *Lần mở đầu tiên trên macOS Sequoia 15+ (app mã nguồn mở chưa ký Gatekeeper):*
    1. Mở **Terminal** và chạy lệnh gỡ cờ cách ly một lần duy nhất:
       ```bash
       xattr -cr "/Applications/Cozy Focus.app"
       ```
    2. Hoặc vào **System Settings → Privacy & Security**, kéo xuống mục Security và bấm **Open Anyway** ở dòng *Cozy Focus*.
    3. Cấp quyền **Automation** nếu dùng tính năng giám sát tab trình duyệt.
- **Android:**
  - Tải `Cozy-Focus-Android.apk` (hoặc `app-debug.apk`), chạm để cài và bật **Cho phép cài đặt từ nguồn không xác định** nếu máy hỏi.

### Cách 2: Tải Từ GitHub Actions Artifacts (Bản Build Mới Nhất Theo Commit)
1. Vào tab **[Actions](https://github.com/kn-tc/Focus-app/actions)** (cần đăng nhập tài khoản GitHub) và bấm vào lượt chạy xanh mới nhất.
2. Kéo xuống mục **Artifacts** để tải:
   - `cozy-focus-windows` (chứa cả `Setup.exe` và `Portable.exe`)
   - `cozy-focus-macos` (chứa bản Universal `.dmg` & `.zip` cho cả Apple Silicon & Intel)
   - `cozy-focus-android-apk` (chứa `app-debug.apk`)

---

## Hướng Dẫn Sử Dụng

1. **Bắt đầu phiên Focus:**
   - Bấm **Focus** ở thanh dưới cùng.
   - Chọn **Countdown** (`5–120 phút` + tự nghỉ giải lao) hoặc **Flowtime** (đếm xuôi tối đa `120 phút`, gợi ý thời gian nghỉ theo tỉ lệ `1:5`, tùy chỉnh được `1:3`–`1:8`).
   - Chọn **Tag**, nhập **Mục tiêu 1 dòng**, và ghi chú nhanh các ý nghĩ vẩn vơ vào **Quick Brain Dump**.
2. **Deep Focus Shield, Chế Độ Soft/Strict & Cơ Chế Cam Kết Quy Tắc:**
   - Các quy tắc chặn mặc định (`chrome.exe` / `msedge.exe` lọc `YouTube|Facebook|TikTok|Instagram|Reddit`, và `LeagueClient.exe`) được **bật sẵn mặc định**.
   - **Soft Mode (Mặc định):** Hiện khiên nhắc nhẹ 10 giây kèm mục tiêu 1 dòng để bạn quay lại việc chính êm ái. Bạn có thể bật **Strict Mode** trong **Settings (⚙️) → Deep Focus** nếu muốn tự động ẩn/thu nhỏ app bị chặn ngay lập tức.
   - **Phí Cam Kết (`2.000 Socks` + 3 Ngày Miễn Phí + `500 Socks/ngày` Duy Trì):**
     - Thêm app mới hoặc nối thêm từ khóa mới vào trình duyệt luôn **MIỄN PHÍ**.
     - Tắt/xóa quy tắc hoặc gỡ từng từ khóa tốn **`2.000 Socks`** để tránh phá luật theo cảm tính.
     - Khi tắt **quy tắc mặc định** hoặc gỡ **từ khóa mặc định**, bạn được **miễn phí 3 ngày đầu**, sau đó tốn **`500 Socks/ngày`** duy trì; nếu không đủ Socks, ứng dụng tự động bật lại quy tắc mặc định để bảo vệ tập trung! Bấm **Restore** để khôi phục mặc định luôn **MIỄN PHÍ**.
   - **Windows quyền cao hơn:** Lần đầu mở app, bấm **Grant System Access** (UAC) nếu muốn Shield giám sát được cả app/game chạy quyền Admin.
   - **Android:** Chế độ Deep Focus phát hiện khi bạn thoát khỏi ứng dụng trong lúc đang tập trung.
3. **Âm Thanh & Nhạc 100% Offline:**
   - Bấm nút **Sound** ở góc trên để trộn **8 Màu Nhiễu**, **5 Âm Thanh Môi Trường**, **Binaural Beats** (`14Hz`/`40Hz`), và **Offline Rhodes Lo-fi** (mặc định, chỉnh được `60–90 BPM`).
   - Để phát kho nhạc `.mp3` / `.ogg` / `.wav` / `.m4a` trên máy, chuyển sang **Local Folder → Pick Folder** (stream file dung lượng lớn cực nhẹ RAM, crossfade 2 giây).
4. **Tùy Chỉnh Không Gian & Mã Admin (`4117`):**
   - Vào **Settings (⚙️) → Personalize** để đổi tên Bean, thời gian Focus/Break mặc định, tỉ lệ Flowtime, ánh sáng phòng (`Auto` / `Dawn` / `Morning` / `Afternoon` / `Golden` / `Night`), **Hiệu Ứng Thời Tiết Động** (`Auto`, `Clear`, `Rain`, `Snow`, `Sakura Petals`, `Fireflies`), và tốc độ Lo-fi BPM.
   - Phần chỉnh **Socks**, **Scarves**, **Streak** được khóa bằng **mã PIN Admin (`lam_gi_de_an_vay`)**.
5. **Phần Thưởng, 20 Skin, 7 Phòng & Chuyển Máy:**
   - Nhận **Socks** (`1/phút` + thưởng chuỗi tối đa `+50%`) và **Scarves** (`1` mỗi block `45 phút` + `+5` khi lấp đủ 8 món mỗi phòng) để mở **7 Phòng Ấm Cúng** (*Office, Living Room, Garden, Café Corner, Cozy Library, Rainy Rooftop Loft, Sakura Courtyard*), **56 Nội Thất**, **20 Skin Bean** (6 skin gốc + **`Skin 01`–`Skin 12`** 12 Con Giáp + **`Skin 13`** Võ Sĩ + **`Skin 14`** Nhà Sư Bịt Mắt), và **9 Phụ Kiện** (`Wardrobe` / `Shop`).
   - Chuyển tiến trình sang máy khác bằng **`Portable.exe`** hoặc **Settings → Data & Backup → Export / Import JSON**.

*Đặc tả kỹ thuật:* Xem [docs/SPEC.md](docs/SPEC.md).
