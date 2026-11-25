import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import net from "node:net";
import { normalizeReference, BibleService } from "../server/bible.js";
import { buildFfmpegArgs, buildRtmpUrl, parseFfmpegStats, parseRtmpFailure, redactStreamKeys, computeStreamHealth, testRtmpDestination } from "../server/ffmpeg.js";
import { DEFAULT_DSP, DSP_PRESETS } from "../web/audio.js";
import {
  TEXT_TEMPLATES,
  CLOCK_STYLES,
  ENTRANCE_ANIMS,
  IDLE_ANIMS,
  renderTextTemplate,
  renderClockWidget,
  renderRichTextOverlay
} from "../web/motion-graphics.js";
import { validateNetcamUrl } from "../server/netcam.js";
import { ReplayBuffer } from "../server/replay.js";
import { Store, validateRecordingsDir } from "../server/store.js";
import { buildQrMatrix, renderQrSvg } from "../web/qr.js";

test("normalizeReference expands common Bible book abbreviations", () => {
  assert.equal(normalizeReference("jn 3:16"), "John 3:16");
  assert.equal(normalizeReference("ps 23:1-3"), "Psalm 23:1-3");
  assert.equal(normalizeReference("1cor 13:4-7"), "1 Corinthians 13:4-7");
  assert.equal(normalizeReference("phil 4:13"), "Philippians 4:13");
});

test("BibleService resolves offline KJV verses without network", async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b5stream-bible-"));
  const svc = new BibleService(tmp);
  const v = await svc.lookup("jn 3:16", "kjv");
  assert.equal(v.reference, "John 3:16");
  assert.equal(v.source, "offline");
  assert.match(v.text, /everlasting life/);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("buildFfmpegArgs uses h264_videotoolbox on macOS and libx264 on Windows", () => {
  const macArgs = buildFfmpegArgs({
    destinations: [{ enabled: true, url: "rtmp://a.rtmp.youtube.com/live2", key: "abc" }],
    platform: "darwin",
    encoder: "auto"
  });
  assert.ok(macArgs.includes("h264_videotoolbox"));
  assert.ok(macArgs.includes("-allow_sw"));
  assert.ok(macArgs.includes("high"));
  assert.ok(macArgs.includes("bt709"));
  assert.ok(macArgs.includes("aac_low"));
  assert.ok(macArgs.includes("rtmp://a.rtmp.youtube.com/live2/abc"));

  const winArgs = buildFfmpegArgs({
    destinations: [{ enabled: true, url: "rtmp://a.rtmp.youtube.com/live2", key: "abc" }],
    platform: "win32",
    encoder: "auto"
  });
  assert.ok(winArgs.includes("libx264"));
  assert.ok(winArgs.includes("-sc_threshold"));
  assert.ok(winArgs.includes("-keyint_min"));
});

test("testRtmpDestination validates URLs and measures live TCP reachability", async () => {
  const bad = await testRtmpDestination({ id: "x", name: "Bad", url: "http://example.com" });
  assert.equal(bad.ok, false);

  const srv = net.createServer((sock) => sock.end());
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const { port } = srv.address();
  try {
    const ok = await testRtmpDestination({ id: "local", name: "Local RTMP", url: `rtmp://127.0.0.1:${port}/live`, key: "k" }, 2000);
    assert.equal(ok.ok, true);
    assert.equal(typeof ok.latencyMs, "number");
    assert.match(ok.detail, /Reachable/);
  } finally {
    srv.close();
  }
});

test("Broadcast audio DSP defaults and church presets expose HPF, De-Esser, Gate Hold, and Comp Makeup", () => {
  assert.equal(DEFAULT_DSP.hpfFreq, 85);
  assert.equal(DEFAULT_DSP.gateHoldMs, 260);
  assert.equal(DEFAULT_DSP.deEsserFreq, 6500);
  assert.equal(DEFAULT_DSP.compMakeupDb, 0);
  assert.equal(DEFAULT_DSP.bypassed, false);
  assert.equal(DEFAULT_DSP.gateRangeDb, -18);
  assert.equal(DEFAULT_DSP.eqMud, 0);
  assert.ok(DSP_PRESETS.sermon.hpfEnabled && DSP_PRESETS.sermon.deEsserEnabled && DSP_PRESETS.sermon.compMakeupDb > 0);
  assert.ok(DSP_PRESETS.worship.hpfEnabled && DSP_PRESETS.worship.gateEnabled === false);
  assert.ok(DSP_PRESETS.soundboard.hpfEnabled && DSP_PRESETS.soundboard.gateEnabled === false);
  const churchPresets = Object.values(DSP_PRESETS).filter((p) => p.group === "church");
  assert.equal(churchPresets.length, 8);
  assert.ok(DSP_PRESETS.ghPastorCrowd.gateEnabled && DSP_PRESETS.ghPastorCrowd.hpfFreq >= 120 && DSP_PRESETS.ghPastorCrowd.eqMud < 0);
  assert.ok(DSP_PRESETS.ghOpenAir.hpfFreq >= 150 && DSP_PRESETS.ghOpenAir.gateEnabled && DSP_PRESETS.ghOpenAir.gateRangeDb <= -18);
});

test("All 26 animated templates, 14 clocks, 20 entrances, and 10 idle animations render cleanly without errors", () => {
  const gradStub = { addColorStop() {} };
  const makeMockCtx = () => ({
    globalAlpha: 1,
    fillStyle: "#fff",
    strokeStyle: "#fff",
    lineWidth: 1,
    lineCap: "butt",
    font: "",
    textAlign: "left",
    textBaseline: "middle",
    shadowColor: "",
    shadowBlur: 0,
    shadowOffsetY: 0,
    filter: "none",
    save() {},
    restore() {},
    beginPath() {},
    closePath() {},
    clip() {},
    moveTo() {},
    lineTo() {},
    arc() {},
    arcTo() {},
    bezierCurveTo() {},
    rect() {},
    fill() {},
    stroke() {},
    fillRect() {},
    strokeRect() {},
    fillText() {},
    strokeText() {},
    translate() {},
    scale() {},
    rotate() {},
    transform() {},
    setLineDash() {},
    measureText: (txt) => ({ width: String(txt || "").length * 10 }),
    createLinearGradient: () => gradStub,
    createRadialGradient: () => gradStub
  });

  const tplKeys = Object.keys(TEXT_TEMPLATES);
  const clockKeys = Object.keys(CLOCK_STYLES);
  const entKeys = Object.keys(ENTRANCE_ANIMS);
  const idleKeys = Object.keys(IDLE_ANIMS);

  assert.ok(tplKeys.length >= 8, `Expected >=8 pro templates, got ${tplKeys.length}`);
  assert.ok(clockKeys.length >= 14, `Expected >=14 clocks, got ${clockKeys.length}`);
  assert.ok(entKeys.length >= 20, `Expected >=20 entrances, got ${entKeys.length}`);
  assert.ok(idleKeys.length >= 10, `Expected >=10 idle anims, got ${idleKeys.length}`);

  const ctx = makeMockCtx();
  for (const style of tplKeys) {
    for (const animIn of ["choreographed", "bounce-in", "glitch-in", "split-curtain", "typewriter"]) {
      for (const t of [0, 220, 1200]) {
        renderTextTemplate(ctx, 40, 500, 620, 110, 1, {
          id: `tpl-${style}`,
          templateStyle: style,
          headline: "Sunday Worship Live",
          subline: "Grace Sanctuary · John 3:16",
          badge: "LIVE",
          animIn,
          idleAnim: "sheen"
        }, 1000 + t, 1000);
      }
    }
  }

  for (const animIn of entKeys) {
    for (const idleAnim of idleKeys) {
      renderRichTextOverlay(ctx, 40, 40, 400, 90, 1, {
        text: "Welcome to Church\nLive Stream",
        animIn,
        idleAnim
      }, 1300, 1000);
    }
  }

  const fakeState = { streaming: true, recording: false, startedAt: Date.now() - 42000, countdownSeconds: 300, countdownRemaining: 45, countdownRunning: true };
  for (const clockStyle of clockKeys) {
    renderClockWidget(ctx, 900, 40, 260, 120, 1, {
      id: `clk-${clockStyle}`,
      clockStyle,
      label: "LIVE",
      showSeconds: true,
      showDate: true,
      animIn: "pop",
      idleAnim: "sheen"
    }, 1500, fakeState, 1000);
  }
});

test("buildFfmpegArgs uses tee muxer for multistream + local recording", () => {
  const args = buildFfmpegArgs({
    destinations: [
      { enabled: true, url: "rtmp://yt/live2", key: "k1" },
      { enabled: true, url: "rtmps://fb/rtmp", key: "k2" }
    ],
    recordFile: "/tmp/service.mp4",
    platform: "darwin"
  });
  assert.ok(args.includes("tee"));
  const teeTarget = args[args.length - 1];
  assert.match(teeTarget, /onfail=ignore\]rtmp:\/\/yt\/live2\/k1/);
  assert.match(teeTarget, /onfail=ignore\]rtmps:\/\/fb\/rtmp\/k2/);
  assert.match(teeTarget, /\/tmp\/service\.mp4/);
});

test("buildRtmpUrl rejects non-RTMP schemes and tee injection payloads", () => {
  assert.throws(() => buildRtmpUrl({ url: "/etc/passwd", key: "" }));
  assert.throws(() => buildRtmpUrl({ url: "file:///tmp/out.flv", key: "" }));
  assert.throws(() => buildRtmpUrl({ url: "rtmp://yt/live2", key: "abc|[f=flv]/tmp/pwn.flv" }));
  assert.throws(() => buildRtmpUrl({ url: "-f flv", key: "" }));
  assert.equal(buildRtmpUrl({ url: "rtmps://live.example.com/app/", key: "my-key" }), "rtmps://live.example.com/app/my-key");
});

test("validateNetcamUrl blocks loopback, link-local SSRF, and unsupported protocols", () => {
  assert.equal(validateNetcamUrl("http://127.0.0.1:4355/api/state").ok, false);
  assert.equal(validateNetcamUrl("rtsp://localhost:554/stream").ok, false);
  assert.equal(validateNetcamUrl("http://169.254.169.254/latest/meta-data").ok, false);
  assert.equal(validateNetcamUrl("file:///etc/hosts").ok, false);
  assert.equal(validateNetcamUrl("srt://192.168.1.50:9000").ok, false);
  assert.equal(validateNetcamUrl("rtsp://192.168.1.50:554/stream1").ok, true);
});

test("ReplayBuffer detects both WebM EBML and MP4 ftyp init headers cleanly", () => {
  const rb = new ReplayBuffer();
  rb.arm(30);
  const ebml = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 0x01, 0x02]);
  const chunk = Buffer.from([0x01, 0x02, 0x03, 0x04]);
  rb.push(ebml);
  rb.push(chunk);
  assert.equal(rb.chunks.length, 1);

  // New Safari/WKWebView MP4 ftyp segment resets buffer cleanly
  const ftyp = Buffer.from([0x00, 0x00, 0x00, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d]);
  rb.push(ftyp);
  assert.equal(rb.chunks.length, 0);
  assert.deepEqual(rb.initChunk, ftyp);
  rb.push(chunk);
  assert.equal(rb.chunks.length, 1);
});

test("parseFfmpegStats extracts fps, bitrate, time, speed, frames, and drop", () => {
  const st = parseFfmpegStats("frame=  310 fps= 30.1 q=-0.0 size= 2048kB time=00:00:10.33 bitrate=1623.4kbits/s dup=0 drop=2 speed=1.00x");
  assert.equal(st.fps, "30.1");
  assert.equal(st.bitrate, "1623.4kbits/s");
  assert.equal(st.time, "00:00:10.33");
  assert.equal(st.speed, "1.00x");
  assert.equal(st.frame, 310);
  assert.equal(st.drop, 2);
  assert.equal(st.bitrateKbps, 1623);
  assert.equal(st.speedNum, 1);
});

test("computeStreamHealth classifies Excellent, Unstable, Poor, and RTMP Failed states", () => {
  const now = 100000;
  const activeDestinations = [{ id: "youtube", name: "YouTube Live" }];

  const good = computeStreamHealth({
    streaming: true,
    recording: true,
    startedAt: now - 10000,
    stats: { frame: 300, drop: 0, fpsNum: 30, speedNum: 1.0, bitrateKbps: 2480 },
    targetFps: 30,
    targetBitrateKbps: 2500,
    activeDestinations,
    now
  });
  assert.equal(good.level, "good");
  assert.equal(good.label, "Excellent");
  assert.equal(good.bars, 3);
  assert.equal(good.destinations.length, 2);

  const fair = computeStreamHealth({
    streaming: true,
    recording: false,
    startedAt: now - 10000,
    stats: { frame: 300, drop: 6, fpsNum: 29, speedNum: 0.96, bitrateKbps: 2400 },
    targetFps: 30,
    targetBitrateKbps: 2500,
    activeDestinations,
    now
  });
  assert.equal(fair.level, "fair");
  assert.equal(fair.label, "Unstable");
  assert.equal(fair.bars, 2);

  const poor = computeStreamHealth({
    streaming: true,
    recording: false,
    startedAt: now - 10000,
    stats: { frame: 300, drop: 0, fpsNum: 18, speedNum: 0.62, bitrateKbps: 700 },
    targetFps: 30,
    targetBitrateKbps: 2500,
    activeDestinations,
    now
  });
  assert.equal(poor.level, "poor");
  assert.equal(poor.label, "Poor");
  assert.equal(poor.bars, 1);

  const failed = computeStreamHealth({
    streaming: false,
    recording: true,
    startedAt: now - 10000,
    stats: { frame: 300, drop: 0, fpsNum: 30, speedNum: 1.0, bitrateKbps: 2500 },
    targetFps: 30,
    targetBitrateKbps: 2500,
    rtmpErrors: [{ destinationId: "youtube", destinationName: "YouTube Live", reason: "Connection refused" }],
    activeDestinations,
    now
  });
  assert.equal(failed.level, "poor");
  assert.equal(failed.label, "RTMP Failed");
  assert.equal(failed.bars, 0);
  assert.equal(failed.destinations[0].status, "failed");
  assert.equal(failed.destinations[1].status, "live");
});

test("parseRtmpFailure detects tee and single-output RTMP errors and redacts stream keys", () => {
  const dests = [
    { id: "youtube", name: "YouTube Live", url: "rtmp://a.rtmp.youtube.com/live2", key: "secret-yt-key", fullUrl: "rtmp://a.rtmp.youtube.com/live2/secret-yt-key" }
  ];

  // Tee muxer indexed RTMP slave failure
  const teeErr = parseRtmpFailure("[tee @ 0x1] Slave muxer #0 failed: Connection refused, continuing with 1/2 slaves.", dests);
  assert.deepEqual(teeErr, { index: 0, destinationId: "youtube", destinationName: "YouTube Live", reason: "Connection refused" });

  // Tee muxer local recording slave (#1) is NOT reported as an RTMP failure
  assert.equal(parseRtmpFailure("[tee @ 0x1] Slave muxer #1 failed: No space left on device, continuing with 1/2 slaves.", dests), null);

  // Single-output RTMP failure
  const singleErr = parseRtmpFailure("[out#0/flv @ 0x1] Error opening output rtmp://a.rtmp.youtube.com/live2/secret-yt-key: Connection refused", dests);
  assert.deepEqual(singleErr, { index: 0, destinationId: "youtube", destinationName: "YouTube Live", reason: "Connection refused" });

  // Stream key redaction
  const redacted = redactStreamKeys("Error opening rtmp://a.rtmp.youtube.com/live2/secret-yt-key: fail", dests);
  assert.ok(!redacted.includes("secret-yt-key"));
  assert.ok(redacted.includes("[REDACTED]"));
});

test("Store persists config atomically and rejects unsafe recordingsDir (.app bundles)", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "b5stream-store-"));
  const s1 = new Store(tmp);
  s1.save({ churchName: "Victory Chapel", recordingsDir: "/System/Applications/Calculator.app" });
  const s2 = new Store(tmp);
  assert.equal(s2.config.churchName, "Victory Chapel");
  assert.ok(!s2.config.recordingsDir.endsWith(".app"));
  assert.notEqual(validateRecordingsDir("/Applications/Safari.app", "/tmp/fallback"), "/Applications/Safari.app");
  fs.rmSync(tmp, { recursive: true, force: true });
});

test("QR generator preserves ISO/IEC 18004 mandatory dark module (N-8, 8) and 4-module quiet zone", () => {
  const samples = [
    "https://10.0.0.1:4356/m",
    "https://192.168.1.50:4356/mobile-cam?room=src-abc123",
    "https://192.168.100.200:4356/mobile-cam?room=src-longroomidentifier-987654321"
  ];
  for (const url of samples) {
    const grid = buildQrMatrix(url);
    const N = grid.length;
    assert.equal(grid[N - 8][8], 1, `Mandatory dark module (N-8, 8) must be 1 for N=${N}`);
    const svg = renderQrSvg(url, 176);
    assert.ok(svg.includes(`viewBox="0 0 ${N + 8} ${N + 8}"`), "Quiet zone must be 4 modules on each side");
  }
});
