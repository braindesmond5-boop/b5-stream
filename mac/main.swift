// B5 Stream native macOS studio host (WKWebView + AVFoundation Camera + CoreGraphics Display/Window Capture Bridge).
// Supports macOS 12+ natively: zero Electron overhead, instant OLED Sharp Midnight launch,
// native AVFoundation hardware camera streaming (like OBS mac-avcapture), live Display & Window
// capture with thumbnails (like OBS mac-capture), CoreAudio default input discovery, and hot-plug events.

import Cocoa
import Darwin
import WebKit
import AVFoundation
import CoreMediaIO
import CoreImage
import CoreGraphics
import CoreAudio
import ImageIO
import UniformTypeIdentifiers

let appDir = (Bundle.main.object(forInfoDictionaryKey: "StreamDir") as? String) ?? (NSHomeDirectory() + "/Desktop/B5STREAM")
let port = (Bundle.main.object(forInfoDictionaryKey: "StreamPort") as? String) ?? "4355"
let portInt = Int(port) ?? 4355
let nodeBin = (Bundle.main.object(forInfoDictionaryKey: "NodeBin") as? String) ?? "/usr/local/bin/node"
// Use localhost so WebKit always treats the studio as a Secure Context for getUserMedia / WebAudio
let studioURL = URL(string: "http://localhost:\(port)/")!
let probeURL = URL(string: "http://127.0.0.1:\(port)/api/state")!

private func htmlEscape(_ raw: String) -> String {
    raw.replacingOccurrences(of: "&", with: "&amp;")
       .replacingOccurrences(of: "<", with: "&lt;")
       .replacingOccurrences(of: ">", with: "&gt;")
       .replacingOccurrences(of: "\"", with: "&quot;")
       .replacingOccurrences(of: "'", with: "&#39;")
}

private func isTrustedStudioOrigin(_ origin: WKSecurityOrigin) -> Bool {
    let h = origin.host.lowercased()
    guard h == "localhost" || h == "127.0.0.1" else { return false }
    return origin.port == 0 || origin.port == portInt
}

private func resolveNodeExecutable() -> String? {
    let fm = FileManager.default
    let candidates = [
        nodeBin,
        "/opt/homebrew/bin/node",
        "/usr/local/bin/node",
        "/usr/bin/node"
    ]
    for path in candidates where !path.isEmpty && fm.isExecutableFile(atPath: path) {
        return path
    }
    return nil
}

private func isLocalPortListening(_ port: Int) -> Bool {
    let fd = Darwin.socket(AF_INET, SOCK_STREAM, 0)
    if fd < 0 { return false }
    defer { Darwin.close(fd) }
    var addr = sockaddr_in()
    addr.sin_len = UInt8(MemoryLayout<sockaddr_in>.size)
    addr.sin_family = sa_family_t(AF_INET)
    addr.sin_port = in_port_t(UInt16(port).bigEndian)
    addr.sin_addr = in_addr(s_addr: inet_addr("127.0.0.1"))
    let rc = withUnsafePointer(to: &addr) {
        $0.withMemoryRebound(to: sockaddr.self, capacity: 1) {
            Darwin.connect(fd, $0, socklen_t(MemoryLayout<sockaddr_in>.size))
        }
    }
    return rc == 0
}

private func spawnNodeServer() -> (Process?, String?) {
    guard let execPath = resolveNodeExecutable() else {
        return (nil, "Node.js runtime not found. Install Node.js or rebuild B5 Stream.app.")
    }
    let p = Process()
    p.executableURL = URL(fileURLWithPath: execPath)
    p.currentDirectoryURL = URL(fileURLWithPath: appDir)
    p.arguments = ["server/index.js"]
    var env = ProcessInfo.processInfo.environment
    env["B5_STREAM_PORT"] = port
    p.environment = env
    do {
        try p.run()
        return (p, nil)
    } catch {
        return (nil, "Failed to start B5 Stream engine: \(error.localizedDescription)")
    }
}

// MARK: - Fast Hardware JPEG Encoder

private let sharedCIContext = CIContext(options: [.useSoftwareRenderer: false])
private let sharedSRGBColorSpace = CGColorSpace(name: CGColorSpace.sRGB) ?? CGColorSpaceCreateDeviceRGB()

// Fast GPU-direct CIImage -> JPEG encoder (skips CGImage CPU readback & CGContext copy)
private func encodeCIImageToBase64JPEG(_ ciImage: CIImage, maxWidth: Int, quality: CGFloat) -> (String, Int, Int)? {
    let extent = ciImage.extent
    let origW = Int(extent.width)
    let origH = Int(extent.height)
    if origW <= 0 || origH <= 0 { return nil }

    var img = ciImage
    var outW = origW
    var outH = origH
    if origW > maxWidth {
        let scale = CGFloat(maxWidth) / CGFloat(origW)
        outW = max(2, Int(CGFloat(origW) * scale))
        outH = max(2, Int(CGFloat(origH) * scale))
        img = ciImage.transformed(by: CGAffineTransform(scaleX: scale, y: scale))
    }

    let opts: [CIImageRepresentationOption: Any] = [
        CIImageRepresentationOption(rawValue: kCGImageDestinationLossyCompressionQuality as String): quality
    ]
    guard let data = sharedCIContext.jpegRepresentation(of: img, colorSpace: sharedSRGBColorSpace, options: opts) else {
        return nil
    }
    return (data.base64EncodedString(), outW, outH)
}

private func encodeCGImageToBase64JPEG(_ image: CGImage, maxWidth: Int, quality: CGFloat) -> (String, Int, Int)? {
    var target = image
    let origW = image.width
    let origH = image.height
    if origW <= 0 || origH <= 0 { return nil }

    var outW = origW
    var outH = origH
    if origW > maxWidth {
        let scale = Double(maxWidth) / Double(origW)
        outW = max(2, Int(Double(origW) * scale))
        outH = max(2, Int(Double(origH) * scale))
        let colorSpace = CGColorSpaceCreateDeviceRGB()
        if let ctx = CGContext(
            data: nil,
            width: outW,
            height: outH,
            bitsPerComponent: 8,
            bytesPerRow: 0,
            space: colorSpace,
            bitmapInfo: CGImageAlphaInfo.premultipliedFirst.rawValue | CGBitmapInfo.byteOrder32Little.rawValue
        ) {
            ctx.interpolationQuality = .high
            ctx.draw(image, in: CGRect(x: 0, y: 0, width: outW, height: outH))
            if let scaled = ctx.makeImage() {
                target = scaled
            }
        }
    }

    let data = NSMutableData()
    let uti = UTType.jpeg.identifier as CFString
    guard let dest = CGImageDestinationCreateWithData(data as CFMutableData, uti, 1, nil) else { return nil }
    let opts: [CFString: Any] = [kCGImageDestinationLossyCompressionQuality: quality]
    CGImageDestinationAddImage(dest, target, opts as CFDictionary)
    guard CGImageDestinationFinalize(dest) else { return nil }
    return ((data as Data).base64EncodedString(), outW, outH)
}

// Enable macOS CoreMediaIO virtual/screen/iOS capture devices (Camo, EpocCam, NDI Webcam, USB iPhone, OBS Virtual Cam)
private func enableVirtualAndMuxedDevices() {
    var prop = CMIOObjectPropertyAddress(
        mSelector: CMIOObjectPropertySelector(kCMIOHardwarePropertyAllowScreenCaptureDevices),
        mScope: CMIOObjectPropertyScope(kCMIOObjectPropertyScopeGlobal),
        mElement: CMIOObjectPropertyElement(kCMIOObjectPropertyElementMain)
    )
    var allow: UInt32 = 1
    CMIOObjectSetPropertyData(CMIOObjectID(kCMIOObjectSystemObject), &prop, 0, nil, UInt32(MemoryLayout<UInt32>.size), &allow)
}

private func discoverAllVideoCaptureDevices() -> [AVCaptureDevice] {
    var seen = Set<String>()
    var results: [AVCaptureDevice] = []

    let videoDiscovery = AVCaptureDevice.DiscoverySession(
        deviceTypes: [.builtInWideAngleCamera, .externalUnknown],
        mediaType: .video,
        position: .unspecified
    )
    for d in videoDiscovery.devices {
        if seen.insert(d.uniqueID).inserted { results.append(d) }
    }
    let muxedDiscovery = AVCaptureDevice.DiscoverySession(
        deviceTypes: [.builtInWideAngleCamera, .externalUnknown],
        mediaType: .muxed,
        position: .unspecified
    )
    for d in muxedDiscovery.devices {
        if seen.insert(d.uniqueID).inserted { results.append(d) }
    }
    return results
}

private func getDefaultAudioInputUID() -> String {
    var deviceID = AudioDeviceID(0)
    var propSize = UInt32(MemoryLayout<AudioDeviceID>.size)
    var addr = AudioObjectPropertyAddress(
        mSelector: kAudioHardwarePropertyDefaultInputDevice,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    let status = AudioObjectGetPropertyData(AudioObjectID(kAudioObjectSystemObject), &addr, 0, nil, &propSize, &deviceID)
    if status != noErr || deviceID == 0 { return "" }

    var uid: Unmanaged<CFString>?
    var uidSize = UInt32(MemoryLayout<Unmanaged<CFString>?>.size)
    var uidAddr = AudioObjectPropertyAddress(
        mSelector: kAudioDevicePropertyDeviceUID,
        mScope: kAudioObjectPropertyScopeGlobal,
        mElement: kAudioObjectPropertyElementMain
    )
    let uidStatus = AudioObjectGetPropertyData(deviceID, &uidAddr, 0, nil, &uidSize, &uid)
    return (uidStatus == noErr ? (uid?.takeRetainedValue() as String?) : nil) ?? ""
}

// MARK: - Native Display / Window Capture Session

private final class ActiveScreenCapture {
    let captureId: String
    let kind: String
    let targetId: UInt32
    let maxWidth: Int
    let timer: DispatchSourceTimer
    // Mutated strictly on captureQueue
    var inFlight = false
    var lastPushTime: CFAbsoluteTime = 0

    init(captureId: String, kind: String, targetId: UInt32, maxWidth: Int, timer: DispatchSourceTimer) {
        self.captureId = captureId
        self.kind = kind
        self.targetId = targetId
        self.maxWidth = maxWidth
        self.timer = timer
    }
}

// MARK: - Native AVFoundation Hardware Camera Capture (OBS mac-avcapture model)

private final class NativeCameraCapture: NSObject, AVCaptureVideoDataOutputSampleBufferDelegate {
    let captureId: String
    let deviceUID: String
    let maxWidth: Int
    let minFrameInterval: Double
    let session = AVCaptureSession()
    let outputQueue: DispatchQueue
    // Mutated strictly on outputQueue
    private var lastPushTime: CFAbsoluteTime = 0
    private var inFlight = false
    private let onFrame: (String, String, Int, Int, @escaping () -> Void) -> Void

    init(captureId: String, deviceUID: String, maxWidth: Int, fps: Int, onFrame: @escaping (String, String, Int, Int, @escaping () -> Void) -> Void) {
        self.captureId = captureId
        self.deviceUID = deviceUID
        self.maxWidth = maxWidth
        self.minFrameInterval = 1.0 / Double(max(10, min(60, fps)))
        self.outputQueue = DispatchQueue(label: "local.b5stream.cam.\(captureId)", qos: .userInitiated)
        self.onFrame = onFrame
        super.init()
    }

    func start() -> (Bool, String) {
        let allDevices = discoverAllVideoCaptureDevices()
        let device: AVCaptureDevice?
        if !deviceUID.isEmpty, let match = allDevices.first(where: { $0.uniqueID == deviceUID || $0.localizedName == deviceUID }) {
            device = match
        } else {
            device = allDevices.first ?? AVCaptureDevice.default(for: .video)
        }

        guard let cam = device else {
            return (false, "No camera device found")
        }

        session.beginConfiguration()
        do {
            let input = try AVCaptureDeviceInput(device: cam)
            if session.canAddInput(input) {
                session.addInput(input)
            } else {
                session.commitConfiguration()
                return (false, "Cannot add camera input")
            }
        } catch {
            session.commitConfiguration()
            return (false, error.localizedDescription)
        }

        if maxWidth >= 1920, session.canSetSessionPreset(.hd1920x1080) {
            session.sessionPreset = .hd1920x1080
        } else if session.canSetSessionPreset(.hd1280x720) {
            session.sessionPreset = .hd1280x720
        } else if session.canSetSessionPreset(.high) {
            session.sessionPreset = .high
        }

        let output = AVCaptureVideoDataOutput()
        output.videoSettings = [kCVPixelBufferPixelFormatTypeKey as String: kCVPixelFormatType_32BGRA]
        output.alwaysDiscardsLateVideoFrames = true
        output.setSampleBufferDelegate(self, queue: outputQueue)
        if session.canAddOutput(output) {
            session.addOutput(output)
        } else {
            session.commitConfiguration()
            return (false, "Cannot add camera video output")
        }
        session.commitConfiguration()
        session.startRunning()
        return (true, cam.localizedName)
    }

    func stop() {
        if session.isRunning {
            session.stopRunning()
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        autoreleasepool {
            let now = CFAbsoluteTimeGetCurrent()
            if inFlight && (now - lastPushTime) < 0.25 { return }
            // 4ms jitter tolerance prevents 30fps hardware cameras arriving at ~32.5ms from dropping to 15fps
            if now - lastPushTime < max(0.0, minFrameInterval - 0.004) { return }
            guard let pixelBuffer = CMSampleBufferGetImageBuffer(sampleBuffer) else { return }

            inFlight = true
            lastPushTime = now

            let ciImage = CIImage(cvPixelBuffer: pixelBuffer)
            guard let (b64, w, h) = encodeCIImageToBase64JPEG(ciImage, maxWidth: maxWidth, quality: 0.55) else {
                inFlight = false
                return
            }

            onFrame(captureId, b64, w, h) { [weak self] in
                guard let self = self else { return }
                self.outputQueue.async {
                    self.inFlight = false
                }
            }
        }
    }
}

// MARK: - Native AVFoundation Hardware Microphone Capture (zero WKWebView getUserMedia silence bugs)

private final class NativeAudioCapture: NSObject, AVCaptureAudioDataOutputSampleBufferDelegate {
    let captureId: String
    let deviceUID: String
    let session = AVCaptureSession()
    let outputQueue: DispatchQueue
    private var pcmAccum: [Int16] = []
    private var currentSampleRate: Int = 48000
    private var inFlightCount: Int = 0
    private let onAudio: (String, String, Int, Double, Double, @escaping () -> Void) -> Void

    init(captureId: String, deviceUID: String, onAudio: @escaping (String, String, Int, Double, Double, @escaping () -> Void) -> Void) {
        self.captureId = captureId
        self.deviceUID = deviceUID
        self.outputQueue = DispatchQueue(label: "local.b5stream.mic.\(captureId)", qos: .userInitiated)
        self.onAudio = onAudio
        super.init()
        self.pcmAccum.reserveCapacity(4096)
    }

    func start() -> (Bool, String) {
        let discovery = AVCaptureDevice.DiscoverySession(
            deviceTypes: [.builtInMicrophone, .externalUnknown],
            mediaType: .audio,
            position: .unspecified
        )
        let devices = discovery.devices
        let defaultUID = getDefaultAudioInputUID()
        let device: AVCaptureDevice?
        if !deviceUID.isEmpty && deviceUID != "default",
           let match = devices.first(where: { $0.uniqueID == deviceUID || $0.localizedName == deviceUID }) {
            device = match
        } else if !defaultUID.isEmpty,
                  let defMatch = devices.first(where: { $0.uniqueID == defaultUID }) {
            device = defMatch
        } else {
            device = AVCaptureDevice.default(for: .audio) ?? devices.first
        }

        guard let mic = device else {
            return (false, "No microphone device found")
        }

        session.beginConfiguration()
        do {
            let input = try AVCaptureDeviceInput(device: mic)
            if session.canAddInput(input) {
                session.addInput(input)
            } else {
                session.commitConfiguration()
                return (false, "Cannot add microphone input")
            }
        } catch {
            session.commitConfiguration()
            return (false, error.localizedDescription)
        }

        let output = AVCaptureAudioDataOutput()
        output.audioSettings = [
            AVFormatIDKey: kAudioFormatLinearPCM,
            AVSampleRateKey: 48000,
            AVNumberOfChannelsKey: 1,
            AVLinearPCMBitDepthKey: 16,
            AVLinearPCMIsFloatKey: false,
            AVLinearPCMIsBigEndianKey: false,
            AVLinearPCMIsNonInterleaved: false
        ]
        output.setSampleBufferDelegate(self, queue: outputQueue)
        if session.canAddOutput(output) {
            session.addOutput(output)
        } else {
            session.commitConfiguration()
            return (false, "Cannot add audio output")
        }
        session.commitConfiguration()
        session.startRunning()
        return (true, mic.localizedName)
    }

    func stop() {
        if session.isRunning {
            session.stopRunning()
        }
    }

    func captureOutput(_ output: AVCaptureOutput, didOutput sampleBuffer: CMSampleBuffer, from connection: AVCaptureConnection) {
        autoreleasepool {
            guard let fmt = CMSampleBufferGetFormatDescription(sampleBuffer),
                  let asbdPtr = CMAudioFormatDescriptionGetStreamBasicDescription(fmt),
                  let blockBuffer = CMSampleBufferGetDataBuffer(sampleBuffer) else { return }

            let asbd = asbdPtr.pointee
            let sr = Int(asbd.mSampleRate > 0 ? asbd.mSampleRate : 48000)
            let channels = max(1, Int(asbd.mChannelsPerFrame))
            let isFloat = (asbd.mFormatFlags & kAudioFormatFlagIsFloat) != 0
            let isNonInterleaved = (asbd.mFormatFlags & kAudioFormatFlagIsNonInterleaved) != 0
            let bits = Int(asbd.mBitsPerChannel)

            var totalLength: Int = 0
            var dataPointer: UnsafeMutablePointer<Int8>?
            let status = CMBlockBufferGetDataPointer(blockBuffer, atOffset: 0, lengthAtOffsetOut: nil, totalLengthOut: &totalLength, dataPointerOut: &dataPointer)
            guard status == kCMBlockBufferNoErr, let ptr = dataPointer, totalLength > 0 else { return }

            if sr != currentSampleRate {
                currentSampleRate = sr
                pcmAccum.removeAll(keepingCapacity: true)
            }

            let bytesPerSample = max(1, bits / 8)
            let totalSamples = totalLength / bytesPerSample
            let frames = isNonInterleaved ? (totalSamples / channels) : (totalSamples / channels)
            guard frames > 0 else { return }

            if isFloat && bits == 32 {
                let fPtr = UnsafeRawPointer(ptr).bindMemory(to: Float.self, capacity: totalSamples)
                if isNonInterleaved || channels == 1 {
                    for i in 0..<frames {
                        let clamped = max(-1.0 as Float, min(1.0 as Float, fPtr[i]))
                        pcmAccum.append(Int16(clamped * 32767.0))
                    }
                } else {
                    for i in 0..<frames {
                        var sum: Float = 0
                        let base = i * channels
                        for c in 0..<channels { sum += fPtr[base + c] }
                        let clamped = max(-1.0 as Float, min(1.0 as Float, sum / Float(channels)))
                        pcmAccum.append(Int16(clamped * 32767.0))
                    }
                }
            } else if !isFloat && bits == 16 {
                let iPtr = UnsafeRawPointer(ptr).bindMemory(to: Int16.self, capacity: totalSamples)
                if isNonInterleaved || channels == 1 {
                    for i in 0..<frames {
                        pcmAccum.append(iPtr[i])
                    }
                } else {
                    for i in 0..<frames {
                        var sum: Int32 = 0
                        let base = i * channels
                        for c in 0..<channels { sum += Int32(iPtr[base + c]) }
                        pcmAccum.append(Int16(max(-32768, min(32767, sum / Int32(channels)))))
                    }
                }
            } else {
                return
            }

            // Emit ~30 ms chunks for steady jitter-buffer replenishment without starving the AudioWorklet
            let chunkFrames = max(512, currentSampleRate / 33)
            guard pcmAccum.count >= chunkFrames else { return }

            // If IPC is momentarily busy, keep accumulating (up to 450 ms) instead of discarding speech!
            if inFlightCount >= 4 {
                let maxAccum = max(chunkFrames * 2, (currentSampleRate * 9) / 20)
                if pcmAccum.count > maxAccum {
                    pcmAccum.removeFirst(pcmAccum.count - maxAccum)
                }
                return
            }

            var sumSq: Double = 0
            var maxAbs: Double = 0
            for s in pcmAccum {
                let v = Double(s) / 32768.0
                sumSq += v * v
                let av = abs(v)
                if av > maxAbs { maxAbs = av }
            }
            let rms = sqrt(sumSq / Double(pcmAccum.count))
            let rmsDb = rms > 0.0001 ? max(-60.0, min(0.0, 20.0 * log10(rms))) : -60.0

            let byteCount = pcmAccum.count * MemoryLayout<Int16>.size
            let b64: String = pcmAccum.withUnsafeBytes { rawBuf in
                let data = Data(bytes: rawBuf.baseAddress!, count: byteCount)
                return data.base64EncodedString()
            }
            pcmAccum.removeAll(keepingCapacity: true)

            inFlightCount += 1
            onAudio(captureId, b64, currentSampleRate, rmsDb, maxAbs) { [weak self] in
                guard let self = self else { return }
                self.outputQueue.async {
                    self.inFlightCount = max(0, self.inFlightCount - 1)
                }
            }
        }
    }
}

// MARK: - Borderless Fullscreen Projector Window (allows Esc key events)

private final class ProjectorWindow: NSWindow {
    override var canBecomeKey: Bool { true }
    override var canBecomeMain: Bool { true }
}

// MARK: - AppDelegate

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    var web: WKWebView!
    let sharedProcessPool = WKProcessPool()
    var projectorWindows: [String: NSWindow] = [:]
    var projectorWebViews: [String: WKWebView] = [:]
    var appNapToken: NSObjectProtocol?
    var serverProc: Process?
    var navRetries = 0
    private var bootGeneration: UInt64 = 0
    let probeSession = URLSession(configuration: .ephemeral)

    // Dedicated queues so device enumeration/camera startup never blocks active screen-capture timers
    private let captureQueue = DispatchQueue(label: "local.b5stream.capture", qos: .userInitiated)
    private let deviceQueue = DispatchQueue(label: "local.b5stream.devices", qos: .userInitiated)
    private var activeScreenCaptures: [String: ActiveScreenCapture] = [:]
    private var activeCameraCaptures: [String: NativeCameraCapture] = [:]
    private var activeAudioCaptures: [String: NativeAudioCapture] = [:]
    private var cameraGenerations: [String: UInt64] = [:]
    private var audioGenerations: [String: UInt64] = [:]
    private var globalCaptureEpoch: UInt64 = 0
    private let capturesLock = NSLock()

    func applicationDidFinishLaunching(_ notification: Notification) {
        appNapToken = ProcessInfo.processInfo.beginActivity(
            options: [.userInitiated, .latencyCritical],
            reason: "Keep live broadcast compositor and projectors animating when occluded"
        )
        deviceQueue.async {
            enableVirtualAndMuxedDevices()
        }
        setupMainMenu()

        let config = WKWebViewConfiguration()
        config.processPool = sharedProcessPool
        config.websiteDataStore = .default()
        config.mediaTypesRequiringUserActionForPlayback = []
        config.userContentController.add(self, name: "b5Native")
        let launchAtMs = Int64(Date().timeIntervalSince1970 * 1000)
        config.userContentController.addUserScript(WKUserScript(
            source: """
            document.documentElement.classList.add('mac-native');
            window.__B5_NATIVE__ = true;
            window.__B5_APP_LAUNCH_AT__ = \(launchAtMs);
            """,
            injectionTime: .atDocumentStart, forMainFrameOnly: true))

        web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.setValue(false, forKey: "drawsBackground")

        window = NSWindow(
            contentRect: NSRect(x: 0, y: 0, width: 1360, height: 840),
            styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView],
            backing: .buffered,
            defer: false
        )
        window.title = "B5 Stream"
        window.titleVisibility = .hidden
        window.appearance = NSAppearance(named: .darkAqua)
        window.titlebarAppearsTransparent = true
        window.titlebarSeparatorStyle = .none
        window.backgroundColor = NSColor(calibratedRed: 0.0, green: 0.0, blue: 0.0, alpha: 1.0)
        window.minSize = NSSize(width: 980, height: 640)
        window.contentView = web
        window.center()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)

        if isLocalPortListening(portInt) {
            loadStudio()
        } else {
            web.loadHTMLString("""
            <html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#000000;color:#f4f4f5;font-family:-apple-system,sans-serif">
              <div style="text-align:center">
                <div style="font-size:15px;font-weight:600;letter-spacing:-0.015em">B5 Stream</div>
                <div style="font-size:11.5px;color:#63636e;margin-top:6px">Starting broadcast engine…</div>
              </div>
            </body></html>
            """, baseURL: nil)
            startServerThenLoad()
        }

        NotificationCenter.default.addObserver(
            self, selector: #selector(handleDeviceHotPlug),
            name: .AVCaptureDeviceWasConnected, object: nil
        )
        NotificationCenter.default.addObserver(
            self, selector: #selector(handleDeviceHotPlug),
            name: .AVCaptureDeviceWasDisconnected, object: nil
        )
        NotificationCenter.default.addObserver(
            self, selector: #selector(handleScreensChanged),
            name: NSApplication.didChangeScreenParametersNotification, object: nil
        )
    }

    @objc private func handleScreensChanged() {
        DispatchQueue.main.async { [weak self] in
            self?.web?.callAsyncJavaScript(
                "if (window.__b5ScreensChanged) window.__b5ScreensChanged();",
                arguments: [:],
                in: nil,
                in: .page,
                completionHandler: nil
            )
        }
    }

    @objc private func handleDeviceHotPlug() {
        DispatchQueue.main.async { [weak self] in
            self?.web?.callAsyncJavaScript(
                "if (window.__b5DevicesChanged) window.__b5DevicesChanged();",
                arguments: [:],
                in: nil,
                in: .page,
                completionHandler: nil
            )
        }
    }

    // MARK: - Native macOS Menu Bar

    private func triggerStudioMenu(_ action: String) {
        let escaped = action.replacingOccurrences(of: "'", with: "\\'")
        let js = "document.querySelector('[data-menu=\"\(escaped)\"]')?.click();"
        web?.evaluateJavaScript(js, completionHandler: nil)
    }

    @objc private func menuOpenSettings() { triggerStudioMenu("channels") }
    @objc private func menuCheckUpdates() { triggerStudioMenu("check-updates") }
    @objc private func menuNewScene() { triggerStudioMenu("add-scene") }
    @objc private func menuOpenRecordings() { triggerStudioMenu("recordings") }
    @objc private func menuReloadStudio() { loadStudio() }
    @objc private func menuRestartEngine() { restartServerAndReload() }
    @objc private func menuOpenHelp() { triggerStudioMenu("help") }
    @objc private func menuOpenShortcuts() { triggerStudioMenu("shortcuts") }

    private func setupMainMenu() {
        let mainMenu = NSMenu()

        // 1. Application Menu (B5 Stream)
        let appMenuItem = NSMenuItem()
        mainMenu.addItem(appMenuItem)
        let appMenu = NSMenu(title: "B5 Stream")
        appMenu.addItem(withTitle: "About B5 Stream", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        let settingsItem = NSMenuItem(title: "Stream Keys & Settings…", action: #selector(menuOpenSettings), keyEquivalent: ",")
        settingsItem.target = self
        appMenu.addItem(settingsItem)
        let updatesItem = NSMenuItem(title: "Check for Updates…", action: #selector(menuCheckUpdates), keyEquivalent: "")
        updatesItem.target = self
        appMenu.addItem(updatesItem)
        appMenu.addItem(NSMenuItem.separator())
        let servicesItem = NSMenuItem(title: "Services", action: nil, keyEquivalent: "")
        let servicesMenu = NSMenu(title: "Services")
        servicesItem.submenu = servicesMenu
        appMenu.addItem(servicesItem)
        NSApp.servicesMenu = servicesMenu
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Hide B5 Stream", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        let hideOthersItem = appMenu.addItem(withTitle: "Hide Others", action: #selector(NSApplication.hideOtherApplications(_:)), keyEquivalent: "h")
        hideOthersItem.keyEquivalentModifierMask = [.command, .option]
        appMenu.addItem(withTitle: "Show All", action: #selector(NSApplication.unhideAllApplications(_:)), keyEquivalent: "")
        appMenu.addItem(NSMenuItem.separator())
        appMenu.addItem(withTitle: "Quit B5 Stream", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        appMenuItem.submenu = appMenu

        // 2. File Menu
        let fileMenuItem = NSMenuItem()
        mainMenu.addItem(fileMenuItem)
        let fileMenu = NSMenu(title: "File")
        let newSceneItem = NSMenuItem(title: "New Scene", action: #selector(menuNewScene), keyEquivalent: "n")
        newSceneItem.target = self
        fileMenu.addItem(newSceneItem)
        let recItem = NSMenuItem(title: "Saved Recordings…", action: #selector(menuOpenRecordings), keyEquivalent: "o")
        recItem.keyEquivalentModifierMask = [.command, .shift]
        recItem.target = self
        fileMenu.addItem(recItem)
        fileMenu.addItem(NSMenuItem.separator())
        fileMenu.addItem(withTitle: "Close Window", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        fileMenuItem.submenu = fileMenu

        // 3. Edit Menu (standard responder chain so Cmd+C/V/X/A/Z work in all inputs)
        let editMenuItem = NSMenuItem()
        mainMenu.addItem(editMenuItem)
        let editMenu = NSMenu(title: "Edit")
        editMenu.addItem(withTitle: "Undo", action: Selector(("undo:")), keyEquivalent: "z")
        let redoItem = editMenu.addItem(withTitle: "Redo", action: Selector(("redo:")), keyEquivalent: "z")
        redoItem.keyEquivalentModifierMask = [.command, .shift]
        editMenu.addItem(NSMenuItem.separator())
        editMenu.addItem(withTitle: "Cut", action: #selector(NSText.cut(_:)), keyEquivalent: "x")
        editMenu.addItem(withTitle: "Copy", action: #selector(NSText.copy(_:)), keyEquivalent: "c")
        editMenu.addItem(withTitle: "Paste", action: #selector(NSText.paste(_:)), keyEquivalent: "v")
        editMenu.addItem(withTitle: "Delete", action: #selector(NSText.delete(_:)), keyEquivalent: "")
        editMenu.addItem(withTitle: "Select All", action: #selector(NSText.selectAll(_:)), keyEquivalent: "a")
        editMenuItem.submenu = editMenu

        // 4. View Menu
        let viewMenuItem = NSMenuItem()
        mainMenu.addItem(viewMenuItem)
        let viewMenu = NSMenu(title: "View")
        let reloadItem = NSMenuItem(title: "Reload Studio UI", action: #selector(menuReloadStudio), keyEquivalent: "r")
        reloadItem.target = self
        viewMenu.addItem(reloadItem)
        let restartItem = NSMenuItem(title: "Restart Broadcast Engine", action: #selector(menuRestartEngine), keyEquivalent: "r")
        restartItem.keyEquivalentModifierMask = [.command, .shift]
        restartItem.target = self
        viewMenu.addItem(restartItem)
        viewMenu.addItem(NSMenuItem.separator())
        let fullScreenItem = viewMenu.addItem(withTitle: "Enter Full Screen", action: #selector(NSWindow.toggleFullScreen(_:)), keyEquivalent: "f")
        fullScreenItem.keyEquivalentModifierMask = [.command, .control]
        viewMenuItem.submenu = viewMenu

        // 5. Window Menu
        let windowMenuItem = NSMenuItem()
        mainMenu.addItem(windowMenuItem)
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")
        windowMenu.addItem(withTitle: "Zoom", action: #selector(NSWindow.performZoom(_:)), keyEquivalent: "")
        windowMenu.addItem(NSMenuItem.separator())
        windowMenu.addItem(withTitle: "Bring All to Front", action: #selector(NSApplication.arrangeInFront(_:)), keyEquivalent: "")
        windowMenuItem.submenu = windowMenu
        NSApp.windowsMenu = windowMenu

        // 6. Help Menu
        let helpMenuItem = NSMenuItem()
        mainMenu.addItem(helpMenuItem)
        let helpMenu = NSMenu(title: "Help")
        let guideItem = NSMenuItem(title: "Pro Setup Guide & Help", action: #selector(menuOpenHelp), keyEquivalent: "?")
        guideItem.target = self
        helpMenu.addItem(guideItem)
        let shortcutsItem = NSMenuItem(title: "Keyboard Shortcuts", action: #selector(menuOpenShortcuts), keyEquivalent: "")
        shortcutsItem.target = self
        helpMenu.addItem(shortcutsItem)
        helpMenuItem.submenu = helpMenu
        NSApp.helpMenu = helpMenu

        NSApp.mainMenu = mainMenu
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { true }

    func applicationWillTerminate(_ notification: Notification) {
        stopAllCaptures()
        closeProjectorWindow(feed: "all")
        if let proc = serverProc, proc.isRunning {
            proc.terminate()
            let deadline = Date().addingTimeInterval(1.2)
            while proc.isRunning && Date() < deadline {
                Thread.sleep(forTimeInterval: 0.05)
            }
        }
        serverProc = nil
    }

    // MARK: - Native JS Bridge (window.webkit.messageHandlers.b5Native)

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "b5Native",
              message.frameInfo.isMainFrame,
              isTrustedStudioOrigin(message.frameInfo.securityOrigin),
              let body = message.body as? [String: Any] else { return }
        let action = body["action"] as? String ?? ""
        let reqId = body["reqId"] as? String ?? ""

        switch action {
        case "listSources":
            let includeThumbs = (body["includeThumbs"] as? Bool) ?? true
            deviceQueue.async { [weak self] in
                guard let self = self else { return }
                let payload = autoreleasepool { self.collectNativeSources(includeThumbs: includeThumbs) }
                self.resolveJsRequest(reqId: reqId, payload: payload)
            }

        case "requestScreenPermission":
            let granted = CGRequestScreenCaptureAccess()
            resolveJsRequest(reqId: reqId, payload: ["granted": granted])

        case "openScreenPrefs":
            if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") {
                NSWorkspace.shared.open(url)
            }
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "openMicPrefs":
            if let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone") {
                NSWorkspace.shared.open(url)
            }
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "startAudioCapture":
            let captureId = body["captureId"] as? String ?? "mic:default"
            let deviceUID = body["deviceUID"] as? String ?? ""
            startNativeAudio(captureId: captureId, deviceUID: deviceUID) { [weak self] ok, info in
                self?.resolveJsRequest(reqId: reqId, payload: ["ok": ok, "info": info, "captureId": captureId])
            }

        case "stopAudioCapture":
            let captureId = body["captureId"] as? String ?? ""
            stopNativeAudio(captureId: captureId)
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "startCameraCapture":
            let captureId = body["captureId"] as? String ?? "cam:default"
            let deviceUID = body["deviceUID"] as? String ?? ""
            let maxWidth = max(640, min(1920, (body["maxWidth"] as? NSNumber)?.intValue ?? 1280))
            let fps = max(12, min(30, (body["fps"] as? NSNumber)?.intValue ?? 25))
            startNativeCamera(captureId: captureId, deviceUID: deviceUID, maxWidth: maxWidth, fps: fps) { [weak self] ok, info in
                self?.resolveJsRequest(reqId: reqId, payload: ["ok": ok, "info": info, "captureId": captureId])
            }

        case "stopCameraCapture":
            let captureId = body["captureId"] as? String ?? ""
            stopNativeCamera(captureId: captureId)
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "startCapture":
            let captureId = body["captureId"] as? String ?? "screen"
            let kind = body["kind"] as? String ?? "display"
            let targetId = UInt32((body["targetId"] as? NSNumber)?.uint32Value ?? 0)
            let fps = max(5, min(30, (body["fps"] as? NSNumber)?.intValue ?? 22))
            let maxWidth = max(640, min(1920, (body["maxWidth"] as? NSNumber)?.intValue ?? 1440))
            startNativeScreenCapture(captureId: captureId, kind: kind, targetId: targetId, fps: fps, maxWidth: maxWidth)
            resolveJsRequest(reqId: reqId, payload: ["ok": true, "captureId": captureId])

        case "stopCapture":
            let captureId = body["captureId"] as? String ?? ""
            stopNativeScreenCapture(captureId: captureId)
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "stopAllCaptures":
            stopAllCaptures()
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "reloadUI":
            stopAllCaptures()
            DispatchQueue.main.async { [weak self] in
                self?.web?.reloadFromOrigin()
            }
            resolveJsRequest(reqId: reqId, payload: ["ok": true])

        case "restartEngineAndReload":
            stopAllCaptures()
            resolveJsRequest(reqId: reqId, payload: ["ok": true])
            restartServerAndReload()

        case "relaunchApp":
            stopAllCaptures()
            resolveJsRequest(reqId: reqId, payload: ["ok": true])
            relaunchNativeApp()

        case "listScreens":
            DispatchQueue.main.async { [weak self] in
                guard let self = self else { return }
                let screensPayload = self.collectOutputScreens()
                self.resolveJsRequest(reqId: reqId, payload: screensPayload)
            }

        case "openProjector":
            let feed = (body["feed"] as? String) == "preview" ? "preview" : "program"
            let mode = (body["mode"] as? String) == "fullscreen" ? "fullscreen" : "windowed"
            let displayId = UInt32((body["displayId"] as? NSNumber)?.uint32Value ?? 0)
            DispatchQueue.main.async { [weak self] in
                guard let self = self else { return }
                let info = self.openProjectorWindow(feed: feed, mode: mode, displayId: displayId)
                self.resolveJsRequest(reqId: reqId, payload: info)
            }

        case "closeProjector":
            let feed = (body["feed"] as? String) ?? "all"
            DispatchQueue.main.async { [weak self] in
                self?.closeProjectorWindow(feed: feed)
                self?.resolveJsRequest(reqId: reqId, payload: ["ok": true])
            }

        case "toggleProjectorFullscreen":
            let feed = (body["feed"] as? String) == "preview" ? "preview" : "program"
            DispatchQueue.main.async { [weak self] in
                guard let self = self else { return }
                let nowFs = self.toggleProjectorFullscreen(feed: feed)
                self.resolveJsRequest(reqId: reqId, payload: ["ok": true, "fullscreen": nowFs])
            }

        default:
            resolveJsRequest(reqId: reqId, payload: ["error": "Unknown action: \(action)"])
        }
    }

    private func resolveJsRequest(reqId: String, payload: [String: Any]) {
        guard !reqId.isEmpty else { return }
        DispatchQueue.main.async { [weak self] in
            self?.web?.callAsyncJavaScript(
                "if (window.__b5NativeResolve) window.__b5NativeResolve(reqId, payload);",
                arguments: ["reqId": reqId, "payload": payload],
                in: nil,
                in: .page,
                completionHandler: nil
            )
        }
    }

    private func pushFrameToWeb(captureId: String, b64: String, width: Int, height: Int, done: @escaping () -> Void) {
        DispatchQueue.main.async { [weak self] in
            guard let web = self?.web else { done(); return }
            web.callAsyncJavaScript(
                "if (window.__b5NativeFrame) window.__b5NativeFrame(cid, 'data:image/jpeg;base64,' + b64, w, h);",
                arguments: ["cid": captureId, "b64": b64, "w": width, "h": height],
                in: nil,
                in: .page
            ) { _ in
                done()
            }
        }
    }

    private func startNativeCamera(captureId: String, deviceUID: String, maxWidth: Int, fps: Int, completion: @escaping (Bool, String) -> Void) {
        capturesLock.lock()
        let nextGen = (cameraGenerations[captureId] ?? 0) &+ 1
        cameraGenerations[captureId] = nextGen
        let epochAtStart = globalCaptureEpoch
        capturesLock.unlock()

        let launch = { [weak self] in
            guard let self = self else { return }
            self.deviceQueue.async {
                self.capturesLock.lock()
                let cancelledBeforeStart = (self.cameraGenerations[captureId] != nextGen || self.globalCaptureEpoch != epochAtStart)
                let old = cancelledBeforeStart ? nil : self.activeCameraCaptures.removeValue(forKey: captureId)
                self.capturesLock.unlock()

                if cancelledBeforeStart {
                    completion(false, "Cancelled")
                    return
                }
                old?.stop()

                let camCap = NativeCameraCapture(captureId: captureId, deviceUID: deviceUID, maxWidth: maxWidth, fps: fps) { [weak self] cid, b64, w, h, done in
                    self?.pushFrameToWeb(captureId: cid, b64: b64, width: w, height: h, done: done)
                }
                let (ok, info) = camCap.start()
                if ok {
                    var shouldStopImmediately = false
                    self.capturesLock.lock()
                    if self.cameraGenerations[captureId] == nextGen && self.globalCaptureEpoch == epochAtStart {
                        self.activeCameraCaptures[captureId] = camCap
                    } else {
                        shouldStopImmediately = true
                    }
                    self.capturesLock.unlock()
                    if shouldStopImmediately {
                        camCap.stop()
                        completion(false, "Cancelled")
                        return
                    }
                }
                completion(ok, info)
            }
        }

        let status = AVCaptureDevice.authorizationStatus(for: .video)
        if status == .authorized {
            launch()
        } else if status == .notDetermined {
            AVCaptureDevice.requestAccess(for: .video) { granted in
                if granted { launch() }
                else { completion(false, "Camera permission denied in macOS System Preferences") }
            }
        } else {
            completion(false, "Allow Camera access for B5 Stream in System Preferences → Privacy → Camera")
        }
    }

    private func pushAudioToWeb(captureId: String, b64: String, sampleRate: Int, rmsDb: Double, peak: Double, done: @escaping () -> Void) {
        DispatchQueue.main.async { [weak self] in
            guard let web = self?.web else { done(); return }
            web.callAsyncJavaScript(
                "if (window.__b5NativeAudio) window.__b5NativeAudio(cid, b64, sr, db, pk);",
                arguments: ["cid": captureId, "b64": b64, "sr": sampleRate, "db": rmsDb, "pk": peak],
                in: nil,
                in: .page
            ) { _ in
                done()
            }
        }
    }

    private func startNativeAudio(captureId: String, deviceUID: String, completion: @escaping (Bool, String) -> Void) {
        capturesLock.lock()
        let nextGen = (audioGenerations[captureId] ?? 0) &+ 1
        audioGenerations[captureId] = nextGen
        let epochAtStart = globalCaptureEpoch
        capturesLock.unlock()

        let launch = { [weak self] in
            guard let self = self else { return }
            self.deviceQueue.async {
                self.capturesLock.lock()
                let cancelledBeforeStart = (self.audioGenerations[captureId] != nextGen || self.globalCaptureEpoch != epochAtStart)
                let old = cancelledBeforeStart ? nil : self.activeAudioCaptures.removeValue(forKey: captureId)
                self.capturesLock.unlock()

                if cancelledBeforeStart {
                    completion(false, "Cancelled")
                    return
                }
                old?.stop()

                let audioCap = NativeAudioCapture(captureId: captureId, deviceUID: deviceUID) { [weak self] cid, b64, sr, db, pk, done in
                    self?.pushAudioToWeb(captureId: cid, b64: b64, sampleRate: sr, rmsDb: db, peak: pk, done: done)
                }
                let (ok, info) = audioCap.start()
                if ok {
                    var shouldStopImmediately = false
                    self.capturesLock.lock()
                    if self.audioGenerations[captureId] == nextGen && self.globalCaptureEpoch == epochAtStart {
                        self.activeAudioCaptures[captureId] = audioCap
                    } else {
                        shouldStopImmediately = true
                    }
                    self.capturesLock.unlock()
                    if shouldStopImmediately {
                        audioCap.stop()
                        completion(false, "Cancelled")
                        return
                    }
                }
                completion(ok, info)
            }
        }

        let status = AVCaptureDevice.authorizationStatus(for: .audio)
        if status == .authorized {
            launch()
        } else if status == .notDetermined {
            AVCaptureDevice.requestAccess(for: .audio) { granted in
                if granted { launch() }
                else { completion(false, "Microphone permission denied in macOS System Preferences") }
            }
        } else {
            completion(false, "Allow Microphone access for B5 Stream in System Preferences → Privacy → Microphone")
        }
    }

    private func stopNativeAudio(captureId: String) {
        capturesLock.lock()
        audioGenerations[captureId] = (audioGenerations[captureId] ?? 0) &+ 1
        let old = activeAudioCaptures.removeValue(forKey: captureId)
        capturesLock.unlock()
        old?.stop()
    }

    private func stopNativeCamera(captureId: String) {
        capturesLock.lock()
        cameraGenerations[captureId] = (cameraGenerations[captureId] ?? 0) &+ 1
        let old = activeCameraCaptures.removeValue(forKey: captureId)
        capturesLock.unlock()
        old?.stop()
    }

    private func collectNativeSources(includeThumbs: Bool) -> [String: Any] {
        let hasScreenPerm = CGPreflightScreenCaptureAccess()

        var displaysOut: [[String: Any]] = []
        var displayCount: UInt32 = 0
        var activeDisplays = [CGDirectDisplayID](repeating: 0, count: 16)
        if CGGetActiveDisplayList(16, &activeDisplays, &displayCount) == .success {
            for i in 0..<Int(displayCount) {
                let did = activeDisplays[i]
                let bounds = CGDisplayBounds(did)
                let isMain = CGDisplayIsMain(did) != 0
                let name = isMain ? "Main Display (\(Int(bounds.width))×\(Int(bounds.height)))"
                                  : "Display \(i + 1) (\(Int(bounds.width))×\(Int(bounds.height)))"
                var item: [String: Any] = [
                    "id": UInt32(did),
                    "name": name,
                    "width": Int(bounds.width),
                    "height": Int(bounds.height),
                    "isMain": isMain
                ]
                if includeThumbs && hasScreenPerm, let img = CGDisplayCreateImage(did),
                   let (b64, _, _) = encodeCGImageToBase64JPEG(img, maxWidth: 320, quality: 0.7) {
                    item["thumb"] = "data:image/jpeg;base64," + b64
                }
                displaysOut.append(item)
            }
        }

        var windowsOut: [[String: Any]] = []
        let myPid = ProcessInfo.processInfo.processIdentifier
        let listOpts: CGWindowListOption = [.optionOnScreenOnly, .excludeDesktopElements]
        if let infoList = CGWindowListCopyWindowInfo(listOpts, kCGNullWindowID) as? [[String: Any]] {
            for info in infoList {
                let layer = (info[kCGWindowLayer as String] as? Int) ?? 0
                if layer != 0 { continue }
                let pid = (info[kCGWindowOwnerPID as String] as? Int32) ?? 0
                if pid == myPid { continue }
                let owner = (info[kCGWindowOwnerName as String] as? String) ?? ""
                if owner.isEmpty || owner == "Window Server" || owner == "Dock" || owner == "Control Center" || owner == "Notification Center" { continue }

                guard let wid = (info[kCGWindowNumber as String] as? NSNumber)?.uint32Value,
                      let boundsDict = info[kCGWindowBounds as String] as? [String: Any],
                      let w = (boundsDict["Width"] as? NSNumber)?.intValue,
                      let h = (boundsDict["Height"] as? NSNumber)?.intValue,
                      w >= 120, h >= 80 else { continue }

                let title = (info[kCGWindowName as String] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                let label = title.isEmpty ? owner : "\(owner) — \(title)"
                var item: [String: Any] = [
                    "id": wid,
                    "owner": owner,
                    "title": title,
                    "name": label,
                    "width": w,
                    "height": h
                ]
                if includeThumbs && hasScreenPerm, windowsOut.count < 16 {
                    if let img = CGWindowListCreateImage(.null, .optionIncludingWindow, CGWindowID(wid), [.boundsIgnoreFraming, .nominalResolution]),
                       let (b64, _, _) = encodeCGImageToBase64JPEG(img, maxWidth: 300, quality: 0.68) {
                        item["thumb"] = "data:image/jpeg;base64," + b64
                    }
                }
                windowsOut.append(item)
                if windowsOut.count >= 28 { break }
            }
        }

        let camsOut: [[String: Any]] = discoverAllVideoCaptureDevices().map { dev in
            [
                "uniqueID": dev.uniqueID,
                "name": dev.localizedName,
                "manufacturer": dev.manufacturer
            ]
        }

        let micDiscovery = AVCaptureDevice.DiscoverySession(
            deviceTypes: [.builtInMicrophone, .externalUnknown],
            mediaType: .audio,
            position: .unspecified
        )
        let defaultMicUID = getDefaultAudioInputUID()
        let micsOut: [[String: Any]] = micDiscovery.devices.map { dev in
            [
                "uniqueID": dev.uniqueID,
                "name": dev.localizedName,
                "manufacturer": dev.manufacturer,
                "isDefault": dev.uniqueID == defaultMicUID
            ]
        }

        return [
            "permissions": [
                "screen": hasScreenPerm,
                "camera": AVCaptureDevice.authorizationStatus(for: .video).rawValue,
                "microphone": AVCaptureDevice.authorizationStatus(for: .audio).rawValue
            ],
            "displays": displaysOut,
            "windows": windowsOut,
            "cameras": camsOut,
            "mics": micsOut
        ]
    }

    private func startNativeScreenCapture(captureId: String, kind: String, targetId: UInt32, fps: Int, maxWidth: Int) {
        stopNativeScreenCapture(captureId: captureId)

        let timer = DispatchSource.makeTimerSource(queue: captureQueue)
        let cap = ActiveScreenCapture(captureId: captureId, kind: kind, targetId: targetId, maxWidth: maxWidth, timer: timer)

        capturesLock.lock()
        activeScreenCaptures[captureId] = cap
        capturesLock.unlock()

        let intervalMs = max(33, 1000 / max(1, fps))
        timer.schedule(deadline: .now(), repeating: .milliseconds(intervalMs), leeway: .milliseconds(8))
        timer.setEventHandler { [weak self, weak cap] in
            autoreleasepool {
                guard let self = self, let cap = cap else { return }
                let now = CFAbsoluteTimeGetCurrent()
                if cap.inFlight && (now - cap.lastPushTime) < 1.5 { return }
                cap.inFlight = true
                cap.lastPushTime = now

                let cgImg: CGImage?
                if cap.kind == "window" {
                    cgImg = CGWindowListCreateImage(
                        .null,
                        .optionIncludingWindow,
                        CGWindowID(cap.targetId),
                        [.boundsIgnoreFraming, .bestResolution]
                    )
                } else {
                    let did = cap.targetId != 0 ? CGDirectDisplayID(cap.targetId) : CGMainDisplayID()
                    cgImg = CGDisplayCreateImage(did)
                }

                guard let img = cgImg,
                      let (b64, w, h) = encodeCGImageToBase64JPEG(img, maxWidth: cap.maxWidth, quality: 0.80) else {
                    cap.inFlight = false
                    return
                }

                self.pushFrameToWeb(captureId: cap.captureId, b64: b64, width: w, height: h) { [weak self, weak cap] in
                    self?.captureQueue.async {
                        cap?.inFlight = false
                    }
                }
            }
        }
        timer.resume()
    }

    private func stopNativeScreenCapture(captureId: String) {
        capturesLock.lock()
        let old = activeScreenCaptures.removeValue(forKey: captureId)
        capturesLock.unlock()
        old?.timer.cancel()
    }

    private func stopAllCaptures() {
        capturesLock.lock()
        globalCaptureEpoch &+= 1
        let screens = Array(activeScreenCaptures.values)
        let cams = Array(activeCameraCaptures.values)
        let mics = Array(activeAudioCaptures.values)
        activeScreenCaptures.removeAll()
        activeCameraCaptures.removeAll()
        activeAudioCaptures.removeAll()
        capturesLock.unlock()
        for s in screens { s.timer.cancel() }
        for c in cams { c.stop() }
        for m in mics { m.stop() }
    }

    // MARK: - Native Multi-Monitor Fullscreen & Windowed Projectors

    private func screenDisplayId(_ screen: NSScreen) -> UInt32 {
        (screen.deviceDescription[NSDeviceDescriptionKey("NSScreenNumber")] as? NSNumber)?.uint32Value ?? 0
    }

    private func collectOutputScreens() -> [String: Any] {
        let mainId = NSScreen.main.map { screenDisplayId($0) } ?? 0
        let screens = NSScreen.screens.enumerated().map { (idx, screen) -> [String: Any] in
            let did = screenDisplayId(screen)
            let scale = screen.backingScaleFactor
            let pxW = Int(round(screen.frame.width * scale))
            let pxH = Int(round(screen.frame.height * scale))
            var name = screen.localizedName.trimmingCharacters(in: .whitespacesAndNewlines)
            if name.isEmpty { name = idx == 0 ? "Primary Display" : "External Display \(idx + 1)" }
            let isBuiltIn = CGDisplayIsBuiltin(CGDirectDisplayID(did)) != 0
            return [
                "index": idx,
                "id": did,
                "name": name,
                "width": Int(screen.frame.width),
                "height": Int(screen.frame.height),
                "pixelWidth": pxW,
                "pixelHeight": pxH,
                "isMain": did == mainId,
                "isPrimary": idx == 0,
                "isExternal": !isBuiltIn
            ]
        }
        return [
            "screens": screens,
            "activeProjectors": Array(projectorWindows.keys)
        ]
    }

    private func openProjectorWindow(feed: String, mode: String, displayId: UInt32) -> [String: Any] {
        closeProjectorWindow(feed: feed)

        let cfg = WKWebViewConfiguration()
        cfg.processPool = sharedProcessPool
        cfg.websiteDataStore = .default()
        cfg.mediaTypesRequiringUserActionForPlayback = []
        cfg.userContentController.add(self, name: "b5Native")
        cfg.userContentController.addUserScript(WKUserScript(
            source: "window.__B5_NATIVE__ = true; window.__B5_PROJECTOR__ = true;",
            injectionTime: .atDocumentStart,
            forMainFrameOnly: true
        ))

        let projWeb = WKWebView(frame: .zero, configuration: cfg)
        projWeb.navigationDelegate = self
        projWeb.uiDelegate = self
        projWeb.setValue(false, forKey: "drawsBackground")

        let allScreens = NSScreen.screens
        var targetScreen: NSScreen? = nil
        if displayId != 0 {
            targetScreen = allScreens.first(where: { screenDisplayId($0) == displayId })
        }
        if targetScreen == nil {
            targetScreen = allScreens.first(where: { CGDisplayIsBuiltin(CGDirectDisplayID(screenDisplayId($0))) == 0 })
                ?? (allScreens.count > 1 ? allScreens[1] : NSScreen.main)
        }

        let win: NSWindow
        if mode == "fullscreen", let screen = targetScreen {
            let fsWin = ProjectorWindow(
                contentRect: screen.frame,
                styleMask: [.borderless],
                backing: .buffered,
                defer: false
            )
            fsWin.setFrame(screen.frame, display: true)
            fsWin.level = NSWindow.Level(rawValue: Int(CGWindowLevelForKey(.mainMenuWindow)) + 1)
            fsWin.collectionBehavior = [.canJoinAllSpaces, .fullScreenAuxiliary]
            fsWin.backgroundColor = .black
            // Keep alpha < 1.0 & isOpaque = false so macOS WindowServer never marks the Studio window
            // underneath as occluded (which would otherwise pause WebKit <video> decoding on single-screen setups).
            fsWin.isOpaque = false
            fsWin.alphaValue = 0.996
            fsWin.hasShadow = false
            fsWin.isReleasedWhenClosed = false
            win = fsWin
        } else {
            let wWin = NSWindow(
                contentRect: NSRect(x: 0, y: 0, width: 1280, height: 720),
                styleMask: [.titled, .closable, .miniaturizable, .resizable],
                backing: .buffered,
                defer: false
            )
            wWin.title = feed == "preview" ? "B5 Stream — Preview Projector" : "B5 Stream — Program Projector"
            wWin.appearance = NSAppearance(named: .darkAqua)
            wWin.backgroundColor = .black
            // Disable separate-Space macOS fullscreen so clicking Fullscreen (F) uses non-occluding in-Space fullscreen
            wWin.collectionBehavior = [.fullScreenNone]
            wWin.isReleasedWhenClosed = false
            if let screen = targetScreen {
                let sf = screen.visibleFrame
                let x = sf.origin.x + (sf.width - 1280) / 2
                let y = sf.origin.y + (sf.height - 720) / 2
                wWin.setFrameOrigin(NSPoint(x: max(sf.origin.x, x), y: max(sf.origin.y, y)))
            } else {
                wWin.center()
            }
            win = wWin
        }

        win.delegate = self
        win.contentView = projWeb
        projectorWindows[feed] = win
        projectorWebViews[feed] = projWeb

        if let url = URL(string: "http://localhost:\(port)/projector?feed=\(feed)&mode=\(mode)") {
            projWeb.load(URLRequest(url: url, cachePolicy: .reloadIgnoringLocalCacheData))
        }
        win.makeKeyAndOrderFront(nil)

        let screenName = targetScreen?.localizedName ?? "Display"
        return ["ok": true, "feed": feed, "mode": mode, "screenName": screenName]
    }

    private func toggleProjectorFullscreen(feed: String) -> Bool {
        guard let existing = projectorWindows[feed] else { return false }
        let currentlyBorderless = existing.styleMask == [.borderless]
        let currentScreen = existing.screen ?? NSScreen.main
        let targetDisplayId = currentScreen.map { screenDisplayId($0) } ?? 0
        let nextMode = currentlyBorderless ? "windowed" : "fullscreen"
        _ = openProjectorWindow(feed: feed, mode: nextMode, displayId: targetDisplayId)
        return nextMode == "fullscreen"
    }

    private func closeProjectorWindow(feed: String) {
        if feed == "all" {
            let wins = Array(projectorWindows.values)
            projectorWindows.removeAll()
            projectorWebViews.removeAll()
            for w in wins {
                w.delegate = nil
                w.close()
            }
            return
        }
        if let w = projectorWindows.removeValue(forKey: feed) {
            projectorWebViews.removeValue(forKey: feed)
            w.delegate = nil
            w.close()
        }
    }

    func windowWillClose(_ notification: Notification) {
        guard let closedWin = notification.object as? NSWindow else { return }
        for (feed, win) in projectorWindows where win === closedWin {
            projectorWindows.removeValue(forKey: feed)
            projectorWebViews.removeValue(forKey: feed)
            break
        }
    }

    // MARK: - WKWebView Delegates & Local Engine Boot

    @available(macOS 12.0, *)
    func webView(_ webView: WKWebView,
                 requestMediaCapturePermissionFor origin: WKSecurityOrigin,
                 initiatedByFrame frame: WKFrameInfo,
                 type: WKMediaCaptureType,
                 decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(isTrustedStudioOrigin(origin) ? .grant : .deny)
    }

    func webView(_ webView: WKWebView,
                 createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction,
                 windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = navigationAction.request.url,
           let scheme = url.scheme?.lowercased(),
           (scheme == "http" || scheme == "https") {
            NSWorkspace.shared.open(url)
        }
        return nil
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        if webView.url?.host == "localhost" || webView.url?.host == "127.0.0.1" {
            navRetries = 0
        }
    }

    private func renderErrorView(_ message: String) {
        let safeMsg = htmlEscape(message)
        DispatchQueue.main.async { [weak self] in
            self?.web?.loadHTMLString("""
            <html><body style="margin:0;height:100vh;display:grid;place-items:center;background:#000000;color:#f4f4f5;font-family:-apple-system,sans-serif">
              <div style="text-align:center;max-width:420px;padding:24px">
                <div style="font-size:15px;font-weight:600;color:#ef4444">Could not connect to B5 Stream</div>
                <div style="font-size:12px;color:#a1a1aa;margin-top:8px">\(safeMsg)</div>
                <button onclick="location.href='http://localhost:\(port)/'" style="margin-top:16px;padding:7px 16px;border-radius:6px;border:1px solid #2d2d35;background:#151519;color:#f4f4f5;font-size:12px;font-weight:600;cursor:pointer">Retry</button>
              </div>
            </body></html>
            """, baseURL: nil)
        }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        let nsErr = error as NSError
        if nsErr.domain == NSURLErrorDomain && nsErr.code == NSURLErrorCancelled { return }

        if navRetries < 8 {
            navRetries += 1
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) { [weak self] in
                self?.startServerThenLoad()
            }
            return
        }
        renderErrorView(error.localizedDescription)
    }

    func serverIsUp(_ done: @escaping (Bool) -> Void) {
        DispatchQueue.global(qos: .userInitiated).async {
            let up = isLocalPortListening(portInt)
            DispatchQueue.main.async {
                done(up)
            }
        }
    }

    func loadStudio() {
        DispatchQueue.main.async {
            let req = URLRequest(url: studioURL, cachePolicy: .reloadIgnoringLocalCacheData)
            self.web.load(req)
        }
    }

    func relaunchNativeApp() {
        let bundlePath = Bundle.main.bundlePath
        DispatchQueue.main.async {
            let p = Process()
            p.executableURL = URL(fileURLWithPath: "/bin/sh")
            p.arguments = ["-c", "sleep 0.7; open -n \"$1\"", "--", bundlePath]
            try? p.run()
            NSApp.terminate(nil)
        }
    }

    func restartServerAndReload() {
        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            guard let self = self else { return }
            if let proc = self.serverProc, proc.isRunning {
                proc.terminate()
                let deadline = Date().addingTimeInterval(1.5)
                while proc.isRunning && Date() < deadline {
                    Thread.sleep(forTimeInterval: 0.05)
                }
            }
            self.serverProc = nil
            DispatchQueue.main.async {
                self.startServerThenLoad()
            }
        }
    }

    func startServerThenLoad() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.bootGeneration &+= 1
            let gen = self.bootGeneration

            self.serverIsUp { [weak self] up in
                guard let self = self, self.bootGeneration == gen else { return }
                if up {
                    self.loadStudio()
                    return
                }
                if self.serverProc == nil || !(self.serverProc?.isRunning ?? false) {
                    let (proc, errMsg) = spawnNodeServer()
                    if let errMsg = errMsg {
                        self.renderErrorView(errMsg)
                        return
                    }
                    self.serverProc = proc
                }
                self.waitAndLoad(attempts: 400, generation: gen)
            }
        }
    }

    func waitAndLoad(attempts: Int, generation: UInt64) {
        guard bootGeneration == generation else { return }
        if attempts <= 0 {
            loadStudio()
            return
        }
        serverIsUp { [weak self] up in
            guard let self = self, self.bootGeneration == generation else { return }
            if up {
                self.loadStudio()
            } else {
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.02) {
                    self.waitAndLoad(attempts: attempts - 1, generation: generation)
                }
            }
        }
    }
}

// Pre-launch Node server immediately before Cocoa/WebKit/WindowServer init so both boot in parallel!
var prelaunchedServerProc: Process? = nil
if !isLocalPortListening(portInt) {
    let (proc, _) = spawnNodeServer()
    prelaunchedServerProc = proc
}

let app = NSApplication.shared
let delegate = AppDelegate()
delegate.serverProc = prelaunchedServerProc
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
