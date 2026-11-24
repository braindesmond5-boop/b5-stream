# B5 Stream

Lightweight, cross-platform church live streaming studio (macOS + Windows) inspired by the ultra-light B5 Code architecture—no Electron, no heavy RAM footprint.

## Features
- **One-Click Church Scenes:** Pre-Service Countdown, Main Camera, Slides / Screen Share, Picture-in-Picture (Slides + Preacher), and Welcome Card with Fade/Cut transitions.
- **Built-In Bible Quotations:** Instant reference lookup (`John 3:16`, `Psalm 23:1-3`, etc.), 45+ built-in offline KJV scriptures, online lookup with automatic offline caching (`KJV`, `WEB`, `BBE`), custom paste for any translation (NIV/NKJV/ESV), Sermon Verse Queue, and two display modes (**Lower-Third Banner** or **Full-Screen Scripture Card**).
- **Overlays & Branding:** Speaker Lower Thirds, scrolling Announcement Ticker, and Church Logo watermark.
- **Audio Mixer:** Soundboard/Mic + Slides audio channels with real-time VU meters, volume sliders, and mute buttons.
- **Hardware-Accelerated Streaming & Recording:** Bundled FFmpeg (`h264_videotoolbox` on macOS, `libx264 ultrafast` on Windows) supporting YouTube Live, Facebook Live, Custom RTMP, Multistreaming, and crash-safe local `.mp4` recording.
- **Mobile Volunteer Remote:** Open `http://<your-computer-ip>:4355/remote` on a phone or iPad over church Wi-Fi so a second volunteer can project Bible verses and switch scenes.

## Quick Start

```bash
npm install
npm start
```
Then open **http://localhost:4355** (or build the native window below).

## Build Native Desktop App (No Electron)
- **macOS (`~/Applications/B5 Stream.app`):**
  ```bash
  npm run build:mac
  ```
- **Windows (`windows/bin/B5Stream.exe`):**
  ```powershell
  npm run build:win
  ```

## Tests
```bash
npm test
```
