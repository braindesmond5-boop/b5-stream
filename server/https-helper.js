// Optional self-signed local HTTPS server helper so iPhone Safari & Android Chrome
// can open /mobile-cam over Church LAN Wi-Fi and grant camera/mic WebRTC permissions cleanly.
// Generates iOS/macOS-compliant 365-day SAN certs compatible with macOS 12 LibreSSL 2.8.3.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

function collectLanIpv4s() {
  const ips = new Set(["127.0.0.1"]);
  const nets = os.networkInterfaces();
  for (const list of Object.values(nets)) {
    for (const net of list || []) {
      if (net.family === "IPv4" && !net.internal && net.address) ips.add(net.address);
    }
  }
  return Array.from(ips);
}

export function ensureLocalTlsCert(dataDir) {
  const certDir = path.join(dataDir, "certs");
  const keyPath = path.join(certDir, "b5stream-key.pem");
  const certPath = path.join(certDir, "b5stream-cert.pem");
  const metaPath = path.join(certDir, "cert-meta.json");
  const ips = collectLanIpv4s();
  const ipSig = ips.slice().sort().join(",");

  try {
    let needsRegen = !fs.existsSync(keyPath) || !fs.existsSync(certPath);
    if (!needsRegen) {
      try {
        const meta = JSON.parse(fs.readFileSync(metaPath, "utf8"));
        const ageDays = (Date.now() - Number(meta.createdAt || 0)) / (1000 * 60 * 60 * 24);
        if (meta.ipSig !== ipSig || ageDays > 330 || meta.v !== 2) needsRegen = true;
      } catch {
        needsRegen = true;
      }
    }

    if (needsRegen) {
      fs.mkdirSync(certDir, { recursive: true, mode: 0o700 });
      try { fs.chmodSync(certDir, 0o700); } catch { /* ignore on Windows */ }
      const cnfPath = path.join(certDir, "openssl-local.cnf");
      const altNames = ["DNS.1 = localhost", ...ips.map((ip, i) => `IP.${i + 1} = ${ip}`)].join("\n");
      const cnf = [
        "[req]",
        "distinguished_name = dn",
        "x509_extensions = v3_ext",
        "prompt = no",
        "[dn]",
        "CN = B5 Stream Local Studio",
        "[v3_ext]",
        "basicConstraints = CA:FALSE",
        "keyUsage = digitalSignature, keyEncipherment",
        "extendedKeyUsage = serverAuth",
        "subjectAltName = @alt_names",
        "[alt_names]",
        altNames
      ].join("\n");
      fs.writeFileSync(cnfPath, cnf, { mode: 0o600 });

      try {
        execFileSync("openssl", [
          "req", "-x509", "-newkey", "rsa:2048",
          "-keyout", keyPath,
          "-out", certPath,
          "-days", "365",
          "-nodes",
          "-config", cnfPath
        ], { stdio: "ignore" });
      } finally {
        try { fs.unlinkSync(cnfPath); } catch { /* ignore */ }
      }
      try { fs.chmodSync(keyPath, 0o600); } catch { /* ignore on Windows */ }
      fs.writeFileSync(metaPath, JSON.stringify({ v: 2, ipSig, createdAt: Date.now() }), { mode: 0o600 });
    } else {
      try { fs.chmodSync(keyPath, 0o600); } catch { /* ignore on Windows */ }
    }

    return {
      key: fs.readFileSync(keyPath),
      cert: fs.readFileSync(certPath)
    };
  } catch (err) {
    console.warn("Mobile Cam HTTPS disabled (openssl unavailable or cert failed):", err?.message || err);
    return null;
  }
}
