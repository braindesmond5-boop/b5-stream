// B5 Stream native Windows desktop host (WebView2 + Parallel Node Boot + Dark Titlebar + Per-Monitor DPI).
// Compiled with Windows' built-in .NET Framework 4 csc.exe (C# 5 compatible — zero Visual Studio/SDK needed).
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net.Sockets;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class NativeWin32 {
    [DllImport("dwmapi.dll")]
    private static extern int DwmSetWindowAttribute(IntPtr hwnd, int attr, ref int attrValue, int attrSize);

    [DllImport("user32.dll")]
    private static extern bool SetProcessDPIAware();

    [DllImport("shcore.dll")]
    private static extern int SetProcessDpiAwareness(int awareness);

    public static void EnableDpiAwareness() {
        try {
            // PROCESS_PER_MONITOR_DPI_AWARE = 2 (Windows 8.1/10/11)
            SetProcessDpiAwareness(2);
        } catch {
            try { SetProcessDPIAware(); } catch { }
        }
    }

    public static void EnableDarkTitleBar(IntPtr hwnd) {
        if (hwnd == IntPtr.Zero) return;
        int enabled = 1;
        // DWMWA_USE_IMMERSIVE_DARK_MODE = 20 (Win10 20H1+ / Win11), fallback 19 (Win10 1809-1909)
        try {
            if (DwmSetWindowAttribute(hwnd, 20, ref enabled, sizeof(int)) != 0) {
                DwmSetWindowAttribute(hwnd, 19, ref enabled, sizeof(int));
            }
        } catch { }
    }
}

static class EngineHelper {
    public static int ResolvePort() {
        int p;
        string raw = Environment.GetEnvironmentVariable("B5_STREAM_PORT");
        if (!string.IsNullOrEmpty(raw) && int.TryParse(raw, out p) && p >= 1024 && p <= 65535) {
            return p;
        }
        return 4355;
    }

    public static bool IsLocalPortListening(int port) {
        try {
            using (var client = new TcpClient()) {
                var ar = client.BeginConnect("127.0.0.1", port, null, null);
                bool ok = ar.AsyncWaitHandle.WaitOne(TimeSpan.FromMilliseconds(80));
                if (!ok) return false;
                client.EndConnect(ar);
                return true;
            }
        } catch {
            return false;
        }
    }

    public static string FindProjectRoot() {
        string dir = AppDomain.CurrentDomain.BaseDirectory;
        for (int i = 0; i < 6 && !string.IsNullOrEmpty(dir); i++) {
            string candidate = Path.Combine(dir, "server", "index.js");
            if (File.Exists(candidate)) return dir;
            DirectoryInfo parent = Directory.GetParent(dir.TrimEnd(Path.DirectorySeparatorChar, Path.AltDirectorySeparatorChar));
            dir = parent != null ? parent.FullName : null;
        }
        return null;
    }

    public static string FindNodeExecutable() {
        string envNode = Environment.GetEnvironmentVariable("B5_NODE_BIN");
        if (!string.IsNullOrEmpty(envNode) && File.Exists(envNode)) return envNode;

        string pf = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles);
        string pf86 = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86);
        string localApp = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
        string[] candidates = new string[] {
            Path.Combine(pf, "nodejs", "node.exe"),
            Path.Combine(pf86, "nodejs", "node.exe"),
            Path.Combine(localApp, "Programs", "nodejs", "node.exe")
        };
        foreach (string c in candidates) {
            if (!string.IsNullOrEmpty(c) && File.Exists(c)) return c;
        }

        // Fall back to PATH lookup
        string pathEnv = Environment.GetEnvironmentVariable("PATH") ?? "";
        foreach (string seg in pathEnv.Split(';')) {
            string trimmed = seg.Trim().Trim('"');
            if (string.IsNullOrEmpty(trimmed)) continue;
            try {
                string full = Path.Combine(trimmed, "node.exe");
                if (File.Exists(full)) return full;
            } catch { }
        }
        return null;
    }

    public static Process SpawnNodeServer(int port, out string errorMsg) {
        errorMsg = null;
        string root = FindProjectRoot();
        if (string.IsNullOrEmpty(root)) {
            errorMsg = "Could not locate B5 Stream server/index.js. Keep B5Stream.exe inside the B5 Stream project folder.";
            return null;
        }
        string nodeExe = FindNodeExecutable();
        if (string.IsNullOrEmpty(nodeExe)) {
            errorMsg = "Node.js runtime not found. Install Node.js 20+ from nodejs.org and reopen B5 Stream.";
            return null;
        }
        try {
            var psi = new ProcessStartInfo(nodeExe, "server\\index.js") {
                WorkingDirectory = root,
                UseShellExecute = false,
                CreateNoWindow = true
            };
            psi.EnvironmentVariables["B5_STREAM_PORT"] = port.ToString();
            return Process.Start(psi);
        } catch (Exception ex) {
            errorMsg = "Failed to start B5 Stream engine: " + ex.Message;
            return null;
        }
    }

    public static void KillProcessTree(Process proc) {
        if (proc == null) return;
        try {
            if (proc.HasExited) return;
            var tk = new ProcessStartInfo("taskkill", "/PID " + proc.Id + " /T /F") {
                UseShellExecute = false,
                CreateNoWindow = true
            };
            using (var p = Process.Start(tk)) {
                if (p != null) p.WaitForExit(1500);
            }
        } catch {
            try { if (!proc.HasExited) proc.Kill(); } catch { }
        }
    }
}

static class Program {
    [STAThread]
    static void Main() {
        NativeWin32.EnableDpiAwareness();

        int port = EngineHelper.ResolvePort();
        Process prelaunched = null;
        string prelaunchError = null;
        // Pre-launch Node server immediately so Node + WinForms/WebView2 boot in parallel!
        if (!EngineHelper.IsLocalPortListening(port)) {
            prelaunched = EngineHelper.SpawnNodeServer(port, out prelaunchError);
        }

        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new StreamForm(port, prelaunched, prelaunchError));
    }
}

sealed class DarkMenuRenderer : ToolStripProfessionalRenderer {
    public DarkMenuRenderer() : base(new DarkColorTable()) { }
    protected override void OnRenderItemText(ToolStripItemTextRenderEventArgs e) {
        e.TextColor = Color.FromArgb(240, 240, 245);
        base.OnRenderItemText(e);
    }
}

sealed class DarkColorTable : ProfessionalColorTable {
    private static readonly Color Bg = Color.FromArgb(14, 14, 18);
    private static readonly Color Hover = Color.FromArgb(34, 34, 42);
    private static readonly Color Border = Color.FromArgb(42, 42, 52);
    public override Color MenuStripGradientBegin { get { return Bg; } }
    public override Color MenuStripGradientEnd { get { return Bg; } }
    public override Color ToolStripDropDownBackground { get { return Bg; } }
    public override Color ImageMarginGradientBegin { get { return Bg; } }
    public override Color ImageMarginGradientMiddle { get { return Bg; } }
    public override Color ImageMarginGradientEnd { get { return Bg; } }
    public override Color MenuItemSelected { get { return Hover; } }
    public override Color MenuItemSelectedGradientBegin { get { return Hover; } }
    public override Color MenuItemSelectedGradientEnd { get { return Hover; } }
    public override Color MenuItemPressedGradientBegin { get { return Hover; } }
    public override Color MenuItemPressedGradientEnd { get { return Hover; } }
    public override Color MenuItemBorder { get { return Border; } }
    public override Color MenuBorder { get { return Border; } }
    public override Color SeparatorDark { get { return Border; } }
    public override Color SeparatorLight { get { return Border; } }
}

sealed class StreamForm : Form {
    private readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill, DefaultBackgroundColor = Color.Black };
    private readonly int port;
    private Process serverProc;
    private string bootError;
    private bool isFullScreen = false;
    private FormWindowState prevWindowState = FormWindowState.Normal;
    private FormBorderStyle prevBorderStyle = FormBorderStyle.Sizable;

    public StreamForm(int port, Process prelaunchedServer, string prelaunchError) {
        this.port = port;
        this.serverProc = prelaunchedServer;
        this.bootError = prelaunchError;

        Text = "B5 Stream";
        BackColor = Color.Black;
        ForeColor = Color.White;
        Size = new Size(1360, 840);
        MinimumSize = new Size(980, 640);
        StartPosition = FormStartPosition.CenterScreen;
        KeyPreview = true;

        try {
            Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        } catch { }

        Controls.Add(web);
        BuildNativeMenuBar();

        HandleCreated += delegate { NativeWin32.EnableDarkTitleBar(Handle); };
        Load += async delegate { await InitAsync(); };
        KeyDown += HandleKeyDown;
        FormClosed += delegate {
            EngineHelper.KillProcessTree(serverProc);
            serverProc = null;
        };
    }

    private void BuildNativeMenuBar() {
        var menu = new MenuStrip {
            BackColor = Color.FromArgb(14, 14, 18),
            ForeColor = Color.FromArgb(240, 240, 245),
            Renderer = new DarkMenuRenderer(),
            Padding = new Padding(4, 2, 4, 2)
        };

        // File
        var fileMenu = new ToolStripMenuItem("File");
        var newScene = new ToolStripMenuItem("New Scene", null, delegate { TriggerStudioMenu("add-scene"); }, Keys.Control | Keys.N);
        var openRecs = new ToolStripMenuItem("Saved Recordings…", null, delegate { TriggerStudioMenu("recordings"); }, Keys.Control | Keys.Shift | Keys.O);
        var settings = new ToolStripMenuItem("Stream Keys & Settings…", null, delegate { TriggerStudioMenu("channels"); }, Keys.Control | Keys.Oemcomma);
        var exitItem = new ToolStripMenuItem("Exit", null, delegate { Close(); }, Keys.Alt | Keys.F4);
        fileMenu.DropDownItems.AddRange(new ToolStripItem[] { newScene, openRecs, new ToolStripSeparator(), settings, new ToolStripSeparator(), exitItem });

        // View
        var viewMenu = new ToolStripMenuItem("View");
        var reloadUi = new ToolStripMenuItem("Reload Studio UI", null, delegate { LoadStudio(); }, Keys.Control | Keys.R);
        var restartEng = new ToolStripMenuItem("Restart Broadcast Engine", null, async delegate { await RestartServerAndReloadAsync(); }, Keys.Control | Keys.Shift | Keys.R);
        var fullScr = new ToolStripMenuItem("Toggle Full Screen", null, delegate { ToggleFullScreen(); }, Keys.F11);
        viewMenu.DropDownItems.AddRange(new ToolStripItem[] { reloadUi, restartEng, new ToolStripSeparator(), fullScr });

        // Help
        var helpMenu = new ToolStripMenuItem("Help");
        var guide = new ToolStripMenuItem("Pro Setup Guide & Help", null, delegate { TriggerStudioMenu("help"); }, Keys.F1);
        var shortcuts = new ToolStripMenuItem("Keyboard Shortcuts", null, delegate { TriggerStudioMenu("shortcuts"); });
        var updates = new ToolStripMenuItem("Check for Updates…", null, delegate { TriggerStudioMenu("check-updates"); });
        helpMenu.DropDownItems.AddRange(new ToolStripItem[] { guide, shortcuts, new ToolStripSeparator(), updates });

        menu.Items.AddRange(new ToolStripItem[] { fileMenu, viewMenu, helpMenu });
        MainMenuStrip = menu;
        Controls.Add(menu);
    }

    private void HandleKeyDown(object sender, KeyEventArgs e) {
        if (e.KeyCode == Keys.F11) {
            e.Handled = true;
            ToggleFullScreen();
        }
    }

    private void ToggleFullScreen() {
        if (!isFullScreen) {
            prevWindowState = WindowState;
            prevBorderStyle = FormBorderStyle;
            FormBorderStyle = FormBorderStyle.None;
            WindowState = FormWindowState.Maximized;
            isFullScreen = true;
        } else {
            FormBorderStyle = prevBorderStyle;
            WindowState = prevWindowState;
            isFullScreen = false;
        }
    }

    private void TriggerStudioMenu(string action) {
        if (web.CoreWebView2 == null) return;
        string safe = action.Replace("'", "\\'");
        web.CoreWebView2.ExecuteScriptAsync("document.querySelector('[data-menu=\"" + safe + "\"]')?.click();");
    }

    private bool IsTrustedStudioUri(string rawUri) {
        Uri u;
        if (!Uri.TryCreate(rawUri, UriKind.Absolute, out u)) return false;
        string h = (u.Host ?? "").ToLowerInvariant();
        return (h == "localhost" || h == "127.0.0.1") && (u.Port == port || u.Port == port + 1);
    }

    private async Task InitAsync() {
        string userData = Path.Combine(
            Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
            "B5Stream",
            "WebView2"
        );
        // Keep broadcast compositor & projectors running smoothly even when window is minimized/occluded
        var opts = new CoreWebView2EnvironmentOptions(
            "--autoplay-policy=no-user-gesture-required " +
            "--disable-background-timer-throttling " +
            "--disable-renderer-backgrounding " +
            "--disable-backgrounding-occluded-windows"
        );
        var env = await CoreWebView2Environment.CreateAsync(null, userData, opts);
        await web.EnsureCoreWebView2Async(env);

        web.CoreWebView2.Settings.AreDefaultContextMenusEnabled = true;
        web.CoreWebView2.Settings.AreDevToolsEnabled = true;
        web.CoreWebView2.Settings.IsStatusBarEnabled = false;

        web.CoreWebView2.PermissionRequested += delegate(object s, CoreWebView2PermissionRequestedEventArgs e) {
            if (!IsTrustedStudioUri(e.Uri)) return;
            if (e.PermissionKind == CoreWebView2PermissionKind.Camera ||
                e.PermissionKind == CoreWebView2PermissionKind.Microphone ||
                e.PermissionKind == CoreWebView2PermissionKind.ClipboardRead ||
                e.PermissionKind == CoreWebView2PermissionKind.Autoplay) {
                e.State = CoreWebView2PermissionState.Allow;
            }
        };

        web.CoreWebView2.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) {
            // Allow local /projector windows natively; open external links in the system browser
            if (IsTrustedStudioUri(e.Uri)) return;
            e.Handled = true;
            try { Process.Start(new ProcessStartInfo(e.Uri) { UseShellExecute = true }); } catch { }
        };

        if (!string.IsNullOrEmpty(bootError) && !EngineHelper.IsLocalPortListening(port)) {
            RenderErrorView(bootError);
            return;
        }

        if (!EngineHelper.IsLocalPortListening(port)) {
            web.NavigateToString(
                "<html><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#f4f4f5;font-family:'Segoe UI',sans-serif\">" +
                "<div style=\"text-align:center\"><div style=\"font-size:16px;font-weight:600\">B5 Stream</div>" +
                "<div style=\"font-size:12px;color:#71717a;margin-top:6px\">Starting broadcast engine…</div></div></body></html>"
            );
            await WaitForServerAndLoadAsync();
        } else {
            LoadStudio();
        }
    }

    private async Task WaitForServerAndLoadAsync() {
        for (int i = 0; i < 300; i++) {
            if (await Task.Run(delegate { return EngineHelper.IsLocalPortListening(port); })) {
                LoadStudio();
                return;
            }
            await Task.Delay(25);
        }
        RenderErrorView("B5 Stream engine did not respond on localhost:" + port + ". Check that Node.js is installed and port " + port + " is free.");
    }

    private void LoadStudio() {
        if (web.CoreWebView2 == null) return;
        web.Source = new Uri("http://localhost:" + port + "/");
    }

    private async Task RestartServerAndReloadAsync() {
        await Task.Run(delegate {
            EngineHelper.KillProcessTree(serverProc);
            serverProc = null;
        });
        string err;
        serverProc = EngineHelper.SpawnNodeServer(port, out err);
        if (!string.IsNullOrEmpty(err)) {
            RenderErrorView(err);
            return;
        }
        await WaitForServerAndLoadAsync();
    }

    private void RenderErrorView(string message) {
        if (web.CoreWebView2 == null) {
            MessageBox.Show(message, "B5 Stream", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        string safe = message.Replace("&", "&amp;").Replace("<", "&lt;").Replace(">", "&gt;");
        web.NavigateToString(
            "<html><body style=\"margin:0;height:100vh;display:grid;place-items:center;background:#000;color:#f4f4f5;font-family:'Segoe UI',sans-serif;padding:24px\">" +
            "<div style=\"max-width:460px;text-align:center\"><div style=\"font-size:16px;font-weight:600;color:#f87171\">B5 Stream could not start</div>" +
            "<div style=\"font-size:13px;color:#a1a1aa;margin-top:10px;line-height:1.5\">" + safe + "</div></div></body></html>"
        );
    }
}
