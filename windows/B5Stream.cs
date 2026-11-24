// B5 Stream native Windows window (WebView2) — built with Windows' built-in .NET C# compiler.
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

static class Program {
    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new StreamForm());
    }
}

sealed class StreamForm : Form {
    private readonly WebView2 web = new WebView2 { Dock = DockStyle.Fill };
    private Process serverProc;
    private readonly int port = 4355;

    public StreamForm() {
        Text = "B5 Stream — Church Live Studio";
        Size = new Size(1280, 780);
        MinimumSize = new Size(900, 600);
        StartPosition = FormStartPosition.CenterScreen;
        Controls.Add(web);
        Load += async (_, __) => await InitAsync();
        FormClosed += (_, __) => {
            try { if (serverProc != null && !serverProc.HasExited) serverProc.Kill(); } catch {}
        };
    }

    private async Task InitAsync() {
        StartServerIfNeeded();
        var env = await CoreWebView2Environment.CreateAsync();
        await web.EnsureCoreWebView2Async(env);
        web.CoreWebView2.PermissionRequested += (_, e) => {
            if (e.PermissionKind == CoreWebView2PermissionKind.Camera ||
                e.PermissionKind == CoreWebView2PermissionKind.Microphone) {
                e.State = CoreWebView2PermissionState.Allow;
            }
        };
        for (int i = 0; i < 20; i++) {
            if (ServerUp()) break;
            await Task.Delay(250);
        }
        web.Source = new Uri("http://localhost:" + port + "/");
    }

    private bool ServerUp() {
        try {
            var req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/state");
            req.Timeout = 500;
            using (var resp = (HttpWebResponse)req.GetResponse()) return resp.StatusCode == HttpStatusCode.OK;
        } catch { return false; }
    }

    private void StartServerIfNeeded() {
        if (ServerUp()) return;
        var root = Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "..", ".."));
        var psi = new ProcessStartInfo("node", "server/index.js") {
            WorkingDirectory = root,
            UseShellExecute = false,
            CreateNoWindow = true
        };
        try { serverProc = Process.Start(psi); } catch {}
    }
}
