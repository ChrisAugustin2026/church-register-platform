const tabs = document.querySelectorAll("[data-panel]");
const panels = document.querySelectorAll(".panel");
const roleButtons = document.querySelectorAll("[data-view]");
const pageFrame = document.querySelector(".page-frame");
const selectedRegion = document.getElementById("selectedRegion");
const regionTop = document.getElementById("regionTop");
const regionHeight = document.getElementById("regionHeight");
const headerTop = document.getElementById("headerTop");
const headerHeight = document.getElementById("headerHeight");
const cropLeft = document.getElementById("cropLeft");
const cropRight = document.getElementById("cropRight");
const sessionRole = document.getElementById("sessionRole");
const sessionDetail = document.getElementById("sessionDetail");
const layoutStatus = document.getElementById("layoutStatus");
const saveLayoutBtn = document.getElementById("saveLayoutBtn");
const generatePreviewBtn = document.getElementById("generatePreviewBtn");
const goProcessingBtn = document.getElementById("goProcessingBtn");
const mockProcessBtn = document.getElementById("mockProcessBtn");
const pageUpload = document.getElementById("pageUpload");
const uploadStatus = document.getElementById("uploadStatus");
const addRecordBtn = document.getElementById("addRecordBtn");
const splitRecordBtn = document.getElementById("splitRecordBtn");
const mergeRecordBtn = document.getElementById("mergeRecordBtn");
const previewModal = document.getElementById("previewModal");
const closePreviewBtn = document.getElementById("closePreviewBtn");
const providerSelect = document.getElementById("providerSelect");
const modelSelect = document.getElementById("modelSelect");
const selectedProviderLabel = document.getElementById("selectedProviderLabel");
const selectedModelLabel = document.getElementById("selectedModelLabel");
const postProcessModal = document.getElementById("postProcessModal");
const closePostProcessBtn = document.getElementById("closePostProcessBtn");
const assignPageBtn = document.getElementById("assignPageBtn");
const assignRecordsBtn = document.getElementById("assignRecordsBtn");
const adminReviewBtn = document.getElementById("adminReviewBtn");
const nextPageBtn = document.getElementById("nextPageBtn");
const postProcessStatus = document.getElementById("postProcessStatus");

const sampleFields = [
  {
    group: "Date",
    fields: [
      ["Marriage Year", "1905", "High"],
      ["Marriage Month", "Jan", "High"],
      ["Marriage Day", "13", "High"]
    ]
  },
  {
    group: "Party 1",
    fields: [
      ["Party 1 Given Name", "Benjamin", "Medium"],
      ["Party 1 Surname", "Israel", "Medium"],
      ["Party 1 Age", "31", "High"],
      ["Party 1 Marital Condition", "Bachelor", "High"],
      ["Party 1 Residence", "Rajapettah", "Low"],
      ["Party 1 Father Given Name", "", "Not provided"],
      ["Party 1 Father Surname", "Israel", "Medium"]
    ]
  },
  {
    group: "Party 2",
    fields: [
      ["Party 2 Given Name", "Rosma", "Low"],
      ["Party 2 Surname", "Samuel", "Medium"],
      ["Party 2 Age", "16", "High"],
      ["Party 2 Marital Condition", "Spinster", "High"],
      ["Party 2 Father Given Name", "Solomon", "Medium"],
      ["Party 2 Father Surname", "", "Not provided"]
    ]
  },
  {
    group: "Ceremony And Witnesses",
    fields: [
      ["Marriage by Banns or Licence", "Banns", "High"],
      ["Witness 1", "A. Samuel", "Low"],
      ["Witness 2", "J. Michael", "Low"],
      ["Officiant", "W. B. Clarke", "Medium"]
    ]
  }
];

let activeRegionId = 1;
let dragState = null;
const cropRange = { left: 4, right: 96 };
const headerRegion = { top: 11.6, height: 8 };
const recordRegions = [
  { id: 1, top: 20, height: 13.8 },
  { id: 2, top: 34, height: 13.8 },
  { id: 3, top: 48, height: 13.8 },
  { id: 4, top: 62, height: 13.8 },
  { id: 5, top: 76, height: 13.8 }
];

function renderHeaderRegion() {
  if (!pageFrame) return;
  pageFrame.querySelectorAll(".overlay--header").forEach((node) => node.remove());
  const box = document.createElement("button");
  box.type = "button";
  box.className = "overlay overlay--header";
  box.style.left = `${cropRange.left}%`;
  box.style.width = `${cropRange.right - cropRange.left}%`;
  box.style.top = `${headerRegion.top}%`;
  box.style.height = `${headerRegion.height}%`;
  box.innerHTML = `<span>Header</span><i class="resize-handle resize-handle--top"></i><i class="resize-handle resize-handle--bottom"></i><i class="resize-handle resize-handle--left"></i><i class="resize-handle resize-handle--right"></i>`;
  box.querySelector(".resize-handle--top").addEventListener("pointerdown", (event) => startHeaderDrag(event, "top"));
  box.querySelector(".resize-handle--bottom").addEventListener("pointerdown", (event) => startHeaderDrag(event, "bottom"));
  box.querySelector(".resize-handle--left").addEventListener("pointerdown", (event) => startCropDrag(event, "left"));
  box.querySelector(".resize-handle--right").addEventListener("pointerdown", (event) => startCropDrag(event, "right"));
  pageFrame.appendChild(box);
  syncHeaderControls();
}

function activatePanel(id) {
  tabs.forEach((tab) => tab.classList.toggle("active", tab.dataset.panel === id));
  panels.forEach((panel) => panel.classList.toggle("active", panel.id === id));
}

function setRole(role) {
  document.body.dataset.role = role;
  roleButtons.forEach((button) => button.classList.toggle("active", button.dataset.view === role));
  if (sessionRole && sessionDetail) {
    sessionRole.textContent = role === "reviewer" ? "Reviewer prototype" : "Admin prototype";
    sessionDetail.textContent = role === "reviewer"
      ? "In production this user signs in with Google and sees only assigned records."
      : "In production this user signs in with Google and can upload, prepare, process, assign, approve, and export.";
  }
  if (role === "reviewer") {
    activatePanel("reviewer-record");
  } else if (!document.querySelector(".panel.active") || document.querySelector(".panel.active")?.id === "reviewer-record") {
    activatePanel("prep");
  }
}

function fieldRow(label, value, confidence, reviewerMode) {
  const reviewerControls = reviewerMode
    ? `<label class="field small"><span>Suggestion</span><input value=""></label>`
    : `<label class="field small"><span>Reviewer Correction</span><input value=""></label>
       <label class="field small"><span>Final Approved Value</span><input value="${escapeHtml(value)}"></label>`;

  return `
    <article class="field-row">
      <div class="source-values">
        <p>${escapeHtml(label)}</p>
        <dl>
          <div><dt>AI Reading</dt><dd>${escapeHtml(value)}</dd></div>
          <div><dt>AI Uncertainty</dt><dd>${escapeHtml(confidence)}</dd></div>
        </dl>
      </div>
      ${reviewerControls}
      <label class="field comment"><span>Notes</span><input placeholder="Optional note"></label>
    </article>
  `;
}

function renderRecordRegions() {
  if (!pageFrame) return;
  pageFrame.querySelectorAll(".overlay--record").forEach((node) => node.remove());
  recordRegions.forEach((region) => {
    const box = document.createElement("button");
    box.type = "button";
    box.className = `overlay overlay--record ${region.id === activeRegionId ? "active" : ""}`;
    box.style.left = `${cropRange.left}%`;
    box.style.width = `${cropRange.right - cropRange.left}%`;
    box.style.top = `${region.top}%`;
    box.style.height = `${region.height}%`;
    box.dataset.regionId = String(region.id);
    box.innerHTML = `<span>${region.id}</span><i class="resize-handle resize-handle--top"></i><i class="resize-handle resize-handle--bottom"></i><i class="resize-handle resize-handle--left"></i><i class="resize-handle resize-handle--right"></i>`;
    box.addEventListener("click", () => selectRegion(region.id));
    box.querySelector(".resize-handle--top").addEventListener("pointerdown", (event) => startDrag(event, region.id, "top"));
    box.querySelector(".resize-handle--bottom").addEventListener("pointerdown", (event) => startDrag(event, region.id, "bottom"));
    box.querySelector(".resize-handle--left").addEventListener("pointerdown", (event) => startCropDrag(event, "left"));
    box.querySelector(".resize-handle--right").addEventListener("pointerdown", (event) => startCropDrag(event, "right"));
    pageFrame.appendChild(box);
  });
  syncRegionControls();
  updateRecordMetric();
}

function renumberRecordRegions() {
  recordRegions
    .sort((a, b) => a.top - b.top)
    .forEach((region, index) => {
      region.id = index + 1;
    });
  activeRegionId = Math.min(activeRegionId, recordRegions.length);
}

function updateRecordMetric() {
  const metric = document.querySelector('.metric:nth-child(2) span');
  if (metric) metric.textContent = String(recordRegions.length);
}

function setLayoutStatus(message) {
  if (layoutStatus) layoutStatus.textContent = message;
}

function addRecordRegion() {
  const last = recordRegions[recordRegions.length - 1];
  const nextTop = last ? Math.min(last.top + last.height + 1, 88) : 20;
  recordRegions.push({ id: recordRegions.length + 1, top: nextTop, height: last ? last.height : 12 });
  activeRegionId = recordRegions.length;
  renumberRecordRegions();
  renderRegionOptions();
  renderRecordRegions();
  setLayoutStatus(`Added Entry ${activeRegionId}. Drag its edges to fit the page.`);
}

function splitActiveRecordRegion() {
  const region = activeRegion();
  if (!region || region.height < 8) {
    setLayoutStatus("Selected entry is too short to split cleanly.");
    return;
  }
  const halfHeight = region.height / 2;
  const lower = {
    id: recordRegions.length + 1,
    top: region.top + halfHeight,
    height: halfHeight
  };
  region.height = halfHeight;
  recordRegions.push(lower);
  activeRegionId = lower.id;
  renumberRecordRegions();
  renderRegionOptions();
  renderRecordRegions();
  setLayoutStatus("Split selected entry into two boundaries.");
}

function mergeActiveRecordWithNext() {
  renumberRecordRegions();
  const index = recordRegions.findIndex((region) => region.id === activeRegionId);
  const current = recordRegions[index];
  const next = recordRegions[index + 1];
  if (!current || !next) {
    setLayoutStatus("Select an entry that has another entry below it to merge.");
    return;
  }
  const bottom = Math.max(current.top + current.height, next.top + next.height);
  current.height = bottom - current.top;
  recordRegions.splice(index + 1, 1);
  activeRegionId = current.id;
  renumberRecordRegions();
  renderRegionOptions();
  renderRecordRegions();
  setLayoutStatus(`Merged Entry ${activeRegionId} with the next boundary.`);
}

function syncCropControls() {
  if (!cropLeft || !cropRight) return;
  cropLeft.value = String(Math.round(cropRange.left));
  cropRight.value = String(Math.round(cropRange.right));
}

function updateCropRange() {
  cropRange.left = Math.min(Number(cropLeft.value), cropRange.right - 10);
  cropRange.right = Math.max(Number(cropRight.value), cropRange.left + 10);
  syncCropControls();
  renderHeaderRegion();
  renderRecordRegions();
}

function renderRegionOptions() {
  if (!selectedRegion) return;
  selectedRegion.innerHTML = recordRegions
    .map((region) => `<option value="${region.id}">Entry ${region.id}</option>`)
    .join("");
  selectedRegion.value = String(activeRegionId);
}

function activeRegion() {
  return recordRegions.find((region) => region.id === activeRegionId) || recordRegions[0];
}

function selectRegion(id) {
  activeRegionId = Number(id);
  renderRegionOptions();
  renderRecordRegions();
}

function syncRegionControls() {
  const region = activeRegion();
  if (!region || !regionTop || !regionHeight || !selectedRegion) return;
  selectedRegion.value = String(region.id);
  regionTop.value = String(Math.round(region.top));
  regionHeight.value = String(Math.round(region.height));
}

function updateActiveRegion() {
  const region = activeRegion();
  if (!region) return;
  region.top = Number(regionTop.value);
  region.height = Number(regionHeight.value);
  renderRecordRegions();
}

function syncHeaderControls() {
  if (!headerTop || !headerHeight) return;
  headerTop.value = String(Math.round(headerRegion.top));
  headerHeight.value = String(Math.round(headerRegion.height));
}

function updateHeaderRegion() {
  headerRegion.top = Number(headerTop.value);
  headerRegion.height = Number(headerHeight.value);
  renderHeaderRegion();
}

function startHeaderDrag(event, edge) {
  event.preventDefault();
  event.stopPropagation();
  dragState = { type: "header", edge };
  event.currentTarget.setPointerCapture(event.pointerId);
}

function startCropDrag(event, edge) {
  event.preventDefault();
  event.stopPropagation();
  dragState = { type: "crop", edge };
  event.currentTarget.setPointerCapture(event.pointerId);
}

function startDrag(event, regionId, edge) {
  event.preventDefault();
  event.stopPropagation();
  activeRegionId = regionId;
  dragState = { type: "record", regionId, edge };
  event.currentTarget.setPointerCapture(event.pointerId);
}

function pointerPercent(event) {
  const rect = pageFrame.getBoundingClientRect();
  const y = Math.max(0, Math.min(rect.height, event.clientY - rect.top));
  return (y / rect.height) * 100;
}

function pointerXPercent(event) {
  const rect = pageFrame.getBoundingClientRect();
  const x = Math.max(0, Math.min(rect.width, event.clientX - rect.left));
  return (x / rect.width) * 100;
}

function dragRegion(event) {
  if (!dragState) return;
  if (dragState.type === "crop") {
    const x = pointerXPercent(event);
    if (dragState.edge === "left") {
      cropRange.left = Math.max(0, Math.min(x, cropRange.right - 10));
    } else {
      cropRange.right = Math.min(100, Math.max(x, cropRange.left + 10));
    }
    syncCropControls();
    renderHeaderRegion();
    renderRecordRegions();
    return;
  }
  if (dragState.type === "header") {
    const y = pointerPercent(event);
    if (dragState.edge === "top") {
      const bottom = headerRegion.top + headerRegion.height;
      headerRegion.top = Math.max(4, Math.min(y, bottom - 3));
      headerRegion.height = bottom - headerRegion.top;
    } else {
      const bottom = Math.max(headerRegion.top + 3, Math.min(y, 34));
      headerRegion.height = bottom - headerRegion.top;
    }
    renderHeaderRegion();
    return;
  }
  const region = activeRegion();
  if (!region) return;
  const y = pointerPercent(event);
  if (dragState.edge === "top") {
    const bottom = region.top + region.height;
    region.top = Math.max(14, Math.min(y, bottom - 5));
    region.height = bottom - region.top;
  } else {
    const bottom = Math.max(region.top + 5, Math.min(y, 95));
    region.height = bottom - region.top;
  }
  renderRecordRegions();
}

function stopDrag() {
  dragState = null;
}

function renderFields(targetId, reviewerMode) {
  const target = document.getElementById(targetId);
  target.innerHTML = sampleFields.map((section) => `
    <section class="field-group">
      <h3>${escapeHtml(section.group)}</h3>
      ${section.fields.map(([label, value, confidence]) => fieldRow(label, value, confidence, reviewerMode)).join("")}
    </section>
  `).join("");
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

tabs.forEach((tab) => {
  tab.addEventListener("click", () => activatePanel(tab.dataset.panel));
});

roleButtons.forEach((button) => {
  button.addEventListener("click", (event) => {
    event.preventDefault();
    const role = button.dataset.view;
    window.history.pushState({}, "", `./?role=${role}`);
    setRole(role);
  });
});

if (saveLayoutBtn && layoutStatus) {
  saveLayoutBtn.addEventListener("click", () => {
    layoutStatus.textContent = "Layout saved: header, shared crop, and 5 record boundaries captured.";
  });
}

if (generatePreviewBtn && layoutStatus) {
  generatePreviewBtn.addEventListener("click", () => {
    layoutStatus.textContent = "Reviewer preview generated from the saved header and selected record crops.";
    if (previewModal) previewModal.classList.remove("hidden");
  });
}

if (closePreviewBtn && previewModal) {
  closePreviewBtn.addEventListener("click", () => {
    previewModal.classList.add("hidden");
  });
}

if (goProcessingBtn) {
  goProcessingBtn.addEventListener("click", () => activatePanel("processing"));
}

if (mockProcessBtn) {
  mockProcessBtn.addEventListener("click", () => {
    mockProcessBtn.textContent = "Selected AI Run Complete";
    mockProcessBtn.disabled = true;
    if (postProcessModal) postProcessModal.classList.remove("hidden");
  });
}

if (closePostProcessBtn && postProcessModal) {
  closePostProcessBtn.addEventListener("click", () => {
    postProcessModal.classList.add("hidden");
  });
}

if (assignPageBtn && postProcessStatus) {
  assignPageBtn.addEventListener("click", () => {
    postProcessStatus.textContent = "Page assigned to Reviewer: all 5 records are queued for review.";
  });
}

if (assignRecordsBtn && postProcessStatus) {
  assignRecordsBtn.addEventListener("click", () => {
    postProcessStatus.textContent = "Individual record assignment window would open here in the cloud version.";
  });
}

if (adminReviewBtn && postProcessModal) {
  adminReviewBtn.addEventListener("click", () => {
    postProcessModal.classList.add("hidden");
    activatePanel("admin-record");
  });
}

if (nextPageBtn && postProcessModal) {
  nextPageBtn.addEventListener("click", () => {
    postProcessModal.classList.add("hidden");
    activatePanel("prep");
    setLayoutStatus("Ready to upload or prepare the next page.");
  });
}

function syncModelSummary() {
  if (selectedProviderLabel && providerSelect) selectedProviderLabel.textContent = providerSelect.value;
  if (selectedModelLabel && modelSelect) selectedModelLabel.textContent = modelSelect.value;
}

if (providerSelect) {
  providerSelect.addEventListener("change", syncModelSummary);
}

if (modelSelect) {
  modelSelect.addEventListener("change", syncModelSummary);
}

if (addRecordBtn) {
  addRecordBtn.addEventListener("click", addRecordRegion);
}

if (splitRecordBtn) {
  splitRecordBtn.addEventListener("click", splitActiveRecordRegion);
}

if (mergeRecordBtn) {
  mergeRecordBtn.addEventListener("click", mergeActiveRecordWithNext);
}

if (pageUpload && uploadStatus) {
  pageUpload.addEventListener("change", () => {
    const file = pageUpload.files && pageUpload.files[0];
    uploadStatus.textContent = file ? `Selected: ${file.name}` : "Sample page: IMG20260714182628.jpg";
  });
}

if (selectedRegion) {
  selectedRegion.addEventListener("change", () => selectRegion(selectedRegion.value));
}

if (regionTop && regionHeight) {
  regionTop.addEventListener("input", updateActiveRegion);
  regionHeight.addEventListener("input", updateActiveRegion);
}

if (headerTop && headerHeight) {
  headerTop.addEventListener("input", updateHeaderRegion);
  headerHeight.addEventListener("input", updateHeaderRegion);
}

if (cropLeft && cropRight) {
  cropLeft.addEventListener("input", updateCropRange);
  cropRight.addEventListener("input", updateCropRange);
  syncCropControls();
}

if (pageFrame) {
  pageFrame.addEventListener("pointermove", dragRegion);
  pageFrame.addEventListener("pointerup", stopDrag);
  pageFrame.addEventListener("pointercancel", stopDrag);
  renderHeaderRegion();
  renderRegionOptions();
  renderRecordRegions();
}

renderFields("adminFields", false);
renderFields("reviewerFields", true);

const initialRole = new URLSearchParams(window.location.search).get("role") === "reviewer"
  ? "reviewer"
  : "admin";
setRole(initialRole);
