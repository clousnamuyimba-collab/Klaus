/* ==========================================================================
   HubTeacher — library data and live search
   ==========================================================================

   ✏️  HOW TO ADD A NEW RESOURCE
   1. Put the PDF in the right folder, e.g. resources/primary/p6-maths-notes.pdf
      (use lowercase letters, numbers and dashes only — no spaces).
   2. Copy one entry in the RESOURCES list below, paste it at the top, and edit it.
   3. Save, commit and push. The site updates in about a minute.

   Fields:
   - title       What people see on the card.
   - level       "Nursery" | "Primary" | "O-Level" | "A-Level"
   - className   e.g. "P.7", "S.4", "Top Class"
   - subject     e.g. "Science", "Biology"
   - type        "Notes" | "Lesson Plan" | "Past Paper" | "Scenario Questions" | "Scheme of Work"
   - description One short sentence.
   - file        Path to the PDF inside this website (or a full https:// link).
   - size        Optional, e.g. "1.2 MB" — helps people on mobile data.
   - pages       Optional number of pages.
   - added       Date added, "YYYY-MM-DD". Newest appear first.
   - tags        Optional extra search words, e.g. ["UNEB", "revision"].
   ========================================================================== */

const RESOURCES = [
  {
    title: "P.7 Integrated Science Notes — Full Year",
    level: "Primary",
    className: "P.7",
    subject: "Science",
    type: "Notes",
    description: "Topic-by-topic notes covering the whole P.7 science syllabus, with revision questions for PLE.",
    file: "resources/primary/p7-science-notes.pdf",
    size: "1.8 MB",
    pages: 64,
    added: "2026-12-10",
    tags: ["PLE", "revision", "integrated science"],
  },
  {
    title: "S.4 Biology Scenario-Based Questions",
    level: "O-Level",
    className: "S.4",
    subject: "Biology",
    type: "Scenario Questions",
    description: "Competency-based scenarios with guided answers, matching the new lower secondary curriculum.",
    file: "resources/olevel/s4-biology-scenario-questions.pdf",
    size: "950 KB",
    pages: 28,
    added: "2026-12-08",
    tags: ["UCE", "UNEB", "competency-based", "NLSC"],
  },
  {
    title: "S.6 Pure Mathematics Past Papers (P425/1)",
    level: "A-Level",
    className: "S.6",
    subject: "Mathematics",
    type: "Past Paper",
    description: "A collection of Pure Mathematics Paper 1 past papers for UACE revision.",
    file: "resources/alevel/s6-pure-math-past-papers.pdf",
    size: "2.4 MB",
    pages: 40,
    added: "2026-12-05",
    tags: ["UACE", "UNEB", "pure maths", "P425"],
  },
  {
    title: "Top Class Literacy Lesson Plans — Term 1",
    level: "Nursery",
    className: "Top Class",
    subject: "Literacy",
    type: "Lesson Plan",
    description: "Ready-to-teach daily lesson plans for reading readiness, letter sounds and early writing.",
    file: "resources/nursery/top-class-literacy-lesson-plans.pdf",
    size: "720 KB",
    pages: 22,
    added: "2026-12-03",
    tags: ["ECD", "early childhood", "phonics", "reading"],
  },
  {
    title: "P.5 Social Studies Lesson Plans — Term 1",
    level: "Primary",
    className: "P.5",
    subject: "Social Studies",
    type: "Lesson Plan",
    description: "Weekly lesson plans with objectives, activities and assessment for Term 1 SST topics.",
    file: "resources/primary/p5-sst-lesson-plans-term1.pdf",
    size: "1.1 MB",
    pages: 35,
    added: "2026-11-28",
    tags: ["SST", "location of Uganda", "scheme"],
  },
  {
    title: "S.2 Chemistry Notes — New Curriculum",
    level: "O-Level",
    className: "S.2",
    subject: "Chemistry",
    type: "Notes",
    description: "Clear notes with activities and practice questions for S.2 chemistry under the new curriculum.",
    file: "resources/olevel/s2-chemistry-notes.pdf",
    size: "1.4 MB",
    pages: 48,
    added: "2026-11-20",
    tags: ["NLSC", "competency-based", "lower secondary"],
  },
];

/* Filter buttons. `match` decides which resources belong to each button. */
const CATEGORIES = [
  { id: "all", label: "All", match: () => true },
  { id: "nursery", label: "Nursery", match: (r) => r.level === "Nursery" },
  { id: "primary", label: "Primary", match: (r) => r.level === "Primary" },
  { id: "olevel", label: "O-Level", match: (r) => r.level === "O-Level" },
  { id: "alevel", label: "A-Level", match: (r) => r.level === "A-Level" },
  { id: "lesson-plans", label: "Lesson Plans", match: (r) => r.type === "Lesson Plan" },
  { id: "past-papers", label: "Past Papers", match: (r) => r.type === "Past Paper" },
];

const LEVEL_CLASS = { Nursery: "badge-nursery", Primary: "badge-primary", "O-Level": "badge-olevel", "A-Level": "badge-alevel" };

/* ========================================================================== */

const state = { query: "", category: "all" };

const els = {
  input: document.getElementById("search-input"),
  grid: document.getElementById("resource-grid"),
  filters: document.getElementById("filters"),
  count: document.getElementById("result-count"),
  empty: document.getElementById("empty-state"),
  clear: document.getElementById("clear-filters"),
};

/** Lowercase, strip accents and dots, so "P.7", "p7" and "P 7" all match. */
function normalize(text) {
  return String(text)
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/(\b[ps])\.?\s?(\d)/g, "$1$2") // "p.7" / "p 7" → "p7", "s.4" → "s4"
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

// Pre-compute what each resource can be found by.
const INDEX = RESOURCES.map((r) => ({
  resource: r,
  haystack: normalize([r.title, r.level, r.className, r.subject, r.type, r.description, ...(r.tags || [])].join(" ")),
}));

function escapeHtml(text) {
  return String(text).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

/** Wraps search words in <mark> (on already-escaped text). */
function highlight(text, words) {
  let html = escapeHtml(text);
  for (const w of words) {
    if (w.length < 2) continue;
    const safe = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    html = html.replace(new RegExp(`(${safe})`, "gi"), "<mark>$1</mark>");
  }
  return html;
}

function matchesQuery(entry, words) {
  return words.every((w) => entry.haystack.includes(w));
}

function filtered() {
  const words = normalize(state.query).split(" ").filter(Boolean);
  const category = CATEGORIES.find((c) => c.id === state.category) || CATEGORIES[0];
  return INDEX.filter((e) => category.match(e.resource) && matchesQuery(e, words))
    .map((e) => e.resource)
    .sort((a, b) => (b.added || "").localeCompare(a.added || ""));
}

const PDF_ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 2h8l6 6v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2Zm7 1.5V9h5.5L13 3.5ZM8 13v5h1.3v-1.6h.8a1.7 1.7 0 0 0 0-3.4H8Zm1.3 1.1h.8a.6.6 0 0 1 0 1.2h-.8v-1.2Zm3.3-1.1v5h1.6a2.5 2.5 0 0 0 0-5h-1.6Zm1.3 1.1h.3a1.4 1.4 0 0 1 0 2.8h-.3v-2.8Zm3.1-1.1v5h1.3v-2h1.6v-1.1H18.3V14H20v-1h-3Z"/></svg>';
const DOWNLOAD_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 3h2v10.2l3.6-3.6 1.4 1.4-6 6-6-6 1.4-1.4 3.6 3.6V3ZM5 19h14v2H5v-2Z"/></svg>';
const VIEW_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5c5 0 9 4.5 10 7-1 2.5-5 7-10 7S3 14.5 2 12c1-2.5 5-7 10-7Zm0 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8Zm0 2a2 2 0 1 1 0 4 2 2 0 0 1 0-4Z"/></svg>';

function cardHtml(r, words) {
  const fileName = r.file.split("/").pop();
  const details = [
    ["Class", r.className],
    ["Subject", r.subject],
    ["Type", r.type],
    r.pages ? ["Pages", r.pages] : null,
  ].filter(Boolean);

  return `
    <li>
      <article class="card">
        <div class="card-top">
          <span class="badge ${LEVEL_CLASS[r.level] || ""}">${escapeHtml(r.level)}</span>
          <span class="file-type">${PDF_ICON} PDF${r.size ? ` · ${escapeHtml(r.size)}` : ""}</span>
        </div>
        <h3>${highlight(r.title, words)}</h3>
        ${r.description ? `<p class="card-desc">${highlight(r.description, words)}</p>` : ""}
        <ul class="meta">
          ${details.map(([k, v]) => `<li>${k}: <strong>${highlight(v, words)}</strong></li>`).join("")}
        </ul>
        <div class="card-actions">
          <a class="btn btn-primary" href="${encodeURI(r.file)}" target="_blank" rel="noopener">
            ${VIEW_ICON} View
          </a>
          <a class="btn btn-secondary" href="${encodeURI(r.file)}" download="${escapeHtml(fileName)}" aria-label="Download ${escapeHtml(r.title)}">
            ${DOWNLOAD_ICON} Download
          </a>
        </div>
      </article>
    </li>`;
}

function renderFilters() {
  const words = normalize(state.query).split(" ").filter(Boolean);
  els.filters.innerHTML = CATEGORIES.map((c) => {
    const count = INDEX.filter((e) => c.match(e.resource) && matchesQuery(e, words)).length;
    const active = c.id === state.category;
    return `<button type="button" class="filter-btn" data-category="${c.id}" aria-pressed="${active}">
      ${escapeHtml(c.label)} <span class="filter-count">${count}</span>
    </button>`;
  }).join("");
}

function render() {
  const words = normalize(state.query).split(" ").filter(Boolean);
  const results = filtered();

  els.grid.innerHTML = results.map((r) => cardHtml(r, words)).join("");
  els.empty.hidden = results.length > 0;
  els.count.textContent =
    results.length === RESOURCES.length
      ? `${RESOURCES.length} free resources`
      : `${results.length} of ${RESOURCES.length} resources`;
  renderFilters();
}

/** Keep the search in the address bar, so a filtered view can be shared on WhatsApp. */
function syncUrl() {
  const params = new URLSearchParams();
  if (state.query) params.set("q", state.query);
  if (state.category !== "all") params.set("level", state.category);
  const qs = params.toString();
  history.replaceState(null, "", qs ? `?${qs}#resources` : location.pathname);
}

function readUrl() {
  const params = new URLSearchParams(location.search);
  state.query = params.get("q") || "";
  const level = params.get("level");
  state.category = CATEGORIES.some((c) => c.id === level) ? level : "all";
  els.input.value = state.query;
}

/* ───────────── Events ───────────── */

let typingTimer;
els.input.addEventListener("input", () => {
  state.query = els.input.value;
  render(); // instant
  clearTimeout(typingTimer);
  typingTimer = setTimeout(syncUrl, 300); // URL updates once typing pauses
});

els.filters.addEventListener("click", (e) => {
  const btn = e.target.closest(".filter-btn");
  if (!btn) return;
  state.category = btn.dataset.category;
  render();
  syncUrl();
});

els.clear.addEventListener("click", () => {
  state.query = "";
  state.category = "all";
  els.input.value = "";
  render();
  syncUrl();
  els.input.focus();
});

// Press "/" anywhere to jump to the search box; Escape clears it.
document.addEventListener("keydown", (e) => {
  if (e.key === "/" && document.activeElement !== els.input && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    els.input.focus();
  }
  if (e.key === "Escape" && document.activeElement === els.input && els.input.value) {
    els.input.value = "";
    state.query = "";
    render();
    syncUrl();
  }
});

document.getElementById("year").textContent = new Date().getFullYear();

readUrl();
render();
