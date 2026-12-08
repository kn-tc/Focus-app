# Cozy Focus

**English** | **[Tiếng Việt](#cozy-focus-tiếng-việt)**

An **offline-first, free-to-earn** productivity desktop and mobile application combining evidence-based cognitive focus mechanics with a minimalist companion (**Bean**) and a full procedural acoustic & local music studio.

- **Zero Fluff:** No ads, no real-money IAP, no login, no distracting mini-games.
- **Cross-Platform:** Windows (`Setup.exe` & `Portable.exe`), macOS (`.dmg` / `.zip`), and Android (`.apk` via Capacitor).

---

## Download & Installation Guide

### Option 1: From GitHub Releases (Recommended — No GitHub Login Needed)
Open the **[Releases](https://github.com/kn-tc/Focus-app/releases)** page (published when a version tag like `v1.0.0` is pushed) and download the file for your device:
- **Windows:**
  - **`Cozy Focus-1.0.0-Portable.exe`** *(No install required)* — put it in any folder (or USB/OneDrive) and double-click to run. Data is saved right beside it in `data/cozyfocus.sqlite`.
  - **`Cozy Focus-1.0.0-Setup.exe`** *(Installer)* — double-click to install with Desktop & Start Menu shortcuts. Data is saved in `%APPDATA%/Cozy Focus/cozyfocus.sqlite`.
  - *If Windows SmartScreen appears ("Windows protected your PC"):* click **More info → Run anyway** (normal for unsigned local/open-source builds).
- **macOS (Apple Silicon `arm64` & Intel `x64`):**
  - Download `Cozy Focus-1.0.0-arm64-mac.dmg` (M1/M2/M3/M4) or `Cozy Focus-1.0.0-x64-mac.dmg` (Intel).
  - Open the `.dmg` and drag **Cozy Focus** into **Applications**.
  - *First launch (unsigned app):* **Right-click → Open → Open** to bypass Gatekeeper, then allow **Automation** access when prompted if using Deep Focus tab monitoring.
- **Android:**
  - Download `Cozy-Focus-Android.apk` (or `app-debug.apk`), tap to open, and allow **Install from unknown sources** if prompted.

### Option 2: From GitHub Actions Artifacts (Latest Commit Builds)
1. Open **[Actions](https://github.com/kn-tc/Focus-app/actions)** (requires a GitHub login) and click the latest green workflow run.
2. Scroll to **Artifacts** and download:
   - `cozy-focus-windows` (contains both `Setup.exe` and `Portable.exe`)
   - `cozy-focus-macos` (contains `.dmg` & `.zip` for `arm64` and `x64`)
   - `cozy-focus-android-apk` (contains `app-debug.apk`)

---

## User Guide

1. **Start a Focus Session:**
   - Click **Focus** at the bottom dock.
   - Pick **Countdown** (`5–120m` + optional auto-break) or **Flowtime** (counts up to `120m`, suggests proportional break at `1:5` ratio).
   - Add a **Tag**, optional **1-line Micro-Intention**, and park distracting thoughts in **Quick Brain Dump**.
2. **Deep Focus Shield & Strict Mode:**
   - Open **Settings (⚙️) → Deep Focus** to toggle or add `.exe` apps (e.g., `Zalo.exe`, `LeagueClient.exe`) or browser distraction regexes (`YouTube|Facebook|TikTok|Instagram|Reddit`).
   - **Strict Mode (Default ON):** Automatically minimizes/hides blocked apps or tabs without closing your browser or losing work. Turn it off if you prefer the **Soft 10s Grace Shield**.
   - **Windows Elevated Apps:** On first launch, click **Grant System Access** (UAC) so the Shield can monitor and minimize elevated apps/games.
   - **Android:** Deep Focus detects when you leave Cozy Focus during an active session.
3. **100% Offline Sound & Music:**
   - Click **Sound** in the Top HUD to mix **8 Noise Colors**, **5 Environmental Foley layers**, **Binaural Beats** (`14Hz`/`40Hz`), and **Offline Rhodes Lo-fi** (default music mode, adjustable `60–90 BPM`).
   - To play your own `.mp3` / `.ogg` / `.wav` / `.m4a` collection, switch to **Local Folder** and click **Pick Folder** (streams large mixes with minimal RAM and 2s crossfade).
4. **Customize Parameters & Admin PIN (`4117`):**
   - Open **Settings (⚙️) → Personalize** to edit Bean's name, default Focus/Break minutes, Flowtime ratio, circadian lighting (`Auto` / `Dawn` / `Morning` / `Afternoon` / `Golden` / `Night`), and Lo-fi BPM.
   - Editing **Socks**, **Scarves**, or **Streak** is locked behind Admin PIN **`4117`**.
5. **Rewards, Rooms & Moving Devices:**
   - Earn **Socks** (`1/min` + up to `+50%` streak bonus) and **Scarves** (`1` per `45m` block + `+5` per completed 8-slot room) to unlock **4 Rooms**, **32 Furniture items**, **6 Skins**, and **9 Accessories** (`Wardrobe` / `Shop`).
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
npm run dist:mac    # Build macOS .dmg & .zip (requires macOS)
npm run dist:apk    # Build Android app-debug.apk (requires JDK 17+ & Android SDK)
```

*Specification:* See [docs/SPEC.md](docs/SPEC.md).

---

# Cozy Focus (Tiếng Việt)

Ứng dụng năng suất **100% offline-first, cày chay hoàn toàn miễn phí** cho desktop và mobile, kết hợp các cơ chế tập trung dựa trên khoa học nhận thức cùng người bạn đồng hành tối giản (**Bean**) và phòng thu âm thanh/nhạc offline đầy đủ.

- **Không chiêu trò:** Không quảng cáo, không nạp tiền (IAP), không cần đăng nhập, không mini-game gây xao nhãng.
- **Đa nền tảng:** Windows (`Setup.exe` & `Portable.exe`), macOS (`.dmg` / `.zip`), và Android (`.apk` qua Capacitor).

---

## Hướng Dẫn Tải & Cài Đặt

### Cách 1: Tải Từ GitHub Releases (Khuyên Dùng — Không Cần Đăng Nhập GitHub)
Mở trang **[Releases](https://github.com/kn-tc/Focus-app/releases)** (được tạo khi đẩy tag phiên bản như `v1.0.0`) và tải đúng file cho máy của bạn:
- **Windows:**
  - **`Cozy Focus-1.0.0-Portable.exe`** *(Không cần cài đặt)* — đặt ở bất kỳ thư mục nào (hoặc USB/OneDrive) và nháy đúp để chạy. Dữ liệu tự lưu ngay cạnh file tại `data/cozyfocus.sqlite`.
  - **`Cozy Focus-1.0.0-Setup.exe`** *(Bộ cài chuẩn)* — nháy đúp để cài vào máy kèm shortcut Desktop & Start Menu. Dữ liệu lưu ở `%APPDATA%/Cozy Focus/cozyfocus.sqlite`.
  - *Nếu Windows SmartScreen hiện cảnh báo ("Windows protected your PC"):* bấm **More info → Run anyway** (bình thường với app build cục bộ chưa ký chứng chỉ số).
- **macOS (Apple Silicon `arm64` & Intel `x64`):**
  - Tải `Cozy Focus-1.0.0-arm64-mac.dmg` (máy chip M1/M2/M3/M4) hoặc `Cozy Focus-1.0.0-x64-mac.dmg` (chip Intel).
  - Mở file `.dmg` rồi kéo **Cozy Focus** vào thư mục **Applications**.
  - *Lần mở đầu tiên (app chưa ký):* **Chuột phải → Open → Open** để vượt Gatekeeper, và cấp quyền **Automation** nếu dùng tính năng giám sát tab trình duyệt.
- **Android:**
  - Tải `Cozy-Focus-Android.apk` (hoặc `app-debug.apk`), chạm để cài và bật **Cho phép cài đặt từ nguồn không xác định** nếu máy hỏi.

### Cách 2: Tải Từ GitHub Actions Artifacts (Bản Build Mới Nhất Theo Commit)
1. Vào tab **[Actions](https://github.com/kn-tc/Focus-app/actions)** (cần đăng nhập tài khoản GitHub) và bấm vào lượt chạy xanh mới nhất.
2. Kéo xuống mục **Artifacts** để tải:
   - `cozy-focus-windows` (chứa cả `Setup.exe` và `Portable.exe`)
   - `cozy-focus-macos` (chứa `.dmg` & `.zip` cho `arm64` và `x64`)
   - `cozy-focus-android-apk` (chứa `app-debug.apk`)

---

## Hướng Dẫn Sử Dụng

1. **Bắt đầu phiên Focus:**
   - Bấm **Focus** ở thanh dưới cùng.
   - Chọn **Countdown** (`5–120 phút` + tự nghỉ giải lao) hoặc **Flowtime** (đếm xuôi tối đa `120 phút`, gợi ý thời gian nghỉ theo tỉ lệ `1:5`).
   - Chọn **Tag**, nhập **Mục tiêu 1 dòng**, và ghi chú nhanh các ý nghĩ vẩn vơ vào **Quick Brain Dump**.
2. **Deep Focus Shield & Strict Mode:**
   - Vào **Settings (⚙️) → Deep Focus** để bật/thêm app `.exe` (ví dụ `Zalo.exe`, `LeagueClient.exe`) hoặc Regex lọc tab trình duyệt (`YouTube|Facebook|TikTok|Instagram|Reddit`).
   - **Strict Mode (Mặc định BẬT):** Tự động thu nhỏ/ẩn app hoặc tab bị chặn mà không đóng trình duyệt hay làm mất dữ liệu. Có thể tắt nếu muốn dùng kiểu **Soft Shield 10s**.
   - **Windows quyền cao hơn:** Lần đầu mở app, bấm **Grant System Access** (UAC) để Shield xử lý được cả app/game chạy quyền Admin.
   - **Android:** Chế độ Deep Focus phát hiện khi bạn thoát khỏi ứng dụng trong lúc đang tập trung.
3. **Âm Thanh & Nhạc 100% Offline:**
   - Bấm nút **Sound** ở góc trên để trộn **8 Màu Nhiễu**, **5 Âm Thanh Môi Trường**, **Binaural Beats** (`14Hz`/`40Hz`), và **Offline Rhodes Lo-fi** (mặc định, chỉnh được `60–90 BPM`).
   - Để phát kho nhạc `.mp3` / `.ogg` / `.wav` / `.m4a` trên máy, chuyển sang **Local Folder → Pick Folder** (stream file dung lượng lớn cực nhẹ RAM, crossfade 2 giây).
4. **Tùy Chỉnh Thông Số & Mã Admin (`4117`):**
   - Vào **Settings (⚙️) → Personalize** để đổi tên Bean, thời gian Focus/Break mặc định, tỉ lệ Flowtime, ánh sáng phòng (`Auto` / `Dawn` / `Morning` / `Afternoon` / `Golden` / `Night`), và tốc độ Lo-fi BPM.
   - Phần chỉnh **Socks**, **Scarves**, **Streak** được khóa bằng **mã PIN Admin (`4117`)**.
5. **Phần Thưởng, Trang Trí & Chuyển Máy:**
   - Nhận **Socks** (`1/phút` + thưởng chuỗi tối đa `+50%`) và **Scarves** (`1` mỗi block `45 phút` + `+5` khi lấp đủ 8 món mỗi phòng) để mở **4 Phòng**, **32 Nội Thất**, **6 Skin**, và **9 Phụ Kiện** (`Wardrobe` / `Shop`).
   - Chuyển tiến trình sang máy khác bằng **`Portable.exe`** hoặc **Settings → Data & Backup → Export / Import JSON**.

*Đặc tả kỹ thuật:* Xem [docs/SPEC.md](docs/SPEC.md).
