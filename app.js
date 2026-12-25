/**
 * मराठी सुविचार - ॲडमिन डॅशबोर्ड इंजिन
 * - AES-256 GCM Encrypted PIN Vault (admin_vault.enc)
 * - GitHub Contents API Auto-Publish (Cloudflare Pages Auto-Deploy)
 * - Categories, Quotes, Version Update & Remote AdMob Controls
 * - English-to-Marathi Phonetic Transliteration (Ctrl+M)
 */

const LIVE_DATA_REPO = "rushikesh143143/MarathiQuotesData";
const LIVE_BRANCH = "main";
const PIN_VAULT_SALT = "MarathiQuotesPinVaultSalt2026";
// Salted SHA-256 hash used only before admin_vault.enc is saved
const DEFAULT_PIN_HASH = "df39c4435e11a3f3b55f53ddaf00a99bf61c498b34fc8d5ebda785662180b19b";

const MARATHI_DIGITS = ["०", "१", "२", "३", "४", "५", "६", "७", "८", "९"];
const MARATHI_TYPING_IGNORED_IDS = new Set([
  "inputPinCode",
  "inputGitHubToken",
  "inputVaultPin",
  "inputRepoName",
  "inputBranchName",
  "catInputId",
  "catInputEmoji",
  "catInputColor",
  "cfgDataVersion",
  "cfgAppVersionCode",
  "cfgAppVersionName",
  "cfgPlayStoreUrl",
  "cfgInterstitialInterval"
]);

let state = {
  versionConfig: {
    data_version: 1,
    last_updated: new Date().toISOString().slice(0, 10),
    quotes_file: "quotes_data.json",
    latest_app_version_code: 1,
    latest_app_version_name: "1.0",
    force_update: false,
    update_title: "नवीन अपडेट उपलब्ध!",
    update_message: "नवीन मराठी सुविचार आणि अधिक चांगल्या अनुभवासाठी कृपया अ‍ॅप अपडेट करा.",
    play_store_url: "https://play.google.com/store/apps/details?id=com.shreemantdevelopers.marathiquotes",
    enable_ads: true,
    enable_banner_ads: true,
    enable_native_ads: true,
    enable_interstitial_ads: true,
    interstitial_interval: 3,
    force_test_ads: false
  },
  quotesData: {
    version: 1,
    updated_at: new Date().toISOString(),
    categories: [],
    quotes: []
  },
  selectedCategoryId: "ALL",
  searchQuery: "",
  editingCategoryId: null,
  editingQuoteId: null,
  hasUnsavedChanges: false,
  githubTokenExpired: false,
  cachedVault: null
};

// ---------------- Utility Helpers ----------------

function escapeHtml(str) {
  return String(str || "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function uint8ArrayToBase64(bytes) {
  let binary = "";
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUint8Array(base64) {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function utf8ToBase64(str) {
  const bytes = new TextEncoder().encode(str);
  return uint8ArrayToBase64(bytes);
}

function base64ToUtf8(base64) {
  const bytes = base64ToUint8Array(base64.replace(/\s+/g, ""));
  return new TextDecoder().decode(bytes);
}

function normalizePinInput(inputStr) {
  if (!inputStr) return "";
  let normalized = String(inputStr).trim().replace(/\s+/g, "");
  MARATHI_DIGITS.forEach((mDigit, idx) => {
    normalized = normalized.replaceAll(mDigit, String(idx));
  });
  return normalized;
}

function showAlert(message, type = "green") {
  const wrap = document.getElementById("alertBanner");
  const box = document.getElementById("alertBannerBox");
  const text = document.getElementById("alertBannerText");
  if (!wrap || !box || !text) return;

  const styles = {
    green: "bg-emerald-50 border-emerald-300 text-emerald-900",
    red: "bg-red-50 border-red-300 text-red-900",
    blue: "bg-blue-50 border-blue-300 text-blue-900",
    amber: "bg-amber-50 border-amber-300 text-amber-900"
  };

  box.className = `rounded-xl px-4 py-2.5 text-sm font-bold shadow-sm border flex items-center justify-between gap-2 ${styles[type] || styles.green}`;
  text.textContent = message;
  wrap.classList.remove("hidden");

  clearTimeout(showAlert._timer);
  showAlert._timer = setTimeout(() => {
    wrap.classList.add("hidden");
  }, 4500);
}

function markUnsaved(flag = true) {
  state.hasUnsavedChanges = flag;
  const dot = document.getElementById("unsavedDot");
  if (dot) {
    if (flag) dot.classList.remove("hidden");
    else dot.classList.add("hidden");
  }
}

// ---------------- Feedback Modal ----------------

let feedbackTimer = null;
let feedbackCallback = null;

function closeFeedbackPopup() {
  if (feedbackTimer) {
    clearTimeout(feedbackTimer);
    feedbackTimer = null;
  }
  document.getElementById("feedbackModal")?.classList.add("hidden");
  const cb = feedbackCallback;
  feedbackCallback = null;
  if (typeof cb === "function") cb();
}

function showFeedbackPopup(type, title, message, options = {}) {
  const modal = document.getElementById("feedbackModal");
  const card = document.getElementById("feedbackModalCard");
  const icon = document.getElementById("feedbackModalIcon");
  const titleEl = document.getElementById("feedbackModalTitle");
  const msgEl = document.getElementById("feedbackModalMessage");
  const btn = document.getElementById("feedbackModalCloseBtn");
  if (!modal) {
    if (typeof options.onClose === "function") options.onClose();
    return;
  }
  if (feedbackTimer) clearTimeout(feedbackTimer);
  feedbackCallback = options.onClose || null;

  if (type === "error") {
    card.className = "bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6 text-center space-y-4 border border-red-200";
    icon.className = "w-16 h-16 mx-auto rounded-2xl bg-red-100 text-red-600 flex items-center justify-center text-3xl shadow";
    icon.textContent = "❌";
    titleEl.className = "text-xl font-bold text-red-800";
    btn.className = "w-full py-2.5 bg-red-600 hover:bg-red-700 text-white text-sm font-bold rounded-xl transition cursor-pointer";
  } else {
    card.className = "bg-white rounded-3xl shadow-2xl max-w-sm w-full p-6 text-center space-y-4 border border-emerald-200";
    icon.className = "w-16 h-16 mx-auto rounded-2xl bg-emerald-100 text-emerald-600 flex items-center justify-center text-3xl shadow";
    icon.textContent = "✅";
    titleEl.className = "text-xl font-bold text-emerald-800";
    btn.className = "w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold rounded-xl transition cursor-pointer";
  }

  titleEl.textContent = title;
  msgEl.textContent = message;
  btn.textContent = options.buttonText || "ठीक आहे";
  btn.onclick = closeFeedbackPopup;
  modal.classList.remove("hidden");

  if (options.autoCloseMs > 0) {
    feedbackTimer = setTimeout(closeFeedbackPopup, options.autoCloseMs);
  }
}

// ---------------- PIN Vault Cryptography (PBKDF2 + AES-256 GCM) ----------------

async function deriveKeyFromPin(pin) {
  const enc = new TextEncoder();
  const pinKey = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(pin),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: enc.encode(PIN_VAULT_SALT),
      iterations: 100000,
      hash: "SHA-256"
    },
    pinKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

async function encryptTokenWithPin(token, pin) {
  const key = await deriveKeyFromPin(pin);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    new TextEncoder().encode(token)
  );
  const vault = new Uint8Array(12 + cipher.byteLength);
  vault.set(iv, 0);
  vault.set(new Uint8Array(cipher), 12);
  return vault;
}

async function decryptTokenWithPin(vaultBytes, pin) {
  const key = await deriveKeyFromPin(pin);
  const iv = vaultBytes.slice(0, 12);
  const cipher = vaultBytes.slice(12);
  const decryptedBuf = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    key,
    cipher
  );
  return new TextDecoder().decode(decryptedBuf);
}

async function hashPinWithSalt(pin) {
  const enc = new TextEncoder();
  const digest = await window.crypto.subtle.digest("SHA-256", enc.encode(`${PIN_VAULT_SALT}:${pin}`));
  return Array.from(new Uint8Array(digest)).map(b => b.toString(16).padStart(2, "0")).join("");
}

function isValidGitHubTokenFormat(token) {
  const t = (token || "").trim();
  if (!t || /\s/.test(t)) return false;
  return t.startsWith("ghp_") || t.startsWith("github_pat_") || t.length >= 20;
}

async function verifyGitHubTokenLive(token) {
  const t = (token || "").trim();
  if (!isValidGitHubTokenFormat(t)) return { valid: false, expired: true, status: 400 };
  try {
    const res = await fetch(`https://api.github.com/user?t=${Date.now()}`, {
      headers: {
        Authorization: `Bearer ${t}`,
        Accept: "application/vnd.github.v3+json"
      }
    });
    if (res.ok) {
      const user = await res.json().catch(() => ({}));
      return { valid: true, expired: false, login: user?.login || "" };
    }
    return { valid: false, expired: res.status === 401 || res.status === 403, status: res.status };
  } catch (_) {
    return { valid: false, expired: false, networkError: true };
  }
}

function parseVaultBytes(bytes) {
  if (!bytes || bytes.length < 40) return null;
  if (bytes[0] === 123) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      if (parsed && parsed.v === 2 && parsed.pinHash && parsed.tokenVault) {
        return {
          v: 2,
          pinHash: String(parsed.pinHash),
          updatedAt: parsed.updated_at || "",
          tokenVaultBytes: base64ToUint8Array(parsed.tokenVault),
          rawBytes: bytes
        };
      }
    } catch (_) {
      return null;
    }
  }
  return null;
}

async function loadVaultData(forceRefresh = false) {
  if (!forceRefresh && state.cachedVault) return state.cachedVault;

  const { repo, branch } = getGitHubCredentials();
  const ts = Date.now();
  const candidates = [
    `admin_vault.enc?t=${ts}`,
    `https://raw.githubusercontent.com/${repo}/${branch}/admin_vault.enc?t=${ts}`
  ];

  for (const url of candidates) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      const contentType = (res.headers.get("content-type") || "").toLowerCase();
      if (contentType.includes("text/html")) continue;
      const bytes = new Uint8Array(await res.arrayBuffer());
      const parsed = parseVaultBytes(bytes);
      if (parsed) {
        state.cachedVault = parsed;
        return parsed;
      }
    } catch (_) {}
  }
  return null;
}

function getGitHubCredentials() {
  const token = (sessionStorage.getItem("mq_github_token") || "").trim();
  const repo = (localStorage.getItem("mq_github_repo") || LIVE_DATA_REPO).trim();
  const branch = (localStorage.getItem("mq_github_branch") || LIVE_BRANCH).trim();
  return { token, repo, branch };
}

function updateGitHubConnectionStatus() {
  const { token } = getGitHubCredentials();
  const dot = document.getElementById("githubStatusDot");
  const label = document.getElementById("githubStatusLabel");
  if (!dot || !label) return;

  if (state.githubTokenExpired) {
    dot.className = "w-2 h-2 rounded-full bg-red-400";
    label.textContent = "Key कालबाह्य";
  } else if (isValidGitHubTokenFormat(token)) {
    dot.className = "w-2 h-2 rounded-full bg-emerald-400";
    label.textContent = "GitHub जोडलेले";
  } else {
    dot.className = "w-2 h-2 rounded-full bg-amber-300";
    label.textContent = "Key सेट करा";
  }
}

function openSettingsModal(reasonMsg = "") {
  const { repo, branch } = getGitHubCredentials();
  document.getElementById("inputRepoName").value = repo;
  document.getElementById("inputBranchName").value = branch;
  document.getElementById("inputGitHubToken").value = "";
  document.getElementById("inputVaultPin").value = "";

  const banner = document.getElementById("keyExpiredBanner");
  if (reasonMsg) {
    banner.textContent = reasonMsg;
    banner.classList.remove("hidden");
  } else {
    banner.classList.add("hidden");
  }
  document.getElementById("keySaveStatusMsg")?.classList.add("hidden");
  document.getElementById("settingsModal")?.classList.remove("hidden");
}

function setKeySaveStatus(msg, type = "blue") {
  const el = document.getElementById("keySaveStatusMsg");
  if (!el) return;
  const color = type === "red" ? "text-red-600" : type === "green" ? "text-emerald-700" : "text-blue-700";
  el.className = `text-xs font-bold ${color}`;
  el.textContent = msg;
  el.classList.remove("hidden");
}

// ---------------- GitHub Contents API ----------------

async function fetchGitHubFile(filePath) {
  const { token, repo, branch } = getGitHubCredentials();
  const url = `https://api.github.com/repos/${repo}/contents/${filePath}?ref=${encodeURIComponent(branch)}&t=${Date.now()}`;
  const headers = { Accept: "application/vnd.github.v3+json" };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(url, { headers });
  if (res.status === 404) return null;
  if (!res.ok) {
    const err = new Error(`GitHub GET failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function pushGitHubFile(filePath, contentBase64, commitMessage, tokenOverride = null) {
  const creds = getGitHubCredentials();
  const token = tokenOverride || creds.token;
  if (!isValidGitHubTokenFormat(token)) {
    throw new Error("वैध GitHub Token आवश्यक आहे. कृपया Settings मध्ये Key सेव्ह करा.");
  }

  let existingSha = null;
  try {
    const existing = await fetchGitHubFile(filePath);
    existingSha = existing?.sha || null;
  } catch (err) {
    if (err.status === 401 || err.status === 403) throw err;
  }

  const url = `https://api.github.com/repos/${creds.repo}/contents/${filePath}`;
  const body = {
    message: commitMessage,
    content: contentBase64,
    branch: creds.branch
  };
  if (existingSha) body.sha = existingSha;

  const res = await fetch(url, {
    method: "PUT",
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: "application/vnd.github.v3+json",
      "Content-Type": "application/json"
    },
    body: JSON.stringify(body)
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => "");
    const err = new Error(`GitHub PUT failed (${res.status}): ${txt}`);
    err.status = res.status;
    throw err;
  }
  return res.json();
}

async function handleSaveKeyAndVault() {
  const rawToken = (document.getElementById("inputGitHubToken")?.value || "").trim();
  const tokenInput = rawToken || (sessionStorage.getItem("mq_github_token") || "").trim();
  const rawPin = document.getElementById("inputVaultPin")?.value || "";
  const normalizedPin = normalizePinInput(rawPin);
  const sessionPin = normalizePinInput(sessionStorage.getItem("mq_session_pin") || "");
  const pinInput = normalizedPin || sessionPin;

  const repoInput = (document.getElementById("inputRepoName")?.value || LIVE_DATA_REPO).trim();
  const branchInput = (document.getElementById("inputBranchName")?.value || LIVE_BRANCH).trim();

  if (!isValidGitHubTokenFormat(tokenInput)) {
    setKeySaveStatus("❌ कृपया वैध GitHub PAT (ghp_... किंवा github_pat_...) पेस्ट करा!", "red");
    return;
  }
  if (rawPin.trim().length > 0 && !/^\d{4}$/.test(normalizedPin)) {
    setKeySaveStatus("❌ कृपया फक्त ४-अंकी नंबर पिन टाका!", "red");
    return;
  }
  if (!/^\d{4}$/.test(pinInput)) {
    setKeySaveStatus("❌ कृपया ४-अंकी सिक्रेट पिन टाका!", "red");
    return;
  }

  const btn = document.getElementById("btnSaveKeyAndVault");
  if (btn) btn.disabled = true;

  try {
    setKeySaveStatus("⏳ GitHub Key तपासत आहे...", "blue");
    const check = await verifyGitHubTokenLive(tokenInput);
    if (!check.valid && !check.networkError) {
      setKeySaveStatus(`❌ GitHub Key अवैध किंवा कालबाह्य आहे (HTTP ${check.status}).`, "red");
      return;
    }

    localStorage.setItem("mq_github_repo", repoInput);
    localStorage.setItem("mq_github_branch", branchInput);
    sessionStorage.setItem("mq_github_token", tokenInput);
    sessionStorage.setItem("mq_session_pin", pinInput);
    sessionStorage.setItem("mq_admin_unlocked", "true");
    state.githubTokenExpired = false;

    setKeySaveStatus("🔐 AES-256 GCM पिन व्हॉल्ट तयार करून GitHub वर सेव्ह करत आहे...", "blue");
    const pinHash = await hashPinWithSalt(pinInput);
    const tokenVaultBytes = await encryptTokenWithPin(tokenInput, pinInput);
    const vaultPayload = {
      v: 2,
      pinHash,
      updated_at: new Date().toISOString(),
      tokenVault: uint8ArrayToBase64(tokenVaultBytes)
    };
    const vaultB64 = utf8ToBase64(JSON.stringify(vaultPayload, null, 2));
    await pushGitHubFile("admin_vault.enc", vaultB64, "Update encrypted admin_vault.enc", tokenInput);

    state.cachedVault = parseVaultBytes(new TextEncoder().encode(JSON.stringify(vaultPayload, null, 2)));
    updateGitHubConnectionStatus();
    setKeySaveStatus("✅ Key व PIN Vault यशस्वीरित्या सेव्ह झाले!", "green");

    setTimeout(() => {
      document.getElementById("settingsModal")?.classList.add("hidden");
      showAlert("✓ GitHub Key व PIN Vault सेव्ह झाले!", "green");
    }, 700);
  } catch (err) {
    setKeySaveStatus(`❌ त्रुटी: ${err.message}`, "red");
  } finally {
    if (btn) btn.disabled = false;
  }
}

async function handleUnlockWithPin() {
  const rawPin = document.getElementById("inputPinCode")?.value || "";
  const pinInput = normalizePinInput(rawPin);
  const errorMsg = document.getElementById("pinErrorMsg");
  errorMsg?.classList.add("hidden");

  if (!/^\d{4}$/.test(pinInput)) {
    if (errorMsg) {
      errorMsg.textContent = "❌ कृपया ४-अंकी नंबर पिन टाका!";
      errorMsg.classList.remove("hidden");
    }
    return;
  }

  const vault = await loadVaultData(true);
  let unlocked = false;
  let decryptedToken = "";

  if (!vault) {
    // First-time bootstrap before admin_vault.enc is pushed
    const inputHash = await hashPinWithSalt(pinInput);
    if (inputHash === DEFAULT_PIN_HASH) {
      unlocked = true;
    }
  } else {
    const inputHash = await hashPinWithSalt(pinInput);
    if (inputHash === vault.pinHash) {
      unlocked = true;
      try {
        decryptedToken = await decryptTokenWithPin(vault.tokenVaultBytes, pinInput);
      } catch (_) {
        decryptedToken = "";
      }
    }
  }

  if (!unlocked) {
    if (errorMsg) {
      errorMsg.textContent = "❌ चुकीचा पिन! कृपया पुन्हा प्रयत्न करा.";
      errorMsg.classList.remove("hidden");
    }
    document.getElementById("inputPinCode").value = "";
    showFeedbackPopup("error", "चुकीचा पिन!", "तुम्ही टाकलेला ४-अंकी पिन चुकीचा आहे.", {
      buttonText: "पुन्हा प्रयत्न करा",
      onClose: () => document.getElementById("inputPinCode")?.focus()
    });
    return;
  }

  sessionStorage.setItem("mq_admin_unlocked", "true");
  sessionStorage.setItem("mq_session_pin", pinInput);
  sessionStorage.setItem("mq_github_token", decryptedToken || "");

  const hasToken = isValidGitHubTokenFormat(decryptedToken);
  state.githubTokenExpired = false;
  updateGitHubConnectionStatus();

  showFeedbackPopup(
    "success",
    "अनलॉक यशस्वी!",
    hasToken ? "ताजा डेटा लोड होत आहे..." : "पिन अनलॉक झाला! थेट पब्लिश करण्यासाठी Settings मध्ये GitHub Token सेव्ह करा.",
    {
      autoCloseMs: 950,
      onClose: async () => {
        document.getElementById("pinLockModal")?.classList.add("hidden");
        await loadDataFromServer();
        if (!hasToken) {
          openSettingsModal("पहिल्या सेटअपसाठी कृपया तुमचा GitHub PAT आणि नवीन ४-अंकी PIN टाकून सेव्ह करा.");
        } else {
          const liveCheck = await verifyGitHubTokenLive(decryptedToken);
          if (liveCheck.expired) {
            state.githubTokenExpired = true;
            updateGitHubConnectionStatus();
            openSettingsModal("तुमची GitHub Key कालबाह्य झाली आहे (401). कृपया नवीन Key पेस्ट करून सेव्ह करा.");
          }
        }
      }
    }
  );
}

// ---------------- Data Loading & Publishing ----------------

async function fetchJsonWithFallback(fileName) {
  const { repo, branch } = getGitHubCredentials();
  const ts = Date.now();
  const urls = [
    `${fileName}?t=${ts}`,
    `https://raw.githubusercontent.com/${repo}/${branch}/${fileName}?t=${ts}`
  ];

  // Try GitHub API first if token exists (avoids raw CDN cache lag)
  const { token } = getGitHubCredentials();
  if (isValidGitHubTokenFormat(token)) {
    try {
      const gh = await fetchGitHubFile(fileName);
      if (gh?.content) {
        return JSON.parse(base64ToUtf8(gh.content));
      }
    } catch (_) {}
  }

  for (const url of urls) {
    try {
      const res = await fetch(url, { cache: "no-store" });
      if (!res.ok) continue;
      return await res.json();
    } catch (_) {}
  }
  return null;
}

async function loadDataFromServer() {
  try {
    const [ver, quotes] = await Promise.all([
      fetchJsonWithFallback("version.json"),
      fetchJsonWithFallback("quotes_data.json")
    ]);

    if (ver) state.versionConfig = { ...state.versionConfig, ...ver };
    if (quotes) {
      state.quotesData = {
        version: quotes.version || state.versionConfig.data_version || 1,
        updated_at: quotes.updated_at || new Date().toISOString(),
        categories: Array.isArray(quotes.categories) ? quotes.categories : [],
        quotes: Array.isArray(quotes.quotes) ? quotes.quotes : []
      };
    }
    markUnsaved(false);
    renderAll();
    showAlert("✓ डेटा यशस्वीरित्या लोड झाला!", "green");
  } catch (err) {
    showAlert(`डेटा लोड करताना त्रुटी: ${err.message}`, "red");
  }
}

async function pushFilesSingleCommit(filesMap, commitMessage) {
  const { token, repo, branch } = getGitHubCredentials();
  const headers = {
    Authorization: `Bearer ${token}`,
    Accept: "application/vnd.github.v3+json",
    "Content-Type": "application/json"
  };

  // 1. Get latest commit SHA on branch
  const refRes = await fetch(`https://api.github.com/repos/${repo}/git/ref/heads/${encodeURIComponent(branch)}?t=${Date.now()}`, { headers });
  if (!refRes.ok) {
    const err = new Error(`GitHub ref fetch failed (${refRes.status})`);
    err.status = refRes.status;
    throw err;
  }
  const refData = await refRes.json();
  const latestCommitSha = refData.object.sha;

  // 2. Get base tree SHA from latest commit
  const commitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits/${latestCommitSha}`, { headers });
  if (!commitRes.ok) throw new Error(`GitHub commit fetch failed (${commitRes.status})`);
  const commitData = await commitRes.json();
  const baseTreeSha = commitData.tree.sha;

  // 3. Create tree with all updated files in one call
  const tree = Object.entries(filesMap).map(([path, content]) => ({
    path,
    mode: "100644",
    type: "blob",
    content
  }));

  const treeRes = await fetch(`https://api.github.com/repos/${repo}/git/trees`, {
    method: "POST",
    headers,
    body: JSON.stringify({ base_tree: baseTreeSha, tree })
  });
  if (!treeRes.ok) throw new Error(`GitHub tree create failed (${treeRes.status})`);
  const treeData = await treeRes.json();

  // 4. Create new commit
  const newCommitRes = await fetch(`https://api.github.com/repos/${repo}/git/commits`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      message: commitMessage,
      tree: treeData.sha,
      parents: [latestCommitSha]
    })
  });
  if (!newCommitRes.ok) throw new Error(`GitHub commit create failed (${newCommitRes.status})`);
  const newCommitData = await newCommitRes.json();

  // 5. Move branch ref to new commit (triggers a single Cloudflare build)
  const updateRefRes = await fetch(`https://api.github.com/repos/${repo}/git/refs/heads/${encodeURIComponent(branch)}`, {
    method: "PATCH",
    headers,
    body: JSON.stringify({ sha: newCommitData.sha })
  });
  if (!updateRefRes.ok) throw new Error(`GitHub ref update failed (${updateRefRes.status})`);
  return newCommitData;
}

async function publishToGitHubLive() {
  const { token } = getGitHubCredentials();
  if (!isValidGitHubTokenFormat(token)) {
    openSettingsModal("GitHub वर थेट पब्लिश करण्यासाठी तुमची GitHub Key सेव्ह करणे आवश्यक आहे.");
    return;
  }

  syncVersionFormToState(false);

  const btn = document.getElementById("btnPublishLive");
  const prevHtml = btn.innerHTML;
  btn.disabled = true;
  btn.innerHTML = `<span class="animate-spin">⏳</span><span>पब्लिश होत आहे...</span>`;

  try {
    const nextDataVersion = Number(state.versionConfig.data_version || 0) + 1;
    const todayStr = new Date().toISOString().slice(0, 10);
    const nowIso = new Date().toISOString();

    state.versionConfig.data_version = nextDataVersion;
    state.versionConfig.last_updated = todayStr;
    state.quotesData.version = nextDataVersion;
    state.quotesData.updated_at = nowIso;

    const quotesJson = JSON.stringify(state.quotesData, null, 2);
    const versionJson = JSON.stringify(state.versionConfig, null, 2);

    try {
      await pushFilesSingleCommit(
        {
          "quotes_data.json": quotesJson,
          "version.json": versionJson
        },
        `Publish Marathi Quotes v${nextDataVersion}`
      );
    } catch (atomicErr) {
      if (atomicErr.status === 401 || atomicErr.status === 403) throw atomicErr;
      await pushGitHubFile(
        "quotes_data.json",
        utf8ToBase64(quotesJson),
        `Update quotes_data.json (v${nextDataVersion})`
      );
      await pushGitHubFile(
        "version.json",
        utf8ToBase64(versionJson),
        `Bump version.json to data_version v${nextDataVersion}`
      );
    }

    markUnsaved(false);
    renderAll();
    showFeedbackPopup(
      "success",
      "लाइव्ह पब्लिश यशस्वी! 🚀",
      `Data v${nextDataVersion} GitHub वर सेव्ह झाले आहे. Cloudflare Pages वर २०-३० सेकंदात लाइव्ह होईल.`
    );
  } catch (err) {
    if (err.status === 401 || err.status === 403) {
      state.githubTokenExpired = true;
      updateGitHubConnectionStatus();
      openSettingsModal("तुमची GitHub Key कालबाह्य झाली आहे. कृपया नवीन Key पेस्ट करून सेव्ह करा.");
    } else {
      showFeedbackPopup("error", "पब्लिश अयशस्वी!", err.message);
    }
  } finally {
    btn.disabled = false;
    btn.innerHTML = prevHtml;
  }
}

function exportLocalJson() {
  syncVersionFormToState(false);
  const download = (name, obj) => {
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  download("quotes_data.json", state.quotesData);
  setTimeout(() => download("version.json", state.versionConfig), 200);
  showAlert("⬇️ quotes_data.json आणि version.json डाउनलोड झाले!", "blue");
}

// ---------------- Rendering & CRUD ----------------

function getCategoryById(id) {
  return state.quotesData.categories.find(c => c.id === id) || null;
}

function renderAll() {
  renderStats();
  renderCategories();
  renderCategoryDropdowns();
  renderQuotes();
  renderVersionForm();
}

function renderStats() {
  document.getElementById("totalQuotesBadge").textContent = String(state.quotesData.quotes.length);
  document.getElementById("totalCategoriesLabel").textContent = String(state.quotesData.categories.length);
  document.getElementById("dataVersionBadge").textContent = `v${state.versionConfig.data_version || 1}`;
  document.getElementById("lastUpdatedLabel").textContent = state.versionConfig.last_updated || "-";
}

function renderCategoryDropdowns() {
  const cats = [...state.quotesData.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
  const optionsHtml = cats.map(c =>
    `<option value="${escapeHtml(c.id)}">${escapeHtml(c.emoji || "✨")} ${escapeHtml(c.name)}</option>`
  ).join("");

  const quickSel = document.getElementById("quickQuoteCategory");
  const editSel = document.getElementById("editQuoteCategory");
  if (quickSel) {
    const prev = quickSel.value;
    quickSel.innerHTML = optionsHtml;
    if (state.selectedCategoryId !== "ALL" && cats.some(c => c.id === state.selectedCategoryId)) {
      quickSel.value = state.selectedCategoryId;
    } else if (prev && cats.some(c => c.id === prev)) {
      quickSel.value = prev;
    }
  }
  if (editSel) editSel.innerHTML = optionsHtml;
}

function renderCategories() {
  const container = document.getElementById("categoriesList");
  if (!container) return;

  const cats = [...state.quotesData.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
  const totalCount = state.quotesData.quotes.length;

  let html = `
    <button type="button" onclick="selectCategoryFilter('ALL')" class="w-full text-left px-3 py-2.5 rounded-xl border transition flex items-center justify-between cursor-pointer ${
      state.selectedCategoryId === "ALL"
        ? "bg-[#7B1E3A] text-white border-[#7B1E3A] shadow-sm"
        : "bg-slate-50 hover:bg-slate-100 text-slate-800 border-slate-200"
    }">
      <span class="font-bold text-sm flex items-center gap-2"><span>🌟</span><span>सर्व सुविचार</span></span>
      <span class="text-xs px-2 py-0.5 rounded-full font-extrabold ${
        state.selectedCategoryId === "ALL" ? "bg-amber-400 text-slate-900" : "bg-slate-200 text-slate-700"
      }">${totalCount}</span>
    </button>
  `;

  cats.forEach((cat, idx) => {
    const count = state.quotesData.quotes.filter(q => q.category_id === cat.id).length;
    const isActive = state.selectedCategoryId === cat.id;
    html += `
      <div class="rounded-xl border p-2.5 transition flex items-center justify-between gap-2 ${
        isActive ? "bg-[#7B1E3A]/10 border-[#7B1E3A]" : "bg-white border-slate-200 hover:border-slate-300"
      }">
        <button type="button" onclick="selectCategoryFilter('${escapeHtml(cat.id)}')" class="flex-1 text-left flex items-center gap-2 cursor-pointer min-w-0">
          <span class="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0" style="background:${escapeHtml(cat.accent_color || "#7B1E3A")}20;">
            ${escapeHtml(cat.emoji || "✨")}
          </span>
          <span class="font-bold text-sm text-slate-800 truncate">${escapeHtml(cat.name)}</span>
          <span class="text-[11px] bg-slate-100 text-slate-700 px-2 py-0.5 rounded-full font-bold">${count}</span>
        </button>
        <div class="flex items-center gap-1 shrink-0">
          <button type="button" onclick="moveCategory('${escapeHtml(cat.id)}', -1)" ${idx === 0 ? "disabled" : ""} class="px-1.5 py-1 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 cursor-pointer" title="वर घ्या">↑</button>
          <button type="button" onclick="moveCategory('${escapeHtml(cat.id)}', 1)" ${idx === cats.length - 1 ? "disabled" : ""} class="px-1.5 py-1 text-xs rounded-lg bg-slate-100 hover:bg-slate-200 disabled:opacity-30 cursor-pointer" title="खाली घ्या">↓</button>
          <button type="button" onclick="openCategoryModal('${escapeHtml(cat.id)}')" class="px-2 py-1 text-xs rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-bold cursor-pointer" title="एडिट">✏️</button>
          <button type="button" onclick="deleteCategory('${escapeHtml(cat.id)}')" class="px-2 py-1 text-xs rounded-lg bg-red-50 hover:bg-red-100 text-red-700 font-bold cursor-pointer" title="हटवा">🗑️</button>
        </div>
      </div>
    `;
  });

  container.innerHTML = html;
}

window.selectCategoryFilter = function(catId) {
  state.selectedCategoryId = catId;
  renderCategories();
  renderCategoryDropdowns();
  renderQuotes();
};

window.moveCategory = function(catId, dir) {
  const cats = [...state.quotesData.categories].sort((a, b) => (a.order || 0) - (b.order || 0));
  const idx = cats.findIndex(c => c.id === catId);
  const targetIdx = idx + dir;
  if (idx < 0 || targetIdx < 0 || targetIdx >= cats.length) return;
  [cats[idx], cats[targetIdx]] = [cats[targetIdx], cats[idx]];
  cats.forEach((c, i) => { c.order = i + 1; });
  state.quotesData.categories = cats;
  markUnsaved(true);
  renderAll();
};

window.openCategoryModal = function(catId = null) {
  state.editingCategoryId = catId;
  const titleEl = document.getElementById("categoryModalTitle");
  const nameEl = document.getElementById("catInputName");
  const emojiEl = document.getElementById("catInputEmoji");
  const colorEl = document.getElementById("catInputColor");
  const idEl = document.getElementById("catInputId");

  if (catId) {
    const cat = getCategoryById(catId);
    if (!cat) return;
    titleEl.textContent = "कॅटेगरी संपादित करा";
    nameEl.value = cat.name || "";
    emojiEl.value = cat.emoji || "✨";
    colorEl.value = cat.accent_color || "#7B1E3A";
    idEl.value = cat.id;
    idEl.disabled = true;
  } else {
    titleEl.textContent = "नवीन कॅटेगरी जोडा";
    nameEl.value = "";
    emojiEl.value = "✨";
    colorEl.value = "#7B1E3A";
    idEl.value = "";
    idEl.disabled = false;
  }
  document.getElementById("categoryModal")?.classList.remove("hidden");
  nameEl.focus();
};

function saveCategoryModal() {
  const name = (document.getElementById("catInputName")?.value || "").trim();
  const emoji = (document.getElementById("catInputEmoji")?.value || "✨").trim() || "✨";
  const color = (document.getElementById("catInputColor")?.value || "#7B1E3A").trim();
  let slug = (document.getElementById("catInputId")?.value || "").trim().toLowerCase().replace(/[^a-z0-9_]/g, "_");

  if (!name) {
    showAlert("कृपया कॅटेगरीचे नाव लिहा!", "red");
    return;
  }

  if (state.editingCategoryId) {
    const cat = getCategoryById(state.editingCategoryId);
    if (cat) {
      cat.name = name;
      cat.emoji = emoji;
      cat.accent_color = color;
    }
  } else {
    if (!slug) slug = `cat_${Date.now()}`;
    if (state.quotesData.categories.some(c => c.id === slug)) {
      slug = `${slug}_${Date.now().toString().slice(-4)}`;
    }
    const maxOrder = state.quotesData.categories.reduce((m, c) => Math.max(m, c.order || 0), 0);
    state.quotesData.categories.push({
      id: slug,
      name,
      emoji,
      accent_color: color,
      order: maxOrder + 1
    });
    state.selectedCategoryId = slug;
  }

  markUnsaved(true);
  document.getElementById("categoryModal")?.classList.add("hidden");
  renderAll();
  showAlert("✓ कॅटेगरी सेव्ह झाली (लाइव्ह करण्यासाठी Publish Live दाबा).", "green");
}

window.deleteCategory = function(catId) {
  const cat = getCategoryById(catId);
  if (!cat) return;
  const linkedCount = state.quotesData.quotes.filter(q => q.category_id === catId).length;
  const msg = linkedCount > 0
    ? `"${cat.name}" कॅटेगरी आणि त्यातील ${linkedCount} सुविचार हटवायचे का?`
    : `"${cat.name}" कॅटेगरी हटवायची का?`;
  if (!confirm(msg)) return;

  state.quotesData.categories = state.quotesData.categories.filter(c => c.id !== catId);
  state.quotesData.quotes = state.quotesData.quotes.filter(q => q.category_id !== catId);
  if (state.selectedCategoryId === catId) state.selectedCategoryId = "ALL";
  markUnsaved(true);
  renderAll();
};

function renderQuotes() {
  const container = document.getElementById("quotesList");
  const heading = document.getElementById("quotesListHeading");
  if (!container) return;

  const activeCat = state.selectedCategoryId === "ALL" ? null : getCategoryById(state.selectedCategoryId);
  heading.textContent = activeCat ? `${activeCat.emoji} ${activeCat.name} - सुविचार` : "सर्व सुविचार";

  const qSearch = (state.searchQuery || "").trim().toLowerCase();
  const filtered = state.quotesData.quotes.filter(q => {
    if (state.selectedCategoryId !== "ALL" && q.category_id !== state.selectedCategoryId) return false;
    if (qSearch) {
      const hay = `${q.text || ""} ${q.author || ""}`.toLowerCase();
      if (!hay.includes(qSearch)) return false;
    }
    return true;
  });

  if (filtered.length === 0) {
    container.innerHTML = `<div class="text-center py-10 text-sm text-slate-400 font-semibold">या कॅटेगरीमध्ये अजून सुविचार नाहीत. वरून नवीन सुविचार जोडा!</div>`;
    return;
  }

  container.innerHTML = filtered.map(q => {
    const cat = getCategoryById(q.category_id);
    const badge = cat ? `${escapeHtml(cat.emoji)} ${escapeHtml(cat.name)}` : escapeHtml(q.category_id);
    return `
      <div class="p-3.5 rounded-2xl border border-slate-200 bg-slate-50/70 hover:bg-white transition flex items-start justify-between gap-3">
        <div class="space-y-1.5 flex-1 min-w-0">
          <div class="flex items-center gap-2 flex-wrap">
            <span class="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900">${badge}</span>
            ${q.author ? `<span class="text-[11px] font-semibold text-slate-500">— ${escapeHtml(q.author)}</span>` : ""}
          </div>
          <p class="text-sm sm:text-base font-semibold text-slate-800 whitespace-pre-line leading-relaxed">${escapeHtml(q.text)}</p>
        </div>
        <div class="flex items-center gap-1.5 shrink-0">
          <button type="button" onclick="openEditQuoteModal('${escapeHtml(q.id)}')" class="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-blue-50 hover:bg-blue-100 text-blue-700 cursor-pointer">✏️</button>
          <button type="button" onclick="deleteQuote('${escapeHtml(q.id)}')" class="px-2.5 py-1.5 text-xs font-bold rounded-xl bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer">🗑️</button>
        </div>
      </div>
    `;
  }).join("");
}

function quickAddQuote() {
  const catId = document.getElementById("quickQuoteCategory")?.value || "";
  const author = (document.getElementById("quickQuoteAuthor")?.value || "").trim();
  const text = (document.getElementById("quickQuoteText")?.value || "").trim();

  if (!catId) {
    showAlert("कृपया आधी एक कॅटेगरी तयार करा किंवा निवडा!", "red");
    return;
  }
  if (!text) {
    showAlert("कृपया सुविचार लिहा!", "red");
    document.getElementById("quickQuoteText")?.focus();
    return;
  }

  state.quotesData.quotes.unshift({
    id: `q_${Date.now()}`,
    category_id: catId,
    text,
    author,
    created_at: new Date().toISOString().slice(0, 10)
  });

  document.getElementById("quickQuoteText").value = "";
  document.getElementById("quickQuoteAuthor").value = "";
  markUnsaved(true);
  renderAll();
  showAlert("✓ सुविचार अ‍ॅड झाला! (लाइव्ह करण्यासाठी Publish Live दाबा)", "green");
}

window.openEditQuoteModal = function(quoteId) {
  const q = state.quotesData.quotes.find(item => item.id === quoteId);
  if (!q) return;
  state.editingQuoteId = quoteId;
  renderCategoryDropdowns();
  document.getElementById("editQuoteCategory").value = q.category_id;
  document.getElementById("editQuoteText").value = q.text || "";
  document.getElementById("editQuoteAuthor").value = q.author || "";
  document.getElementById("quoteModal")?.classList.remove("hidden");
};

function saveEditedQuote() {
  const q = state.quotesData.quotes.find(item => item.id === state.editingQuoteId);
  if (!q) return;
  const text = (document.getElementById("editQuoteText")?.value || "").trim();
  if (!text) {
    showAlert("सुविचार रिकामा ठेवता येणार नाही!", "red");
    return;
  }
  q.category_id = document.getElementById("editQuoteCategory").value;
  q.text = text;
  q.author = (document.getElementById("editQuoteAuthor")?.value || "").trim();
  markUnsaved(true);
  document.getElementById("quoteModal")?.classList.add("hidden");
  renderAll();
  showAlert("✓ सुविचार अपडेट झाला!", "green");
}

window.deleteQuote = function(quoteId) {
  if (!confirm("हा सुविचार हटवायचा का?")) return;
  state.quotesData.quotes = state.quotesData.quotes.filter(q => q.id !== quoteId);
  markUnsaved(true);
  renderAll();
};

// ---------------- Version & AdMob Form ----------------

function renderVersionForm() {
  const v = state.versionConfig;
  document.getElementById("cfgDataVersion").value = v.data_version ?? 1;
  document.getElementById("cfgAppVersionCode").value = v.latest_app_version_code ?? 1;
  document.getElementById("cfgAppVersionName").value = v.latest_app_version_name || "1.0";
  document.getElementById("cfgForceUpdate").checked = Boolean(v.force_update);
  document.getElementById("cfgUpdateTitle").value = v.update_title || "";
  document.getElementById("cfgUpdateMessage").value = v.update_message || "";
  document.getElementById("cfgPlayStoreUrl").value = v.play_store_url || "";

  document.getElementById("cfgEnableAds").checked = v.enable_ads !== false;
  document.getElementById("cfgEnableBannerAds").checked = v.enable_banner_ads !== false;
  document.getElementById("cfgEnableNativeAds").checked = v.enable_native_ads !== false;
  document.getElementById("cfgEnableInterstitialAds").checked = v.enable_interstitial_ads !== false;
  document.getElementById("cfgInterstitialInterval").value = v.interstitial_interval ?? 3;
  document.getElementById("cfgForceTestAds").checked = Boolean(v.force_test_ads);
}

function syncVersionFormToState(showToast = true) {
  const v = state.versionConfig;
  v.data_version = Math.max(1, parseInt(document.getElementById("cfgDataVersion").value || "1", 10));
  v.latest_app_version_code = Math.max(1, parseInt(document.getElementById("cfgAppVersionCode").value || "1", 10));
  v.latest_app_version_name = (document.getElementById("cfgAppVersionName").value || "1.0").trim();
  v.force_update = document.getElementById("cfgForceUpdate").checked;
  v.update_title = (document.getElementById("cfgUpdateTitle").value || "").trim();
  v.update_message = (document.getElementById("cfgUpdateMessage").value || "").trim();
  v.play_store_url = (document.getElementById("cfgPlayStoreUrl").value || "").trim();

  v.enable_ads = document.getElementById("cfgEnableAds").checked;
  v.enable_banner_ads = document.getElementById("cfgEnableBannerAds").checked;
  v.enable_native_ads = document.getElementById("cfgEnableNativeAds").checked;
  v.enable_interstitial_ads = document.getElementById("cfgEnableInterstitialAds").checked;
  v.interstitial_interval = Math.max(2, parseInt(document.getElementById("cfgInterstitialInterval").value || "3", 10));
  v.force_test_ads = document.getElementById("cfgForceTestAds").checked;

  if (showToast) {
    markUnsaved(true);
    renderStats();
    showAlert("✓ व्हर्जन व अ‍ॅड सेटिंग्ज लागू केल्या (Publish Live दाबा).", "green");
  }
}

// ---------------- Marathi Phonetic Typing (mr-eng) ----------------

let marathiTypingEnabled = true;
const marathiTranslitCache = new Map();
const marathiTypingState = {
  activeEl: null,
  word: "",
  wordStart: 0,
  wordEnd: 0,
  suggestions: [],
  selectedIndex: 0,
  source: "Offline",
  debounceTimer: null,
  abortController: null,
  skipNextInput: false
};

function isMarathiTranslitTarget(el) {
  if (!el || !el.tagName) return false;
  const tag = el.tagName.toUpperCase();
  if (tag !== "INPUT" && tag !== "TEXTAREA") return false;
  if (tag === "INPUT") {
    const t = (el.type || "text").toLowerCase();
    if (t !== "text" && t !== "search") return false;
  }
  if (el.readOnly || el.disabled) return false;
  if (el.id && MARATHI_TYPING_IGNORED_IDS.has(el.id)) return false;
  return true;
}

function offlineTransliterateToMarathi(rawWord) {
  if (!rawWord) return "";
  const vowelsIndep = [
    ["aa", "आ"], ["ai", "ऐ"], ["au", "औ"], ["ou", "औ"],
    ["ee", "ई"], ["ii", "ई"], ["oo", "ऊ"], ["uu", "ऊ"],
    ["ru", "ऋ"], ["ri", "ऋ"],
    ["a", "अ"], ["A", "आ"], ["i", "इ"], ["I", "ई"],
    ["u", "उ"], ["U", "ऊ"], ["e", "ए"], ["o", "ओ"]
  ];
  const vowelMatras = [
    ["aa", "ा"], ["ai", "ै"], ["au", "ौ"], ["ou", "ौ"],
    ["ee", "ी"], ["ii", "ी"], ["oo", "ू"], ["uu", "ू"],
    ["ru", "ृ"], ["ri", "ृ"],
    ["a", ""], ["A", "ा"], ["i", "ि"], ["I", "ी"],
    ["u", "ु"], ["U", "ू"], ["e", "े"], ["o", "ो"]
  ];
  const consonants = [
    ["dny", "ज्ञ"], ["gya", "ज्ञ"], ["ksh", "क्ष"], ["shr", "श्र"],
    ["chh", "छ"], ["Th", "ठ"], ["Dh", "ढ"],
    ["kh", "ख"], ["gh", "घ"], ["ch", "च"], ["jh", "झ"],
    ["th", "थ"], ["dh", "ध"], ["ph", "फ"], ["bh", "भ"],
    ["sh", "श"], ["Sh", "ष"], ["tr", "त्र"], ["ny", "ञ"],
    ["k", "क"], ["g", "ग"], ["c", "च"], ["j", "ज"],
    ["T", "ट"], ["D", "ड"], ["N", "ण"], ["L", "ळ"],
    ["t", "त"], ["d", "द"], ["n", "न"], ["p", "प"],
    ["f", "फ"], ["b", "ब"], ["m", "म"], ["y", "य"],
    ["r", "र"], ["l", "ल"], ["v", "व"], ["w", "व"],
    ["s", "स"], ["S", "ष"], ["h", "ह"], ["q", "क"],
    ["x", "क्ष"], ["z", "झ"]
  ];

  const matchFrom = (str, idx, list) => list.find(([k]) => str.startsWith(k, idx)) || null;
  let out = "";
  let i = 0;
  let prevWasConsonant = false;

  while (i < rawWord.length) {
    const c = matchFrom(rawWord, i, consonants);
    if (c) {
      if (prevWasConsonant) out += "्";
      out += c[1];
      i += c[0].length;
      prevWasConsonant = true;
      const m = matchFrom(rawWord, i, vowelMatras);
      if (m) {
        out += m[1];
        i += m[0].length;
        prevWasConsonant = false;
      }
      continue;
    }
    const v = matchFrom(rawWord, i, vowelsIndep);
    if (v) {
      out += v[1];
      i += v[0].length;
      prevWasConsonant = false;
      continue;
    }
    out += rawWord[i];
    i += 1;
    prevWasConsonant = false;
  }
  return out;
}

function updateMarathiTypingButtonUI() {
  const btn = document.getElementById("btnToggleMarathiTyping");
  if (!btn) return;
  if (marathiTypingEnabled) {
    btn.className = "bg-emerald-500/90 hover:bg-emerald-600 text-white text-xs sm:text-sm font-bold px-3 py-2 rounded-lg transition flex items-center gap-1.5 border border-emerald-300/60 shadow-sm cursor-pointer";
    btn.innerHTML = `<span class="font-extrabold">अ/A</span><span class="hidden sm:inline">मराठी: ON</span><span class="sm:hidden">ON</span>`;
  } else {
    btn.className = "bg-white/10 hover:bg-white/20 text-white/80 text-xs sm:text-sm font-semibold px-3 py-2 rounded-lg transition flex items-center gap-1.5 border border-white/20 cursor-pointer";
    btn.innerHTML = `<span class="font-extrabold">A</span><span class="hidden sm:inline">मराठी: OFF</span><span class="sm:hidden">OFF</span>`;
  }
}

function hideMarathiSuggestPopup() {
  document.getElementById("marathiSuggestPopup")?.classList.add("hidden");
  if (marathiTypingState.debounceTimer) clearTimeout(marathiTypingState.debounceTimer);
  if (marathiTypingState.abortController) {
    try { marathiTypingState.abortController.abort(); } catch (_) {}
  }
  marathiTypingState.word = "";
  marathiTypingState.suggestions = [];
  marathiTypingState.selectedIndex = 0;
}

function renderMarathiSuggestPopup() {
  const popup = document.getElementById("marathiSuggestPopup");
  const listEl = document.getElementById("marathiSuggestList");
  const srcEl = document.getElementById("marathiSuggestSource");
  const el = marathiTypingState.activeEl;
  if (!popup || !listEl || !el || marathiTypingState.suggestions.length === 0) {
    hideMarathiSuggestPopup();
    return;
  }

  const rect = el.getBoundingClientRect();
  const vw = window.innerWidth || document.documentElement.clientWidth;
  const vh = window.innerHeight || document.documentElement.clientHeight;
  popup.style.left = `${Math.max(8, Math.min(rect.left, vw - 260))}px`;
  if (rect.bottom + 150 < vh) {
    popup.style.top = `${rect.bottom + 6}px`;
    popup.style.bottom = "auto";
  } else {
    popup.style.top = "auto";
    popup.style.bottom = `${Math.max(8, vh - rect.top + 6)}px`;
  }

  srcEl.textContent = marathiTypingState.source;
  listEl.innerHTML = marathiTypingState.suggestions.slice(0, 5).map((item, idx) => `
    <button type="button" onmousedown="event.preventDefault(); commitMarathiSuggestion(${idx}, ' ')" class="w-full text-left px-2.5 py-1.5 rounded-lg text-sm font-semibold flex items-center justify-between cursor-pointer ${
      idx === marathiTypingState.selectedIndex ? "bg-[#7B1E3A] text-white" : "hover:bg-slate-100 text-slate-800"
    }">
      <span>${escapeHtml(item)}</span>
      <span class="text-[10px] opacity-70">${idx + 1}</span>
    </button>
  `).join("");
  popup.classList.remove("hidden");
}

window.commitMarathiSuggestion = function(index, appendStr = "") {
  const el = marathiTypingState.activeEl;
  if (!el || !marathiTypingState.word) return;
  const chosen = (marathiTypingState.suggestions[index] || marathiTypingState.word) + appendStr;
  const val = el.value || "";
  const before = val.slice(0, marathiTypingState.wordStart);
  const after = val.slice(marathiTypingState.wordEnd);
  marathiTypingState.skipNextInput = true;
  el.value = before + chosen + after;
  const caret = before.length + chosen.length;
  try { el.setSelectionRange(caret, caret); } catch (_) {}
  hideMarathiSuggestPopup();
  el.focus();
};

async function fetchGoogleMarathiSuggestions(word) {
  if (marathiTypingState.abortController) {
    try { marathiTypingState.abortController.abort(); } catch (_) {}
  }
  const controller = new AbortController();
  marathiTypingState.abortController = controller;
  const key = word.toLowerCase();
  if (marathiTranslitCache.has(key)) return marathiTranslitCache.get(key);

  const url = `https://inputtools.google.com/request?text=${encodeURIComponent(word)}&itc=mr-t-i0-und&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=demopage`;
  const res = await fetch(url, { signal: controller.signal });
  if (!res.ok) return null;
  const data = await res.json();
  if (Array.isArray(data) && data[0] === "SUCCESS" && Array.isArray(data[1]?.[0]?.[1])) {
    const candidates = data[1][0][1].filter(Boolean);
    if (candidates.length > 0) {
      if (marathiTranslitCache.size > 500) marathiTranslitCache.clear();
      marathiTranslitCache.set(key, candidates);
      return candidates;
    }
  }
  return null;
}

function handleMarathiTypingInput(el) {
  if (!marathiTypingEnabled || !isMarathiTranslitTarget(el)) return;
  const cursorPos = typeof el.selectionStart === "number" ? el.selectionStart : (el.value || "").length;
  const beforeCursor = (el.value || "").slice(0, cursorPos);
  const match = beforeCursor.match(/([a-zA-Z]+)$/);
  if (!match) {
    hideMarathiSuggestPopup();
    return;
  }
  const word = match[1];
  marathiTypingState.activeEl = el;
  marathiTypingState.word = word;
  marathiTypingState.wordStart = cursorPos - word.length;
  marathiTypingState.wordEnd = cursorPos;
  marathiTypingState.selectedIndex = 0;

  const key = word.toLowerCase();
  if (marathiTranslitCache.has(key)) {
    marathiTypingState.suggestions = [...marathiTranslitCache.get(key), word];
    marathiTypingState.source = "Google";
    renderMarathiSuggestPopup();
    return;
  }

  const offlineWord = offlineTransliterateToMarathi(word);
  marathiTypingState.suggestions = offlineWord && offlineWord !== word ? [offlineWord, word] : [word];
  marathiTypingState.source = "Offline";
  renderMarathiSuggestPopup();

  if (marathiTypingState.debounceTimer) clearTimeout(marathiTypingState.debounceTimer);
  marathiTypingState.debounceTimer = setTimeout(async () => {
    try {
      const googleList = await fetchGoogleMarathiSuggestions(word);
      if (googleList?.length && marathiTypingState.activeEl === el && marathiTypingState.word === word) {
        const merged = [...googleList];
        if (!merged.includes(word)) merged.push(word);
        marathiTypingState.suggestions = merged;
        marathiTypingState.source = "Google";
        marathiTypingState.selectedIndex = 0;
        renderMarathiSuggestPopup();
      }
    } catch (_) {}
  }, 90);
}

function initMarathiPhoneticTyping() {
  marathiTypingEnabled = localStorage.getItem("mq_marathi_typing") !== "false";
  updateMarathiTypingButtonUI();

  const toggle = () => {
    marathiTypingEnabled = !marathiTypingEnabled;
    localStorage.setItem("mq_marathi_typing", String(marathiTypingEnabled));
    updateMarathiTypingButtonUI();
    if (!marathiTypingEnabled) hideMarathiSuggestPopup();
    showAlert(
      marathiTypingEnabled ? "✓ मराठी फोनेटिक टायपिंग चालू केले" : "ℹ️ मराठी टायपिंग बंद केले",
      marathiTypingEnabled ? "green" : "blue"
    );
  };

  document.getElementById("btnToggleMarathiTyping").onclick = toggle;

  document.addEventListener("input", e => {
    if (marathiTypingState.skipNextInput) {
      marathiTypingState.skipNextInput = false;
      return;
    }
    handleMarathiTypingInput(e.target);
  });

  document.addEventListener("keydown", e => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "m") {
      e.preventDefault();
      toggle();
      return;
    }
    if (!marathiTypingEnabled || !marathiTypingState.word || marathiTypingState.suggestions.length === 0) return;
    if (document.activeElement !== marathiTypingState.activeEl) return;

    if (e.key === " ") {
      e.preventDefault();
      commitMarathiSuggestion(marathiTypingState.selectedIndex, " ");
    } else if (e.key === "Enter") {
      e.preventDefault();
      commitMarathiSuggestion(marathiTypingState.selectedIndex, "");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      marathiTypingState.selectedIndex = (marathiTypingState.selectedIndex + 1) % Math.min(5, marathiTypingState.suggestions.length);
      renderMarathiSuggestPopup();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const n = Math.min(5, marathiTypingState.suggestions.length);
      marathiTypingState.selectedIndex = (marathiTypingState.selectedIndex - 1 + n) % n;
      renderMarathiSuggestPopup();
    } else if (e.key === "Escape") {
      hideMarathiSuggestPopup();
    } else if (/^[1-5]$/.test(e.key)) {
      const idx = Number(e.key) - 1;
      if (idx < marathiTypingState.suggestions.length) {
        e.preventDefault();
        commitMarathiSuggestion(idx, " ");
      }
    }
  });

  document.addEventListener("click", e => {
    if (!e.target.closest("#marathiSuggestPopup") && e.target !== marathiTypingState.activeEl) {
      hideMarathiSuggestPopup();
    }
  });
}

// ---------------- App Initialization & Event Wiring ----------------

function switchTab(tab) {
  const quotesSec = document.getElementById("sectionQuotes");
  const verSec = document.getElementById("sectionVersion");
  const tabQ = document.getElementById("tabQuotesBtn");
  const tabV = document.getElementById("tabVersionBtn");

  if (tab === "version") {
    quotesSec.classList.add("hidden");
    verSec.classList.remove("hidden");
    tabV.className = "px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-[#7B1E3A] text-white shadow-sm flex items-center gap-2 cursor-pointer";
    tabQ.className = "px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 flex items-center gap-2 cursor-pointer";
  } else {
    verSec.classList.add("hidden");
    quotesSec.classList.remove("hidden");
    tabQ.className = "px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-[#7B1E3A] text-white shadow-sm flex items-center gap-2 cursor-pointer";
    tabV.className = "px-4 py-2 text-xs sm:text-sm font-bold rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 flex items-center gap-2 cursor-pointer";
  }
}

document.addEventListener("DOMContentLoaded", () => {
  initMarathiPhoneticTyping();
  updateGitHubConnectionStatus();

  // PIN unlock
  document.getElementById("btnUnlockWithPin").onclick = handleUnlockWithPin;
  document.getElementById("inputPinCode").addEventListener("keydown", e => {
    if (e.key === "Enter") handleUnlockWithPin();
  });

  // Already unlocked in this tab session?
  if (sessionStorage.getItem("mq_admin_unlocked") === "true") {
    document.getElementById("pinLockModal")?.classList.add("hidden");
    loadDataFromServer();
  } else {
    document.getElementById("inputPinCode")?.focus();
  }

  // Header & Nav
  document.getElementById("tabQuotesBtn").onclick = () => switchTab("quotes");
  document.getElementById("tabVersionBtn").onclick = () => switchTab("version");
  document.getElementById("btnOpenSettings").onclick = () => openSettingsModal();
  document.getElementById("btnGitHubStatusBadge").onclick = () => openSettingsModal();
  document.getElementById("btnCloseSettingsModal").onclick = () => document.getElementById("settingsModal").classList.add("hidden");
  document.getElementById("btnSaveKeyAndVault").onclick = handleSaveKeyAndVault;
  document.getElementById("btnLoadGitHub").onclick = loadDataFromServer;
  document.getElementById("btnPublishLive").onclick = publishToGitHubLive;
  document.getElementById("btnExportJson").onclick = exportLocalJson;

  // Categories & Quotes
  document.getElementById("btnAddCategory").onclick = () => openCategoryModal(null);
  document.getElementById("btnCloseCategoryModal").onclick = () => document.getElementById("categoryModal").classList.add("hidden");
  document.getElementById("btnCancelCategoryModal").onclick = () => document.getElementById("categoryModal").classList.add("hidden");
  document.getElementById("btnSaveCategory").onclick = saveCategoryModal;

  document.getElementById("btnQuickAddQuote").onclick = quickAddQuote;
  document.getElementById("inputSearchQuotes").addEventListener("input", e => {
    state.searchQuery = e.target.value;
    renderQuotes();
  });

  document.getElementById("btnCloseQuoteModal").onclick = () => document.getElementById("quoteModal").classList.add("hidden");
  document.getElementById("btnCancelQuoteModal").onclick = () => document.getElementById("quoteModal").classList.add("hidden");
  document.getElementById("btnSaveEditedQuote").onclick = saveEditedQuote;

  document.getElementById("btnApplyVersionForm").onclick = () => syncVersionFormToState(true);
});
