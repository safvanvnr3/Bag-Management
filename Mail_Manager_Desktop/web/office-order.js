/* v2.7.0 Admin: change the order of the offices of one MMS in Master data (Settings > destination offices).
   Arrange with ▲ ▼ or drag the ⠿ handle, then Save once (master data confirmation). MMS PDFs, the Quantity
   table and office totals follow the new order, and new Sets carry it. Offices of other MMS keep their places. */
function officeOrderAdmin() {
  return typeof isAdmin !== "function" || isAdmin();
}
let officeOrderDraft = null; // { routeId, ids } kept while the confirmation is open, so Cancel loses nothing
function officeOrderIds(routeId) {
  return S.offices.filter((o) => o.routeId === routeId).map((o) => o.id);
}
function officeOrderModal(routeId, ids) {
  if (!officeOrderAdmin()) return notice("Only an admin can change the order of offices.", true);
  routeId = routeId || S.routes[0]?.id;
  if (!routeId) return notice("Add an MMS route first.", true);
  const saved = officeOrderIds(routeId);
  ids = ids && ids.length === saved.length && ids.every((id) => saved.includes(id)) ? [...ids] : saved;
  const byId = new Map(S.offices.map((o) => [o.id, o]));
  const changed = ids.some((id, i) => id !== saved[i]);
  const lock = S.locked ? "disabled" : "";
  modal(
    "Arrange office order",
    `<p class="hint">Choose an MMS, then move offices with ▲ ▼ or drag the ⠿ handle. Click <strong>Save order</strong> once at the end. MMS Mail List PDFs, the Quantity table and office totals use this order; new Sets keep it. Regenerate MMS PDFs that were already printed.</p>
<div class="row"><label>MMS<select id="orderRoute">${S.routes.map((r) => `<option value="${esc(r.id)}" ${r.id === routeId ? "selected" : ""}>${esc(r.name)} (${S.offices.filter((o) => o.routeId === r.id).length})</option>`).join("")}</select></label></div>
<div class="tablewrap office-order"><table class="handover-table"><thead><tr><th>#</th><th>Office</th><th></th></tr></thead><tbody>${
      ids.map((id, i) => `<tr data-order-row="${esc(id)}"><td class="num">${i + 1}</td><td>${esc(byId.get(id)?.name || id)}</td><td class="order-cell"><span class="order-tools"><span class="drag-handle" data-order-drag="${esc(id)}" title="Drag to change the order" aria-hidden="true">⠿</span><button type="button" class="small" data-order-move="${esc(id)}|-1" title="Move up" aria-label="Move ${esc(byId.get(id)?.name || id)} up" ${lock || (i === 0 ? "disabled" : "")}>▲</button><button type="button" class="small" data-order-move="${esc(id)}|1" title="Move down" aria-label="Move ${esc(byId.get(id)?.name || id)} down" ${lock || (i === ids.length - 1 ? "disabled" : "")}>▼</button></span></td></tr>`).join("") ||
      '<tr><td colspan="3" class="empty">No offices in this MMS.</td></tr>'
    }</tbody></table></div>
<p id="orderState" class="hint" role="status">${changed ? "Order changed — not saved yet." : "Saved order."}</p>
<div class="actions"><button type="button" id="orderReset" ${changed ? "" : "disabled"}>Undo changes</button><button type="button" id="orderSave" class="primary" ${changed && !S.locked ? "" : "disabled"}>Save order</button></div>`,
  );
  const redraw = (next) => officeOrderModal(routeId, next);
  $("#orderRoute").onchange = (e) => {
    if (changed && !confirm("The order of this MMS is not saved. Switch MMS and lose it?")) { e.target.value = routeId; return; }
    officeOrderModal(e.target.value);
  };
  $("#orderReset").onclick = () => redraw(saved);
  $$("[data-order-move]").forEach((b) => (b.onclick = () => {
    const [id, step] = b.dataset.orderMove.split("|"), i = ids.indexOf(id), j = i + Number(step);
    if (i < 0 || j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    redraw(ids);
    $(`[data-order-move="${id}|${step}"]`)?.focus();
  }));
  let dragging = null;
  $$("[data-order-drag]").forEach((h) => {
    const tr = h.closest("tr");
    h.onmousedown = () => { if (!S.locked) tr.draggable = true; };
    tr.ondragstart = (e) => { dragging = tr.dataset.orderRow; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", dragging); };
    tr.ondragend = () => { tr.draggable = false; dragging = null; $$("[data-order-row]").forEach((r) => r.classList.remove("drop-before", "drop-after")); };
    tr.ondragover = (e) => {
      if (!dragging) return;
      e.preventDefault();
      const r = tr.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
      tr.classList.toggle("drop-before", !after); tr.classList.toggle("drop-after", after);
    };
    tr.ondragleave = () => tr.classList.remove("drop-before", "drop-after");
    tr.ondrop = (e) => {
      e.preventDefault();
      const target = tr.dataset.orderRow, after = tr.classList.contains("drop-after");
      if (!dragging || dragging === target) return;
      const next = ids.filter((x) => x !== dragging);
      next.splice(next.indexOf(target) + (after ? 1 : 0), 0, dragging);
      redraw(next);
    };
  });
  $("#orderSave").onclick = () => run(async () => {
    officeOrderDraft = { routeId, ids: [...ids] };
    try {
      await change("officeOrder", { routeId, ids });
    } catch (x) {
      if (/cancelled/i.test(x.message)) { officeOrderModal(officeOrderDraft.routeId, officeOrderDraft.ids); return; }
      throw x;
    }
    officeOrderDraft = null;
    officeOrderModal(routeId);
    notice("Office order saved for " + routeName(routeId) + ". Regenerate its MMS PDF if it was already printed.");
  });
}
const officeOrderBaseSettings = renderSettings;
renderSettings = async function (...a) {
  await officeOrderBaseSettings(...a);
  if (page !== "settings" || !officeOrderAdmin() || $("#arrangeOffices")) return;
  const add = $("#addDestination");
  if (!add) return;
  const b = document.createElement("button");
  b.id = "arrangeOffices";
  b.textContent = "⇅ Arrange office order";
  b.title = "Admin: change the order of offices in an MMS";
  b.disabled = !!S.locked;
  b.onclick = () => officeOrderModal(route || S.routes[0]?.id);
  add.after(b);
};
