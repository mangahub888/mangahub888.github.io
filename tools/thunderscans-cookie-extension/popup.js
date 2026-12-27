(function () {
  const {
    TARGET_DOMAIN,
    DEFAULT_GAS_URL,
    DEFAULT_PASSCODE,
    dedupeAndFormatCookies,
    buildGasSavePayload,
  } = window.ThunderCookieLogic;

  const badgeLoggedIn = document.getElementById("badgeLoggedIn");
  const badgeSec = document.getElementById("badgeSec");
  const badgeCount = document.getElementById("badgeCount");
  const cookiePreview = document.getElementById("cookiePreview");
  const btnSyncGas = document.getElementById("btnSyncGas");
  const btnCopy = document.getElementById("btnCopy");
  const btnRefresh = document.getElementById("btnRefresh");
  const statusMsg = document.getElementById("statusMsg");

  let latestResult = null;

  function setStatus(text, kind) {
    statusMsg.textContent = text;
    statusMsg.className = "status " + (kind === "ok" ? "status-ok" : kind === "err" ? "status-err" : "status-info");
  }

  function setBadge(el, text, cls) {
    el.textContent = text;
    el.className = "badge " + cls;
  }

  async function loadCookies() {
    setStatus("กำลังอ่านคุกกี้จาก en-thunderscans.com...", "info");
    try {
      const cookies = await chrome.cookies.getAll({ domain: TARGET_DOMAIN });
      latestResult = dedupeAndFormatCookies(cookies);

      setBadge(
        badgeLoggedIn,
        latestResult.hasLoggedIn ? "✅ พบแล้ว" : "❌ ไม่พบ (ล็อกอินก่อน)",
        latestResult.hasLoggedIn ? "ok" : "err"
      );
      setBadge(
        badgeSec,
        latestResult.hasSec ? "✅ พบแล้ว" : "⚠️ ไม่พบ",
        latestResult.hasSec ? "ok" : "warn"
      );
      setBadge(badgeCount, `${latestResult.count} ตัว`, latestResult.count > 0 ? "ok" : "err");

      cookiePreview.value = latestResult.headerString;
      btnCopy.disabled = !latestResult.headerString;
      btnSyncGas.disabled = !latestResult.hasLoggedIn;

      if (latestResult.hasLoggedIn && latestResult.hasSec) {
        setStatus("พร้อมใช้งาน! กด 1-Click Sync หรือ Copy ได้เลย", "ok");
      } else if (latestResult.hasLoggedIn) {
        setStatus("พบ wordpress_logged_in_* แล้ว (แนะนำให้เปิดหน้าเว็บแล้วกดรีเฟรชถ้าต้องการ wordpress_sec_*)", "info");
      } else {
        setStatus("ยังไม่พบ wordpress_logged_in_* กรุณาล็อกอินบน en-thunderscans.com แล้วกดรีเฟรช", "err");
      }
    } catch (err) {
      setStatus("อ่านคุกกี้ไม่สำเร็จ: " + (err && err.message ? err.message : String(err)), "err");
    }
  }

  btnCopy.addEventListener("click", async () => {
    if (!latestResult || !latestResult.headerString) return;
    try {
      await navigator.clipboard.writeText(latestResult.headerString);
      setStatus(`✅ คัดลอก Cookie ทั้งหมด ${latestResult.count} ตัว (รวม HttpOnly) แล้ว!`, "ok");
    } catch (err) {
      cookiePreview.select();
      document.execCommand("copy");
      setStatus(`✅ คัดลอก Cookie ทั้งหมด ${latestResult.count} ตัวแล้ว!`, "ok");
    }
  });

  btnSyncGas.addEventListener("click", async () => {
    if (!latestResult || !latestResult.hasLoggedIn) return;
    btnSyncGas.disabled = true;
    setStatus("⏳ กำลังส่ง Cookie (รวม HttpOnly) ไปบันทึกที่ MangaHub GAS...", "info");
    try {
      const payload = buildGasSavePayload(latestResult.headerString, DEFAULT_PASSCODE);
      const res = await fetch(DEFAULT_GAS_URL, {
        method: "POST",
        redirect: "follow",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      let parsed = null;
      try {
        parsed = JSON.parse(text);
      } catch {}
      if (!res.ok || !parsed || parsed.error || (parsed.status !== "success" && parsed.success !== true)) {
        const msg =
          (parsed && (parsed.error || parsed.message)) ||
          (!parsed ? `GAS ตอบกลับไม่ใช่ JSON (HTTP ${res.status})` : `HTTP ${res.status}`);
        throw new Error(msg);
      }
      const syncedDetail = latestResult.hasSec
        ? "wordpress_logged_in_* + wordpress_sec_*"
        : "wordpress_logged_in_* (ยังไม่พบ wordpress_sec_*)";
      setStatus(`✅ ซิงก์ Cookie (${syncedDetail}) ขึ้น MangaHub GAS สำเร็จแล้ว!`, "ok");
    } catch (err) {
      setStatus("❌ ซิงก์ขึ้น GAS ไม่สำเร็จ: " + (err && err.message ? err.message : String(err)), "err");
    } finally {
      btnSyncGas.disabled = !latestResult || !latestResult.hasLoggedIn;
    }
  });

  btnRefresh.addEventListener("click", loadCookies);
  loadCookies();
})();
