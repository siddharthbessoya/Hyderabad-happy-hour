// State
let allBars = [...HYD_BARS];
let filteredBars = [];
let visibleCount = 30;
let crawlIds = JSON.parse(localStorage.getItem("hyd_crawl_ids") || "[]");
let mapInstance = null;
let markersLayer = null;

const state = {
  search: "",
  area: "ALL",
  type: "ALL",
  stag: "ALL",
  sort: "active",
  happeningNow: true,
  verifiedOnly: false,
  cheapOnly: false,
  weekendOnly: false,
  stagFreeOnly: false,
  crowd: "ALL",
  music: "ALL"
};

// Check if bar's happy hour is active right now
function isHappeningNow(bar) {
  const now = new Date();
  const day = now.getDay(); // 0=Sun..6=Sat
  const hour = now.getHours() + now.getMinutes() / 60;
  return bar.days.includes(day) && hour >= bar.startHour && hour < bar.endHour;
}

function updateLiveClock() {
  const now = new Date();
  const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
  const timeStr = now.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  document.getElementById("liveClockText").textContent = `HYD ${days[now.getDay()].toUpperCase()} ${timeStr}`;

  const activeCount = allBars.filter(isHappeningNow).length;
  document.getElementById("liveOpenBanner").textContent = `${activeCount} happy hours active right now`;
}

// Populate Neighborhood Dropdown
function initAreas() {
  const areaSelect = document.getElementById("areaSelect");
  const counts = {};
  allBars.forEach(b => { counts[b.area] = (counts[b.area] || 0) + 1; });
  Object.keys(counts).sort().forEach(area => {
    const opt = document.createElement("option");
    opt.value = area;
    opt.textContent = `${area} (${counts[area]})`;
    areaSelect.appendChild(opt);
  });
}

// Render Equalizer HTML (1 to 5 bars)
function renderEqualizer(level) {
  let spans = "";
  for (let i = 1; i <= 5; i++) {
    spans += `<span class="${i <= level ? "on" : ""}"></span>`;
  }
  return `<div class="eq-bars level-${level}" title="Music intensity: ${level}/5">${spans}</div>`;
}

// Render a single bar card
function createBarCardHTML(bar) {
  const live = isHappeningNow(bar);
  const inCrawl = crawlIds.includes(bar.id);
  const stagClass = bar.stag === "Stags Allowed Free" ? "stag-free" : (bar.stag === "Couple Only" ? "stag-warn" : "");
  const mapsUrl = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(bar.name + " " + bar.area + " Hyderabad")}`;

  return `
    <article class="bar-card ${live ? "is-live" : ""}">
      <div class="card-top">
        <div>
          <h3 class="bar-title">
            ${bar.name}
            ${bar.verified ? `<span class="verified-badge">✓ VERIFIED</span>` : ""}
          </h3>
          <div class="bar-sub">📍 ${bar.area} • ${bar.type}</div>
        </div>
        <span class="status-pill ${live ? "status-live" : "status-later"}">
          ${live ? "● LIVE NOW" : bar.daysLabel}
        </span>
      </div>

      <div class="deal-banner">
        <div class="deal-head">
          <span class="deal-tag">${bar.dealBadge}</span>
          <span class="beer-price">Beer from ₹${bar.beerPrice}</span>
        </div>
        <div class="deal-text">${bar.deal}</div>
        <div class="deal-time">🕔 ${bar.timeStr} (${bar.daysLabel})</div>
      </div>

      <!-- Visual Music Scene + Crowd Profile (BASE / MID / LIT) -->
      <div class="vibe-telemetry">
        <div class="telemetry-box">
          <span class="tel-label">Music &amp; Nightlife</span>
          <div class="music-row">
            ${renderEqualizer(bar.musicBars)}
            <span class="music-name">${bar.musicEmoji} ${bar.musicShort}</span>
          </div>
        </div>

        <div class="telemetry-box crowd-${bar.crowdTier}">
          <div class="crowd-head">
            <span class="tel-label">Crowd Vibe</span>
            <span class="crowd-badge ${bar.crowdTier}">${bar.crowdTag}</span>
          </div>
          <div class="crowd-segments" title="${bar.crowdDesc}">
            <div class="seg"></div>
            <div class="seg"></div>
            <div class="seg"></div>
          </div>
          <div class="seg-labels">
            <span>BASE</span>
            <span>MID</span>
            <span>LIT</span>
          </div>
        </div>
      </div>

      <div class="tags-row">
        <span class="meta-tag ${stagClass}">${bar.stag}</span>
        <span class="meta-tag">${bar.cover}</span>
        ${bar.rooftop ? `<span class="meta-tag">🌇 Rooftop</span>` : ""}
        ${bar.valet ? `<span class="meta-tag">🅿️ Valet</span>` : ""}
        ${bar.liveSports ? `<span class="meta-tag">📺 Live Match</span>` : ""}
      </div>

      <div class="metro-line">🚇 ${bar.metro}</div>

      <div class="card-actions">
        <a href="${mapsUrl}" target="_blank" rel="noopener" class="card-btn">📍 Maps</a>
        <button class="card-btn" onclick="shareBar(${bar.id})">📤 Share</button>
        <button class="card-btn ${inCrawl ? "in-crawl" : ""}" onclick="toggleCrawl(${bar.id})">
          ${inCrawl ? "✓ In Crawl" : "+ Crawl"}
        </button>
      </div>
    </article>
  `;
}

// Apply all filters & sorting
function applyFilters() {
  const q = state.search.trim().toLowerCase();

  filteredBars = allBars.filter(bar => {
    if (state.happeningNow && !isHappeningNow(bar)) return false;
    if (state.verifiedOnly && !bar.verified) return false;
    if (state.cheapOnly && bar.beerPrice > 200) return false;
    if (state.weekendOnly && !bar.weekendHH) return false;
    if (state.stagFreeOnly && bar.stag !== "Stags Allowed Free") return false;
    if (state.crowd !== "ALL" && bar.crowdTier !== state.crowd) return false;
    if (state.music !== "ALL" && bar.musicId !== state.music) return false;
    if (state.area !== "ALL" && bar.area !== state.area) return false;
    if (state.type !== "ALL" && bar.type !== state.type) return false;
    if (state.stag !== "ALL" && bar.stag !== state.stag) return false;

    if (q) {
      const hay = `${bar.name} ${bar.area} ${bar.address} ${bar.deal} ${bar.type} ${bar.metro} ${bar.musicLabel} ${bar.crowdTier}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  // Sort
  filteredBars.sort((a, b) => {
    if (state.sort === "active") {
      const aLive = isHappeningNow(a) ? 1 : 0;
      const bLive = isHappeningNow(b) ? 1 : 0;
      if (bLive !== aLive) return bLive - aLive;
      return b.crowdScore - a.crowdScore;
    }
    if (state.sort === "lit") return b.crowdScore - a.crowdScore;
    if (state.sort === "base") return a.crowdScore - b.crowdScore;
    if (state.sort === "price") return a.beerPrice - b.beerPrice;
    return a.name.localeCompare(b.name);
  });

  renderList();
  if (!document.getElementById("mapViewSection").classList.contains("hidden")) {
    renderMapMarkers();
  }
}

function renderList() {
  const grid = document.getElementById("barsGrid");
  const countEl = document.getElementById("resultCount");
  const loadMoreBtn = document.getElementById("loadMoreBtn");

  countEl.textContent = filteredBars.length.toLocaleString();

  if (filteredBars.length === 0) {
    grid.innerHTML = `
      <div style="grid-column:1/-1;text-align:center;padding:40px;background:var(--surface);border-radius:14px;border:1px solid var(--border);">
        <h3>No bars match this exact combo</h3>
        <p style="color:var(--muted)">Try turning off "Happening Now" or switching Crowd / Music filters.</p>
        <button class="primary-btn" onclick="resetFilters()">Show All 1,000 Bars</button>
      </div>
    `;
    loadMoreBtn.classList.add("hidden");
    return;
  }

  const slice = filteredBars.slice(0, visibleCount);
  grid.innerHTML = slice.map(createBarCardHTML).join("");

  if (visibleCount < filteredBars.length) {
    loadMoreBtn.classList.remove("hidden");
    loadMoreBtn.textContent = `Show 30 more (${filteredBars.length - visibleCount} remaining)`;
  } else {
    loadMoreBtn.classList.add("hidden");
  }
}

// Map Rendering
function renderMapMarkers() {
  if (!mapInstance) {
    mapInstance = L.map("hydMap").setView([17.4326, 78.4071], 12);
    L.tileLayer("https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png", {
      attribution: "&copy; OpenStreetMap &copy; CARTO"
    }).addTo(mapInstance);
    markersLayer = L.layerGroup().addTo(mapInstance);
  }
  markersLayer.clearLayers();

  filteredBars.slice(0, 150).forEach(bar => {
    const color = bar.crowdTier === "LIT" ? "#ff3b5c" : (bar.crowdTier === "MID" ? "#f59e0b" : "#38bdf8");
    const marker = L.circleMarker([bar.lat, bar.lng], {
      radius: 7,
      fillColor: color,
      color: "#0b0d12",
      weight: 1.5,
      fillOpacity: 0.9
    });
    marker.bindPopup(`
      <div style="color:#111;min-width:190px">
        <strong>${bar.name}</strong><br/>
        <small>${bar.area} • ${bar.type}</small><br/>
        <div style="margin:6px 0;padding:4px 6px;background:#fef3c7;border-radius:4px;">
          <b>${bar.deal}</b><br/>
          <small>${bar.timeStr} (${bar.daysLabel})</small>
        </div>
        <span>${bar.musicEmoji} ${bar.musicShort} | <b>${bar.crowdTag}</b></span>
      </div>
    `);
    marker.addTo(markersLayer);
  });

  setTimeout(() => mapInstance.invalidateSize(), 100);
}

// Bar Crawl Logic
function toggleCrawl(id) {
  if (crawlIds.includes(id)) {
    crawlIds = crawlIds.filter(x => x !== id);
  } else {
    crawlIds.push(id);
  }
  localStorage.setItem("hyd_crawl_ids", JSON.stringify(crawlIds));
  updateCrawlUI();
  renderList();
}

function updateCrawlUI() {
  document.getElementById("crawlCount").textContent = crawlIds.length;
  const listEl = document.getElementById("crawlList");
  if (crawlIds.length === 0) {
    listEl.innerHTML = `<p style="color:var(--muted)">Your crawl route is empty. Go back to List view and click <strong>+ Crawl</strong> on 2–4 bars.</p>`;
    return;
  }
  const chosen = crawlIds.map(id => allBars.find(b => b.id === id)).filter(Boolean);
  listEl.innerHTML = chosen.map((b, idx) => `
    <div class="crawl-item">
      <div>
        <span class="crawl-step">${idx + 1}</span>
        <strong>${b.name}</strong> (${b.area}) — <span style="color:var(--amber)">${b.deal}</span>
        <div style="font-size:12px;color:var(--muted);margin-left:36px;">
          ${b.timeStr} • ${b.musicEmoji} ${b.musicShort} • ${b.crowdTag}
        </div>
      </div>
      <button class="secondary-btn" onclick="toggleCrawl(${b.id})">Remove</button>
    </div>
  `).join("");
}

function shareBar(id) {
  const b = allBars.find(x => x.id === id);
  if (!b) return;
  const text = `🍻 ${b.name} (${b.area})
Deal: ${b.deal}
Time: ${b.timeStr} (${b.daysLabel})
Vibe: ${b.crowdTag} | ${b.musicShort}`;
  navigator.clipboard.writeText(text);
  alert("Copied bar deal to clipboard — paste it on WhatsApp!");
}

function resetFilters() {
  state.search = "";
  state.area = "ALL";
  state.type = "ALL";
  state.stag = "ALL";
  state.sort = "active";
  state.happeningNow = false;
  state.verifiedOnly = false;
  state.cheapOnly = false;
  state.weekendOnly = false;
  state.stagFreeOnly = false;
  state.crowd = "ALL";
  state.music = "ALL";

  document.getElementById("searchInput").value = "";
  document.getElementById("areaSelect").value = "ALL";
  document.getElementById("typeSelect").value = "ALL";
  document.getElementById("stagSelect").value = "ALL";
  document.getElementById("sortSelect").value = "active";

  document.querySelectorAll(".chip").forEach(c => c.classList.remove("active"));
  document.querySelector('.crowd-chip[data-crowd="ALL"]').classList.add("active");
  document.querySelector('.music-chip[data-music="ALL"]').classList.add("active");

  visibleCount = 30;
  applyFilters();
}

// Event Listeners
document.addEventListener("DOMContentLoaded", () => {
  initAreas();
  updateLiveClock();
  updateCrawlUI();
  setInterval(updateLiveClock, 60000);

  // Set default active crowd/music chips
  document.querySelector('.crowd-chip[data-crowd="ALL"]').classList.add("active");
  document.querySelector('.music-chip[data-music="ALL"]').classList.add("active");

  // Search & Selects
  document.getElementById("searchInput").addEventListener("input", e => {
    state.search = e.target.value;
    visibleCount = 30;
    applyFilters();
  });
  document.getElementById("clearSearchBtn").addEventListener("click", () => {
    state.search = "";
    document.getElementById("searchInput").value = "";
    applyFilters();
  });
  document.getElementById("areaSelect").addEventListener("change", e => {
    state.area = e.target.value; visibleCount = 30; applyFilters();
  });
  document.getElementById("typeSelect").addEventListener("change", e => {
    state.type = e.target.value; visibleCount = 30; applyFilters();
  });
  document.getElementById("stagSelect").addEventListener("change", e => {
    state.stag = e.target.value; visibleCount = 30; applyFilters();
  });
  document.getElementById("sortSelect").addEventListener("change", e => {
    state.sort = e.target.value; visibleCount = 30; applyFilters();
  });

  // Boolean Toggle Chips
  const toggleBindings = [
    ["chipHappeningNow", "happeningNow"],
    ["chipVerified", "verifiedOnly"],
    ["chipCheap", "cheapOnly"],
    ["chipWeekend", "weekendOnly"],
    ["chipStagFree", "stagFreeOnly"]
  ];
  toggleBindings.forEach(([elId, key]) => {
    document.getElementById(elId).addEventListener("click", function () {
      state[key] = !state[key];
      this.classList.toggle("active", state[key]);
      visibleCount = 30;
      applyFilters();
    });
  });

  // Crowd Tier Chips (ALL / LIT / MID / BASE)
  document.querySelectorAll(".crowd-chip").forEach(btn => {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".crowd-chip").forEach(b => b.classList.remove("active"));
      this.classList.add("active");
      state.crowd = this.dataset.crowd;
      visibleCount = 30;
      applyFilters();
    });
  });

  // Music Scene Chips
  document.querySelectorAll(".music-chip").forEach(btn => {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".music-chip").forEach(b => b.classList.remove("active"));
      this.classList.add("active");
      state.music = this.dataset.music;
      visibleCount = 30;
      applyFilters();
    });
  });

  document.getElementById("resetAllBtn").addEventListener("click", resetFilters);
  document.getElementById("loadMoreBtn").addEventListener("click", () => {
    visibleCount += 30;
    renderList();
  });

  // View Switcher (List / Map / Crawl)
  document.querySelectorAll(".view-btn").forEach(btn => {
    btn.addEventListener("click", function () {
      document.querySelectorAll(".view-btn").forEach(b => b.classList.remove("active"));
      this.classList.add("active");
      const view = this.dataset.view;
      document.getElementById("listViewSection").classList.toggle("hidden", view !== "list");
      document.getElementById("mapViewSection").classList.toggle("hidden", view !== "map");
      document.getElementById("crawlViewSection").classList.toggle("hidden", view !== "crawl");
      if (view === "map") renderMapMarkers();
      if (view === "crawl") updateCrawlUI();
    });
  });

  // Feeling Lucky Modal
  function openLucky() {
    const pool = filteredBars.length > 0 ? filteredBars : allBars;
    const pick = pool[Math.floor(Math.random() * pool.length)];
    document.getElementById("luckyContent").innerHTML = createBarCardHTML(pick);
    document.getElementById("luckyModal").classList.remove("hidden");
  }
  document.getElementById("spinBtn").addEventListener("click", openLucky);
  document.getElementById("spinAgainBtn").addEventListener("click", openLucky);
  document.getElementById("closeLuckyModal").addEventListener("click", () => {
    document.getElementById("luckyModal").classList.add("hidden");
  });
  document.getElementById("closeLuckyBtn2").addEventListener("click", () => {
    document.getElementById("luckyModal").classList.add("hidden");
  });

  // Crawl Actions
  document.getElementById("copyCrawlBtn").addEventListener("click", () => {
    const chosen = crawlIds.map(id => allBars.find(b => b.id === id)).filter(Boolean);
    if (!chosen.length) return alert("Add bars to your crawl first!");
    const lines = chosen.map((b, i) => `${i + 1}. ${b.name} (${b.area}) — ${b.deal} [${b.timeStr}] • ${b.crowdTag}`);
    navigator.clipboard.writeText("🍻 Hyderabad Bar Crawl:
" + lines.join("
"));
    alert("Crawl itinerary copied to clipboard!");
  });
  document.getElementById("clearCrawlBtn").addEventListener("click", () => {
    crawlIds = [];
    localStorage.setItem("hyd_crawl_ids", "[]");
    updateCrawlUI();
    renderList();
  });

  // Suggest Bar Modal
  document.getElementById("openSuggestModalBtn").addEventListener("click", () => {
    document.getElementById("suggestModal").classList.remove("hidden");
  });
  document.getElementById("closeSuggestModal").addEventListener("click", () => {
    document.getElementById("suggestModal").classList.add("hidden");
  });
  document.getElementById("suggestForm").addEventListener("submit", e => {
    e.preventDefault();
    const tier = document.getElementById("sugCrowd").value;
    const newBar = {
      id: allBars.length + 1,
      name: document.getElementById("sugName").value,
      area: document.getElementById("sugArea").value,
      address: document.getElementById("sugArea").value + ", Hyderabad",
      metro: "Nearby Metro Station",
      type: "Pub",
      deal: document.getElementById("sugDeal").value,
      dealBadge: "NEW SUBMISSION",
      beerPrice: 220,
      daysLabel: "Daily",
      days: [0,1,2,3,4,5,6],
      startHour: 16,
      endHour: 21,
      timeStr: "4:00 PM – 9:00 PM",
      weekendHH: true,
      stag: "Stags Allowed Free",
      cover: "No Cover",
      verified: false,
      rooftop: false,
      valet: true,
      liveSports: false,
      musicId: tier === "LIT" ? "club" : (tier === "MID" ? "dj" : "chill"),
      musicLabel: tier === "LIT" ? "Full Nightclub & Dancefloor" : "Live DJ Sets",
      musicShort: tier === "LIT" ? "Club / Dancefloor" : "Live DJ Sets",
      musicEmoji: tier === "LIT" ? "🪩" : "🎧",
      musicBars: tier === "LIT" ? 5 : (tier === "MID" ? 4 : 2),
      crowdTier: tier,
      crowdTag: tier === "LIT" ? "LIT 🔥" : (tier === "MID" ? "MID ⚡" : "BASE 🧊"),
      crowdSub: "Community submitted",
      crowdScore: tier === "LIT" ? 90 : (tier === "MID" ? 60 : 30),
      crowdDesc: "Submitted via form",
      phone: "+91 40 0000 0000",
      lat: 17.4326,
      lng: 78.4071,
      lastChecked: "Just now"
    };
    allBars.unshift(newBar);
    document.getElementById("suggestModal").classList.add("hidden");
    e.target.reset();
    resetFilters();
    alert("Added to the top of the list!");
  });

  // Initial render (default to Happening Now; if 0 at e.g. 4 AM, auto-show all)
  applyFilters();
  if (filteredBars.length === 0) {
    state.happeningNow = false;
    document.getElementById("chipHappeningNow").classList.remove("active");
    applyFilters();
  }
});
