/* v2.3.0: login, first-admin setup, Admin panel, Set ownership (read only) and master-data confirmation.
   The server enforces every rule; this file only presents them. */
"use strict";
let ME = null;
const isAdmin = () => ME?.role === "admin";

// ---------- Login / first admin ----------
function showLogin(needsSetup = false, message = "") {
  const box = $("#authScreen");
  document.body.classList.add("auth-required");
  box.hidden = false;
  box.innerHTML = `<form id="authForm" class="auth-card" autocomplete="off"><div class="auth-brand">TIRUR RMS<small>MAIL MANAGER</small></div><h1>${needsSetup ? "First Admin Setup" : "Log in"}</h1><p class="hint">${needsSetup ? "No users exist yet. Create the first admin. Sets saved earlier keep no owner (shared)." : "Enter your Employee ID and password."}</p>
<label>Employee ID<input id="authEmp" maxlength="20" required autocapitalize="characters" spellcheck="false"></label>${needsSetup ? '<label>Name<input id="authName" maxlength="60" required></label>' : ""}
<label>Password<input id="authPassword" type="password" maxlength="128" required></label>${needsSetup ? '<label>Confirm password<input id="authPassword2" type="password" maxlength="128" required></label>' : ""}
<p id="authError" class="error" role="alert" ${message ? "" : "hidden"}>${esc(message)}</p><button class="primary">${needsSetup ? "Create admin and log in" : "Log in"}</button><p class="hint auth-version">${esc($("#appVersion")?.textContent || "")}</p></form>`;
  $("#authEmp").oninput = (e) => (e.target.value = e.target.value.toUpperCase());
  setTimeout(() => $("#authEmp")?.focus(), 0);
  $("#authForm").onsubmit = async (e) => {
    e.preventDefault();
    const err = $("#authError"), btn = $("#authForm button");
    err.hidden = true;
    btn.disabled = true;
    try {
      const p = { emp_id: $("#authEmp").value.trim(), password: $("#authPassword").value };
      if (needsSetup) {
        if (p.password !== $("#authPassword2").value) throw Error("The two passwords do not match.");
        p.name = $("#authName").value.trim();
      }
      await api(needsSetup ? "setup-admin" : "login", p);
      location.reload();
    } catch (x) {
      err.textContent = x.message;
      err.hidden = false;
      btn.disabled = false;
    }
  };
}
async function authBoot() {
  const w = await api("whoami");
  $("#appVersion").textContent = "Offline • v" + w.version;
  if (!w.user) return showLogin(w.needsSetup);
  ME = w.user;
  document.body.classList.toggle("is-admin", isAdmin());
  $("#authScreen").hidden = true;
  document.body.classList.remove("auth-required");
  $("#userBox").innerHTML = `<span class="user-id">${esc(ME.emp_id)}</span><span class="user-name">${esc(ME.name)} · ${isAdmin() ? "Admin" : "User"}</span><button id="logoutBtn" class="small">Logout</button>`;
  $("#logoutBtn").onclick = () => run(async () => {
    if (staging || draining || printing || loading) throw Error("Wait for the current operation to finish.");
    if (typeof handoverDirty === "function" && handoverDirty() && !confirm("Unsaved Handover entries will be lost. Log out?")) return;
    await api("logout");
    location.reload();
  });
  await start();
}

// ---------- Read only (Set owned by another user) ----------
function ownerText() {
  return "Owner: " + S.owner + " — read only. You can view and print this Set; only its owner or an admin can change it.";
}
new MutationObserver(() => {
  if (!S?.readOnly) return;
  for (const b of $$(".lockedbanner")) if (b.textContent !== ownerText()) b.textContent = ownerText();
}).observe(document.getElementById("view"), { childList: true, subtree: true });
const authUpdateTop = updateTop;
updateTop = function () {
  authUpdateTop();
  const st = $("#setbar .set-state");
  const who = S.owner ? "Owner " + S.owner : "No owner (shared)";
  if (st) st.textContent = S.readOnly ? "Read only · " + who : (S.locked ? "Locked" : "Open") + " · " + who;
  $("#view .lockedbanner")?.classList.toggle("readonly-banner", !!S.readOnly);
};

// ---------- Severe warning for master data ----------
let masterPending = null;
function masterDescribe(op, p) {
  if (op === "masters") return "Offices / bag types / MMS routes / aliases";
  const name = p.name || S.destinations[p.key] || "";
  return "RMS / ICH / Section destination — " + ({ add: "Add", edit: "Edit", delete: "Delete" }[p.operation] || p.operation) + (name ? ": " + name : "");
}
function masterConfirm(description) {
  return new Promise((resolve, reject) => {
    masterPending = reject;
    modal(
      "Confirm master data change",
      `<div class="severe-warning" role="alert"><strong>⚠ ഇത് എല്ലാ Set-കളെയും എല്ലാ റിപ്പോർട്ടുകളെയും ബാധിക്കുന്ന master data മാറ്റമാണ്.</strong><br>തെറ്റായ മാറ്റം Mail List, Abstract എന്നിവ തെറ്റിക്കും.<br><small>This master data change affects Sets and reports. A wrong change will make Mail Lists and Abstracts wrong.</small></div><p><strong>Change:</strong> ${esc(description)}</p><form id="masterConfirmForm" class="form" autocomplete="off"><label>Employee ID<input id="mcEmp" maxlength="20" required autocapitalize="characters"></label><label>Password<input id="mcPassword" type="password" maxlength="128" required></label><label class="check"><input id="mcUnderstand" type="checkbox"> I understand</label><div class="actions"><button type="button" id="mcCancel">Cancel</button><button id="mcConfirm" class="danger" disabled>Confirm change</button></div></form>`,
    );
    $("#mcUnderstand").onchange = (e) => ($("#mcConfirm").disabled = !e.target.checked);
    $("#mcEmp").oninput = (e) => (e.target.value = e.target.value.toUpperCase());
    $("#mcCancel").onclick = () => closeModal();
    $("#masterConfirmForm").onsubmit = async (e) => {
      e.preventDefault();
      const c = { emp_id: $("#mcEmp").value.trim(), password: $("#mcPassword").value, understood: $("#mcUnderstand").checked };
      try {
        await api("verify-password", c);
      } catch (x) {
        $("#modalNotice").textContent = x.message;
        $("#modalNotice").className = "error";
        $("#modalNotice").hidden = false;
        return;
      }
      masterPending = null;
      resolve(c);
    };
  });
}
const authCloseModal = closeModal;
closeModal = function () {
  authCloseModal();
  if (masterPending && $("#overlay").hidden) {
    const r = masterPending;
    masterPending = null;
    r(Error("Master data change cancelled. Nothing was changed."));
  }
};
const authChange = change;
change = async function (op, p = {}, scan = false) {
  if ((op === "masters" || op === "destination") && !p.confirm) p = { ...p, confirm: await masterConfirm(masterDescribe(op, p)) };
  return authChange(op, p, scan);
};

// ---------- Saved sets: owner column, actions by permission ----------
renderSets = async function () {
  const sets = await api("list");
  if (page !== "sets") return;
  $("#view").innerHTML = `<div class="panel"><h2>Find old bags or entries</h2><form id="historySearch" class="toolbar"><input id="historyQuery" placeholder="Bag number, office, From office, date or set" style="max-width:none;flex:1" required><button class="primary">Search all sets</button></form><div id="searchResults"></div></div><div class="panel"><div class="panel-top"><h2>Saved sets</h2><input id="setFilter" placeholder="Filter date / set name / owner" style="max-width:260px"></div><p class="hint">One Set per Set Date. You can open and print every Set; only the owner or an admin can change or delete it. Sets saved before logins existed have no owner: everyone can work in them, only an admin can delete them. Reopening a locked Set needs an admin.</p><div id="setsTable"></div></div><details class="panel"><summary>Deleted sets — recoverable${isAdmin() ? "" : " (admin restores)"}</summary><div id="trashTable"></div></details>`;
  // Blank owner = Set saved before v2.3 (shared): everyone may edit; only an admin may delete it.
  const mine = (s) => isAdmin() || !s.created_by || s.created_by === ME.emp_id;
  const canDelete = (s) => isAdmin() || (s.created_by && s.created_by === ME.emp_id);
  const rows = (arr, trash = false) =>
    `<div class="tablewrap"><table><thead><tr><th>Date</th><th>Set</th><th>Owner</th><th>Bags (loose + covered)</th><th>Status</th><th></th></tr></thead><tbody>${arr.map((s) => `<tr><td>${s.date}</td><td>${esc(s.name)} ${s.id === S.id ? '<span class="badge">OPENED</span>' : ""}</td><td>${s.created_by ? esc(s.created_by) : '<span class="hint">— (shared)</span>'}${mine(s) ? "" : ' <span class="badge">read only</span>'}</td><td>${s.loose + s.covered}</td><td>${s.locked ? "Locked" : "Open"}</td><td>${trash ? (isAdmin() ? `<button data-untrash="${s.id}">Restore set</button>` : "") : `<button data-open="${s.id}">Open</button>${mine(s) && (!s.locked || isAdmin()) ? `<button data-lock="${s.id}" data-rev="${s.rev}" data-locked="${s.locked}">${s.locked ? "Reopen" : "Lock set"}</button>` : ""}${canDelete(s) ? `<button data-trash="${s.id}" data-rev="${s.rev}" class="danger">Delete</button>` : ""}`}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">No sets.</td></tr>'}</tbody></table></div>`;
  const bind = () => {
    $$("[data-open]").forEach((b) => (b.onclick = () => run(async () => {
      S = await api("activate", { id: b.dataset.open });
      page = "entry"; scope = "mms"; filter = ""; route = "";
      render();
    })));
    $$("[data-lock]").forEach((b) => (b.onclick = () => run(async () => {
      const lock = b.dataset.locked !== "1";
      if (confirm(lock ? "Lock this set against further changes? Only an admin can reopen it." : "Reopen this set for corrections?")) {
        await api("mutate", { op: lock ? "lock" : "unlock", id: b.dataset.lock, rev: +b.dataset.rev });
        S = (await api("state", { id: S.id })).state;
        updateTop(); renderSets();
      }
    })));
    $$("[data-trash]").forEach((b) => (b.onclick = () => run(async () => {
      if (confirm("Move this set to Deleted sets? An admin can restore it.")) {
        const r = await api("mutate", { op: "trash", id: b.dataset.trash, rev: +b.dataset.rev });
        S = r.state; updateTop(); renderSets();
      }
    })));
    $$("[data-untrash]").forEach((b) => (b.onclick = () => run(async () => {
      S = await api("untrash", { id: b.dataset.untrash });
      updateTop(); renderSets(); notice("Set restored.");
    })));
  };
  const fill = () => {
    const q = $("#setFilter").value.toLowerCase(), match = (s) => [s.date, s.name, s.created_by || "shared"].some((v) => String(v).toLowerCase().includes(q));
    $("#setsTable").innerHTML = rows(sets.filter((s) => !s.deleted && match(s)));
    $("#trashTable").innerHTML = rows(sets.filter((s) => s.deleted && match(s)), true);
    bind();
  };
  $("#setFilter").oninput = fill;
  $("#historySearch").onsubmit = (e) => {
    e.preventDefault();
    run(async () => {
      const results = await api("search", { q: $("#historyQuery").value });
      $("#searchResults").innerHTML = '<p class="hint">' + results.length + ' results (maximum 200). Use an exact bag number for a precise search.</p><div class="tablewrap"><table><thead><tr><th>Date / set</th><th>Office</th><th>Type</th><th>From office</th><th>Number / count</th><th></th></tr></thead><tbody>' +
        results.map((r) => `<tr><td>${r.date} / ${esc(r.name)}</td><td>${esc(r.officeName)}</td><td>${esc(r.typeName)}</td><td>${esc(r.closed)}</td><td>${esc(r.number || "Manual quantity: " + r.qty)}</td><td><button data-open="${r.set_id}">Open set</button></td></tr>`).join("") + "</tbody></table></div>";
      bind();
    });
  };
  fill();
};

// ---------- Settings: restore / recover are admin only ----------
const authRenderSettings = renderSettings;
renderSettings = async function () {
  await authRenderSettings();
  if (page !== "settings" || isAdmin()) return;
  const f = $("#backupFile");
  if (f) { f.disabled = true; f.closest("label")?.setAttribute("title", "Only an admin can import backups."); }
  $$("[data-recover]").forEach((b) => (b.disabled = true));
  $$('a[href^="recovery-download/"]').forEach((a) => a.remove());
};

// ---------- Admin panel ----------
const authRender = render;
render = function () {
  if (page !== "admin") return authRender();
  if (!isAdmin()) { page = "entry"; return authRender(); }
  document.body.dataset.page = page;
  updateTop();
  $$("nav button").forEach((b) => b.classList.toggle("active", b.dataset.page === "admin"));
  $("#title").textContent = "Admin";
  run(renderAdmin);
};
let adminTab = "users", auditFilter = "";
async function renderAdmin() {
  const [users, sets, log] = await Promise.all([api("users"), api("admin-sets"), api("audit", { limit: 1000 })]);
  if (page !== "admin") return;
  const tabs = [["users", "Users"], ["sets", "All Sets"], ["audit", "Activity log"]];
  const userRows = users.map((u) => `<tr class="${u.disabled ? "muted" : ""}"><td><strong>${esc(u.emp_id)}</strong></td><td>${esc(u.name)}</td><td>${u.role === "admin" ? "Admin" : "User"}</td><td>${u.disabled ? "Disabled" : "Active"}</td><td class="admin-actions"><button class="small" data-u-rename="${esc(u.emp_id)}">Rename</button><button class="small" data-u-password="${esc(u.emp_id)}">Reset password</button>${u.emp_id === ME.emp_id ? "" : `<button class="small" data-u-toggle="${esc(u.emp_id)}" data-disabled="${u.disabled}">${u.disabled ? "Enable" : "Disable"}</button><button class="small" data-u-role="${esc(u.emp_id)}" data-role="${u.role}">${u.role === "admin" ? "Make User" : "Make Admin"}</button>`}</td></tr>`).join("");
  const setRows = sets.map((s) => `<tr><td>${esc(s.date)}</td><td>${esc(s.name)}</td><td>${esc(s.created_by || "— (shared)")}</td><td>${s.deleted ? "Deleted" : s.locked ? "Locked" : "Open"}</td><td>${s.loose + s.covered}</td></tr>`).join("");
  const logRows = log.filter((r) => !auditFilter || [r.at, r.emp_id, r.action, r.detail].join(" ").toLowerCase().includes(auditFilter.toLowerCase()))
    .map((r) => `<tr class="${r.action.startsWith("MASTER") ? "audit-master" : ""}"><td>${esc(r.at.replace("T", " "))}</td><td>${esc(r.emp_id)}</td><td>${esc(r.action)}</td><td>${esc(r.detail)}</td></tr>`).join("");
  $("#view").innerHTML = `<div class="admin-tabs">${tabs.map(([k, l]) => `<button data-admin-tab="${k}" class="${adminTab === k ? "active" : ""}">${l}</button>`).join("")}</div>
<section class="panel" ${adminTab === "users" ? "" : "hidden"}><div class="panel-top"><h2>Users</h2></div><div class="tablewrap"><table><thead><tr><th>Employee ID</th><th>Name</th><th>Role</th><th>Status</th><th></th></tr></thead><tbody>${userRows}</tbody></table></div>
<h3>Add user</h3><form id="addUserForm" class="entry-grid" autocomplete="off"><label>Employee ID<input id="nuEmp" maxlength="20" required autocapitalize="characters"></label><label>Name<input id="nuName" maxlength="60" required></label><label>Password<input id="nuPassword" type="password" maxlength="128" required></label><label>Role<select id="nuRole"><option value="user">User</option><option value="admin">Admin</option></select></label><button class="primary">+ Add user</button></form><p class="hint">Passwords are stored as secure hashes (PBKDF2). Sessions end after 12 hours or on Logout. Disabling a user ends their sessions.</p></section>
<section class="panel" ${adminTab === "sets" ? "" : "hidden"}><h2>All Sets (${sets.length})</h2><div class="tablewrap"><table><thead><tr><th>Date</th><th>Set</th><th>Owner</th><th>Status</th><th>Bags</th></tr></thead><tbody>${setRows}</tbody></table></div></section>
<section class="panel" ${adminTab === "audit" ? "" : "hidden"}><div class="panel-top"><h2>Activity log</h2><input id="auditFilter" placeholder="Filter by user, action, set…" value="${esc(auditFilter)}"></div><p class="hint">Latest 1,000 entries. Master data changes are highlighted.</p><div class="tablewrap"><table><thead><tr><th>When</th><th>Employee ID</th><th>Action</th><th>Detail</th></tr></thead><tbody>${logRows || '<tr><td colspan="4" class="empty">No entries.</td></tr>'}</tbody></table></div></section>`;
  $$("[data-admin-tab]").forEach((b) => (b.onclick = () => { adminTab = b.dataset.adminTab; renderAdmin(); }));
  $("#auditFilter").oninput = (e) => { auditFilter = e.target.value; clearTimeout(window.auditT); window.auditT = setTimeout(renderAdmin, 250); };
  $("#nuEmp").oninput = (e) => (e.target.value = e.target.value.toUpperCase());
  const userOp = async (p, msg) => { await api("users", p); notice(msg); await renderAdmin(); };
  $("#addUserForm").onsubmit = (e) => { e.preventDefault(); run(() => userOp({ operation: "add", emp_id: $("#nuEmp").value.trim(), name: $("#nuName").value.trim(), password: $("#nuPassword").value, role: $("#nuRole").value }, "User added.")); };
  $$("[data-u-rename]").forEach((b) => (b.onclick = () => {
    const u = users.find((x) => x.emp_id === b.dataset.uRename);
    modal("Rename " + u.emp_id, `<form id="renameForm" class="form"><label>Name<input id="renameName" maxlength="60" value="${esc(u.name)}" required></label><div class="actions"><button class="primary">Save name</button></div></form>`);
    $("#renameForm").onsubmit = (e) => { e.preventDefault(); run(async () => { await userOp({ operation: "rename", emp_id: u.emp_id, name: $("#renameName").value.trim() }, "Name saved."); closeModal(); }); };
  }));
  $$("[data-u-password]").forEach((b) => (b.onclick = () => {
    const id = b.dataset.uPassword;
    modal("Reset password — " + id, `<form id="pwForm" class="form" autocomplete="off"><label>New password<input id="pw1" type="password" maxlength="128" required></label><label>Confirm<input id="pw2" type="password" maxlength="128" required></label><div class="actions"><button class="primary">Set password</button></div></form>`);
    $("#pwForm").onsubmit = (e) => { e.preventDefault(); run(async () => {
      if ($("#pw1").value !== $("#pw2").value) throw Error("The two passwords do not match.");
      await userOp({ operation: "password", emp_id: id, password: $("#pw1").value }, "Password reset for " + id + ".");
      closeModal();
    }); };
  }));
  $$("[data-u-toggle]").forEach((b) => (b.onclick = () => run(async () => {
    const dis = b.dataset.disabled !== "1";
    if (confirm((dis ? "Disable " : "Enable ") + b.dataset.uToggle + "?")) await userOp({ operation: dis ? "disable" : "enable", emp_id: b.dataset.uToggle }, "User " + (dis ? "disabled." : "enabled."));
  })));
  $$("[data-u-role]").forEach((b) => (b.onclick = () => run(async () => {
    const role = b.dataset.role === "admin" ? "user" : "admin";
    if (confirm("Change " + b.dataset.uRole + " to " + role + "?")) await userOp({ operation: "role", emp_id: b.dataset.uRole, role }, "Role changed.");
  })));
}
run(authBoot);
