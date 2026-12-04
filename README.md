# B5 Stream

Ultra-lightweight, native church live streaming studio for **macOS** and **Windows** — no Electron, no heavy RAM footprint (~90 MB backend RAM during live 720p30 streaming + local recording).

## Features
- **Multi-Layer Broadcast Compositor:** Cameras (Zero-Copy GPU), Screen/Window Capture, IP/PTZ RTSP Cameras, Wireless Phone Cameras, Images, Slideshows, Videos, Playlists, Nested Scenes, and 70+ animated templates, clocks, entrances, and idle animations.
- **Built-In Offline-First Bible Quotations:** Instant reference lookup (`John 3:16`, `Psalm 23:1-3`, etc.), 45+ built-in offline KJV scriptures, online lookup with automatic local caching (`KJV`, `WEB`, `BBE`), custom paste for any translation, Sermon Verse Queue, and Lower-Third or Full-Screen display modes.
- **Pro Church Audio Mixer & DSP:** Multi-bus mixer with HPF, De-Esser, Noise Gate, Compressor, Limiter, and church presets (Sermon, Worship, Soundboard, Outdoor/Crowd).
- **Hardware-Accelerated Multistreaming & Recording:** Bundled FFmpeg (`h264_videotoolbox` on macOS; `libx264` ultrafast/zerolatency + optional `h264_nvenc` / `h264_qsv` / `h264_amf` on Windows) supporting YouTube Live, Facebook Live, Custom RTMP, simultaneous multistreaming, and crash-safe local `.mp4`/`.mkv` recording.
- **Mobile Volunteer Remote & 2nd-Monitor Projector:** Open `http://<your-computer-ip>:4355/remote` on a phone or iPad over Wi-Fi so a volunteer can project Bible verses and switch scenes, plus full-screen projector output for church screens.
- **Native Desktop Apps (No Electron):**
  - **macOS:** Native Swift + `WKWebView` + AVFoundation + CoreGraphics (`~/Applications/B5 Stream.app`) with native macOS menu bar.
  - **Windows:** Native C# + WebView2 (`windows/bin/B5Stream.exe`) with dark title bar, Per-Monitor DPI, native menu bar, and Desktop/Start Menu shortcuts.

---

## Quick Run Anywhere (Windows & macOS)

Requires **Node.js 20+**:

```bash
npx b5-stream
```

Or build & launch the native desktop app (`B5Stream.exe` on Windows / `B5 Stream.app` on macOS):

```bash
npx b5-stream --desktop
```

---

## Install on Windows (One-Line PowerShell Command)

Open **PowerShell** on Windows 10/11 and run:

```powershell
irm https://raw.githubusercontent.com/braindesmond5-boop/b5-stream/main/windows/install.ps1 | iex
```

This automatically verifies/installs Node.js 20+, downloads B5 Stream, compiles the native `B5Stream.exe`, creates **Desktop** and **Start Menu** shortcuts, and launches the app. Run the same command anytime to update (your saved `data/` settings and stream keys are preserved).

> **Installing over local Wi-Fi from a Mac running B5 Stream:**
> ```powershell
> irm http://<mac-lan-ip>:4355/win | iex
> ```

---

## Install on macOS

Requires **Node.js 20+** and Xcode Command Line Tools (`xcode-select --install`).

```bash
git clone https://github.com/braindesmond5-boop/b5-stream.git
cd b5-stream
npm install
npm run build:mac
```

This builds and installs **`~/Applications/B5 Stream.app`**.

> **Tip (Remember Permissions Across Rebuilds):** Create a self-signed Code Signing certificate named `B5 Stream Local Dev` in Keychain Access before running `npm run build:mac`. `mac/build.sh` detects it automatically so macOS remembers your Camera, Microphone, and Screen Recording permissions permanently.

---

## Run in Any Browser (Dev / Quick Start)

```bash
npm install
npm start
```

Open **http://localhost:4355** in your browser.

## Tests

```bash
npm test
```
