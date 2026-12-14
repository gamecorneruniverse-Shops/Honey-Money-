import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  limit,
  orderBy,
  query,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import {
  getFunctions,
  httpsCallable,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-functions.js";

// Firebase Web configuration matching honey-honey-af9dd and the provisioned Enterprise database ID
const firebaseConfig = {
  apiKey: "AIzaSyDr4pNyeV9l0R2YbhEtczl7pzpFA1gTcfE",
  authDomain: "honey-honey-af9dd.firebaseapp.com",
  databaseURL: "https://honey-honey-af9dd-default-rtdb.firebaseio.com",
  projectId: "honey-honey-af9dd",
  storageBucket: "honey-honey-af9dd.firebasestorage.app",
  messagingSenderId: "78408665629",
  appId: "1:78408665629:web:8acb3a0d019d8709f714f4",
};

const FIRESTORE_DATABASE_ID =
  "ai-studio-android-honeymon-ea33f4d7-722d-41de-86ba-ccd5ad8ac627";

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app, FIRESTORE_DATABASE_ID);
const functions = getFunctions(app);
const provider = new GoogleAuthProvider();

const call = (name) => httpsCallable(functions, name);

const state = {
  user: null,
  isAdmin: false,
  isSuperAdmin: false,
  users: [],
  settings: {},
  banners: [],
  quizzes: [],
  socialTasks: [],
  socialSubmissions: [],
  depositMethods: [],
  deposits: [],
  withdrawalMethods: [],
  withdrawals: [],
  adRewards: [],
  transactions: [],
  auditLogs: [],
  selectedUser: null,
};

// DOM references
const authView = document.getElementById("auth-view");
const appShell = document.getElementById("app-shell");
const authStatusBox = document.getElementById("auth-status-box");
const bootstrapBox = document.getElementById("bootstrap-box");
const btnGoogleSignin = document.getElementById("btn-google-signin");
const btnAuthSignout = document.getElementById("btn-auth-signout");
const btnClaimSuperAdmin = document.getElementById("btn-claim-super-admin");

function toast(message, isError = false) {
  const container = document.getElementById("toast-container");
  const el = document.createElement("div");
  el.className = `toast${isError ? " error" : ""}`;
  el.textContent = message;
  container.appendChild(el);
  setTimeout(() => el.remove(), 4000);
}

function showAuthError(msg) {
  authStatusBox.textContent = msg;
  authStatusBox.classList.remove("hidden");
}

function clearAuthError() {
  authStatusBox.classList.add("hidden");
}

function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtTime(ts) {
  if (!ts) return "—";
  const d = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleString();
}

function pill(status) {
  const s = String(status || "pending").toLowerCase();
  return `<span class="pill pill-${esc(s)}">${esc(s)}</span>`;
}

// Auth listeners
btnGoogleSignin.addEventListener("click", async () => {
  clearAuthError();
  try {
    await signInWithPopup(auth, provider);
  } catch (err) {
    showAuthError(err.message || "Google Sign-In failed.");
  }
});

btnAuthSignout.addEventListener("click", () => signOut(auth));
document.getElementById("btn-signout").addEventListener("click", () => signOut(auth));

btnClaimSuperAdmin.addEventListener("click", async () => {
  try {
    btnClaimSuperAdmin.disabled = true;
    await call("initializeFirstAdmin")();
    if (auth.currentUser) {
      await auth.currentUser.getIdToken(true);
    }
    toast("First Super Admin initialized!");
    await evaluateSession(auth.currentUser);
  } catch (err) {
    showAuthError(err.message || "Failed to initialize Super Admin.");
  } finally {
    btnClaimSuperAdmin.disabled = false;
  }
});

onAuthStateChanged(auth, async (user) => {
  await evaluateSession(user);
});

async function evaluateSession(user) {
  state.user = user;
  clearAuthError();
  bootstrapBox.classList.add("hidden");

  if (!user) {
    authView.classList.remove("hidden");
    appShell.classList.add("hidden");
    btnGoogleSignin.classList.remove("hidden");
    btnAuthSignout.classList.add("hidden");
    return;
  }

  btnGoogleSignin.classList.add("hidden");
  btnAuthSignout.classList.remove("hidden");

  try {
    const tokenRes = await user.getIdTokenResult(true);
    state.isAdmin = tokenRes.claims.admin === true;
    state.isSuperAdmin = tokenRes.claims.superAdmin === true;

    if (!state.isAdmin) {
      const bootRes = await call("getBootstrapStatus")();
      if (bootRes.data && bootRes.data.initialized === false) {
        bootstrapBox.classList.remove("hidden");
      } else {
        showAuthError(
          `Signed in as ${user.email}, but this account does not have administrator permissions.`
        );
      }
      authView.classList.remove("hidden");
      appShell.classList.add("hidden");
      return;
    }

    authView.classList.add("hidden");
    appShell.classList.remove("hidden");
    document.getElementById("admin-email").textContent = user.email || user.uid;
    document.getElementById("admin-role-badge").textContent = state.isSuperAdmin
      ? "Super Admin"
      : "Admin";
    await refreshAll();
  } catch (err) {
    showAuthError(
      err.message ||
        "Unable to verify administrator status. Ensure Cloud Functions are deployed."
    );
    authView.classList.remove("hidden");
    appShell.classList.add("hidden");
  }
}

// Navigation
const sidebar = document.getElementById("sidebar");
document.getElementById("btn-menu-toggle").addEventListener("click", () => {
  sidebar.classList.toggle("open");
});

document.querySelectorAll("#sidebar-nav .nav-item").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("#sidebar-nav .nav-item").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    const section = btn.dataset.section;
    document.querySelectorAll(".panel").forEach((p) => p.classList.add("hidden"));
    document.getElementById(`sec-${section}`).classList.remove("hidden");
    document.getElementById("section-title").textContent = btn.textContent;
    sidebar.classList.remove("open");
  });
});

document.getElementById("btn-refresh-all").addEventListener("click", refreshAll);

async function fetchCollection(colName, orderField = null, maxDocs = 200) {
  const ref = collection(db, colName);
  const q = orderField ? query(ref, orderBy(orderField, "desc"), limit(maxDocs)) : query(ref, limit(maxDocs));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

async function refreshAll() {
  try {
    const [
      settingsSnap,
      users,
      banners,
      quizzes,
      socialTasks,
      socialSubmissions,
      depositMethods,
      deposits,
      withdrawalMethods,
      withdrawals,
      adRewards,
      transactions,
      auditLogs,
    ] = await Promise.all([
      getDoc(doc(db, "appSettings", "public")),
      fetchCollection("users", "createdAt", 200),
      fetchCollection("banners", null, 100),
      fetchCollection("quizzes", null, 100),
      fetchCollection("socialTasks", null, 100),
      fetchCollection("socialSubmissions", "createdAt", 200),
      fetchCollection("depositMethods", null, 100),
      fetchCollection("deposits", "createdAt", 200),
      fetchCollection("withdrawalMethods", null, 100),
      fetchCollection("withdrawals", "createdAt", 200),
      fetchCollection("adRewards", "createdAt", 100),
      fetchCollection("transactions", "createdAt", 200),
      fetchCollection("auditLogs", "createdAt", 150),
    ]);

    state.settings = settingsSnap.exists() ? settingsSnap.data() : {};
    state.users = users;
    state.banners = banners.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    state.quizzes = quizzes;
    state.socialTasks = socialTasks.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    state.socialSubmissions = socialSubmissions;
    state.depositMethods = depositMethods.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    state.deposits = deposits;
    state.withdrawalMethods = withdrawalMethods.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
    state.withdrawals = withdrawals;
    state.adRewards = adRewards;
    state.transactions = transactions;
    state.auditLogs = auditLogs;

    renderAll();
  } catch (err) {
    toast(`Load failed: ${err.message}`, true);
  }
}

function renderAll() {
  renderDashboard();
  renderUsers();
  populateSettingsForms();
  renderBanners();
  renderAdRewards();
  renderQuizzes();
  renderSocial();
  renderDepositMethods();
  renderDeposits();
  renderWithdrawalMethods();
  renderWithdrawals();
  renderAuditLogs();
}

function renderDashboard() {
  const activeUsers = state.users.filter((u) => u.status !== "blocked").length;
  const pendingDeposits = state.deposits.filter((d) => d.status === "pending");
  const pendingWithdrawals = state.withdrawals.filter((w) => w.status === "pending");
  const pendingSocial = state.socialSubmissions.filter((s) => s.status === "pending");
  const totalPending = pendingDeposits.length + pendingWithdrawals.length + pendingSocial.length;

  document.getElementById("pending-badge").textContent = `${totalPending} Pending`;

  const totalDepositsCoins = state.deposits
    .filter((d) => d.status === "approved")
    .reduce((acc, d) => acc + Number(d.amount || 0), 0);
  const totalPaidWithdrawals = state.withdrawals
    .filter((w) => w.status === "paid")
    .reduce((acc, w) => acc + Number(w.amount || 0), 0);
  const totalEarnedCoins = state.users.reduce((acc, u) => acc + Number(u.totalEarned || 0), 0);

  document.getElementById("dashboard-stats").innerHTML = `
    <div class="stat-card"><div class="stat-label">Total Users</div><div class="stat-value">${state.users.length}</div></div>
    <div class="stat-card"><div class="stat-label">Active Users</div><div class="stat-value">${activeUsers}</div></div>
    <div class="stat-card"><div class="stat-label">Pending Queue</div><div class="stat-value">${totalPending}</div></div>
    <div class="stat-card"><div class="stat-label">Approved Deposits</div><div class="stat-value">${totalDepositsCoins.toLocaleString()}</div></div>
    <div class="stat-card"><div class="stat-label">Paid Withdrawals</div><div class="stat-value">${totalPaidWithdrawals.toLocaleString()}</div></div>
    <div class="stat-card"><div class="stat-label">Rewards Distributed</div><div class="stat-value">${totalEarnedCoins.toLocaleString()}</div></div>
  `;

  const rows = [
    ...pendingDeposits.slice(0, 5).map((d) => ({
      type: "Deposit",
      uid: d.uid,
      details: `${d.methodName} • TRX ${d.trxId}`,
      amount: `${d.amount} Coins`,
      status: d.status,
      section: "deposits",
    })),
    ...pendingWithdrawals.slice(0, 5).map((w) => ({
      type: "Withdrawal",
      uid: w.uid,
      details: `${w.methodName} • ${w.recipientNumber}`,
      amount: `${w.amount} Coins`,
      status: w.status,
      section: "withdrawals",
    })),
    ...pendingSocial.slice(0, 5).map((s) => ({
      type: "Social Task",
      uid: s.uid,
      details: `${s.platform} • ${s.taskTitle}`,
      amount: `${s.rewardCoins} Coins`,
      status: s.status,
      section: "social",
    })),
  ];

  const tbody = document.getElementById("dashboard-pending-body");
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (r) => `<tr>
          <td>${esc(r.type)}</td>
          <td class="mono">${esc(r.uid)}</td>
          <td>${esc(r.details)}</td>
          <td class="mono">${esc(r.amount)}</td>
          <td>${pill(r.status)}</td>
          <td><button class="btn btn-outline btn-sm" data-jump="${esc(r.section)}">Review</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No pending requests right now.</td></tr>`;

  tbody.querySelectorAll("[data-jump]").forEach((b) => {
    b.addEventListener("click", () => {
      const target = b.dataset.jump;
      document.querySelector(`#sidebar-nav .nav-item[data-section="${target}"]`)?.click();
    });
  });
}

// Users
document.getElementById("user-search").addEventListener("input", renderUsers);

function renderUsers() {
  const q = document.getElementById("user-search").value.trim().toLowerCase();
  const filtered = state.users.filter(
    (u) =>
      !q ||
      (u.uid || "").toLowerCase().includes(q) ||
      (u.email || "").toLowerCase().includes(q) ||
      (u.displayName || "").toLowerCase().includes(q)
  );
  const tbody = document.getElementById("users-body");
  tbody.innerHTML = filtered.length
    ? filtered
        .map(
          (u) => `<tr>
          <td><strong>${esc(u.displayName)}</strong><br><span class="muted">${esc(u.email)}</span></td>
          <td class="mono">${esc(u.uid)}</td>
          <td class="mono">${Number(u.balance || 0).toLocaleString()} Coins</td>
          <td class="mono">${Number(u.totalDeposit || 0)} / ${Number(u.totalWithdrawal || 0)}</td>
          <td>${pill(u.status || "active")}</td>
          <td><button class="btn btn-outline btn-sm" data-inspect-user="${esc(u.uid)}">Manage</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No matching users.</td></tr>`;

  tbody.querySelectorAll("[data-inspect-user]").forEach((btn) => {
    btn.addEventListener("click", () => openUserModal(btn.dataset.inspectUser));
  });
}

const userModal = document.getElementById("user-modal");
document.getElementById("btn-close-user-modal").addEventListener("click", () => userModal.close());

function openUserModal(uid) {
  const u = state.users.find((x) => x.uid === uid);
  if (!u) return;
  state.selectedUser = u;
  document.getElementById("modal-user-title").textContent = `${u.displayName || "User"} (${u.email})`;
  document.getElementById("modal-user-meta").innerHTML = `
    <div><strong>UID:</strong> <span class="mono">${esc(u.uid)}</span></div>
    <div><strong>Balance:</strong> <span class="mono">${Number(u.balance || 0)} Coins</span></div>
    <div><strong>Status:</strong> ${pill(u.status || "active")}</div>
    <div><strong>Payment #:</strong> <span class="mono">${esc(u.paymentNumber || "—")}</span></div>
  `;
  const adjForm = document.getElementById("form-adjust-balance");
  adjForm.elements.uid.value = u.uid;
  adjForm.elements.delta.value = "";
  adjForm.elements.reason.value = "";

  const btnBlock = document.getElementById("btn-toggle-block");
  const isBlocked = u.status === "blocked";
  btnBlock.textContent = isBlocked ? "Unblock User" : "Block User";
  btnBlock.className = isBlocked ? "btn btn-success" : "btn btn-danger";

  document.getElementById("btn-grant-admin").classList.toggle("hidden", !state.isSuperAdmin);
  document.getElementById("btn-revoke-admin").classList.toggle("hidden", !state.isSuperAdmin);

  const userTxs = state.transactions.filter((t) => t.uid === u.uid).slice(0, 20);
  document.getElementById("modal-user-tx-body").innerHTML = userTxs.length
    ? userTxs
        .map(
          (t) => `<tr>
          <td>${esc(t.type)}</td>
          <td>${esc(t.direction)}</td>
          <td class="mono">${Number(t.amount || 0)}</td>
          <td>${esc(t.description)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="4" class="muted">No ledger transactions.</td></tr>`;

  userModal.showModal();
}

document.getElementById("form-adjust-balance").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target;
  const uid = f.elements.uid.value;
  const delta = parseInt(f.elements.delta.value, 10);
  const reason = f.elements.reason.value.trim();
  if (!delta || !reason) return;
  try {
    await call("adminAdjustBalance")({ uid, delta, reason });
    toast("Balance adjusted and audited.");
    userModal.close();
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

document.getElementById("btn-toggle-block").addEventListener("click", async () => {
  const u = state.selectedUser;
  if (!u) return;
  const nextStatus = u.status === "blocked" ? "active" : "blocked";
  const reason = prompt(`Enter reason to set user ${nextStatus}:`);
  if (!reason) return;
  try {
    await call("setUserStatus")({ uid: u.uid, status: nextStatus, reason });
    toast(`User marked ${nextStatus}.`);
    userModal.close();
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

document.getElementById("btn-grant-admin").addEventListener("click", async () => {
  const u = state.selectedUser;
  if (!u) return;
  const reason = prompt("Reason for granting Admin role:");
  if (!reason) return;
  try {
    await call("manageAdminRole")({ uid: u.uid, role: "admin", reason });
    toast("Admin role granted.");
  } catch (err) {
    toast(err.message, true);
  }
});

document.getElementById("btn-revoke-admin").addEventListener("click", async () => {
  const u = state.selectedUser;
  if (!u) return;
  const reason = prompt("Reason for revoking Admin role:");
  if (!reason) return;
  try {
    await call("manageAdminRole")({ uid: u.uid, role: "user", reason });
    toast("Admin role revoked.");
  } catch (err) {
    toast(err.message, true);
  }
});

// App Settings & Ads Settings
function populateSettingsForms() {
  const s = state.settings;
  const f = document.getElementById("form-app-settings").elements;
  f.appName.value = s.appName ?? "Honey Money";
  f.logoURL.value = s.logoURL ?? "";
  f.announcementText.value = s.announcementText ?? "";
  f.currencySymbol.value = s.currencySymbol ?? "$";
  f.coinsPerCurrencyUnit.value = s.coinsPerCurrencyUnit ?? 1000;
  f.dailyBonusEnabled.value = String(s.dailyBonusEnabled !== false);
  f.dailyBonusAmount.value = s.dailyBonusAmount ?? 50;
  f.dailyBonusIntervalHours.value = s.dailyBonusIntervalHours ?? 24;
  f.dailyBonusText.value = s.dailyBonusText ?? "";
  f.howToWorkURL.value = s.howToWorkURL ?? "";
  f.supportURL.value = s.supportURL ?? "";
  f.supportText.value = s.supportText ?? "";
  f.privacyPolicyURL.value = s.privacyPolicyURL ?? "";
  f.termsURL.value = s.termsURL ?? "";
  f.rulesText.value = s.rulesText ?? "";
  f.privacyPolicyText.value = s.privacyPolicyText ?? "";
  f.termsText.value = s.termsText ?? "";

  const af = document.getElementById("form-ads-settings").elements;
  af.adsEnabled.value = String(s.adsEnabled !== false);
  af.adProvider.value = s.adProvider ?? "AdMob";
  af.adAppOpenUnitId.value = s.adAppOpenUnitId ?? "ca-app-pub-1039586857208976/9859017917";
  af.adBannerUnitId.value = s.adBannerUnitId ?? "ca-app-pub-1039586857208976/7407968600";
  af.adInterstitialUnitId.value = s.adInterstitialUnitId ?? "ca-app-pub-1039586857208976/7424426268";
  af.adRewardedInterstitialUnitId.value =
    s.adRewardedInterstitialUnitId ?? "ca-app-pub-1039586857208976/5990945155";
  af.adRewardedUnitId.value =
    s.adRewardedUnitId ?? s.adPlacementId ?? "ca-app-pub-1039586857208976/7699099291";
  af.adNativeUnitId.value = s.adNativeUnitId ?? "ca-app-pub-1039586857208976/9132113815";
  af.adSsvConfigured.value = String(s.adSsvConfigured !== false);
  af.adRewardCoins.value = s.adRewardCoins ?? 15;
  af.adCycleLimit.value = s.adCycleLimit ?? 10;
  af.adCycleHours.value = s.adCycleHours ?? 2;
}

async function saveCombinedSettings() {
  const f = document.getElementById("form-app-settings").elements;
  const af = document.getElementById("form-ads-settings").elements;
  await call("updateAppSettings")({
    appName: f.appName.value.trim(),
    logoURL: f.logoURL.value.trim(),
    announcementText: f.announcementText.value.trim(),
    currencySymbol: f.currencySymbol.value.trim(),
    coinsPerCurrencyUnit: parseInt(f.coinsPerCurrencyUnit.value, 10),
    dailyBonusEnabled: f.dailyBonusEnabled.value === "true",
    dailyBonusAmount: parseInt(f.dailyBonusAmount.value, 10),
    dailyBonusIntervalHours: parseInt(f.dailyBonusIntervalHours.value, 10),
    dailyBonusText: f.dailyBonusText.value.trim(),
    howToWorkURL: f.howToWorkURL.value.trim(),
    supportURL: f.supportURL.value.trim(),
    supportText: f.supportText.value.trim(),
    privacyPolicyURL: f.privacyPolicyURL.value.trim(),
    termsURL: f.termsURL.value.trim(),
    rulesText: f.rulesText.value.trim(),
    privacyPolicyText: f.privacyPolicyText.value.trim(),
    termsText: f.termsText.value.trim(),
    adsEnabled: af.adsEnabled.value === "true",
    adProvider: af.adProvider.value.trim() || "AdMob",
    adPlacementId: af.adRewardedUnitId.value.trim(),
    adAppOpenUnitId: af.adAppOpenUnitId.value.trim(),
    adBannerUnitId: af.adBannerUnitId.value.trim(),
    adInterstitialUnitId: af.adInterstitialUnitId.value.trim(),
    adRewardedInterstitialUnitId: af.adRewardedInterstitialUnitId.value.trim(),
    adRewardedUnitId: af.adRewardedUnitId.value.trim(),
    adNativeUnitId: af.adNativeUnitId.value.trim(),
    adSsvConfigured: af.adSsvConfigured.value === "true",
    adRewardCoins: parseInt(af.adRewardCoins.value, 10),
    adCycleLimit: parseInt(af.adCycleLimit.value, 10),
    adCycleHours: parseInt(af.adCycleHours.value, 10),
  });
}

document.getElementById("form-app-settings").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await saveCombinedSettings();
    toast("App settings saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

document.getElementById("form-ads-settings").addEventListener("submit", async (e) => {
  e.preventDefault();
  try {
    await saveCombinedSettings();
    toast("Ad configuration saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

// Banners
document.getElementById("form-banner").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("saveBanner")({
      id: f.id.value,
      title: f.title.value.trim(),
      imageURL: f.imageURL.value.trim(),
      targetURL: f.targetURL.value.trim(),
      sortOrder: parseInt(f.sortOrder.value || "0", 10),
      enabled: f.enabled.value === "true",
    });
    e.target.reset();
    f.id.value = "";
    toast("Banner saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

function renderBanners() {
  const tbody = document.getElementById("banners-body");
  tbody.innerHTML = state.banners.length
    ? state.banners
        .map(
          (b) => `<tr>
          <td>${b.sortOrder ?? 0}</td>
          <td>${esc(b.title || "Untitled")}</td>
          <td><a href="${esc(b.imageURL)}" target="_blank" rel="noopener">Preview</a></td>
          <td>${pill(b.enabled ? "active" : "blocked")}</td>
          <td class="row-gap">
            <button class="btn btn-outline btn-sm" data-edit-banner="${esc(b.id)}">Edit</button>
            <button class="btn btn-danger btn-sm" data-del-banner="${esc(b.id)}">Delete</button>
          </td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No banners configured.</td></tr>`;

  tbody.querySelectorAll("[data-edit-banner]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const b = state.banners.find((x) => x.id === btn.dataset.editBanner);
      if (!b) return;
      const f = document.getElementById("form-banner").elements;
      f.id.value = b.id;
      f.title.value = b.title || "";
      f.imageURL.value = b.imageURL || "";
      f.targetURL.value = b.targetURL || "";
      f.sortOrder.value = b.sortOrder ?? 0;
      f.enabled.value = String(b.enabled !== false);
    });
  });

  tbody.querySelectorAll("[data-del-banner]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Delete this banner?")) return;
      try {
        await call("deleteBanner")({ id: btn.dataset.delBanner });
        toast("Banner deleted.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

function renderAdRewards() {
  const tbody = document.getElementById("ad-rewards-body");
  tbody.innerHTML = state.adRewards.length
    ? state.adRewards
        .map(
          (r) => `<tr>
          <td class="mono">${esc(r.uid)}</td>
          <td>${esc(r.provider)}</td>
          <td class="mono">${esc(r.providerTransactionId)}</td>
          <td class="mono">+${r.rewardCoins}</td>
          <td>${fmtTime(r.createdAt)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No verified ad reward logs yet.</td></tr>`;
}

// Quiz Builder
const quizQuestionsBuilder = document.getElementById("quiz-questions-builder");
function addQuestionRow(q = { prompt: "", options: ["", "", "", ""], correctIndex: 0 }) {
  const box = document.createElement("div");
  box.className = "question-box";
  box.innerHTML = `
    <div class="row-between">
      <strong>Question</strong>
      <button type="button" class="btn btn-outline btn-sm btn-remove-q">Remove</button>
    </div>
    <input class="q-prompt" placeholder="Question prompt" required value="${esc(q.prompt || "")}" />
    <div class="form-grid">
      <input class="q-opt" placeholder="Option 1" required value="${esc(q.options?.[0] || "")}" />
      <input class="q-opt" placeholder="Option 2" required value="${esc(q.options?.[1] || "")}" />
      <input class="q-opt" placeholder="Option 3 (optional)" value="${esc(q.options?.[2] || "")}" />
      <input class="q-opt" placeholder="Option 4 (optional)" value="${esc(q.options?.[3] || "")}" />
    </div>
    <label>Correct Option Index (0 = Option 1, 1 = Option 2, ...)
      <input class="q-correct" type="number" min="0" max="3" value="${Number(q.correctIndex ?? 0)}" required />
    </label>
  `;
  box.querySelector(".btn-remove-q").addEventListener("click", () => box.remove());
  quizQuestionsBuilder.appendChild(box);
}
addQuestionRow();
document.getElementById("btn-add-question").addEventListener("click", () => addQuestionRow());

document.getElementById("form-quiz").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  const questions = Array.from(quizQuestionsBuilder.querySelectorAll(".question-box")).map((box) => {
    const prompt = box.querySelector(".q-prompt").value.trim();
    const options = Array.from(box.querySelectorAll(".q-opt"))
      .map((i) => i.value.trim())
      .filter(Boolean);
    const correctIndex = parseInt(box.querySelector(".q-correct").value, 10);
    return { prompt, options, correctIndex };
  });

  try {
    await call("saveQuiz")({
      id: f.id.value,
      title: f.title.value.trim(),
      description: f.description.value.trim(),
      rewardCoins: parseInt(f.rewardCoins.value, 10),
      requireAdAfter: f.requireAdAfter.value === "true",
      enabled: f.enabled.value === "true",
      questions,
    });
    e.target.reset();
    f.id.value = "";
    quizQuestionsBuilder.innerHTML = "";
    addQuestionRow();
    toast("Quiz saved & answer keys secured server-side.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

function renderQuizzes() {
  const tbody = document.getElementById("quizzes-body");
  tbody.innerHTML = state.quizzes.length
    ? state.quizzes
        .map(
          (q) => `<tr>
          <td><strong>${esc(q.title)}</strong></td>
          <td>${q.questionCount ?? q.questions?.length ?? 0}</td>
          <td class="mono">${q.rewardCoins} Coins</td>
          <td>v${q.version ?? 1}</td>
          <td>${pill(q.enabled ? "active" : "blocked")}</td>
          <td><button class="btn btn-outline btn-sm" data-edit-quiz="${esc(q.id)}">Load into Form</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No quizzes published yet.</td></tr>`;

  tbody.querySelectorAll("[data-edit-quiz]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const q = state.quizzes.find((x) => x.id === btn.dataset.editQuiz);
      if (!q) return;
      const f = document.getElementById("form-quiz").elements;
      f.id.value = q.id;
      f.title.value = q.title || "";
      f.description.value = q.description || "";
      f.rewardCoins.value = q.rewardCoins || 10;
      f.requireAdAfter.value = String(q.requireAdAfter === true);
      f.enabled.value = String(q.enabled !== false);
      quizQuestionsBuilder.innerHTML = "";
      (q.questions || []).forEach((item) => addQuestionRow({ ...item, correctIndex: 0 }));
    });
  });
}

// Social Tasks
document.getElementById("form-social-task").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("saveSocialTask")({
      id: f.id.value,
      platform: f.platform.value.trim(),
      title: f.title.value.trim(),
      description: f.description.value.trim(),
      targetURL: f.targetURL.value.trim(),
      imageURL: f.imageURL.value.trim(),
      rewardCoins: parseInt(f.rewardCoins.value, 10),
      evidenceInstructions: f.evidenceInstructions.value.trim(),
      requiresImage: f.requiresImage.value === "true",
      sortOrder: parseInt(f.sortOrder.value || "0", 10),
      enabled: f.enabled.value === "true",
    });
    e.target.reset();
    f.id.value = "";
    toast("Social task saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

function renderSocial() {
  const tasksBody = document.getElementById("social-tasks-body");
  tasksBody.innerHTML = state.socialTasks.length
    ? state.socialTasks
        .map(
          (t) => `<tr>
          <td>${esc(t.platform)}</td>
          <td>${esc(t.title)}</td>
          <td class="mono">${t.rewardCoins} Coins</td>
          <td>${pill(t.enabled ? "active" : "blocked")}</td>
          <td><button class="btn btn-outline btn-sm" data-edit-social="${esc(t.id)}">Edit</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No social tasks.</td></tr>`;

  tasksBody.querySelectorAll("[data-edit-social]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const t = state.socialTasks.find((x) => x.id === btn.dataset.editSocial);
      if (!t) return;
      const f = document.getElementById("form-social-task").elements;
      f.id.value = t.id;
      f.platform.value = t.platform || "";
      f.title.value = t.title || "";
      f.description.value = t.description || "";
      f.targetURL.value = t.targetURL || "";
      f.imageURL.value = t.imageURL || "";
      f.rewardCoins.value = t.rewardCoins || 10;
      f.evidenceInstructions.value = t.evidenceInstructions || "";
      f.requiresImage.value = String(t.requiresImage === true);
      f.sortOrder.value = t.sortOrder ?? 0;
      f.enabled.value = String(t.enabled !== false);
    });
  });

  const subsBody = document.getElementById("social-subs-body");
  subsBody.innerHTML = state.socialSubmissions.length
    ? state.socialSubmissions
        .map(
          (s) => `<tr>
          <td class="mono">${esc(s.uid)}</td>
          <td>${esc(s.platform)} • ${esc(s.taskTitle)}</td>
          <td>${esc(s.evidenceText || "")} ${
            s.evidenceImageURL
              ? `<a href="${esc(s.evidenceImageURL)}" target="_blank" rel="noopener">Screenshot</a>`
              : ""
          }</td>
          <td class="mono">${s.rewardCoins}</td>
          <td>${pill(s.status)}</td>
          <td class="row-gap">${
            s.status === "pending"
              ? `<button class="btn btn-success btn-sm" data-social-approve="${esc(s.id)}">Approve</button>
                 <button class="btn btn-danger btn-sm" data-social-reject="${esc(s.id)}">Reject</button>`
              : esc(s.rejectionReason || "Reviewed")
          }</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No social submissions.</td></tr>`;

  subsBody.querySelectorAll("[data-social-approve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Approve this social task submission and credit coins?")) return;
      try {
        await call("reviewSocialSubmission")({
          submissionId: btn.dataset.socialApprove,
          decision: "approved",
          reason: "Verified by admin",
        });
        toast("Submission approved.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  subsBody.querySelectorAll("[data-social-reject]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const reason = prompt("Enter rejection reason:");
      if (!reason) return;
      try {
        await call("reviewSocialSubmission")({
          submissionId: btn.dataset.socialReject,
          decision: "rejected",
          reason,
        });
        toast("Submission rejected.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

// Deposit Methods & Requests
document.getElementById("form-deposit-method").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("saveDepositMethod")({
      id: f.id.value,
      name: f.name.value.trim(),
      accountType: f.accountType.value,
      numberType: f.numberType.value,
      accountValue: f.accountValue.value.trim(),
      imageURL: f.imageURL.value.trim(),
      qrImageURL: f.qrImageURL.value.trim(),
      instructions: f.instructions.value.trim(),
      sortOrder: parseInt(f.sortOrder.value || "0", 10),
      enabled: f.enabled.value === "true",
    });
    e.target.reset();
    f.id.value = "";
    toast("Deposit method saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

function renderDepositMethods() {
  const tbody = document.getElementById("deposit-methods-body");
  tbody.innerHTML = state.depositMethods.length
    ? state.depositMethods
        .map(
          (m) => `<tr>
          <td>${esc(m.name)}</td>
          <td class="mono">${esc(m.accountValue)}</td>
          <td>${esc(m.accountType)} / ${esc(m.numberType)}</td>
          <td>${pill(m.enabled ? "active" : "blocked")}</td>
          <td><button class="btn btn-outline btn-sm" data-edit-dm="${esc(m.id)}">Edit</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No deposit methods configured.</td></tr>`;

  tbody.querySelectorAll("[data-edit-dm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = state.depositMethods.find((x) => x.id === btn.dataset.editDm);
      if (!m) return;
      const f = document.getElementById("form-deposit-method").elements;
      f.id.value = m.id;
      f.name.value = m.name || "";
      f.accountType.value = m.accountType || "personal";
      f.numberType.value = m.numberType || "number";
      f.accountValue.value = m.accountValue || "";
      f.imageURL.value = m.imageURL || "";
      f.qrImageURL.value = m.qrImageURL || "";
      f.instructions.value = m.instructions || "";
      f.sortOrder.value = m.sortOrder ?? 0;
      f.enabled.value = String(m.enabled !== false);
    });
  });
}

document.getElementById("deposit-filter").addEventListener("change", renderDeposits);
document.getElementById("deposit-search").addEventListener("input", renderDeposits);

function renderDeposits() {
  const filter = document.getElementById("deposit-filter").value;
  const q = document.getElementById("deposit-search").value.trim().toLowerCase();
  const rows = state.deposits.filter((d) => {
    if (filter !== "all" && d.status !== filter) return false;
    if (!q) return true;
    return (
      (d.trxId || "").toLowerCase().includes(q) ||
      (d.uid || "").toLowerCase().includes(q) ||
      (d.senderAccount || "").toLowerCase().includes(q)
    );
  });

  const tbody = document.getElementById("deposits-body");
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (d) => `<tr>
          <td class="mono">${esc(d.uid)}</td>
          <td>${esc(d.methodName)}</td>
          <td class="mono">${esc(d.senderAccount)}</td>
          <td class="mono"><strong>${esc(d.trxId)}</strong></td>
          <td class="mono">${Number(d.amount || 0)} Coins</td>
          <td>${pill(d.status)}</td>
          <td class="row-gap">${
            d.status === "pending"
              ? `<button class="btn btn-success btn-sm" data-dep-approve="${esc(d.id)}">Approve</button>
                 <button class="btn btn-danger btn-sm" data-dep-reject="${esc(d.id)}">Reject</button>`
              : esc(d.rejectionReason || "Reviewed")
          }</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="7" class="muted">No deposit requests match this filter.</td></tr>`;

  tbody.querySelectorAll("[data-dep-approve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Approve deposit and credit user balance?")) return;
      try {
        await call("reviewDeposit")({
          depositId: btn.dataset.depApprove,
          decision: "approved",
          reason: "Verified by admin",
        });
        toast("Deposit approved and credited.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  tbody.querySelectorAll("[data-dep-reject]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const reason = prompt("Enter rejection reason:");
      if (!reason) return;
      try {
        await call("reviewDeposit")({
          depositId: btn.dataset.depReject,
          decision: "rejected",
          reason,
        });
        toast("Deposit rejected.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

// Withdrawal Methods & Requests
document.getElementById("form-withdrawal-method").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("saveWithdrawalMethod")({
      id: f.id.value,
      name: f.name.value.trim(),
      imageURL: f.imageURL.value.trim(),
      minAmount: parseInt(f.minAmount.value, 10),
      maxAmount: parseInt(f.maxAmount.value, 10),
      feeType: f.feeType.value,
      feeValue: parseFloat(f.feeValue.value || "0"),
      instructions: f.instructions.value.trim(),
      sortOrder: parseInt(f.sortOrder.value || "0", 10),
      enabled: f.enabled.value === "true",
    });
    e.target.reset();
    f.id.value = "";
    toast("Withdrawal method saved.");
    await refreshAll();
  } catch (err) {
    toast(err.message, true);
  }
});

function renderWithdrawalMethods() {
  const tbody = document.getElementById("withdrawal-methods-body");
  tbody.innerHTML = state.withdrawalMethods.length
    ? state.withdrawalMethods
        .map(
          (m) => `<tr>
          <td>${esc(m.name)}</td>
          <td class="mono">${m.minAmount} - ${m.maxAmount}</td>
          <td class="mono">${m.feeValue}${m.feeType === "percent" ? "%" : " Coins"}</td>
          <td>${pill(m.enabled ? "active" : "blocked")}</td>
          <td><button class="btn btn-outline btn-sm" data-edit-wm="${esc(m.id)}">Edit</button></td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="5" class="muted">No withdrawal methods configured.</td></tr>`;

  tbody.querySelectorAll("[data-edit-wm]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const m = state.withdrawalMethods.find((x) => x.id === btn.dataset.editWm);
      if (!m) return;
      const f = document.getElementById("form-withdrawal-method").elements;
      f.id.value = m.id;
      f.name.value = m.name || "";
      f.imageURL.value = m.imageURL || "";
      f.minAmount.value = m.minAmount ?? 100;
      f.maxAmount.value = m.maxAmount ?? 100000;
      f.feeType.value = m.feeType || "fixed";
      f.feeValue.value = m.feeValue ?? 0;
      f.instructions.value = m.instructions || "";
      f.sortOrder.value = m.sortOrder ?? 0;
      f.enabled.value = String(m.enabled !== false);
    });
  });
}

document.getElementById("withdrawal-filter").addEventListener("change", renderWithdrawals);
document.getElementById("withdrawal-search").addEventListener("input", renderWithdrawals);

function renderWithdrawals() {
  const filter = document.getElementById("withdrawal-filter").value;
  const q = document.getElementById("withdrawal-search").value.trim().toLowerCase();
  const rows = state.withdrawals.filter((w) => {
    if (filter !== "all" && w.status !== filter) return false;
    if (!q) return true;
    return (
      (w.recipientNumber || "").toLowerCase().includes(q) ||
      (w.uid || "").toLowerCase().includes(q) ||
      (w.payoutReference || "").toLowerCase().includes(q)
    );
  });

  const tbody = document.getElementById("withdrawals-body");
  tbody.innerHTML = rows.length
    ? rows
        .map(
          (w) => `<tr>
          <td class="mono">${esc(w.uid)}</td>
          <td>${esc(w.methodName)}<br><span class="mono">${esc(w.recipientNumber)}</span></td>
          <td class="mono">${w.amount} (Net: <strong>${w.netAmount}</strong>)</td>
          <td>${pill(w.status)}</td>
          <td class="mono">${esc(w.payoutReference || w.rejectionReason || "—")}</td>
          <td class="row-gap">${
            w.status === "pending"
              ? `<button class="btn btn-success btn-sm" data-w-approve="${esc(w.id)}">Approve</button>
                 <button class="btn btn-danger btn-sm" data-w-reject="${esc(w.id)}">Reject &amp; Refund</button>`
              : w.status === "approved"
              ? `<button class="btn btn-primary btn-sm" data-w-paid="${esc(w.id)}">Mark Paid</button>`
              : "—"
          }</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No withdrawal requests match this filter.</td></tr>`;

  tbody.querySelectorAll("[data-w-approve]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      if (!confirm("Approve withdrawal request (not yet paid)?")) return;
      try {
        await call("reviewWithdrawal")({
          withdrawalId: btn.dataset.wApprove,
          decision: "approved",
          reason: "Approved for payout",
        });
        toast("Withdrawal approved.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  tbody.querySelectorAll("[data-w-reject]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const reason = prompt("Enter rejection reason (coins will be refunded once):");
      if (!reason) return;
      try {
        await call("reviewWithdrawal")({
          withdrawalId: btn.dataset.wReject,
          decision: "rejected",
          reason,
        });
        toast("Withdrawal rejected and coins refunded.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });

  tbody.querySelectorAll("[data-w-paid]").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const payoutReference = prompt("Enter payout transaction reference:");
      if (!payoutReference) return;
      try {
        await call("markWithdrawalPaid")({
          withdrawalId: btn.dataset.wPaid,
          payoutReference,
        });
        toast("Withdrawal marked as Paid.");
        await refreshAll();
      } catch (err) {
        toast(err.message, true);
      }
    });
  });
}

// Notifications
document.getElementById("form-send-notification").addEventListener("submit", async (e) => {
  e.preventDefault();
  const f = e.target.elements;
  try {
    await call("sendNotification")({
      title: f.title.value.trim(),
      body: f.body.value.trim(),
      targetUid: f.targetUid.value.trim(),
      destination: f.destination.value,
    });
    e.target.reset();
    toast("Notification sent.");
  } catch (err) {
    toast(err.message, true);
  }
});

// Audit Logs
document.getElementById("audit-search").addEventListener("input", renderAuditLogs);

function renderAuditLogs() {
  const q = document.getElementById("audit-search").value.trim().toLowerCase();
  const rows = state.auditLogs.filter(
    (l) =>
      !q ||
      (l.action || "").toLowerCase().includes(q) ||
      (l.actorUid || "").toLowerCase().includes(q) ||
      (l.targetId || "").toLowerCase().includes(q) ||
      (l.summary || "").toLowerCase().includes(q)
  );
  document.getElementById("audit-body").innerHTML = rows.length
    ? rows
        .map(
          (l) => `<tr>
          <td><strong>${esc(l.action)}</strong></td>
          <td class="mono">${esc(l.actorUid)}</td>
          <td class="mono">${esc(l.targetType)}/${esc(l.targetId)}</td>
          <td>${esc(l.reason)}</td>
          <td>${esc(l.summary)}</td>
          <td>${fmtTime(l.createdAt)}</td>
        </tr>`
        )
        .join("")
    : `<tr><td colspan="6" class="muted">No audit logs found.</td></tr>`;
}
