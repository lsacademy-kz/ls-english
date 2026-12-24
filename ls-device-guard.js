(function () {
  const WORKER = "https://" + ["english-course", "aakauntov85", "workers", "dev"].join(".");
  const TOKEN_KEY = "lsa_session_id";
  const DEV_KEY = "lsa_device_fp";

  async function sha256Hex(input) {
    const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
    return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
  }

  async function getDeviceFingerprint() {
    let seed = localStorage.getItem(DEV_KEY);
    if (!seed) {
      seed = crypto.randomUUID();
      localStorage.setItem(DEV_KEY, seed);
    }
    const raw = [
      seed,
      navigator.userAgent || "",
      navigator.platform || "",
      navigator.language || "",
      Intl.DateTimeFormat().resolvedOptions().timeZone || "",
      screen.width + "x" + screen.height + "@" + (window.devicePixelRatio || 1),
      String(navigator.hardwareConcurrency || ""),
      String(navigator.deviceMemory || "")
    ].join("|");
    return sha256Hex(raw);
  }

  function getDeviceLabel() {
    const ua = navigator.userAgent || "";
    const kind = /Mobi|Android|iPhone/i.test(ua) ? "Телефон" : "Компьютер";
    const browser = /Edg/i.test(ua) ? "Edge" : /Chrome/i.test(ua) ? "Chrome" : /Safari/i.test(ua) ? "Safari" : /Firefox/i.test(ua) ? "Firefox" : "Browser";
    return kind + " · " + browser;
  }

  async function loginWithGuard({ code, name, password }) {
    const deviceId = await getDeviceFingerprint();
    const res = await fetch(WORKER + "/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        code,
        name,
        password,
        deviceId,
        deviceLabel: getDeviceLabel()
      })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Ошибка входа");
    localStorage.setItem("course_code", code.trim().toUpperCase());
    if (name) localStorage.setItem("ls_name", name.trim());
    localStorage.setItem(TOKEN_KEY, data.sessionId);
    return data;
  }

  async function verifyActiveSession() {
    const code = localStorage.getItem("course_code");
    const sessionId = localStorage.getItem(TOKEN_KEY);
    if (!code || !sessionId) return;

    const deviceId = await getDeviceFingerprint();
    const res = await fetch(WORKER + "/auth/session", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, sessionId, deviceId })
    });
    if (res.ok) return;

    const data = await res.json().catch(() => ({}));
    localStorage.removeItem(TOKEN_KEY);
    alert(data.message || "Вы вошли с другого устройства");
    window.location.reload();
  }

  async function changeOwnPassword(newPassword) {
    const code = localStorage.getItem("course_code");
    const sessionId = localStorage.getItem(TOKEN_KEY);
    const res = await fetch(WORKER + "/auth/change-password", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ code, sessionId, newPassword })
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Ошибка смены пароля");
    localStorage.setItem(TOKEN_KEY, data.sessionId);
    return data;
  }

  window.LSAGuard = { loginWithGuard, verifyActiveSession, changeOwnPassword };
  setInterval(verifyActiveSession, 25000);
})();
