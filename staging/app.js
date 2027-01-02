(function () {
  "use strict";

  const DEFAULT_CATEGORIES = [
    { id: "recipes", label: "Recipe", ja: "レシピ", visible: true, dataFile: "./data/recipes.json", type: "recipe" },
    { id: "gear", label: "Gear", ja: "使用している道具", visible: true, dataFile: "./data/gear.json", type: "gear" }
  ];

  const DEFAULT_BIO = "日々の自炊レシピと、暮らしで使用している道具。";
  const DEFAULT_BIO_DETAIL = [
    "試行錯誤して辿り着いたこだわりの自炊レシピ。",
    "安価でも長く使える高品質な料理道具。",
    "日々試して入れ替えている撮影機材をまとめています。"
  ].join("\n");
  const DEFAULT_PR_NOTICE =
    "※当サイトはアフィリエイト広告（Amazon・楽天等）を含みます。@shu_dailyvlog を応援していただける方は、こちらからご購入いただけるとコンテンツ制作の励みになります。";

  const INGREDIENT_STORE_ORDER = [
    "イオン",
    "ザ・ビッグ",
    "ラ・ムー",
    "地産地消のスーパー",
    "その他"
  ];

  const INGREDIENT_CATEGORY_ORDER = [
    "野菜",
    "果物",
    "魚介・海藻",
    "肉・加工肉",
    "豆腐・納豆・練り物",
    "乳製品・卵",
    "パン・米・麺",
    "冷凍食品",
    "加工食品",
    "調味料・だし",
    "調味料・スパイス",
    "お菓子",
    "飲料",
    "日用品",
    "クリスマス",
    "大晦日",
    "その他"
  ];

  const INGREDIENT_SCENE_CATEGORIES = ["クリスマス", "大晦日"];

  const state = {
    site: null,
    categories: [],
    categoryData: {},
    roadmap: [],
    filters: { tier1: [], tier2Groups: [] },
    searchQuery: "",
    activeSubTag: "すべて",
    selectedTier1: new Set(),
    selectedTier2: new Set(),
    selectedIngredientStores: new Set(),
    selectedIngredientCategories: new Set(),
    tier2Open: false,
    recipeSortOrder: "desc",
    haulSortOrder: "desc",
    linksCategory: "all",
    linksRecipeTag: "すべて",
    linksSortOrder: "desc",
    preserveFiltersOnce: false,
    toastTimer: null,
    drawerOpen: false
  };

  const els = {
    menuToggle: document.getElementById("menu-toggle"),
    topbarTitle: document.getElementById("topbar-title"),
    drawerBackdrop: document.getElementById("drawer-backdrop"),
    navDrawer: document.getElementById("nav-drawer"),
    drawerClose: document.getElementById("drawer-close"),
    drawerNav: document.getElementById("drawer-nav"),
    appMain: document.getElementById("app-main"),
    footerInstagramLink: document.getElementById("footer-instagram-link"),
    prNotice: document.getElementById("pr-notice"),
    siteCopyright: document.getElementById("site-copyright"),
    toast: document.getElementById("toast")
  };

  /* ---------- Utilities ---------- */

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function safeDecodeURIComponent(value) {
    try {
      return decodeURIComponent(value);
    } catch (_) {
      return String(value ?? "");
    }
  }

  function safeUrl(url) {
    if (!url || typeof url !== "string") return "#";
    const trimmed = url.trim();
    if (
      trimmed.startsWith("https://") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("./") ||
      trimmed.startsWith("/") ||
      trimmed.startsWith("#")
    ) {
      return trimmed;
    }
    return "#";
  }

  function resolveImageSrc(img, folder) {
    if (!img || typeof img !== "string") return "";
    const trimmed = img.trim();
    if (!trimmed) return "";
    if (/^(https?:\/\/|\.\/|\/)/i.test(trimmed)) {
      return trimmed;
    }
    if (/^[a-zA-Z]+:/i.test(trimmed)) {
      return "";
    }
    const cleanFile = trimmed.replace(/^\/+/, "");
    return folder ? `./assets/${folder}/${cleanFile}` : `./assets/${cleanFile}`;
  }

  function getBaseUrl() {
    if (window.location.origin && window.location.origin !== "null") {
      return window.location.origin + window.location.pathname;
    }
    return window.location.href.split("#")[0];
  }

  function buildFullUrl(hashPath) {
    return getBaseUrl() + hashPath;
  }

  function showToast(message) {
    if (!els.toast) return;
    els.toast.textContent = message;
    els.toast.hidden = false;
    requestAnimationFrame(() => {
      els.toast.classList.add("is-visible");
    });
    if (state.toastTimer) {
      clearTimeout(state.toastTimer);
    }
    state.toastTimer = setTimeout(() => {
      els.toast.classList.remove("is-visible");
      setTimeout(() => {
        els.toast.hidden = true;
      }, 220);
    }, 2000);
  }

  async function copyToClipboard(text, successMessage = "コピーしました") {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast(successMessage);
        return;
      }
    } catch (_) {
      // Fallback for in-app browsers / non-HTTPS context
    }

    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.top = "-9999px";
    textarea.style.left = "-9999px";
    document.body.appendChild(textarea);
    textarea.select();
    textarea.setSelectionRange(0, textarea.value.length);
    try {
      document.execCommand("copy");
      showToast(successMessage);
    } catch (_) {
      showToast("コピーできませんでした");
    } finally {
      document.body.removeChild(textarea);
    }
  }

  /* ---------- Category & Item Helpers ---------- */

  function isCategoryVisible(cat) {
    return Boolean(cat && cat.visible !== false);
  }

  function getVisibleCategories() {
    return state.categories.filter(isCategoryVisible);
  }

  function getCategoryById(id) {
    return state.categories.find((c) => c.id === id) || null;
  }

  function getCategoriesByType(type, includeHidden = false) {
    const source = includeHidden ? state.categories : getVisibleCategories();
    return source.filter((c) => c.type === type);
  }

  function getItems(catId) {
    return Array.isArray(state.categoryData[catId]) ? state.categoryData[catId] : [];
  }

  function getAllItemsByType(type, includeHidden = false) {
    return getCategoriesByType(type, includeHidden).flatMap((cat) =>
      getItems(cat.id).map((item) => ({ cat, item }))
    );
  }

  function getItemTitle(item) {
    return item.title || item.name || "Untitled";
  }

  function getItemSubtitle(item) {
    return item.subtitle || item.summary || item.review || "";
  }

  function getRecipeTime(item) {
    return item.timeText || item.time || "";
  }

  function getItemLinks(item) {
    if (Array.isArray(item.links) && item.links.length > 0) {
      return item.links;
    }
    if (Array.isArray(item.affiliateLinks) && item.affiliateLinks.length > 0) {
      return item.affiliateLinks;
    }
    return [];
  }

  function getItemUrlHash(cat, item) {
    if (cat.type === "recipe") return `#/recipe/${encodeURIComponent(item.id)}`;
    if (cat.type === "haul") return `#/haul/${encodeURIComponent(item.id)}`;
    if (cat.type === "gear") return `#/gear/${encodeURIComponent(item.id)}`;
    if (cat.type === "saving") return `#/saving/${encodeURIComponent(item.id)}`;
    if (cat.type === "app") return `#/app/${encodeURIComponent(item.id)}`;
    return `#/item/${encodeURIComponent(cat.id)}/${encodeURIComponent(item.id)}`;
  }

  function formatYen(amount) {
    const num = Number(amount);
    if (!Number.isFinite(num)) return "";
    return `¥${num.toLocaleString("ja-JP")}`;
  }

  function getItemCategoryTags(item, cat) {
    if (cat.type === "recipe") {
      const merged = [
        ...(Array.isArray(item.tier1) ? item.tier1 : []),
        ...(Array.isArray(item.tier2) ? item.tier2 : []),
        ...(Array.isArray(item.categoryTags) ? item.categoryTags : [])
      ];
      return Array.from(new Set(merged.filter(Boolean)));
    }
    if (Array.isArray(item.categoryTags) && item.categoryTags.length > 0) {
      return item.categoryTags;
    }
    if (cat.type === "gear") {
      if (item.subCategory && String(item.subCategory).trim()) {
        return [String(item.subCategory).trim()];
      }
      if (item.category && String(item.category).trim()) {
        return [String(item.category).trim()];
      }
      return [];
    }
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      return item.tags;
    }
    return [];
  }

  function hasGearDetailContent(item) {
    if (!item) return false;
    const textFields = [item.detail, item.details, item.longReview, item.description];
    if (textFields.some((v) => typeof v === "string" && v.trim().length > 0)) {
      return true;
    }
    if (Array.isArray(item.specs) && item.specs.length > 0) return true;
    if (item.specs && typeof item.specs === "object" && Object.keys(item.specs).length > 0) return true;
    if (Array.isArray(item.pros) && item.pros.length > 0) return true;
    if (Array.isArray(item.cons) && item.cons.length > 0) return true;
    if (Array.isArray(item.points) && item.points.length > 0) return true;
    const relatedRecipes = getAllItemsByType("recipe").filter(
      ({ item: r }) => Array.isArray(r.usedGearIds) && r.usedGearIds.includes(item.id)
    );
    return relatedRecipes.length > 0;
  }

  function parseDateValue(dateStr) {
    if (!dateStr || typeof dateStr !== "string") return -Infinity;
    const trimmed = dateStr.trim();
    if (!trimmed) return -Infinity;
    const match = trimmed.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (match) {
      return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? -Infinity : parsed;
  }

  function compareItemsByDate(a, b, order = "desc") {
    const timeA = parseDateValue(a?.date);
    const timeB = parseDateValue(b?.date);
    if (timeA === timeB) return 0;
    if (timeA === -Infinity) return 1;
    if (timeB === -Infinity) return -1;
    return order === "asc" ? timeA - timeB : timeB - timeA;
  }

  function compareItemsByDateDesc(a, b) {
    return compareItemsByDate(a, b, "desc");
  }

  function isTier1Tag(tag) {
    return Array.isArray(state.filters?.tier1) && state.filters.tier1.includes(tag);
  }

  /* ---------- Drawer ---------- */

  function openDrawer() {
    if (state.drawerOpen) return;
    state.drawerOpen = true;
    if (els.drawerBackdrop) {
      els.drawerBackdrop.hidden = false;
      requestAnimationFrame(() => {
        els.drawerBackdrop.classList.add("is-open");
      });
    }
    if (els.navDrawer) {
      els.navDrawer.classList.add("is-open");
      els.navDrawer.setAttribute("aria-hidden", "false");
    }
    if (els.menuToggle) {
      els.menuToggle.setAttribute("aria-expanded", "true");
    }
    document.body.classList.add("drawer-open");
    if (els.drawerClose) {
      els.drawerClose.focus();
    }
  }

  function closeDrawer() {
    if (!state.drawerOpen) return;
    state.drawerOpen = false;
    if (els.drawerBackdrop) {
      els.drawerBackdrop.classList.remove("is-open");
      setTimeout(() => {
        if (!state.drawerOpen && els.drawerBackdrop) {
          els.drawerBackdrop.hidden = true;
        }
      }, 220);
    }
    if (els.navDrawer) {
      els.navDrawer.classList.remove("is-open");
      els.navDrawer.setAttribute("aria-hidden", "true");
    }
    if (els.menuToggle) {
      els.menuToggle.setAttribute("aria-expanded", "false");
      els.menuToggle.focus();
    }
    document.body.classList.remove("drawer-open");
  }

  function renderDrawerNav(activeRoute) {
    if (!els.drawerNav) return;

    const isHome = activeRoute && activeRoute.view === "home";
    const activeCatId =
      activeRoute && activeRoute.view === "category"
        ? activeRoute.id
        : activeRoute && activeRoute.catId
          ? activeRoute.catId
          : null;

    const categoryLinksHtml = getVisibleCategories()
      .map((cat) => {
        const isCurrent = activeCatId === cat.id ? "is-active" : "";
        return `
          <a href="#/category/${encodeURIComponent(cat.id)}" class="drawer-link ${isCurrent}" data-drawer-close>
            <span class="drawer-link-left">
              <span class="selvedge-dot" aria-hidden="true"></span>
              <span class="drawer-link-en">${escapeHtml(cat.label)}</span>
              <span class="drawer-link-ja">${escapeHtml(cat.ja || "")}</span>
            </span>
            <span class="drawer-link-arrow" aria-hidden="true">→</span>
          </a>
        `;
      })
      .join("");

    const instagramUrl = safeUrl(state.site?.instagramUrl || "https://www.instagram.com/shu_dailyvlog/");
    const handle = state.site?.handle || "@shu_dailyvlog";

    els.drawerNav.innerHTML = `
      <a href="#/" class="drawer-link ${isHome ? "is-active" : ""}" data-drawer-close>
        <span class="drawer-link-left">
          <span class="drawer-link-en">Home</span>
        </span>
        <span class="drawer-link-arrow" aria-hidden="true">→</span>
      </a>

      <hr class="drawer-sep">

      <p class="drawer-section-label">Categories</p>
      ${categoryLinksHtml}

      <hr class="drawer-sep">

      <a href="${escapeHtml(instagramUrl)}" target="_blank" rel="noopener noreferrer" class="drawer-link" data-drawer-close>
        <span class="drawer-link-left">
          <span class="drawer-link-en">Instagram</span>
          <span class="drawer-link-ja">${escapeHtml(handle)}</span>
        </span>
        <span class="drawer-link-arrow" aria-hidden="true">↗</span>
      </a>
    `;
  }

  /* ---------- Routing ---------- */

  function parseRoute() {
    const raw = window.location.hash || "#/";
    const cleaned = raw.replace(/^#/, "");
    const parts = cleaned.split("/").filter(Boolean);

    if (parts.length === 0 || parts[0] === "all") {
      return { view: "home" };
    }
    if (parts[0] === "category" && parts[1]) {
      return {
        view: "category",
        id: safeDecodeURIComponent(parts[1]),
        subCategory: parts[2] ? safeDecodeURIComponent(parts[2]) : null,
        subSubCategory: parts[3] ? safeDecodeURIComponent(parts[3]) : null
      };
    }
    if (parts[0] === "recipes") {
      return { view: "category", id: "recipes", subCategory: null };
    }
    if (parts[0] === "hauls") {
      return { view: "category", id: "hauls", subCategory: null };
    }
    if (parts[0] === "haul" && parts[1]) {
      return { view: "recipeOrGearOrApp", type: "haul", id: safeDecodeURIComponent(parts[1]) };
    }
    if (parts[0] === "gear") {
      if (parts[1]) {
        return { view: "recipeOrGearOrApp", type: "gear", id: safeDecodeURIComponent(parts[1]) };
      }
      return { view: "category", id: "gear", subCategory: null };
    }
    if (parts[0] === "saving") {
      if (parts[1]) {
        return { view: "recipeOrGearOrApp", type: "saving", id: safeDecodeURIComponent(parts[1]) };
      }
      return { view: "category", id: "saving", subCategory: null };
    }
    if (parts[0] === "apps") {
      return { view: "category", id: "apps", subCategory: null };
    }
    if (parts[0] === "recipe" && parts[1]) {
      return { view: "recipeOrGearOrApp", type: "recipe", id: safeDecodeURIComponent(parts[1]) };
    }
    if (parts[0] === "app" && parts[1]) {
      return { view: "recipeOrGearOrApp", type: "app", id: safeDecodeURIComponent(parts[1]) };
    }
    if (parts[0] === "item" && parts[1] && parts[2]) {
      return {
        view: "item",
        catId: safeDecodeURIComponent(parts[1]),
        id: safeDecodeURIComponent(parts[2])
      };
    }
    if (parts[0] === "links") {
      return { view: "links" };
    }
    if (getCategoryById(safeDecodeURIComponent(parts[0]))) {
      return { view: "category", id: safeDecodeURIComponent(parts[0]), subCategory: null };
    }
    return { view: "home" };
  }

  /* ---------- Data Fetching ---------- */

  async function fetchJson(path) {
    const response = await fetch(path, { cache: "no-cache" });
    if (!response.ok) {
      throw new Error(`Failed to load ${path}: ${response.status}`);
    }
    return response.json();
  }

  async function loadAllData() {
    const [site, filters, roadmap] = await Promise.all([
      fetchJson("./data/site.json"),
      fetchJson("./data/filters.json").catch(() => ({ tier1: [], tier2Groups: [] })),
      fetchJson("./data/roadmap.json").catch(() => [])
    ]);

    state.site = site || {};
    state.roadmap = Array.isArray(roadmap) ? roadmap : [];
    state.filters = {
      tier1: Array.isArray(filters?.tier1) ? filters.tier1 : [],
      tier2Groups: Array.isArray(filters?.tier2Groups) ? filters.tier2Groups : []
    };
    state.categories =
      Array.isArray(site?.categories) && site.categories.length > 0
        ? site.categories
        : DEFAULT_CATEGORIES;

    const entries = await Promise.all(
      state.categories.map(async (cat) => {
        if (!isCategoryVisible(cat)) {
          return [cat.id, []];
        }
        try {
          const data = await fetchJson(safeUrl(cat.dataFile));
          const list = Array.isArray(data) ? data : [];
          return [
            cat.id,
            cat.type === "recipe" || cat.type === "haul" || cat.type === "saving"
              ? [...list].sort(compareItemsByDateDesc)
              : cat.type === "ingredients"
                ? [...list].sort(compareIngredientItems)
                : list
          ];
        } catch (err) {
          console.error(`Failed to load category ${cat.id}:`, err);
          return [cat.id, []];
        }
      })
    );

    state.categoryData = Object.fromEntries(entries);
  }

  function hydrateSiteChrome() {
    if (!state.site) return;
    if (els.topbarTitle && state.site.siteTitle) {
      els.topbarTitle.textContent = state.site.siteTitle;
    }
    if (els.footerInstagramLink && state.site.instagramUrl) {
      els.footerInstagramLink.href = safeUrl(state.site.instagramUrl);
      if (state.site.handle) {
        els.footerInstagramLink.textContent = `Instagram (${state.site.handle})`;
      }
    }
    if (els.prNotice) {
      const prNoticeText = (state.site.prNotice && state.site.prNotice.trim()) || DEFAULT_PR_NOTICE;
      els.prNotice.textContent = prNoticeText;
    }
    if (els.siteCopyright && state.site.copyright) {
      els.siteCopyright.textContent = state.site.copyright;
    }
    if (state.site.siteTitle && state.site.handle) {
      document.title = `${state.site.siteTitle}｜${state.site.handle}`;
    }
  }

  /* ---------- UI Fragments ---------- */

  function renderOptionalImage(item, altText, className, folder) {
    const src = resolveImageSrc(item.image, folder);
    if (!src) return "";
    return `
      <div class="${className}">
        <img
          src="${escapeHtml(src)}"
          alt="${escapeHtml(altText)}"
          loading="lazy"
          onerror="this.parentElement.style.display='none';"
        >
      </div>
    `;
  }

  function renderRecipeDatePlate(recipe) {
    const dateLabel = (recipe.date && String(recipe.date).trim()) || "—";
    const imgSrc = resolveImageSrc(recipe.image, "recipes");
    if (imgSrc) {
      return `
        <div class="recipe-thumb recipe-thumb--photo">
          <img
            src="${escapeHtml(imgSrc)}"
            alt="${escapeHtml(recipe.title || "レシピ写真")}"
            class="recipe-thumb-img"
            loading="lazy"
            onerror="this.hidden=true;if(this.nextElementSibling){this.nextElementSibling.hidden=false;}"
          >
          <div class="recipe-thumb-placeholder" hidden>
            <span class="recipe-thumb-kicker">RECIPE</span>
            <span class="recipe-thumb-date">${escapeHtml(dateLabel)}</span>
          </div>
        </div>
      `;
    }
    return `
      <div class="recipe-thumb">
        <div class="recipe-thumb-placeholder">
          <span class="recipe-thumb-kicker">RECIPE</span>
          <span class="recipe-thumb-date">${escapeHtml(dateLabel)}</span>
        </div>
      </div>
    `;
  }

  function renderAffiliateButtons(links, compact = false) {
    if (!Array.isArray(links) || links.length === 0) return "";
    const btnClass = compact ? "btn-minimal btn-minimal--sm" : "btn-minimal";
    return links
      .map((link) => {
        const url = safeUrl(link.url);
        const isExternal = /^https?:\/\//i.test(url);
        const rel =
          link.type === "amazon" || link.type === "rakuten"
            ? "noopener noreferrer nofollow"
            : "noopener noreferrer";
        return `
          <a
            href="${escapeHtml(url)}"
            ${isExternal ? `target="_blank" rel="${rel}"` : ""}
            class="${btnClass}"
          >
            <span>${escapeHtml(link.label || "詳しく見る")}</span>
            <span aria-hidden="true">${isExternal ? "↗" : "→"}</span>
          </a>
        `;
      })
      .join("");
  }

  function renderCategoryConcept(conceptText) {
    if (!conceptText || typeof conceptText !== "string" || conceptText.trim() === "") {
      return "";
    }
    const rawLines = conceptText.split(/\r?\n/);
    let start = 0;
    let end = rawLines.length - 1;
    while (start <= end && rawLines[start].trim() === "") start += 1;
    while (end >= start && rawLines[end].trim() === "") end -= 1;
    if (start > end) return "";

    const blocks = [];
    let prevWasGap = false;
    for (let i = start; i <= end; i += 1) {
      const line = rawLines[i];
      if (line.trim() === "") {
        if (!prevWasGap) {
          blocks.push('<div class="concept-gap" aria-hidden="true"></div>');
          prevWasGap = true;
        }
        continue;
      }
      prevWasGap = false;
      if (line.startsWith("・")) {
        blocks.push(`<p class="concept-bullet">${escapeHtml(line)}</p>`);
      } else {
        blocks.push(`<p class="concept-para">${escapeHtml(line)}</p>`);
      }
    }

    return `<div class="category-concept">${blocks.join("")}</div>`;
  }

  function renderTagsRow(tags, compact = false) {
    if (!Array.isArray(tags) || tags.length === 0) return "";
    const rowClass = compact ? "tag-row tag-row--compact" : "tag-row";
    const labelClass = compact ? "tag-label tag-label--sm" : "tag-label";
    return `
      <div class="${rowClass}">
        ${tags.map((t) => `<span class="${labelClass}">${escapeHtml(t)}</span>`).join("")}
      </div>
    `;
  }

  function renderClickableRecipeTags(recipe) {
    const tier1 = Array.isArray(recipe.tier1) ? recipe.tier1 : [];
    const tier2 = Array.isArray(recipe.tier2) ? recipe.tier2 : [];
    const extra = Array.isArray(recipe.categoryTags) ? recipe.categoryTags : [];

    const seen = new Set();
    const chips = [];

    tier1.forEach((tag) => {
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        chips.push({ tag, tier: "1" });
      }
    });
    tier2.forEach((tag) => {
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        chips.push({ tag, tier: "2" });
      }
    });
    extra.forEach((tag) => {
      if (tag && !seen.has(tag)) {
        seen.add(tag);
        chips.push({ tag, tier: isTier1Tag(tag) ? "1" : "2" });
      }
    });

    if (chips.length === 0) return "";

    return `
      <div class="tag-row detail-tags-row" aria-label="レシピタグ">
        ${chips
          .map(
            ({ tag, tier }) => `
              <button
                type="button"
                class="tag-label tag-label--btn"
                data-jump-recipe-tag="${escapeHtml(tag)}"
                data-jump-tier="${tier}"
                title="「${escapeHtml(tag)}」でレシピ一覧を絞り込む"
              >${escapeHtml(tag)}</button>
            `
          )
          .join("")}
      </div>
    `;
  }

  /* ---------- Home View (#/) ---------- */

  function getLatestPicks() {
    const picks = [];
    const maxTotal = 5;

    const recipes = getAllItemsByType("recipe");
    const hasRecipeDates = recipes.some(({ item }) => parseDateValue(item.date) !== -Infinity);
    const sortedRecipes = hasRecipeDates
      ? [...recipes].sort((a, b) => compareItemsByDateDesc(a.item, b.item))
      : [...recipes].reverse();

    const gear = getAllItemsByType("gear");
    const hasGearDates = gear.some(({ item }) => parseDateValue(item.date) !== -Infinity);
    const sortedGear = hasGearDates
      ? [...gear].sort((a, b) => compareItemsByDateDesc(a.item, b.item))
      : [...gear.filter((g) => g.item.featured), ...gear.filter((g) => !g.item.featured)];

    const recipeLimit = sortedGear.length > 0 ? 3 : maxTotal;
    sortedRecipes.slice(0, recipeLimit).forEach(({ cat, item }) => {
      const time = getRecipeTime(item);
      picks.push({
        cat,
        item,
        meta: [item.date, time, item.servings].filter(Boolean).join(" · ")
      });
    });

    sortedGear.slice(0, maxTotal - picks.length).forEach(({ cat, item }) => {
      picks.push({
        cat,
        item,
        meta: [item.date, item.brand, item.category].filter(Boolean).join(" · ")
      });
    });

    getVisibleCategories().forEach((cat) => {
      if (picks.length >= maxTotal) return;
      if (cat.type !== "recipe" && cat.type !== "gear") {
        const items = getItems(cat.id);
        if (items[0]) {
          const first = items[0];
          const meta =
            cat.type === "haul"
              ? [first.date, first.store, typeof first.totalPrice === "number" ? formatYen(first.totalPrice) : ""]
                  .filter(Boolean)
                  .join(" · ")
              : first.date || first.status || "";
          picks.push({
            cat,
            item: first,
            meta
          });
        }
      }
    });

    return picks
      .sort((a, b) => {
        const hasA = parseDateValue(a.item?.date) !== -Infinity;
        const hasB = parseDateValue(b.item?.date) !== -Infinity;
        if (hasA && hasB) return compareItemsByDateDesc(a.item, b.item);
        if (hasA !== hasB) return hasA ? -1 : 1;
        return 0;
      })
      .slice(0, maxTotal);
  }

  function renderHomeView() {
    const site = state.site || {};
    const avatarSrc = safeUrl(site.avatarPath || "./assets/avatar.svg");
    const instagramUrl = safeUrl(site.instagramUrl || "https://www.instagram.com/shu_dailyvlog/");
    const handle = site.handle || "@shu_dailyvlog";
    const title = site.siteTitle || "Shu Daily Note";
    const bio = (site.bio && site.bio.trim()) || DEFAULT_BIO;
    const bioDetailRaw = (site.bioDetail && site.bioDetail.trim()) || DEFAULT_BIO_DETAIL;
    const bioDetailLines = bioDetailRaw
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean)
      .map((line) => (line.startsWith("　") ? line : `　${line}`));
    const prNotice = (site.prNotice && site.prNotice.trim()) || DEFAULT_PR_NOTICE;

    const categoriesHtml = getVisibleCategories()
      .map((cat) => {
        const count = getItems(cat.id).length;
        return `
          <li class="category-list-item">
            <a href="#/category/${encodeURIComponent(cat.id)}" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-en">${escapeHtml(cat.label)}</span>
                ${cat.ja ? `<span class="category-ja">${escapeHtml(cat.ja)}</span>` : ""}
              </span>
              <span class="category-row-right">
                ${count > 0 ? `<span>${count}件</span>` : ""}
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `;
      })
      .join("");

    const latestPicks = getLatestPicks();
    const latestHtml = latestPicks
      .map(({ cat, item, meta }) => {
        const href = getItemUrlHash(cat, item);
        const sub = getItemSubtitle(item);
        return `
          <li class="latest-item">
            <a href="${escapeHtml(href)}" class="latest-row">
              <div class="latest-main">
                <div class="latest-meta">
                  <span class="latest-cat">${escapeHtml(cat.label)}</span>
                  ${meta ? `<span>${escapeHtml(meta)}</span>` : ""}
                </div>
                <div class="latest-title">${escapeHtml(getItemTitle(item))}</div>
                ${sub ? `<div class="latest-sub">${escapeHtml(sub)}</div>` : ""}
              </div>
              <span class="latest-arrow" aria-hidden="true">→</span>
            </a>
          </li>
        `;
      })
      .join("");

    const roadmapItems = Array.isArray(state.roadmap) ? state.roadmap : [];
    const testingItems = roadmapItems.filter((rm) => rm.kind === "testing" || rm.status === "試験中" || rm.status === "検証中");
    const plannedItems = roadmapItems.filter((rm) => rm.kind !== "testing" && rm.status !== "試験中" && rm.status !== "検証中");

    const renderRoadmapCard = (rm, isTesting) => {
      const statusText = rm.status || (isTesting ? "試験中" : "予定");
      const categoryBadge = rm.category
        ? `<span class="roadmap-cat">${escapeHtml(rm.category)}</span>`
        : "";
      const innerHtml = `
        <div class="roadmap-card-body">
          <div class="roadmap-card-head">
            <span class="roadmap-status ${isTesting ? "roadmap-status--testing" : ""}">${escapeHtml(statusText)}</span>
            ${categoryBadge}
            <span class="roadmap-title">${escapeHtml(rm.title || "")}</span>
          </div>
          ${rm.note ? `<p class="roadmap-note">${escapeHtml(rm.note)}</p>` : ""}
        </div>
        ${rm.href ? `<span class="roadmap-arrow" aria-hidden="true">→</span>` : ""}
      `;
      if (rm.href) {
        return `<li class="roadmap-item"><a href="${escapeHtml(rm.href)}" class="roadmap-card roadmap-card--link">${innerHtml}</a></li>`;
      }
      return `<li class="roadmap-item"><div class="roadmap-card">${innerHtml}</div></li>`;
    };

    const testingSectionHtml =
      testingItems.length > 0
        ? `
          <section class="home-section roadmap-section roadmap-section--testing" aria-labelledby="heading-staging-testing">
            <div class="roadmap-heading-row">
              <h2 id="heading-staging-testing" class="section-heading">試験中の機能・記事</h2>
              <span class="roadmap-sub-badge">試験環境限定（${testingItems.length}件）</span>
            </div>
            <ul class="roadmap-list">
              ${testingItems.map((rm) => renderRoadmapCard(rm, true)).join("")}
            </ul>
          </section>
        `
        : "";

    const plannedSectionHtml =
      plannedItems.length > 0
        ? `
          <section class="home-section roadmap-section" aria-labelledby="heading-roadmap">
            <div class="roadmap-heading-row">
              <h2 id="heading-roadmap" class="section-heading">実装予定メモ</h2>
              <span class="roadmap-sub-badge">今後の予定（${plannedItems.length}件）</span>
            </div>
            <ul class="roadmap-list">
              ${plannedItems.map((rm) => renderRoadmapCard(rm, false)).join("")}
            </ul>
          </section>
        `
        : "";

    els.appMain.innerHTML = `
      <section class="home-profile" aria-label="プロフィール">
        <div class="home-profile-top">
          <img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(title)}" class="avatar-img" width="56" height="56">
          <div class="home-title-wrap">
            <h1 class="home-title">${escapeHtml(title)}</h1>
          </div>
        </div>
        <p class="home-bio">${escapeHtml(bio)}</p>
        ${
          bioDetailLines.length > 0
            ? `<div class="home-bio-detail">${bioDetailLines.map((line) => `<p class="home-bio-detail-line">${escapeHtml(line)}</p>`).join("")}</div>`
            : ""
        }
        <p class="home-pr-notice">${escapeHtml(prNotice)}</p>
        <div class="home-handle-wrap">
          <a href="${escapeHtml(instagramUrl)}" target="_blank" rel="noopener noreferrer" class="home-handle">${escapeHtml(handle)} <span aria-hidden="true">↗</span></a>
        </div>
      </section>

      ${testingSectionHtml}

      <section class="home-section" aria-labelledby="heading-categories">
        <h2 id="heading-categories" class="section-heading">Categories</h2>
        <ul class="category-list">
          ${categoriesHtml}
        </ul>
      </section>

      <section class="home-section" aria-labelledby="heading-latest">
        <h2 id="heading-latest" class="section-heading">Latest</h2>
        <ul class="latest-list">
          ${latestHtml}
        </ul>
      </section>

      ${plannedSectionHtml}
    `;
  }

  /* ---------- Category List View (#/category/<id>) ---------- */

  function hasActiveRecipeFilters() {
    return (
      state.selectedTier1.size > 0 ||
      state.selectedTier2.size > 0 ||
      state.searchQuery.trim().length > 0
    );
  }

  function filterRecipeItems(items) {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = items.filter((item) => {
      const itemTagSet = new Set([
        ...(Array.isArray(item.tier1) ? item.tier1 : []),
        ...(Array.isArray(item.tier2) ? item.tier2 : []),
        ...(Array.isArray(item.categoryTags) ? item.categoryTags : [])
      ]);

      for (const tag of state.selectedTier1) {
        if (!itemTagSet.has(tag)) return false;
      }
      for (const tag of state.selectedTier2) {
        if (!itemTagSet.has(tag)) return false;
      }

      if (!q) return true;

      const ingredientsText = Array.isArray(item.ingredients)
        ? item.ingredients.map((i) => `${i.name || ""} ${i.product || ""}`).join(" ")
        : "";
      const fields = [
        item.title,
        item.subtitle,
        item.summary,
        item.tips,
        Array.from(itemTagSet).join(" "),
        ingredientsText
      ];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });
    return [...filtered].sort((a, b) => compareItemsByDate(a, b, state.recipeSortOrder));
  }

  function getSubTagsForCategory(cat, items) {
    const tags = new Set(["すべて"]);
    items.forEach((item) => {
      getItemCategoryTags(item, cat).forEach((t) => tags.add(t));
    });
    return Array.from(tags);
  }

  function getIngredientStore(item) {
    return item && item.store && String(item.store).trim()
      ? String(item.store).trim()
      : "その他";
  }

  function getIngredientFoodCategory(item) {
    if (item && item.foodCategory && String(item.foodCategory).trim()) {
      return String(item.foodCategory).trim();
    }
    if (item && item.category && String(item.category).trim()) {
      return String(item.category).trim();
    }
    return "その他";
  }

  function getPriorityRank(value, priorityOrder) {
    if (value === "その他") return priorityOrder.length;
    const idx = priorityOrder.indexOf(value);
    return idx !== -1 ? idx : priorityOrder.length - 1;
  }

  function compareByPriority(a, b, priorityOrder) {
    const rankDiff = getPriorityRank(a, priorityOrder) - getPriorityRank(b, priorityOrder);
    if (rankDiff !== 0) return rankDiff;
    if (a === b) return 0;
    return String(a).localeCompare(String(b), "ja");
  }

  function compareIngredientItems(a, b) {
    const storeDiff = compareByPriority(
      getIngredientStore(a),
      getIngredientStore(b),
      INGREDIENT_STORE_ORDER
    );
    if (storeDiff !== 0) return storeDiff;
    return compareByPriority(
      getIngredientFoodCategory(a),
      getIngredientFoodCategory(b),
      INGREDIENT_CATEGORY_ORDER
    );
  }

  function getRegisteredIngredientStores(items) {
    const set = new Set();
    (items || []).forEach((item) => {
      set.add(getIngredientStore(item));
    });
    return Array.from(set).sort((a, b) => compareByPriority(a, b, INGREDIENT_STORE_ORDER));
  }

  function getRegisteredIngredientCategories(items) {
    const set = new Set();
    (items || []).forEach((item) => {
      set.add(getIngredientFoodCategory(item));
    });
    return Array.from(set).sort((a, b) => compareByPriority(a, b, INGREDIENT_CATEGORY_ORDER));
  }

  function hasActiveIngredientFilters() {
    return (
      state.selectedIngredientStores.size > 0 ||
      state.selectedIngredientCategories.size > 0 ||
      state.searchQuery.trim().length > 0
    );
  }

  function filterIngredientItems(items) {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = (items || []).filter((item) => {
      const store = getIngredientStore(item);
      const foodCategory = getIngredientFoodCategory(item);

      if (state.selectedIngredientStores.size > 0 && !state.selectedIngredientStores.has(store)) {
        return false;
      }
      if (
        state.selectedIngredientCategories.size > 0 &&
        !state.selectedIngredientCategories.has(foodCategory)
      ) {
        return false;
      }
      if (!q) return true;

      const fields = [item.title, item.name, store, foodCategory, item.summary];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });

    return [...filtered].sort(compareIngredientItems);
  }

  function filterHaulItems(items) {
    const q = state.searchQuery.trim().toLowerCase();
    const filtered = (items || []).filter((item) => {
      if (!q) return true;
      const sectionText = (Array.isArray(item.sections) ? item.sections : [])
        .map((sec) => {
          const productsText = (Array.isArray(sec.items) ? sec.items : [])
            .map((p) => `${p.brand || ""} ${p.name || ""} ${p.memo || ""}`)
            .join(" ");
          return `${sec.heading || ""} ${sec.note || ""} ${productsText}`;
        })
        .join(" ");
      const fields = [
        item.title,
        item.subtitle,
        item.store,
        item.intro,
        item.summaryNote,
        Array.isArray(item.tags) ? item.tags.join(" ") : "",
        sectionText
      ];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });
    return [...filtered].sort((a, b) => compareItemsByDate(a, b, state.haulSortOrder));
  }

  function filterCategoryItems(cat, items) {
    if (cat.type === "recipe") {
      return filterRecipeItems(items);
    }
    if (cat.type === "ingredients") {
      return filterIngredientItems(items);
    }
    if (cat.type === "haul") {
      return filterHaulItems(items);
    }
    const q = state.searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const itemTags = getItemCategoryTags(item, cat);
      const tagOk = state.activeSubTag === "すべて" || itemTags.includes(state.activeSubTag);
      if (!tagOk) return false;
      if (!q) return true;

      const fields = [
        item.title,
        item.name,
        item.subtitle,
        item.summary,
        item.review,
        item.brand,
        item.category,
        item.subCategory,
        item.platform,
        itemTags.join(" ")
      ];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });
  }

  function renderRecipeListCard(cat, item) {
    const href = getItemUrlHash(cat, item);
    const title = getItemTitle(item);
    const cleanVlogDate =
      item.vlogDate && !/^https?:\/\//i.test(String(item.vlogDate).trim())
        ? String(item.vlogDate).trim()
        : "";
    const postDateLabel = item.date ? `投稿日：${item.date}` : "";
    const vlogDateLabel = cleanVlogDate ? `Vlog撮影日：${cleanVlogDate}` : "";
    const metaParts = [postDateLabel, vlogDateLabel].filter(Boolean);
    const displayTags = [
      ...(Array.isArray(item.tier1) ? item.tier1 : []),
      ...(Array.isArray(item.tier2) ? item.tier2 : [])
    ].slice(0, 4);

    return `
      <article class="recipe-row-card">
        <a href="${escapeHtml(href)}" class="recipe-row-link">
          ${renderRecipeDatePlate(item)}
          <div class="recipe-row-body">
            <h2 class="recipe-row-title">${escapeHtml(title)}</h2>
            ${
              metaParts.length > 0
                ? `<div class="recipe-row-meta">${metaParts.map((m) => `<span>${escapeHtml(m)}</span>`).join("")}</div>`
                : ""
            }
            ${renderTagsRow(displayTags, true)}
          </div>
          <span class="recipe-row-arrow" aria-hidden="true">→</span>
        </a>
      </article>
    `;
  }

  function parsePurchaseDateMs(dateStr) {
    if (!dateStr) return 0;
    const m = String(dateStr).trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})$/);
    if (!m) return 0;
    return Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  const IS_STAGING_ENV =
    Boolean(document.querySelector(".staging-banner")) ||
    window.location.pathname.includes("/staging/");

  const STAGING_ING_DEFAULT_GAS_URL =
    "https://script.google.com/macros/s/AKfycbyGVmMaH2zxZPnonEwN7VWciX3GFBbsCtO1yFWlWHzb3EMgWAjZSWCm_nMmrA2wFPuo/exec";
  const STAGING_ING_STORAGE_KEYS = {
    passcode: "shu_staging_ing_passcode",
    gasUrl: "shu_staging_ing_gas_url",
    editMode: "shu_staging_ing_edit_mode",
    previewMode: "shu_staging_ing_preview_mode",
  };
  const INGREDIENT_FREQUENCIES = ["★よく買う", "たまに買う", "お休み中"];

  const ingEditorState = {
    active: IS_STAGING_ENV && localStorage.getItem(STAGING_ING_STORAGE_KEYS.editMode) === "1",
    previewOnly: IS_STAGING_ENV && localStorage.getItem(STAGING_ING_STORAGE_KEYS.previewMode) === "1",
    savingIds: new Set(),
    dirtyIds: new Set(),
    bulkSaving: false,
  };

  function getStagingIngGasUrl() {
    const saved = (localStorage.getItem(STAGING_ING_STORAGE_KEYS.gasUrl) || "").trim();
    return saved || STAGING_ING_DEFAULT_GAS_URL;
  }

  function getStagingIngPasscode() {
    return (localStorage.getItem(STAGING_ING_STORAGE_KEYS.passcode) || "").trim();
  }

  function getIngredientFrequency(item) {
    const f = String(item?.frequency || "").trim();
    if (f === "★よく買う") return "★よく買う";
    if (f === "お休み中") return "お休み中";
    return "たまに買う";
  }

  function getIngredientFrequencyRank(freq) {
    if (freq === "★よく買う") return 1;
    if (freq === "お休み中") return 3;
    return 2;
  }

  function getIngredientLastBoughtDate(item) {
    return String(item?.lastBoughtDate || item?.lastPurchased || "").trim();
  }

  function formatDateSlashToIso(dateStr) {
    const m = String(dateStr || "").trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return "";
    return `${m[1]}-${String(Number(m[2])).padStart(2, "0")}-${String(Number(m[3])).padStart(2, "0")}`;
  }

  function formatDateIsoToSlash(dateStr) {
    const m = String(dateStr || "").trim().match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})/);
    if (!m) return String(dateStr || "").trim();
    return `${m[1]}/${String(Number(m[2])).padStart(2, "0")}/${String(Number(m[3])).padStart(2, "0")}`;
  }

  function getTodaySlashDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}/${m}/${d}`;
  }

  function sortIngredientsBySpec(items) {
    return (items || [])
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const ra = getIngredientFrequencyRank(getIngredientFrequency(a.item));
        const rb = getIngredientFrequencyRank(getIngredientFrequency(b.item));
        if (ra !== rb) return ra - rb;
        const da = parsePurchaseDateMs(getIngredientLastBoughtDate(a.item));
        const db = parsePurchaseDateMs(getIngredientLastBoughtDate(b.item));
        if (da !== db) return db - da;
        return a.idx - b.idx;
      })
      .map((e) => e.item);
  }

  function extractIngredientPriceSig(price, summary) {
    const pDigits = String(price || "").trim().replace(/[^\d]/g, "");
    if (pDigits) return pDigits;
    const matches = String(summary || "").trim().match(/[¥￥]\s*[\d,]+/g);
    if (matches && matches.length > 0) {
      return matches.map((m) => m.replace(/[^\d]/g, "")).join("|");
    }
    return "";
  }

  function normalizeIngredientMatchKey(store, title) {
    const norm = (v) =>
      String(v || "")
        .normalize("NFKC")
        .toLowerCase()
        .replace(/[\s　]+/g, "");
    return `${norm(store || "ザ・ビッグ")}::${norm(title)}`;
  }

  function getIngredientIdNum(id) {
    const s = String(id || "").trim();
    const m = s.match(/^ing-(\d+)$/);
    if (m) return Number(m[1]);
    const localMatch = s.match(/^ing-local-(\d+)$/);
    if (localMatch) return 1000000000 + Number(localMatch[1]);
    return 0;
  }

  function sortIngredientsByRegisteredOrder(items) {
    return (items || [])
      .map((item, idx) => ({ item, idx }))
      .sort((a, b) => {
        const ta = a.item && a.item.priceChanged === true && a.item.priceChangedAt
          ? Date.parse(a.item.priceChangedAt) || 0
          : 0;
        const tb = b.item && b.item.priceChanged === true && b.item.priceChangedAt
          ? Date.parse(b.item.priceChangedAt) || 0
          : 0;
        if (ta !== tb) return tb - ta;
        const na = getIngredientIdNum(a.item && a.item.id);
        const nb = getIngredientIdNum(b.item && b.item.id);
        if (na !== nb) return nb - na;
        return a.idx - b.idx;
      })
      .map((e) => e.item);
  }

  function getRecipeLookupMap() {
    const map = new Map();
    getItems("recipes").forEach((r) => {
      if (r && r.id) {
        map.set(String(r.id), getItemTitle(r));
      }
    });
    return map;
  }

  function renderIngredientsEditToolbar(defaultStore = "") {
    if (!IS_STAGING_ENV) return "";
    const storeAttr = escapeHtml(defaultStore || "");
    if (!ingEditorState.active) {
      return `
        <div class="ing-editor-bar">
          <button type="button" class="ing-editor-btn ing-editor-btn--primary" data-ing-edit-toggle="on">
            ✎ 編集モード
          </button>
          <span class="ing-editor-hint">スマホから頻度・食べ方を直接更新</span>
        </div>
      `;
    }
    const modeBadge = ingEditorState.previewOnly
      ? `<span class="ing-editor-badge ing-editor-badge--preview">プレビュー編集</span>`
      : `<span class="ing-editor-badge">✎ 編集モード ON</span>`;
    return `
      <div class="ing-editor-bar ing-editor-bar--active">
        <div class="ing-editor-bar-left">
          ${modeBadge}
          <button type="button" class="ing-editor-btn ing-editor-btn--accent" data-ing-add-open data-default-store="${storeAttr}">
            ＋ 商品を追加
          </button>
        </div>
        <div class="ing-editor-bar-right">
          <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-settings-open>⚙ 設定</button>
          <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-edit-toggle="off">終了</button>
        </div>
      </div>
    `;
  }

  function renderIngredientQuickEditor(item, recipeMap) {
    if (!IS_STAGING_ENV || !ingEditorState.active) return "";
    const id = String(item.id || "");
    const freq = getIngredientFrequency(item);
    const lastDateIso = formatDateSlashToIso(getIngredientLastBoughtDate(item));
    const cookingTip = String(item.cookingTip || "");
    const relatedIds = Array.isArray(item.relatedRecipeIds) ? item.relatedRecipeIds : [];
    const price = String(item.price || "");
    const summary = String(item.summary || "");
    const maker = String(item.maker || "");
    const isEdited = Boolean(item.edited === true);
    const isPriceChanged = Boolean(item.priceChanged === true);
    const isSaving = ingEditorState.savingIds.has(id) || ingEditorState.bulkSaving;

    const freqButtonsHtml = INGREDIENT_FREQUENCIES.map((opt) => {
      const isActive = freq === opt;
      return `
        <button
          type="button"
          class="ing-qe-freq-btn${isActive ? " is-active" : ""}${opt === "★よく買う" ? " is-star" : ""}"
          data-ing-qe-freq="${escapeHtml(opt)}"
          aria-pressed="${isActive ? "true" : "false"}"
        >${escapeHtml(opt)}</button>
      `;
    }).join("");

    const recipeOptionsHtml = Array.from(recipeMap.entries())
      .map(([rid, rtitle]) => `<option value="${escapeHtml(rid)}">${escapeHtml(rid)}：${escapeHtml(rtitle)}</option>`)
      .join("");

    const priceChangedRowHtml = isPriceChanged
      ? `
        <div class="ing-qe-edited-row">
          <span class="ing-qe-label">金額変更バッジ</span>
          <button
            type="button"
            class="ing-qe-price-toggle is-on"
            data-ing-qe-price-toggle
            aria-pressed="true"
          >金額変更（ON）</button>
          <input type="hidden" data-ing-qe-field="priceChanged" value="true">
        </div>
      `
      : `<input type="hidden" data-ing-qe-field="priceChanged" value="">`;

    return `
      <div class="ing-qe" data-ing-qe-card="${escapeHtml(id)}">
        <div class="ing-qe-edited-row">
          <span class="ing-qe-label">編集ステータス</span>
          <button
            type="button"
            class="ing-qe-edited-toggle${isEdited ? " is-on" : ""}"
            data-ing-qe-edited-toggle
            aria-pressed="${isEdited ? "true" : "false"}"
          >${isEdited ? "✓ 編集済み（ON）" : "未編集（OFF）"}</button>
          <input type="hidden" data-ing-qe-field="edited" value="${isEdited ? "true" : "false"}">
        </div>
        ${priceChangedRowHtml}

        <div class="ing-qe-row">
          <span class="ing-qe-label">購入頻度</span>
          <div class="ing-qe-freq-group" role="group" aria-label="購入頻度">
            ${freqButtonsHtml}
          </div>
          <input type="hidden" data-ing-qe-field="frequency" value="${escapeHtml(freq)}">
        </div>

        <div class="ing-qe-row ing-qe-row--date">
          <label class="ing-qe-label" for="ing-date-${escapeHtml(id)}">最終購入日</label>
          <div class="ing-qe-date-controls">
            <input
              id="ing-date-${escapeHtml(id)}"
              type="date"
              class="ing-qe-input ing-qe-input--date"
              data-ing-qe-field="lastBoughtDate"
              value="${escapeHtml(lastDateIso)}"
            >
            <button type="button" class="ing-qe-today-btn" data-ing-qe-today>今日買った</button>
          </div>
        </div>

        <div class="ing-qe-row">
          <label class="ing-qe-label" for="ing-tip-${escapeHtml(id)}">美味しい食べ方（任意）</label>
          <textarea
            id="ing-tip-${escapeHtml(id)}"
            class="ing-qe-textarea"
            rows="2"
            placeholder="例：ノンフライヤー200℃で8分焼くと外カリカリ"
            data-ing-qe-field="cookingTip"
          >${escapeHtml(cookingTip)}</textarea>
        </div>

        <div class="ing-qe-row">
          <label class="ing-qe-label" for="ing-rec-${escapeHtml(id)}">関連レシピID（カンマ区切り・任意）</label>
          <div class="ing-qe-recipe-controls">
            <input
              id="ing-rec-${escapeHtml(id)}"
              type="text"
              class="ing-qe-input"
              placeholder="例：recipe-40, recipe-46"
              data-ing-qe-field="relatedRecipeIds"
              value="${escapeHtml(relatedIds.join(", "))}"
            >
            <select class="ing-qe-select" data-ing-qe-recipe-picker aria-label="レシピから追加">
              <option value="">＋ レシピから選択</option>
              ${recipeOptionsHtml}
            </select>
          </div>
        </div>

        <details class="ing-qe-details">
          <summary class="ing-qe-details-summary">商品名・メーカー・価格・メモを編集</summary>
          <div class="ing-qe-details-body">
            <div class="ing-qe-row">
              <label class="ing-qe-label">商品名</label>
              <input type="text" class="ing-qe-input" data-ing-qe-field="title" value="${escapeHtml(getItemTitle(item))}" placeholder="例：トップバリュ もやし">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label">メーカー</label>
              <input type="text" class="ing-qe-input" data-ing-qe-field="maker" value="${escapeHtml(maker)}" placeholder="例：トップバリュ">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label">税込価格</label>
              <input type="text" class="ing-qe-input" data-ing-qe-field="price" value="${escapeHtml(price)}" placeholder="例：¥213">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label">一言メモ</label>
              <input type="text" class="ing-qe-input" data-ing-qe-field="summary" value="${escapeHtml(summary)}" placeholder="例：税抜¥197（税込目安¥212）">
            </div>
          </div>
        </details>

        <div class="ing-qe-footer">
          <button
            type="button"
            class="ing-qe-save-btn"
            data-ing-qe-save="${escapeHtml(id)}"
            ${isSaving ? "disabled" : ""}
          >${isSaving ? "保存中..." : "この1件だけ保存"}</button>
          <button
            type="button"
            class="ing-qe-hide-btn"
            data-ing-qe-visibility="${escapeHtml(id)}"
            data-target-hidden="true"
            ${isSaving ? "disabled" : ""}
          >この食材を非表示にする</button>
        </div>
      </div>
    `;
  }

  function isIngredientHidden(item) {
    return Boolean(item && item.hidden === true);
  }

  function renderHiddenIngredientCard(item) {
    const id = String(item.id || "");
    const title = getItemTitle(item);
    const foodCategory = getIngredientFoodCategory(item);
    const store = getIngredientStore(item);
    const summary = (item.summary && String(item.summary).trim()) || "";
    const isSaving = ingEditorState.savingIds.has(id);

    return `
      <article class="ing-card ing-card--hidden" data-ing-id="${escapeHtml(id)}">
        <div class="ing-card-meta">
          <span class="ing-hidden-badge">非表示中</span>
          <span class="tag-label tag-label--sm">${escapeHtml(store)}</span>
          <span class="ing-card-meta-sep" aria-hidden="true">·</span>
          <span class="tag-label tag-label--sm">${escapeHtml(foodCategory)}</span>
        </div>
        <div class="ing-card-head">
          <div class="ing-card-main">
            <h2 class="ing-card-title">${escapeHtml(title)}</h2>
          </div>
          <button
            type="button"
            class="ing-qe-unhide-btn"
            data-ing-qe-visibility="${escapeHtml(id)}"
            data-target-hidden="false"
            ${isSaving ? "disabled" : ""}
          >${isSaving ? "処理中..." : "再表示する"}</button>
        </div>
        ${summary ? `<p class="ing-card-summary">${escapeHtml(summary)}</p>` : ""}
      </article>
    `;
  }

  function renderIngredientCard(item, recipeMap = getRecipeLookupMap(), showStore = false) {
    const id = String(item.id || "");
    const title = getItemTitle(item);
    const maker = (item.maker && String(item.maker).trim()) || "";
    const store = getIngredientStore(item);
    const foodCategory = getIngredientFoodCategory(item);
    const price = (item.price && String(item.price).trim()) || "";
    const summary = (item.summary && String(item.summary).trim()) || "";
    const freq = getIngredientFrequency(item);
    const isEdited = Boolean(item.edited === true);
    const isPriceChanged = Boolean(item.priceChanged === true);
    const isDirty = IS_STAGING_ENV && ingEditorState.active && ingEditorState.dirtyIds.has(id);
    const cookingTip = (item.cookingTip && String(item.cookingTip).trim()) || "";
    const relatedIds = Array.isArray(item.relatedRecipeIds)
      ? item.relatedRecipeIds.map((v) => String(v || "").trim()).filter(Boolean)
      : [];
    const links = getItemLinks(item);

    const topBadgesHtml = `
      <div class="ing-card-meta">
        ${showStore && store ? `<span class="tag-label tag-label--sm">${escapeHtml(store)}</span>` : ""}
        ${maker ? `<span class="ing-card-maker">${escapeHtml(maker)}</span><span class="ing-card-meta-sep" aria-hidden="true">·</span>` : ""}
        <span class="tag-label tag-label--sm">${escapeHtml(foodCategory)}</span>
        ${freq === "★よく買う" ? `<span class="ing-freq-badge ing-freq-badge--star">★よく買う</span>` : ""}
        ${IS_STAGING_ENV && isPriceChanged ? `<span class="ing-price-changed-badge" data-ing-price-changed-badge>金額変更</span>` : ""}
        ${IS_STAGING_ENV && ingEditorState.active && isEdited ? `<span class="ing-edited-badge" data-ing-edited-badge>✓ 編集済み</span>` : ""}
        ${isDirty ? `<span class="ing-dirty-badge" data-ing-dirty-badge>未保存</span>` : ""}
      </div>
    `;

    const cookingTipHtml = cookingTip
      ? `
        <div class="ing-cooking-tip">
          <div class="ing-cooking-tip-label">美味しい食べ方</div>
          <p class="ing-cooking-tip-body">${escapeHtml(cookingTip).replace(/\n/g, "<br>")}</p>
        </div>
      `
      : "";

    const renderRecipeChip = (rid) => {
      const rtitle = recipeMap.get(rid) || rid;
      return `
        <a href="#/item/recipes/${encodeURIComponent(rid)}" class="ing-recipe-chip">
          <span class="ing-recipe-chip-text">${escapeHtml(rtitle)}</span>
          <span class="ing-recipe-chip-arrow" aria-hidden="true">→</span>
        </a>
      `;
    };

    const VISIBLE_RECIPE_LIMIT = 3;
    const primaryRecipeIds = relatedIds.slice(0, VISIBLE_RECIPE_LIMIT);
    const extraRecipeIds = relatedIds.slice(VISIBLE_RECIPE_LIMIT);

    const recipeChipsHtml =
      relatedIds.length > 0
        ? `
          <div class="ing-related-recipes">
            <div class="ing-related-recipes-label">この食材のレシピ</div>
            <div class="ing-related-recipes-list">
              ${primaryRecipeIds.map(renderRecipeChip).join("")}
            </div>
            ${
              extraRecipeIds.length > 0
                ? `
                  <details class="ing-related-more">
                    <summary class="ing-related-more-summary">ほか ${extraRecipeIds.length}件のレシピを見る</summary>
                    <div class="ing-related-more-list">
                      ${extraRecipeIds.map(renderRecipeChip).join("")}
                    </div>
                  </details>
                `
                : ""
            }
          </div>
        `
        : "";

    const cardFreqClass =
      freq === "★よく買う"
        ? " ing-card--favorite"
        : freq === "お休み中"
          ? " ing-card--resting"
          : "";

    const imgSrc = resolveImageSrc(item.image, "ingredients");
    const thumbHtml = imgSrc
      ? `<div class="ing-card-thumb"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(title)}" loading="lazy" onerror="this.parentElement.style.display='none';"></div>`
      : "";

    return `
      <article class="ing-card${cardFreqClass}${isDirty ? " ing-card--dirty" : ""}" data-ing-id="${escapeHtml(id)}">
        ${topBadgesHtml}
        <div class="ing-card-head${imgSrc ? " ing-card-head--with-thumb" : ""}">
          ${thumbHtml}
          <div class="ing-card-main">
            <h2 class="ing-card-title">${escapeHtml(title)}</h2>
            ${price ? `<div class="ing-card-price">${escapeHtml(price)}</div>` : ""}
            ${imgSrc && summary ? `<p class="ing-card-summary ing-card-summary--inline">${escapeHtml(summary)}</p>` : ""}
          </div>
        </div>
        ${!imgSrc && summary ? `<p class="ing-card-summary">${escapeHtml(summary)}</p>` : ""}
        ${cookingTipHtml}
        ${recipeChipsHtml}
        ${links.length > 0 ? `<div class="ing-card-actions ing-card-actions--bottom">${renderAffiliateButtons(links, true)}</div>` : ""}
        ${renderIngredientQuickEditor(item, recipeMap)}
      </article>
    `;
  }

  function renderBulkSaveBar() {
    if (!IS_STAGING_ENV || !ingEditorState.active) return "";
    const count = ingEditorState.dirtyIds.size;
    const isSaving = ingEditorState.bulkSaving;
    return `
      <div class="ing-bulk-save-bar" id="ing-bulk-save-bar">
        <span class="ing-bulk-save-status" id="ing-bulk-save-status">
          ${count > 0 ? `未保存の変更：${count}件` : "複数件編集してまとめて保存できます"}
        </span>
        <button
          type="button"
          class="ing-bulk-save-btn"
          id="ing-bulk-save-btn"
          data-ing-bulk-save
          ${count === 0 || isSaving ? "disabled" : ""}
        >${isSaving ? "一括保存中..." : `まとめて保存（${count}件）`}</button>
      </div>
    `;
  }

  function renderGroupedIngredientList(items, options = {}) {
    if (!Array.isArray(items) || items.length === 0) {
      return "";
    }
    const showStore = Boolean(options && options.showStore);
    const visibleItems = items.filter((it) => !isIngredientHidden(it));
    const hiddenItems = items.filter((it) => isIngredientHidden(it));
    const sorted = sortIngredientsBySpec(visibleItems);
    const recipeMap = getRecipeLookupMap();

    const groups = [
      {
        key: "favorite",
        label: "直近よく買っている定番",
        modClass: "ing-purchase-group--favorite",
        items: sorted.filter((it) => getIngredientFrequency(it) === "★よく買う"),
      },
      {
        key: "occasional",
        label: "たまに買うもの",
        modClass: "ing-purchase-group--occasional",
        items: sorted.filter((it) => getIngredientFrequency(it) === "たまに買う"),
      },
      {
        key: "resting",
        label: "お休み中・過去に買ったもの",
        modClass: "ing-purchase-group--older",
        items: sorted.filter((it) => getIngredientFrequency(it) === "お休み中"),
      },
    ];

    const blocks = groups
      .filter((g) => g.items.length > 0)
      .map(
        (g) => `
          <section class="ing-purchase-group ${g.modClass}" aria-label="${escapeHtml(g.label)}">
            <div class="ing-purchase-group-head">
              <h2 class="ing-purchase-group-title">
                <span class="ing-purchase-group-dot" aria-hidden="true"></span>
                <span>${escapeHtml(g.label)}</span>
              </h2>
              <span class="ing-purchase-group-count">${g.items.length}件</span>
            </div>
            <div class="ing-list">${g.items.map((item) => renderIngredientCard(item, recipeMap, showStore)).join("")}</div>
          </section>
        `
      );

    if (IS_STAGING_ENV && ingEditorState.active && hiddenItems.length > 0) {
      blocks.push(`
        <section class="ing-purchase-group ing-purchase-group--hidden" aria-label="非表示中の食材">
          <div class="ing-purchase-group-head">
            <h2 class="ing-purchase-group-title">
              <span class="ing-purchase-group-dot" aria-hidden="true"></span>
              <span>非表示中の食材（編集モードのみ表示）</span>
            </h2>
            <span class="ing-purchase-group-count">${hiddenItems.length}件</span>
          </div>
          <div class="ing-list">${hiddenItems.map((item) => renderHiddenIngredientCard(item)).join("")}</div>
        </section>
      `);
    }

    if (blocks.length === 0) {
      return `<div class="empty-state">表示中の食材がありません。</div>`;
    }

    return blocks.join("") + renderBulkSaveBar();
  }

  function renderIngredientsRegisteredList(items) {
    if (!IS_STAGING_ENV) return "";
    if (!Array.isArray(items) || items.length === 0) {
      return `<div class="empty-state">食材データがありません。</div>`;
    }
    const visibleItems = items.filter((it) => !isIngredientHidden(it));
    const hiddenItems = items.filter((it) => isIngredientHidden(it));
    const sorted = sortIngredientsByRegisteredOrder(visibleItems);
    const recipeMap = getRecipeLookupMap();

    let html = "";
    if (sorted.length > 0) {
      html += `<div class="ing-list">${sorted.map((item) => renderIngredientCard(item, recipeMap, true)).join("")}</div>`;
    } else {
      html += `<div class="empty-state">表示中の食材がありません。</div>`;
    }

    if (ingEditorState.active && hiddenItems.length > 0) {
      html += `
        <section class="ing-purchase-group ing-purchase-group--hidden" aria-label="非表示中の食材">
          <div class="ing-purchase-group-head">
            <h2 class="ing-purchase-group-title">
              <span class="ing-purchase-group-dot" aria-hidden="true"></span>
              <span>非表示中の食材（編集モードのみ表示）</span>
            </h2>
            <span class="ing-purchase-group-count">${hiddenItems.length}件</span>
          </div>
          <div class="ing-list">${hiddenItems.map((item) => renderHiddenIngredientCard(item)).join("")}</div>
        </section>
      `;
    }

    return html + renderBulkSaveBar();
  }

  function getHaulPreviewItems(haul, limit = 4) {
    const items = [];
    (Array.isArray(haul?.sections) ? haul.sections : []).forEach((sec) => {
      (Array.isArray(sec?.items) ? sec.items : []).forEach((p) => {
        const src = resolveImageSrc(p?.image, "ingredients");
        if (src && items.length < limit) {
          items.push({ src, alt: p.name || "" });
        }
      });
    });
    return items;
  }

  function getHaulCounts(haul) {
    const sectionItems = (Array.isArray(haul?.sections) ? haul.sections : []).flatMap((sec) =>
      Array.isArray(sec?.items) ? sec.items : []
    );
    const uniqueCount = Number.isFinite(Number(haul?.uniqueCount))
      ? Number(haul.uniqueCount)
      : sectionItems.length;
    const itemCount = Number.isFinite(Number(haul?.itemCount))
      ? Number(haul.itemCount)
      : uniqueCount;
    return { uniqueCount, itemCount };
  }

  function formatHaulCountLabel(haul) {
    const { uniqueCount, itemCount } = getHaulCounts(haul);
    if (itemCount !== uniqueCount) {
      return `${uniqueCount}品目（${itemCount}点）`;
    }
    return `${uniqueCount}品目`;
  }

  function renderHaulListCard(cat, item) {
    const href = getItemUrlHash(cat, item);
    const title = getItemTitle(item);
    const dateLabel = (item.date && String(item.date).trim()) || "—";
    const previewItems = getHaulPreviewItems(item, 4);
    const countText = formatHaulCountLabel(item);
    const totalText = typeof item.totalPrice === "number" ? `合計 ${formatYen(item.totalPrice)}` : "";
    const metaParts = [item.store, countText, totalText].filter(Boolean);

    return `
      <article class="haul-list-card">
        <a href="${escapeHtml(href)}" class="haul-list-link">
          <div class="haul-date-plate" aria-hidden="true">
            <span class="haul-date-kicker">SHOPPING</span>
            <span class="haul-date-value">${escapeHtml(dateLabel)}</span>
          </div>
          <div class="haul-list-body">
            <h2 class="haul-list-title">${escapeHtml(title)}</h2>
            ${item.subtitle ? `<p class="haul-list-subtitle">${escapeHtml(item.subtitle)}</p>` : ""}
            ${
              metaParts.length > 0
                ? `<div class="haul-list-meta">${metaParts.map((m) => `<span>${escapeHtml(m)}</span>`).join("")}</div>`
                : ""
            }
            ${
              previewItems.length > 0
                ? `<div class="haul-preview-strip" aria-label="購入商品のプレビュー">${previewItems
                    .map(
                      (p) =>
                        `<span class="haul-preview-thumb"><img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt)}" loading="lazy" onerror="this.parentElement.style.display='none';"></span>`
                    )
                    .join("")}</div>`
                : ""
            }
            ${renderTagsRow(item.tags, true)}
          </div>
          <span class="haul-list-arrow" aria-hidden="true">→</span>
        </a>
      </article>
    `;
  }

  function renderCategoryItemCard(cat, item) {
    if (cat.type === "recipe") {
      return renderRecipeListCard(cat, item);
    }
    if (cat.type === "ingredients") {
      return renderIngredientCard(item);
    }
    if (cat.type === "haul") {
      return renderHaulListCard(cat, item);
    }

    const href = getItemUrlHash(cat, item);
    const title = getItemTitle(item);
    const summary = getItemSubtitle(item);
    const tags = getItemCategoryTags(item, cat);
    const folder = cat.type === "gear" ? "gear" : "";
    const links = getItemLinks(item);

    let metaHtml = "";
    if (cat.type === "gear") {
      const gearTagLabel = item.subCategory || item.category || "";
      metaHtml = `
        ${item.brand ? `<span class="item-kicker">${escapeHtml(item.brand)}</span>` : ""}
        ${gearTagLabel ? `<span>${escapeHtml(gearTagLabel)}</span>` : ""}
      `;
    } else if (cat.type === "app") {
      metaHtml = `
        ${item.platform ? `<span class="item-kicker">${escapeHtml(item.platform)}</span>` : ""}
        ${item.status ? `<span>${escapeHtml(item.status)}</span>` : ""}
      `;
    } else {
      metaHtml = [item.kicker, item.date, item.status]
        .filter(Boolean)
        .map((v) => `<span>${escapeHtml(v)}</span>`)
        .join("");
    }

    const isGear = cat.type === "gear";
    const gearHasDetail = isGear ? hasGearDetailContent(item) : true;
    const mediaClass = isGear ? "item-card-media item-card-media--square" : "item-card-media";

    let footerHtml = "";
    if (isGear) {
      if (links.length > 0 || gearHasDetail) {
        footerHtml = `
          <div class="item-card-footer">
            ${links.length > 0 ? `<div class="item-actions">${renderAffiliateButtons(links)}</div>` : "<div></div>"}
            ${gearHasDetail ? `<a href="${escapeHtml(href)}" class="text-link-arrow">詳細を見る <span aria-hidden="true">→</span></a>` : ""}
          </div>
        `;
      }
    } else {
      footerHtml = `
        <div class="item-card-footer">
          <div>${renderTagsRow(tags)}</div>
          <a href="${escapeHtml(href)}" class="text-link-arrow">開く <span aria-hidden="true">→</span></a>
        </div>
      `;
    }

    const titleHtml =
      !isGear || gearHasDetail
        ? `<a href="${escapeHtml(href)}">${escapeHtml(title)}</a>`
        : escapeHtml(title);

    const mediaHtml = renderOptionalImage(item, title, mediaClass, folder);
    const linkedMediaHtml =
      mediaHtml && (!isGear || gearHasDetail)
        ? `<a href="${escapeHtml(href)}" class="item-card-media-link" aria-label="${escapeHtml(title)}">${mediaHtml}</a>`
        : mediaHtml;

    return `
      <article class="item-card">
        ${linkedMediaHtml}
        <div class="item-card-body">
          ${metaHtml ? `<div class="item-meta-row">${metaHtml}</div>` : ""}
          <h2 class="item-title">
            ${titleHtml}
          </h2>
          ${summary ? `<p class="item-summary">${escapeHtml(summary)}</p>` : ""}
          ${footerHtml}
        </div>
      </article>
    `;
  }

  function buildRecipeFilterControlsHtml(allCount, filteredCount) {
    const tier1List = state.filters.tier1 || [];
    const tier2Groups = state.filters.tier2Groups || [];
    const isAllSelected = state.selectedTier1.size === 0 && state.selectedTier2.size === 0;
    const tier2Count = state.selectedTier2.size;
    const tier2ToggleLabel =
      tier2Count > 0
        ? `食材・ジャンルでさらに絞り込む (${tier2Count})`
        : "食材・ジャンルでさらに絞り込む";
    const tier2Arrow = state.tier2Open ? "▴" : "▾";
    const hasFilter = hasActiveRecipeFilters();

    const tier1ChipsHtml = [
      `<button type="button" class="chip ${isAllSelected ? "is-active" : ""}" data-recipe-clear-all>すべて</button>`,
      ...tier1List.map((tag) => {
        const activeClass = state.selectedTier1.has(tag) ? "is-active" : "";
        return `<button type="button" class="chip ${activeClass}" data-tier1-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
      })
    ].join("");

    const tier2GroupsHtml = tier2Groups
      .map((grp) => {
        const chips = (grp.items || [])
          .map((tag) => {
            const activeClass = state.selectedTier2.has(tag) ? "is-active" : "";
            return `<button type="button" class="chip chip--sm ${activeClass}" data-tier2-tag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
          })
          .join("");
        return `
          <div class="tier2-group">
            <div class="tier2-group-label">${escapeHtml(grp.group)}</div>
            <div class="tier2-group-chips">${chips}</div>
          </div>
        `;
      })
      .join("");

    return `
      <section class="filter-controls" aria-label="検索と絞り込み">
        <div class="search-wrap">
          <input
            type="search"
            id="cat-search-input"
            class="search-input"
            placeholder="料理名・材料で絞り込む"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
            aria-label="キーワード検索"
          >
          <button type="button" id="cat-search-clear" class="search-clear" aria-label="検索をクリア" ${state.searchQuery ? "" : "hidden"}>×</button>
        </div>

        <div id="recipe-tier1-bar" class="subtag-bar">${tier1ChipsHtml}</div>

        ${
          tier2Groups.length > 0
            ? `
              <div class="tier2-wrap">
                <button
                  type="button"
                  id="tier2-toggle"
                  class="tier2-toggle ${tier2Count > 0 ? "has-selection" : ""}"
                  aria-expanded="${state.tier2Open ? "true" : "false"}"
                  aria-controls="tier2-panel"
                >
                  <span id="tier2-toggle-text">${escapeHtml(tier2ToggleLabel)}</span>
                  <span id="tier2-toggle-arrow" aria-hidden="true">${tier2Arrow}</span>
                </button>
                <div id="tier2-panel" class="tier2-panel" ${state.tier2Open ? "" : "hidden"}>
                  ${tier2GroupsHtml}
                </div>
              </div>
            `
            : ""
        }

        <div class="filter-status-row">
          <div class="filter-status-left">
            <span id="filter-count-text" class="filter-count-text">${allCount}品中 ${filteredCount}件</span>
            <div class="sort-toggle" role="group" aria-label="投稿日付の並び順">
              <button
                type="button"
                class="sort-btn ${state.recipeSortOrder === "desc" ? "is-active" : ""}"
                data-recipe-sort="desc"
                aria-pressed="${state.recipeSortOrder === "desc" ? "true" : "false"}"
              >新しい順</button>
              <button
                type="button"
                class="sort-btn ${state.recipeSortOrder === "asc" ? "is-active" : ""}"
                data-recipe-sort="asc"
                aria-pressed="${state.recipeSortOrder === "asc" ? "true" : "false"}"
              >古い順</button>
            </div>
          </div>
          <button type="button" id="filter-reset-btn" class="btn-minimal btn-minimal--sm" ${hasFilter ? "" : "hidden"}>条件をクリア</button>
        </div>
      </section>
    `;
  }

  function buildIngredientFilterControlsHtml(allItems, filteredCount) {
    const stores = getRegisteredIngredientStores(allItems);
    const categories = getRegisteredIngredientCategories(allItems);
    const isAllSelected =
      state.selectedIngredientStores.size === 0 && state.selectedIngredientCategories.size === 0;
    const hasFilter = hasActiveIngredientFilters();

    const storeChipsHtml = [
      `<button type="button" class="chip ${isAllSelected ? "is-active" : ""}" data-ing-clear-all aria-pressed="${isAllSelected ? "true" : "false"}">すべて</button>`,
      ...stores.map((store) => {
        const isActive = state.selectedIngredientStores.has(store);
        return `<button type="button" class="chip ${isActive ? "is-active" : ""}" data-ing-store="${escapeHtml(store)}" aria-pressed="${isActive ? "true" : "false"}">${escapeHtml(store)}</button>`;
      })
    ].join("");

    const categoryChipsHtml = categories
      .map((catName) => {
        const isActive = state.selectedIngredientCategories.has(catName);
        return `<button type="button" class="chip chip--sm ${isActive ? "is-active" : ""}" data-ing-category="${escapeHtml(catName)}" aria-pressed="${isActive ? "true" : "false"}">${escapeHtml(catName)}</button>`;
      })
      .join("");

    return `
      <section class="filter-controls" aria-label="検索と絞り込み">
        <div class="search-wrap">
          <input
            type="search"
            id="cat-search-input"
            class="search-input"
            placeholder="食材名・スーパー・カテゴリー・メモで絞り込む"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
            aria-label="キーワード検索"
          >
          <button type="button" id="cat-search-clear" class="search-clear" aria-label="検索をクリア" ${state.searchQuery ? "" : "hidden"}>×</button>
        </div>

        <div class="ing-filter-tiers">
          <div class="ing-filter-group">
            <div class="ing-filter-label">スーパー</div>
            <div id="ing-store-bar" class="subtag-bar">${storeChipsHtml}</div>
          </div>
          ${
            categories.length > 0
              ? `
                <div class="ing-filter-group">
                  <div class="ing-filter-label">カテゴリー</div>
                  <div id="ing-category-bar" class="subtag-bar">${categoryChipsHtml}</div>
                </div>
              `
              : ""
          }
        </div>

        <div class="filter-status-row">
          <div class="filter-status-left">
            <span id="filter-count-text" class="filter-count-text">全${allItems.length}件中 ${filteredCount}件</span>
          </div>
          <button type="button" id="filter-reset-btn" class="btn-minimal btn-minimal--sm" ${hasFilter ? "" : "hidden"}>条件をクリア</button>
        </div>
      </section>
    `;
  }

  function buildHaulFilterControlsHtml(allCount, filteredCount) {
    const hasFilter = state.searchQuery.trim().length > 0;
    return `
      <section class="filter-controls" aria-label="検索と並び替え">
        <div class="search-wrap">
          <input
            type="search"
            id="cat-search-input"
            class="search-input"
            placeholder="店舗・商品名・キーワードで絞り込む"
            value="${escapeHtml(state.searchQuery)}"
            autocomplete="off"
            aria-label="キーワード検索"
          >
          <button type="button" id="cat-search-clear" class="search-clear" aria-label="検索をクリア" ${state.searchQuery ? "" : "hidden"}>×</button>
        </div>

        <div class="filter-status-row">
          <div class="filter-status-left">
            <span id="filter-count-text" class="filter-count-text">全${allCount}件中 ${filteredCount}件</span>
            <div class="sort-toggle" role="group" aria-label="購入日付の並び順">
              <button
                type="button"
                class="sort-btn ${state.haulSortOrder === "desc" ? "is-active" : ""}"
                data-haul-sort="desc"
                aria-pressed="${state.haulSortOrder === "desc" ? "true" : "false"}"
              >新しい順</button>
              <button
                type="button"
                class="sort-btn ${state.haulSortOrder === "asc" ? "is-active" : ""}"
                data-haul-sort="asc"
                aria-pressed="${state.haulSortOrder === "asc" ? "true" : "false"}"
              >古い順</button>
            </div>
          </div>
          <button type="button" id="filter-reset-btn" class="btn-minimal btn-minimal--sm" ${hasFilter ? "" : "hidden"}>条件をクリア</button>
        </div>
      </section>
    `;
  }

  function getGearCategoryName(item) {
    return item && item.category && String(item.category).trim()
      ? String(item.category).trim()
      : "その他";
  }

  function getGearCategoryGroups(items) {
    const counts = new Map();
    (items || []).forEach((item) => {
      const name = getGearCategoryName(item);
      counts.set(name, (counts.get(name) || 0) + 1);
    });
    return Array.from(counts.entries()).map(([name, count]) => ({ name, count }));
  }

  function getGearScopedItems(items, subCategory) {
    if (!subCategory || subCategory === "all") {
      return items || [];
    }
    return (items || []).filter((item) => getGearCategoryName(item) === subCategory);
  }

  function renderGearCategoryIndexView(cat) {
    const allItems = getItems(cat.id);
    const groups = getGearCategoryGroups(allItems);

    const rowsHtml = groups
      .map((grp) => {
        const href = `#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(grp.name)}`;
        return `
          <li class="category-list-item">
            <a href="${escapeHtml(href)}" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">${escapeHtml(grp.name)}</span>
              </span>
              <span class="category-row-right">
                <span>${grp.count}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `;
      })
      .join("");

    const allRowHtml =
      allItems.length > 0
        ? `
          <li class="category-list-item category-list-item--all">
            <a href="#/category/${encodeURIComponent(cat.id)}/all" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">すべて表示</span>
              </span>
              <span class="category-row-right">
                <span>全${allItems.length}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `
        : "";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/" class="text-link-arrow"><span aria-hidden="true">←</span> Home</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(cat.label)}</h1>
          <span class="page-count">${allItems.length}件</span>
        </div>
        ${cat.ja ? `<p class="page-subtitle">${escapeHtml(cat.ja)}</p>` : ""}
        ${renderCategoryConcept(cat.concept)}
      </header>

      <section aria-labelledby="gear-cat-heading">
        <h2 id="gear-cat-heading" class="section-heading">Categories</h2>
        ${
          allItems.length > 0
            ? `<ul class="category-list">${rowsHtml}${allRowHtml}</ul>`
            : `<div class="empty-state">近日公開予定です。準備が整い次第、使用している道具を掲載します。</div>`
        }
      </section>
    `;
  }

  function renderIngredientsStoreIndexView(cat) {
    const allItems = getItems(cat.id);
    const visibleItems = allItems.filter((item) => !isIngredientHidden(item));
    const storeCounts = new Map();
    const foodCatCounts = new Map();
    visibleItems.forEach((item) => {
      const store = getIngredientStore(item);
      storeCounts.set(store, (storeCounts.get(store) || 0) + 1);
      const fc = getIngredientFoodCategory(item);
      foodCatCounts.set(fc, (foodCatCounts.get(fc) || 0) + 1);
    });

    const orderedStores = Array.from(storeCounts.keys()).sort((a, b) => {
      const ia = INGREDIENT_STORE_ORDER.indexOf(a);
      const ib = INGREDIENT_STORE_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "ja");
    });

    const orderedFoodCats = Array.from(foodCatCounts.keys()).sort((a, b) => {
      const ia = INGREDIENT_CATEGORY_ORDER.indexOf(a);
      const ib = INGREDIENT_CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "ja");
    });

    const allRowHtml =
      visibleItems.length > 0
        ? `
          <li class="category-list-item category-list-item--all">
            <a href="#/category/${encodeURIComponent(cat.id)}/all" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">すべて</span>
                <span class="category-ja">絞り込み検索</span>
              </span>
              <span class="category-row-right">
                <span>全${visibleItems.length}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `
        : "";

    const storeRowsHtml = orderedStores
      .map((store) => {
        const count = storeCounts.get(store) || 0;
        return `
          <li class="category-list-item">
            <a href="#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(store)}" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">${escapeHtml(store)}</span>
              </span>
              <span class="category-row-right">
                <span>${count}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `;
      })
      .join("");

    const sceneCatSet = new Set(INGREDIENT_SCENE_CATEGORIES);
    const regularFoodCats = orderedFoodCats.filter((fc) => !sceneCatSet.has(fc));
    const sceneFoodCats = orderedFoodCats.filter((fc) => sceneCatSet.has(fc));

    const renderFoodCatRow = (fc) => {
      const count = foodCatCounts.get(fc) || 0;
      return `
        <li class="category-list-item">
          <a href="#/category/${encodeURIComponent(cat.id)}/food/${encodeURIComponent(fc)}" class="category-row">
            <span class="category-row-left">
              <span class="selvedge-dot" aria-hidden="true"></span>
              <span class="category-name-ja">${escapeHtml(fc)}</span>
            </span>
            <span class="category-row-right">
              <span>${count}件</span>
              <span class="category-arrow" aria-hidden="true">→</span>
            </span>
          </a>
        </li>
      `;
    };

    const foodCatRowsHtml = regularFoodCats.map(renderFoodCatRow).join("");
    const sceneCatRowsHtml = sceneFoodCats.map(renderFoodCatRow).join("");

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/" class="text-link-arrow"><span aria-hidden="true">←</span> Home</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(cat.label)}</h1>
          <span class="page-count">${visibleItems.length}件</span>
        </div>
        ${cat.ja ? `<p class="page-subtitle">${escapeHtml(cat.ja)}</p>` : ""}
        ${renderCategoryConcept(cat.concept)}
      </header>

      <section aria-labelledby="ing-store-heading">
        <h2 id="ing-store-heading" class="section-heading">スーパー別・絞り込み検索</h2>
        ${
          visibleItems.length > 0
            ? `<ul class="category-list">${allRowHtml}${storeRowsHtml}</ul>`
            : `<div class="empty-state">食材データがありません。</div>`
        }
      </section>

      ${
        regularFoodCats.length > 0
          ? `
            <section aria-labelledby="ing-food-index-heading" style="margin-top: 28px;">
              <h2 id="ing-food-index-heading" class="section-heading">食材カテゴリー別・絞り込み検索</h2>
              <ul class="category-list">${foodCatRowsHtml}</ul>
            </section>
          `
          : ""
      }

      ${
        sceneFoodCats.length > 0
          ? `
            <section aria-labelledby="ing-scene-index-heading" style="margin-top: 28px;">
              <h2 id="ing-scene-index-heading" class="section-heading">シーン別・絞り込み検索</h2>
              <ul class="category-list">${sceneCatRowsHtml}</ul>
            </section>
          `
          : ""
      }

      ${
        IS_STAGING_ENV && allItems.length > 0
          ? `
            <section class="ing-registered-all-section" aria-labelledby="ing-registered-all-heading">
              <div class="ing-registered-all-head">
                <h2 id="ing-registered-all-heading" class="section-heading">すべての食材（登録順）</h2>
                <span class="ing-registered-all-count">全${visibleItems.length}件</span>
              </div>
              <p class="ing-registered-all-note">新しい登録・金額変更があった商品ほど上に表示されます（試験環境のみ）</p>
              ${renderIngredientsEditToolbar("")}
              ${renderIngredientsRegisteredList(allItems)}
            </section>
          `
          : ""
      }
    `;
  }

  function renderIngredientsFoodCategoryIndexView(cat, storeName) {
    const allItems = getItems(cat.id);
    const storeItems = allItems.filter((item) => getIngredientStore(item) === storeName);
    const storeVisibleItems = storeItems.filter((item) => !isIngredientHidden(item));
    const foodCatCounts = new Map();
    storeVisibleItems.forEach((item) => {
      const fc = getIngredientFoodCategory(item);
      foodCatCounts.set(fc, (foodCatCounts.get(fc) || 0) + 1);
    });

    const orderedFoodCats = Array.from(foodCatCounts.keys()).sort((a, b) => {
      const ia = INGREDIENT_CATEGORY_ORDER.indexOf(a);
      const ib = INGREDIENT_CATEGORY_ORDER.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b, "ja");
    });

    const foodCatRowsHtml = orderedFoodCats
      .map((fc) => {
        const count = foodCatCounts.get(fc) || 0;
        return `
          <li class="category-list-item">
            <a href="#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(storeName)}/${encodeURIComponent(fc)}" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">${escapeHtml(fc)}</span>
              </span>
              <span class="category-row-right">
                <span>${count}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `;
      })
      .join("");

    const storeAllRowHtml =
      storeVisibleItems.length > 0
        ? `
          <li class="category-list-item category-list-item--all">
            <a href="#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(storeName)}/all" class="category-row">
              <span class="category-row-left">
                <span class="selvedge-dot" aria-hidden="true"></span>
                <span class="category-name-ja">${escapeHtml(storeName)}のすべてを表示</span>
              </span>
              <span class="category-row-right">
                <span>全${storeVisibleItems.length}件</span>
                <span class="category-arrow" aria-hidden="true">→</span>
              </span>
            </a>
          </li>
        `
        : "";

    const storeCardsHtml =
      storeItems.length > 0
        ? renderGroupedIngredientList(storeItems)
        : "";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/category/${encodeURIComponent(cat.id)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(cat.ja || cat.label)}</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(storeName)}</h1>
          <span class="page-count">${storeVisibleItems.length}件</span>
        </div>
        <p class="page-subtitle">${escapeHtml(cat.ja || cat.label)}｜カテゴリー別・頻度順</p>
      </header>

      ${renderIngredientsEditToolbar(storeName)}

      <section aria-labelledby="ing-foodcat-heading">
        <h2 id="ing-foodcat-heading" class="section-heading">食材カテゴリー</h2>
        ${
          storeVisibleItems.length > 0
            ? `<ul class="category-list">${foodCatRowsHtml}${storeAllRowHtml}</ul>`
            : `<div class="empty-state">該当する店舗の食材がありません。</div>`
        }
      </section>

      ${
        storeItems.length > 0
          ? `
            <section class="ing-store-all-section" aria-label="${escapeHtml(storeName)}の商品一覧">
              <div id="cat-results">
                ${storeCardsHtml}
              </div>
            </section>
          `
          : ""
      }
    `;
  }

  function renderIngredientsScopedListView(cat, storeName, foodCatName) {
    const allItems = getItems(cat.id);
    const storeItems = allItems.filter((item) => getIngredientStore(item) === storeName);
    const isAllInStore = foodCatName === "all";
    const scopedItems = isAllInStore
      ? storeItems
      : storeItems.filter((item) => getIngredientFoodCategory(item) === foodCatName);
    const scopedVisibleItems = scopedItems.filter((item) => !isIngredientHidden(item));

    const displayTitle = isAllInStore ? `${storeName}（すべて）` : foodCatName;
    const cardsHtml =
      scopedItems.length > 0
        ? renderGroupedIngredientList(scopedItems)
        : `<div class="empty-state">該当する食材がありません。</div>`;

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(storeName)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(storeName)}</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(displayTitle)}</h1>
          <span class="page-count">${scopedVisibleItems.length}件</span>
        </div>
        <p class="page-subtitle">${escapeHtml(storeName)}｜${escapeHtml(cat.ja || cat.label)}</p>
      </header>

      ${renderIngredientsEditToolbar(storeName)}

      <div id="cat-results">
        ${cardsHtml}
      </div>
    `;

    if (state.pendingFocusIngId) {
      const targetId = state.pendingFocusIngId;
      state.pendingFocusIngId = "";
      requestAnimationFrame(() => {
        const cardEl = els.appMain.querySelector(`.ing-card[data-ing-id="${CSS.escape(targetId)}"]`);
        if (cardEl) {
          cardEl.scrollIntoView({ behavior: "smooth", block: "center" });
          cardEl.classList.add("ing-card--focus-highlight");
          setTimeout(() => cardEl.classList.remove("ing-card--focus-highlight"), 2200);
        }
      });
    }
  }

  function renderIngredientsByFoodCategoryView(cat, foodCatName) {
    const allItems = getItems(cat.id);
    const scopedItems = allItems.filter((item) => getIngredientFoodCategory(item) === foodCatName);
    const scopedVisibleItems = scopedItems.filter((item) => !isIngredientHidden(item));
    const cardsHtml =
      scopedItems.length > 0
        ? renderGroupedIngredientList(scopedItems, { showStore: true })
        : `<div class="empty-state">該当する食材がありません。</div>`;

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/category/${encodeURIComponent(cat.id)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(cat.ja || cat.label)}</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(foodCatName)}</h1>
          <span class="page-count">${scopedVisibleItems.length}件</span>
        </div>
        <p class="page-subtitle">${escapeHtml(cat.ja || cat.label)}｜全スーパー横断</p>
      </header>

      ${renderIngredientsEditToolbar("")}

      <div id="cat-results">
        ${cardsHtml}
      </div>
    `;
  }

  function renderCategoryView(catId, subCategory = null, subSubCategory = null) {
    const cat = getCategoryById(catId);
    if (!cat) {
      renderNotFound("指定されたカテゴリーが見つかりませんでした。");
      return;
    }
    if (!isCategoryVisible(cat)) {
      renderNotFound(`「${cat.ja || cat.label}」は現在準備中です。`);
      return;
    }

    if (cat.type === "gear" && !subCategory) {
      renderGearCategoryIndexView(cat);
      return;
    }

    if (cat.type === "ingredients") {
      if (!subCategory) {
        renderIngredientsStoreIndexView(cat);
        return;
      }
      if (subCategory === "food" && subSubCategory) {
        renderIngredientsByFoodCategoryView(cat, subSubCategory);
        return;
      }
      if (subCategory !== "all") {
        if (!subSubCategory) {
          renderIngredientsFoodCategoryIndexView(cat, subCategory);
          return;
        }
        renderIngredientsScopedListView(cat, subCategory, subSubCategory);
        return;
      }
    }

    const allItems = getItems(cat.id);

    if (cat.type === "gear") {
      const isAll = subCategory === "all";
      const scopedItems = getGearScopedItems(allItems, subCategory);
      const subCatCounts = new Map();
      scopedItems.forEach((item) => {
        const sub = item.subCategory && String(item.subCategory).trim();
        if (sub) {
          subCatCounts.set(sub, (subCatCounts.get(sub) || 0) + 1);
        }
      });
      const subCats = Array.from(subCatCounts.keys());
      if (state.activeSubTag !== "すべて" && !subCats.includes(state.activeSubTag)) {
        state.activeSubTag = "すべて";
      }

      const filtered = filterCategoryItems(cat, scopedItems);
      const displayTitle = isAll ? "すべて表示" : subCategory;
      const countLabel = `${filtered.length} / ${scopedItems.length}件`;

      const cardsHtml =
        scopedItems.length === 0
          ? `<div class="empty-state"><p>該当するカテゴリーの道具がありません。</p><a href="#/category/${encodeURIComponent(cat.id)}" class="btn-minimal">カテゴリー一覧へ戻る →</a></div>`
          : filtered.length > 0
            ? `<div class="item-list">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
            : `<div class="empty-state">該当する項目がありません。検索条件を変更してお試しください。</div>`;

      const subCatChipsHtml =
        subCats.length > 0
          ? [
              `<button type="button" class="chip ${state.activeSubTag === "すべて" ? "is-active" : ""}" data-subtag="すべて">すべて (${scopedItems.length})</button>`,
              ...subCats.map((sub) => {
                const activeClass = state.activeSubTag === sub ? "is-active" : "";
                return `<button type="button" class="chip ${activeClass}" data-subtag="${escapeHtml(sub)}">${escapeHtml(sub)} (${subCatCounts.get(sub)})</button>`;
              })
            ].join("")
          : "";

      const searchControlsHtml =
        scopedItems.length > 0
          ? `
            <section class="filter-controls" aria-label="検索と絞り込み">
              <div class="search-wrap">
                <input
                  type="search"
                  id="cat-search-input"
                  class="search-input"
                  placeholder="道具名・キーワードで絞り込む"
                  value="${escapeHtml(state.searchQuery)}"
                  autocomplete="off"
                  aria-label="キーワード検索"
                >
                <button type="button" id="cat-search-clear" class="search-clear" aria-label="検索をクリア" ${state.searchQuery ? "" : "hidden"}>×</button>
              </div>
              ${subCatChipsHtml ? `<div id="cat-subtag-bar" class="subtag-bar" aria-label="カテゴリー絞り込み">${subCatChipsHtml}</div>` : ""}
            </section>
          `
          : "";

      els.appMain.innerHTML = `
        <div class="page-topbar">
          <a href="#/category/${encodeURIComponent(cat.id)}" class="text-link-arrow"><span aria-hidden="true">←</span> カテゴリー一覧へ戻る</a>
        </div>

        <header class="page-header">
          <div class="detail-kicker">
            <span class="selvedge-dot" aria-hidden="true"></span>
            <span>${escapeHtml(cat.label)}</span>
          </div>
          <div class="page-title-row">
            <h1 class="page-title page-title--ja">${escapeHtml(displayTitle)}</h1>
            <span class="page-count">${escapeHtml(countLabel)}</span>
          </div>
          ${cat.ja ? `<p class="page-subtitle">${escapeHtml(cat.ja)}</p>` : ""}
        </header>

        ${searchControlsHtml}

        <div id="cat-results">
          ${cardsHtml}
        </div>
      `;
      return;
    }

    const filtered = filterCategoryItems(cat, allItems);
    const listClass =
      cat.type === "recipe"
        ? "recipe-list"
        : cat.type === "ingredients"
          ? "ing-list"
          : cat.type === "haul"
            ? "haul-list"
            : "item-list";

    const cardsHtml =
      filtered.length > 0
        ? cat.type === "ingredients"
          ? renderGroupedIngredientList(filtered, allItems)
          : `<div class="${listClass}">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
        : `<div class="empty-state">${
            cat.type === "ingredients"
              ? "該当する食材がありません。条件を変更してお試しください。"
              : cat.type === "haul"
                ? "該当する購入品記事がありません。条件を変更してお試しください。"
                : "該当する項目がありません。条件を変更してお試しください。"
          }</div>`;

    let filterControlsHtml = "";
    if (cat.type === "recipe") {
      filterControlsHtml = buildRecipeFilterControlsHtml(allItems.length, filtered.length);
    } else if (cat.type === "ingredients") {
      filterControlsHtml = buildIngredientFilterControlsHtml(allItems, filtered.length);
    } else if (cat.type === "haul") {
      filterControlsHtml = buildHaulFilterControlsHtml(allItems.length, filtered.length);
    } else {
      const subTags = getSubTagsForCategory(cat, allItems);
      if (!subTags.includes(state.activeSubTag)) {
        state.activeSubTag = "すべて";
      }
      const chipsHtml =
        subTags.length > 1
          ? subTags
              .map((tag) => {
                const activeClass = state.activeSubTag === tag ? "is-active" : "";
                return `<button type="button" class="chip ${activeClass}" data-subtag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
              })
              .join("")
          : "";
      filterControlsHtml = `
        <section class="filter-controls" aria-label="検索と絞り込み">
          <div class="search-wrap">
            <input
              type="search"
              id="cat-search-input"
              class="search-input"
              placeholder="キーワードで絞り込む"
              value="${escapeHtml(state.searchQuery)}"
              autocomplete="off"
              aria-label="キーワード検索"
            >
            <button type="button" id="cat-search-clear" class="search-clear" aria-label="検索をクリア" ${state.searchQuery ? "" : "hidden"}>×</button>
          </div>
          <div id="cat-subtag-bar" class="subtag-bar">${chipsHtml}</div>
        </section>
      `;
    }

    const countLabel =
      cat.type === "recipe"
        ? `${allItems.length}品中 ${filtered.length}件`
        : cat.type === "ingredients" || cat.type === "haul"
          ? `全${allItems.length}件中 ${filtered.length}件`
          : `${filtered.length} / ${allItems.length}件`;

    const isIngredientsAll = cat.type === "ingredients";
    const topbarHtml = isIngredientsAll
      ? `<a href="#/category/${encodeURIComponent(cat.id)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(cat.ja || cat.label)}</a>`
      : `<a href="#/" class="text-link-arrow"><span aria-hidden="true">←</span> Home</a>`;
    const headerTitle = isIngredientsAll ? "すべて" : cat.label;
    const headerSubtitle = isIngredientsAll
      ? `${cat.ja || cat.label}｜絞り込み検索`
      : cat.ja || "";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        ${topbarHtml}
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(headerTitle)}</h1>
          <span class="page-count">${escapeHtml(countLabel)}</span>
        </div>
        ${headerSubtitle ? `<p class="page-subtitle">${escapeHtml(headerSubtitle)}</p>` : ""}
        ${isIngredientsAll ? "" : renderCategoryConcept(cat.concept)}
      </header>

      ${isIngredientsAll ? renderIngredientsEditToolbar("") : ""}

      ${filterControlsHtml}

      <div id="cat-results">
        ${cardsHtml}
      </div>
    `;
  }

  function updateCategoryResultsInPlace(catId, subCategory = null) {
    const cat = getCategoryById(catId);
    if (!cat || !isCategoryVisible(cat)) return;
    const allItems = getItems(cat.id);
    const scopedItems = cat.type === "gear" ? getGearScopedItems(allItems, subCategory) : allItems;
    const filtered = filterCategoryItems(cat, scopedItems);

    const resultsEl = document.getElementById("cat-results");
    const countEl = document.querySelector(".page-count");
    const clearEl = document.getElementById("cat-search-clear");

    if (clearEl) {
      clearEl.hidden = state.searchQuery.length === 0;
    }

    if (cat.type === "recipe") {
      const countLabel = `${allItems.length}品中 ${filtered.length}件`;
      if (countEl) countEl.textContent = countLabel;

      const filterCountEl = document.getElementById("filter-count-text");
      if (filterCountEl) filterCountEl.textContent = countLabel;

      const resetBtn = document.getElementById("filter-reset-btn");
      if (resetBtn) resetBtn.hidden = !hasActiveRecipeFilters();

      document.querySelectorAll("[data-recipe-sort]").forEach((btn) => {
        const active = btn.getAttribute("data-recipe-sort") === state.recipeSortOrder;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      const isAllSelected = state.selectedTier1.size === 0 && state.selectedTier2.size === 0;
      const allBtn = document.querySelector("[data-recipe-clear-all]");
      if (allBtn) allBtn.classList.toggle("is-active", isAllSelected);

      document.querySelectorAll("[data-tier1-tag]").forEach((btn) => {
        btn.classList.toggle("is-active", state.selectedTier1.has(btn.getAttribute("data-tier1-tag")));
      });
      document.querySelectorAll("[data-tier2-tag]").forEach((btn) => {
        btn.classList.toggle("is-active", state.selectedTier2.has(btn.getAttribute("data-tier2-tag")));
      });

      const tier2Count = state.selectedTier2.size;
      const tier2Toggle = document.getElementById("tier2-toggle");
      const tier2ToggleText = document.getElementById("tier2-toggle-text");
      const tier2ToggleArrow = document.getElementById("tier2-toggle-arrow");
      const tier2Panel = document.getElementById("tier2-panel");

      if (tier2Toggle) {
        tier2Toggle.classList.toggle("has-selection", tier2Count > 0);
        tier2Toggle.setAttribute("aria-expanded", state.tier2Open ? "true" : "false");
      }
      if (tier2ToggleText) {
        tier2ToggleText.textContent =
          tier2Count > 0
            ? `食材・ジャンルでさらに絞り込む (${tier2Count})`
            : "食材・ジャンルでさらに絞り込む";
      }
      if (tier2ToggleArrow) {
        tier2ToggleArrow.textContent = state.tier2Open ? "▴" : "▾";
      }
      if (tier2Panel) {
        tier2Panel.hidden = !state.tier2Open;
      }

      if (resultsEl) {
        resultsEl.innerHTML =
          filtered.length > 0
            ? `<div class="recipe-list">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
            : `<div class="empty-state">該当するレシピがありません。条件を変更してお試しください。</div>`;
      }
      return;
    }

    if (cat.type === "ingredients") {
      const countLabel = `全${allItems.length}件中 ${filtered.length}件`;
      if (countEl) countEl.textContent = countLabel;

      const filterCountEl = document.getElementById("filter-count-text");
      if (filterCountEl) filterCountEl.textContent = countLabel;

      const resetBtn = document.getElementById("filter-reset-btn");
      if (resetBtn) resetBtn.hidden = !hasActiveIngredientFilters();

      const isAllSelected =
        state.selectedIngredientStores.size === 0 && state.selectedIngredientCategories.size === 0;
      const allBtn = document.querySelector("[data-ing-clear-all]");
      if (allBtn) {
        allBtn.classList.toggle("is-active", isAllSelected);
        allBtn.setAttribute("aria-pressed", isAllSelected ? "true" : "false");
      }

      document.querySelectorAll("[data-ing-store]").forEach((btn) => {
        const active = state.selectedIngredientStores.has(btn.getAttribute("data-ing-store"));
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      document.querySelectorAll("[data-ing-category]").forEach((btn) => {
        const active = state.selectedIngredientCategories.has(btn.getAttribute("data-ing-category"));
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      if (resultsEl) {
        resultsEl.innerHTML =
          filtered.length > 0
            ? renderGroupedIngredientList(filtered, allItems)
            : `<div class="empty-state">該当する食材がありません。条件を変更してお試しください。</div>`;
      }
      return;
    }

    if (cat.type === "haul") {
      const countLabel = `全${allItems.length}件中 ${filtered.length}件`;
      if (countEl) countEl.textContent = countLabel;

      const filterCountEl = document.getElementById("filter-count-text");
      if (filterCountEl) filterCountEl.textContent = countLabel;

      const resetBtn = document.getElementById("filter-reset-btn");
      if (resetBtn) resetBtn.hidden = state.searchQuery.trim().length === 0;

      document.querySelectorAll("[data-haul-sort]").forEach((btn) => {
        const active = btn.getAttribute("data-haul-sort") === state.haulSortOrder;
        btn.classList.toggle("is-active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });

      if (resultsEl) {
        resultsEl.innerHTML =
          filtered.length > 0
            ? `<div class="haul-list">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
            : `<div class="empty-state">該当する購入品記事がありません。条件を変更してお試しください。</div>`;
      }
      return;
    }

    if (countEl) {
      countEl.textContent = `${filtered.length} / ${scopedItems.length}件`;
    }
    const subtagBarEl = document.getElementById("cat-subtag-bar");
    if (subtagBarEl) {
      subtagBarEl.querySelectorAll("[data-subtag]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-subtag") === state.activeSubTag);
      });
    }
    if (resultsEl) {
      resultsEl.innerHTML =
        filtered.length > 0
          ? `<div class="item-list">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
          : `<div class="empty-state">該当する項目がありません。検索条件を変更してお試しください。</div>`;
    }
  }

  /* ---------- Detail Views ---------- */

  function groupIngredients(ingredients) {
    const groups = [];
    const map = new Map();
    (ingredients || []).forEach((ing) => {
      const groupName = (ing.group && ing.group.trim()) || "材料";
      if (!map.has(groupName)) {
        const list = [];
        map.set(groupName, list);
        groups.push({ name: groupName, items: list });
      }
      map.get(groupName).push(ing);
    });
    return groups;
  }

  const RECIPE_ING_MATCH_RULES = [
    { re: /ベビーリーフ|サラダ/, target: /ベビーリーフ/ },
    { re: /もやし/, target: /もやし/ },
    { re: /えのき|きのこ類/, target: /えのき/ },
    { re: /しめじ/, target: /しめじ/ },
    { re: /バナナ/, target: /バナナ/ },
    { re: /キウイ/, target: /キウイ/ },
    { re: /小松菜|こまつな/, target: /こまつな/ },
    { re: /ニラ|にら/, target: /にら/ },
    { re: /みかん/, target: /みかん/ },
    { re: /イチゴ|いちご/, target: /いちご/ },
    { re: /長ねぎ|白ねぎ/, target: /白ねぎ/ },
    { re: /刻みネギ|小ねぎ|きざみねぎ/, target: /きざみねぎ/ },
    { re: /じゃがいも/, target: /じゃがいも/ },
    { re: /玉ねぎ|たまねぎ/, target: /たまねぎ/ },
    { re: /秋刀魚|さんま/, target: /さんま/ },
    { re: /木綿豆腐|豆腐/, target: /木綿豆腐/ },
    { re: /ハム/, target: /ロースハム/ },
    { re: /牛乳/, target: /牛乳/ },
    { re: /モッツァレラ/, target: /モッツァレラ/ },
    { re: /ミックスチーズ|チーズ/, target: /とろけるモッツァレラチーズ/ },
    { re: /卵/, target: /ファミリーエッグ/ },
    { re: /ヨーグルト/, target: /ヨーグルト/ },
    { re: /食パン/, target: /食パン|ロイヤルブレッド/ },
    { re: /ご飯|ごはん/, target: /しあわせごはん/ },
    { re: /パスタ|スパゲッティ/, target: /スパゲッティ/ },
    { re: /チルド肉餃子|餃子/, target: /チルド肉餃子/ },
    { re: /トマト缶|カットトマト/, target: /カットトマト/ },
    { re: /みりん/, target: /みりん/ },
    { re: /醤油|しょうゆ/, target: /しょうゆ/ },
    { re: /ごま/, target: /すりごま/ },
    { re: /和風だし/, target: /和風だし/ },
    { re: /レモン汁|レモン果汁/, target: /レモン果汁/ },
    { re: /ミニトマト/, target: /ミニトマト/ },
    { re: /スポンジケーキ/, target: /スポンジケーキ/ },
    { re: /生クリーム/, target: /生クリーム/ },
    { re: /マスカルポーネ/, target: /マスカルポーネ/ },
    { re: /バジルソース|ジェノベーゼ/, target: /ジェノベーゼ/ },
  ];

  function findMatchingHomeIngredient(ing, linkedIngredients) {
    if (!Array.isArray(linkedIngredients) || linkedIngredients.length === 0) return null;
    const rawName = String(ing?.name || "").trim();
    const rawProd = String(ing?.product || "").trim();
    const searchText = `${rawName} ${rawProd}`.trim();
    if (!searchText) return null;

    // 1. 直接の部分一致（商品名または材料名が相互に含まれる場合）
    for (const item of linkedIngredients) {
      const t = getItemTitle(item);
      if (rawName.length >= 2 && t.includes(rawName)) return item;
    }

    // 2. 表記ゆれ対応ルールでマッチ
    for (const rule of RECIPE_ING_MATCH_RULES) {
      if (rule.re.test(searchText)) {
        const hit = linkedIngredients.find((item) => rule.target.test(getItemTitle(item)));
        if (hit) return hit;
      }
    }
    return null;
  }

  function renderIngredientRow(ing, linkedIngredients = [], reserveHomeBtnSlot = false) {
    const name = ing.name || "";
    const product = ing.product ? ing.product.trim() : "";
    const amount = ing.amount || "";
    const link = ing.link ? ing.link.trim() : "";
    const safeHref = link ? safeUrl(link) : "#";
    const hasLink = Boolean(link && safeHref !== "#");
    const linkLabel = (ing.linkLabel && ing.linkLabel.trim()) || "商品を見る";

    const matchedHome = findMatchingHomeIngredient(ing, linkedIngredients);
    const homeBtnHtml = matchedHome
      ? (() => {
          const st = getIngredientStore(matchedHome);
          const fc = getIngredientFoodCategory(matchedHome);
          const href = `#/category/ingredients/${encodeURIComponent(st)}/${encodeURIComponent(fc)}`;
          return `
            <a href="${escapeHtml(href)}" class="ing-home-btn" data-focus-ing-id="${escapeHtml(matchedHome.id || "")}" aria-label="${escapeHtml(getItemTitle(matchedHome))}（我が家の食材）を見る">
              <span class="ing-home-btn-lines">
                <span>我が家の</span>
                <span>食材を見る</span>
              </span>
              <span class="ing-home-btn-arrow" aria-hidden="true">→</span>
            </a>
          `;
        })()
      : reserveHomeBtnSlot
        ? `<span class="ing-home-btn-spacer" aria-hidden="true"></span>`
        : "";

    return `
      <li
        class="ingredient-item"
        data-ing-name="${escapeHtml(name)}"
        data-ing-product="${escapeHtml(product)}"
        data-ing-amount="${escapeHtml(amount)}"
      >
        <div class="ingredient-left">
          <label class="ingredient-check-wrap">
            <input type="checkbox" class="ingredient-check">
            <span class="ingredient-text">
              <span class="ingredient-name">${escapeHtml(name)}</span>
              ${product ? `<span class="ingredient-product">（${escapeHtml(product)}）</span>` : ""}
            </span>
          </label>
          ${
            hasLink
              ? `<a href="${escapeHtml(safeHref)}" target="_blank" rel="noopener noreferrer" class="ing-link">${escapeHtml(linkLabel)} <span aria-hidden="true">↗</span></a>`
              : ""
          }
        </div>
        <div class="ingredient-right">
          <span class="ingredient-amount">${escapeHtml(amount)}</span>
          ${homeBtnHtml}
        </div>
      </li>
    `;
  }

  function buildShoppingMemoText(recipeTitle, servings) {
    const allItems = Array.from(document.querySelectorAll(".ingredient-item"));
    const checkedItems = allItems.filter((li) => {
      const cb = li.querySelector(".ingredient-check");
      return cb && cb.checked;
    });
    const items = checkedItems.length > 0 ? checkedItems : allItems;

    if (items.length === 0) {
      return { count: 0, text: "" };
    }

    const header = servings ? `【${recipeTitle}（${servings}）】` : `【${recipeTitle}】`;
    const lines = items.map((li) => {
      const name = li.getAttribute("data-ing-name") || "";
      const product = li.getAttribute("data-ing-product") || "";
      const amount = li.getAttribute("data-ing-amount") || "";
      const productPart = product ? `（${product}）` : "";
      const amountPart = amount ? `：${amount}` : "";
      return `□ ${name}${productPart}${amountPart}`;
    });

    return { count: items.length, text: [header, ...lines].join("\n") };
  }

  function renderRecipeDetail(cat, recipe) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, recipe));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;
    const time = getRecipeTime(recipe);

    const linkedHomeIngredients = getItems("ingredients").filter(
      (it) => !isIngredientHidden(it) && Array.isArray(it.relatedRecipeIds) && it.relatedRecipeIds.includes(recipe.id)
    );

    const groupedIngredients = groupIngredients(recipe.ingredients);
    const hasAnyHomeBtn = groupedIngredients.some((grp) =>
      grp.items.some((ing) => Boolean(findMatchingHomeIngredient(ing, linkedHomeIngredients)))
    );
    const ingredientsHtml = groupedIngredients
      .map(
        (grp) => `
          <div class="ingredient-group">
            <h3 class="ingredient-group-title">${escapeHtml(grp.name)}</h3>
            <ul class="ingredients-list">
              ${grp.items.map((ing) => renderIngredientRow(ing, linkedHomeIngredients, hasAnyHomeBtn)).join("")}
            </ul>
          </div>
        `
      )
      .join("");

    const stepsHtml = (recipe.steps || [])
      .map(
        (step, idx) => `
          <li class="step-item">
            <span class="step-num">${String(idx + 1).padStart(2, "0")}</span>
            <p class="step-text">${escapeHtml(step)}</p>
          </li>
        `
      )
      .join("");

    const gearEntries = getAllItemsByType("gear");
    const usedGear = (recipe.usedGearIds || [])
      .map((gid) => gearEntries.find((entry) => entry.item.id === gid))
      .filter(Boolean);

    const usedGearHtml =
      usedGear.length > 0
        ? `
          <section class="detail-section" aria-labelledby="used-gear-heading">
            <h2 id="used-gear-heading" class="detail-subheading">このレシピで使った道具</h2>
            <div class="related-list">
              ${usedGear
                .map(({ cat: gearCat, item: g }) => {
                  const gearHref = getItemUrlHash(gearCat, g);
                  const gearLinks = getItemLinks(g);
                  return `
                    <div class="gear-inline-card">
                      ${g.brand || g.category ? `<div class="gear-inline-brand">${escapeHtml([g.brand, g.category].filter(Boolean).join(" · "))}</div>` : ""}
                      <a href="${escapeHtml(gearHref)}" class="gear-inline-name">${escapeHtml(g.name)}</a>
                      ${g.review ? `<p class="gear-inline-review">${escapeHtml(g.review)}</p>` : ""}
                      <div class="item-actions">
                        ${renderAffiliateButtons(gearLinks)}
                        <a href="${escapeHtml(gearHref)}" class="text-link-arrow">詳細 <span aria-hidden="true">→</span></a>
                      </div>
                    </div>
                  `;
                })
                .join("")}
            </div>
          </section>
        `
        : "";

    const tipsHtml =
      recipe.tips && recipe.tips.trim() !== ""
        ? `
          <section class="detail-section" aria-labelledby="tips-heading">
            <h2 id="tips-heading" class="detail-subheading">ポイント・コツ</h2>
            <div class="tips-box">${escapeHtml(recipe.tips)}</div>
          </section>
        `
        : "";

    const reelUrl = recipe.instagramUrl ? safeUrl(recipe.instagramUrl) : "#";
    const hasReelUrl = reelUrl !== "#";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
      </div>

      <article class="detail-article" data-recipe-title="${escapeHtml(recipe.title)}" data-recipe-servings="${escapeHtml(recipe.servings || "")}">
        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(cat.label)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(recipe.title)}</h1>
        ${recipe.subtitle ? `<p class="detail-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ""}

        ${
          recipe.date || (recipe.vlogDate && !/^https?:\/\//i.test(String(recipe.vlogDate).trim()))
            ? `
              <div class="detail-meta-strip">
                ${recipe.date ? `<span>投稿日：${escapeHtml(recipe.date)}</span>` : ""}
                ${
                  recipe.vlogDate && !/^https?:\/\//i.test(String(recipe.vlogDate).trim())
                    ? `<span>Vlog撮影日：${escapeHtml(recipe.vlogDate)}</span>`
                    : ""
                }
              </div>
            `
            : ""
        }

        ${recipe.summary ? `<p class="detail-summary">${escapeHtml(recipe.summary)}</p>` : ""}

        ${
          resolveImageSrc(recipe.image, "recipes")
            ? `<div class="recipe-detail-photo"><img src="${escapeHtml(resolveImageSrc(recipe.image, "recipes"))}" alt="${escapeHtml(recipe.title)}" loading="lazy" onerror="this.parentElement.hidden=true;"></div>`
            : ""
        }

        ${
          hasReelUrl
            ? `<div class="detail-cta-row"><a href="${escapeHtml(reelUrl)}" target="_blank" rel="noopener noreferrer" class="btn-minimal btn-minimal--accent btn-minimal--sm">リールを見る ↗</a></div>`
            : ""
        }

        ${renderClickableRecipeTags(recipe)}

        <section class="detail-section" aria-labelledby="ingredients-heading">
          <div class="detail-subheading-row">
            <h2 id="ingredients-heading" class="detail-subheading-text">材料</h2>
            <button type="button" id="copy-shopping-memo" class="btn-minimal btn-minimal--sm">買い物メモ用にコピー</button>
          </div>
          ${ingredientsHtml}
        </section>

        <section class="detail-section" aria-labelledby="steps-heading">
          <h2 id="steps-heading" class="detail-subheading">作り方</h2>
          <ol class="steps-list">${stepsHtml}</ol>
        </section>

        ${tipsHtml}

        ${usedGearHtml}

        ${renderRecipeLinkedIngredientsStagingSection(recipe)}
      </article>
    `;
  }

  function renderRecipeLinkedIngredientsStagingSection(recipe) {
    if (!IS_STAGING_ENV || !recipe || !recipe.id) return "";
    const recipeId = String(recipe.id);
    const allIngs = getItems("ingredients").filter((it) => !isIngredientHidden(it));
    const linked = allIngs.filter(
      (it) => Array.isArray(it.relatedRecipeIds) && it.relatedRecipeIds.includes(recipeId)
    );
    const linkedIds = new Set(linked.map((it) => String(it.id || "")));
    const unlinked = allIngs.filter((it) => !linkedIds.has(String(it.id || "")));

    const linkedListHtml =
      linked.length > 0
        ? `
          <ul class="recipe-staging-ings-list">
            ${linked
              .map((it) => {
                const store = getIngredientStore(it);
                const fc = getIngredientFoodCategory(it);
                const title = getItemTitle(it);
                return `
                  <li class="recipe-staging-ing-row">
                    <div class="recipe-staging-ing-info">
                      <div class="recipe-staging-ing-meta">${escapeHtml(store)} · ${escapeHtml(fc)}</div>
                      <a href="#/category/ingredients/${encodeURIComponent(store)}/${encodeURIComponent(fc)}" class="recipe-staging-ing-name">${escapeHtml(title)}</a>
                    </div>
                    <button
                      type="button"
                      class="recipe-staging-ing-remove"
                      data-recipe-unlink-ing="${escapeHtml(it.id || "")}"
                      data-recipe-id="${escapeHtml(recipeId)}"
                    >解除</button>
                  </li>
                `;
              })
              .join("")}
          </ul>
        `
        : `<p class="ing-modal-desc" style="margin-bottom: 12px;">まだこのレシピに紐づけられている食材はありません。</p>`;

    const optionsHtml = unlinked
      .map((it) => {
        const store = getIngredientStore(it);
        const fc = getIngredientFoodCategory(it);
        const title = getItemTitle(it);
        return `<option value="${escapeHtml(it.id || "")}">${escapeHtml(store)}｜${escapeHtml(fc)}｜${escapeHtml(title)}</option>`;
      })
      .join("");

    return `
      <section class="recipe-staging-ings" aria-labelledby="recipe-staging-ings-heading">
        <div class="recipe-staging-ings-head">
          <h2 id="recipe-staging-ings-heading" class="recipe-staging-ings-title">このレシピに登録されている食材（${linked.length}件）</h2>
          <span class="roadmap-sub-badge">試験環境のみ表示</span>
        </div>

        ${linkedListHtml}

        <div class="recipe-staging-ing-add">
          <label class="ing-qe-label" for="recipe-add-ing-select">食材を手動で追加登録</label>
          <select id="recipe-add-ing-select" class="ing-qe-select" data-recipe-add-ing-select>
            <option value="">食材を選択してください（未登録 ${unlinked.length}件）</option>
            ${optionsHtml}
          </select>
          <button
            type="button"
            class="recipe-staging-ing-add-btn"
            data-recipe-link-ing-btn
            data-recipe-id="${escapeHtml(recipeId)}"
          >＋ このレシピへ食材を登録</button>
        </div>
      </section>
    `;
  }

  function renderGearDetail(cat, item) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, item));
    const gearCatName = item.category && String(item.category).trim() ? String(item.category).trim() : "";
    const backHref = gearCatName
      ? `#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(gearCatName)}`
      : `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = gearCatName || cat.ja || cat.label;
    const links = getItemLinks(item);

    const relatedRecipes = getAllItemsByType("recipe").filter(
      ({ item: r }) => Array.isArray(r.usedGearIds) && r.usedGearIds.includes(item.id)
    );

    const relatedRecipesHtml =
      relatedRecipes.length > 0
        ? `
      <section class="detail-section" aria-labelledby="related-recipes-heading">
        <h2 id="related-recipes-heading" class="detail-subheading">この道具を使っているレシピ</h2>
        <ul class="latest-list">
          ${relatedRecipes
            .map(({ cat: rCat, item: r }) => {
              const rHref = getItemUrlHash(rCat, r);
              const meta = [getRecipeTime(r), r.servings, r.date].filter(Boolean).join(" · ");
              return `
                <li class="latest-item">
                  <a href="${escapeHtml(rHref)}" class="latest-row">
                    <div class="latest-main">
                      ${meta ? `<div class="latest-meta"><span>${escapeHtml(meta)}</span></div>` : ""}
                      <div class="latest-title">${escapeHtml(r.title)}</div>
                    </div>
                    <span class="latest-arrow" aria-hidden="true">→</span>
                  </a>
                </li>
              `;
            })
            .join("")}
        </ul>
      </section>
    `
        : "";

    const kickerText = [item.brand, item.subCategory || item.category].filter(Boolean).join(" · ") || cat.label;
    const ctaHtml =
      links.length > 0
        ? `
        <div class="detail-cta-row">
          ${renderAffiliateButtons(links)}
        </div>
      `
        : "";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(item, item.name, "detail-hero detail-hero--square", "gear")}

        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(kickerText)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(item.name)}</h1>

        <div class="detail-meta-strip">
          ${item.category ? `<span>カテゴリー：${escapeHtml(item.category)}</span>` : ""}
          ${item.subCategory ? `<span>種別：${escapeHtml(item.subCategory)}</span>` : ""}
          ${item.featured ? `<span>定番愛用品</span>` : ""}
        </div>

        ${item.review ? `<p class="detail-summary">${escapeHtml(item.review)}</p>` : ""}

        ${ctaHtml}

        ${relatedRecipesHtml}
      </article>
    `;
  }

  function renderAppDetail(cat, app) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, app));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;

    const featuresHtml = (app.features || [])
      .map(
        (feat) => `
          <li class="feature-item">
            <span class="selvedge-dot" aria-hidden="true"></span>
            <span>${escapeHtml(feat)}</span>
          </li>
        `
      )
      .join("");

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(app, app.title, "detail-hero", "")}

        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(app.platform || cat.label)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(app.title)}</h1>
        ${app.subtitle ? `<p class="detail-subtitle">${escapeHtml(app.subtitle)}</p>` : ""}

        <div class="detail-meta-strip">
          ${app.status ? `<span>ステータス：${escapeHtml(app.status)}</span>` : ""}
          ${app.platform ? `<span>環境：${escapeHtml(app.platform)}</span>` : ""}
        </div>

        ${app.summary ? `<p class="detail-summary">${escapeHtml(app.summary)}</p>` : ""}

        <div class="detail-cta-row">
          ${renderAffiliateButtons(getItemLinks(app))}
          <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
        </div>

        ${renderTagsRow(app.categoryTags)}

        ${
          featuresHtml
            ? `
              <section class="detail-section" aria-labelledby="features-heading">
                <h2 id="features-heading" class="detail-subheading">主な特徴</h2>
                <ul class="feature-list">${featuresHtml}</ul>
              </section>
            `
            : ""
        }
      </article>
    `;
  }

  function renderGenericDetail(cat, item) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, item));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;
    const title = getItemTitle(item);
    const bodyParagraphs = Array.isArray(item.body)
      ? item.body
      : typeof item.body === "string" && item.body.trim() !== ""
        ? item.body.split("\n\n")
        : [];
    const listItems = item.points || item.features || item.items || [];
    const links = getItemLinks(item);

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(item, title, "detail-hero", "")}

        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(cat.label)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(title)}</h1>
        ${item.subtitle ? `<p class="detail-subtitle">${escapeHtml(item.subtitle)}</p>` : ""}

        ${
          item.date || item.status
            ? `
              <div class="detail-meta-strip">
                ${item.date ? `<span>${escapeHtml(item.date)}</span>` : ""}
                ${item.status ? `<span>${escapeHtml(item.status)}</span>` : ""}
              </div>
            `
            : ""
        }

        ${item.summary ? `<p class="detail-summary">${escapeHtml(item.summary)}</p>` : ""}
        ${bodyParagraphs.map((p) => `<p class="detail-summary">${escapeHtml(p)}</p>`).join("")}

        ${
          links.length > 0
            ? `<div class="detail-cta-row">${renderAffiliateButtons(links)}</div>`
            : ""
        }

        ${renderTagsRow(getItemCategoryTags(item, cat))}

        ${
          Array.isArray(listItems) && listItems.length > 0
            ? `
              <section class="detail-section">
                <ul class="feature-list">
                  ${listItems
                    .map(
                      (pt) => `
                        <li class="feature-item">
                          <span class="selvedge-dot" aria-hidden="true"></span>
                          <span>${escapeHtml(typeof pt === "string" ? pt : pt.label || pt.title || "")}</span>
                        </li>
                      `
                    )
                    .join("")}
                </ul>
              </section>
            `
            : ""
        }
      </article>
    `;
  }

  function renderHaulItemCard(p) {
    const imgSrc = resolveImageSrc(p.image, "ingredients");
    const linkUrl = p.link ? safeUrl(p.link) : "#";
    const hasLink = Boolean(p.link && linkUrl !== "#");
    const linkLabel = (p.linkLabel && String(p.linkLabel).trim()) || "商品を見る";
    const priceText = typeof p.price === "number" ? formatYen(p.price) : "";
    const qtyParts = [p.quantity, p.unitPriceNote ? `（${p.unitPriceNote}）` : ""].filter(Boolean).join(" ");

    return `
      <article class="haul-item-card ${imgSrc ? "has-thumb" : "is-text-only"}">
        ${
          imgSrc
            ? `<div class="haul-item-thumb"><img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(p.name || "")}" loading="lazy" onerror="const card=this.closest('.haul-item-card');this.parentElement.remove();if(card){card.classList.remove('has-thumb');card.classList.add('is-text-only');}"></div>`
            : ""
        }
        <div class="haul-item-body">
          ${p.brand ? `<div class="haul-item-brand">${escapeHtml(p.brand)}</div>` : ""}
          <div class="haul-item-head">
            <h3 class="haul-item-name">${escapeHtml(p.name || "")}</h3>
            ${priceText ? `<span class="haul-item-price">${escapeHtml(priceText)}</span>` : ""}
          </div>
          ${qtyParts ? `<div class="haul-item-qty">${escapeHtml(qtyParts)}</div>` : ""}
          ${p.memo ? `<p class="haul-item-memo">${escapeHtml(p.memo)}</p>` : ""}
          ${
            hasLink
              ? `<div class="haul-item-actions"><a href="${escapeHtml(linkUrl)}" target="_blank" rel="noopener noreferrer" class="btn-minimal btn-minimal--sm"><span>${escapeHtml(linkLabel)}</span><span aria-hidden="true">↗</span></a></div>`
              : ""
          }
        </div>
      </article>
    `;
  }

  function renderHaulDetail(cat, haul) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, haul));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;
    const countText = formatHaulCountLabel(haul);

    const summaryStats = [
      typeof haul.subtotal === "number" ? { label: "小計（税抜）", value: formatYen(haul.subtotal) } : null,
      typeof haul.tax === "number" ? { label: "消費税", value: formatYen(haul.tax) } : null,
      haul.store ? { label: "購入店舗", value: haul.store } : null
    ].filter(Boolean);

    const sectionsHtml = (Array.isArray(haul.sections) ? haul.sections : [])
      .map((sec) => {
        const itemsHtml = (Array.isArray(sec.items) ? sec.items : []).map(renderHaulItemCard).join("");
        return `
          <section class="detail-section">
            <h2 class="detail-subheading">${escapeHtml(sec.heading || "")}</h2>
            ${sec.note ? `<p class="haul-section-note">${escapeHtml(sec.note)}</p>` : ""}
            <div class="haul-items-list">${itemsHtml}</div>
          </section>
        `;
      })
      .join("");

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal btn-minimal--sm" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(cat.label)}</span>
          ${haul.date ? `<span class="haul-detail-date">${escapeHtml(haul.date)}</span>` : ""}
          ${haul.store ? `<span class="tag-label tag-label--sm">${escapeHtml(haul.store)}</span>` : ""}
        </div>

        <h1 class="detail-title">${escapeHtml(haul.title || "")}</h1>
        ${haul.subtitle ? `<p class="detail-subtitle">${escapeHtml(haul.subtitle)}</p>` : ""}
        ${renderTagsRow(haul.tags, true)}

        <section class="haul-receipt-card" aria-label="お会計サマリー">
          <div class="haul-receipt-top">
            <div>
              <div class="haul-receipt-label">お会計合計（税込）</div>
              <div class="haul-receipt-total">${escapeHtml(typeof haul.totalPrice === "number" ? formatYen(haul.totalPrice) : "—")}</div>
            </div>
            <div class="haul-receipt-count">
              <div class="haul-receipt-label">購入点数</div>
              <div class="haul-receipt-count-val">${escapeHtml(countText)}</div>
            </div>
          </div>
          ${
            summaryStats.length > 0
              ? `<div class="haul-receipt-grid">${summaryStats
                  .map(
                    (s) => `
                      <div class="haul-receipt-stat">
                        <span class="haul-receipt-stat-label">${escapeHtml(s.label)}</span>
                        <span class="haul-receipt-stat-val">${escapeHtml(s.value)}</span>
                      </div>
                    `
                  )
                  .join("")}</div>`
              : ""
          }
          ${
            haul.discountText
              ? `<div class="haul-receipt-discount"><span class="haul-receipt-discount-kicker">割引・特典</span><span>${escapeHtml(haul.discountText)}</span></div>`
              : ""
          }
        </section>

        ${haul.intro ? `<p class="detail-summary haul-intro">${escapeHtml(haul.intro)}</p>` : ""}

        ${sectionsHtml}

        ${
          haul.summaryNote
            ? `
              <section class="detail-section" aria-labelledby="haul-summary-heading">
                <h2 id="haul-summary-heading" class="detail-subheading">まとめ</h2>
                <div class="tips-box">${escapeHtml(haul.summaryNote)}</div>
              </section>
            `
            : ""
        }
      </article>
    `;
  }

  function formatInlineBold(text) {
    return escapeHtml(text || "")
      .replace(/\[([^\]]+)\]\((#\/[^\s)]+)\)/g, '<a href="$2" class="saving-inline-link">$1</a>')
      .replace(/\*\*(.+?)\*\*/g, '<strong class="saving-em">$1</strong>');
  }

  function renderSavingFigure(fig) {
    if (!fig || !fig.src) return "";
    const compareBarHtml =
      fig.compareBar && fig.compareBar.left && fig.compareBar.right
        ? `
          <div class="saving-hero-compare">
            <div class="saving-hero-side">${escapeHtml(fig.compareBar.left)}</div>
            <div class="saving-hero-arrow" aria-hidden="true">→</div>
            <div class="saving-hero-side saving-hero-side--after">${escapeHtml(fig.compareBar.right)}</div>
          </div>
        `
        : "";
    return `
      <figure class="saving-figure ${compareBarHtml ? "saving-figure--compare" : ""}">
        <img src="${escapeHtml(safeUrl(fig.src))}" alt="${escapeHtml(fig.alt || "")}" class="saving-figure-img">
        ${compareBarHtml}
        ${fig.caption ? `<figcaption class="saving-figure-caption">${formatInlineBold(fig.caption)}</figcaption>` : ""}
      </figure>
    `;
  }


  function renderSavingBlocks(blocks) {
    if (!Array.isArray(blocks) || blocks.length === 0) return "";

    function renderParagraphs(list) {
      if (!Array.isArray(list) || list.length === 0) return "";
      return list.map((p) => `<p class="saving-paragraph">${formatInlineBold(p)}</p>`).join("");
    }

    function renderBullets(list) {
      if (!Array.isArray(list) || list.length === 0) return "";
      return `<ul class="saving-bullets">${list.map((b) => `<li>${formatInlineBold(b)}</li>`).join("")}</ul>`;
    }

    function renderCallout(c) {
      if (!c) return "";
      return `
        <div class="saving-callout ${c.variant === "warn" ? "saving-callout--warn" : "saving-callout--note"}">
          ${c.title ? `<div class="saving-callout-label">${escapeHtml(c.title)}</div>` : ""}
          ${c.text ? `<p class="saving-callout-text">${formatInlineBold(c.text)}</p>` : ""}
          ${renderBullets(c.bullets)}
        </div>
      `;
    }

    function renderTableBlock(t) {
      if (!t || !Array.isArray(t.headers) || !Array.isArray(t.rows)) return "";
      const vClass = t.variant ? ` saving-table--${escapeHtml(t.variant)}` : "";
      const isWide = Boolean(t.wide);
      return `
        <div class="saving-table-block">
          ${t.subheading ? `<h3 class="saving-table-subheading">${escapeHtml(t.subheading)}</h3>` : ""}
          ${t.note ? `<div class="saving-table-note">${formatInlineBold(t.note)}</div>` : ""}
          ${isWide ? `<div class="saving-scroll-hint">← 表は横にスクロールできます →</div>` : ""}
          <div class="saving-table-wrap ${isWide ? "saving-table-wrap--scroll" : ""}">
            <table class="saving-table${vClass}">
              <thead>
                <tr>${t.headers.map((h) => `<th>${formatInlineBold(h)}</th>`).join("")}</tr>
              </thead>
              <tbody>
                ${t.rows
                  .map((row, rIdx) => {
                    const isBase = typeof t.baseRowIndex === "number" && t.baseRowIndex === rIdx;
                    return `<tr class="${isBase ? "saving-row--base" : ""}">${row.map((cell) => `<td>${formatInlineBold(cell)}</td>`).join("")}</tr>`;
                  })
                  .join("")}
              </tbody>
            </table>
          </div>
        </div>
      `;
    }

    function renderBarChart(chart) {
      if (!chart || !Array.isArray(chart.bars)) return "";
      return `
        <div class="saving-barchart">
          ${chart.caption ? `<div class="saving-barchart-caption">${escapeHtml(chart.caption)}</div>` : ""}
          <div class="saving-barchart-bars">
            ${chart.bars
              .map(
                (b) => `
                  <div class="saving-barchart-col">
                    <div class="saving-barchart-val ${b.accent ? "saving-barchart-val--accent" : ""}">${escapeHtml(b.value)}</div>
                    <div class="saving-barchart-bar ${b.accent ? "saving-barchart-bar--accent" : ""}" style="height:${Math.round((Number(b.pct) || 50) * 1.15)}px;"></div>
                  </div>
                `
              )
              .join("")}
          </div>
          <div class="saving-barchart-labels">
            ${chart.bars.map((b) => `<div class="saving-barchart-label">${escapeHtml(b.label)}</div>`).join("")}
          </div>
        </div>
      `;
    }

    function renderLineChart35() {
      return `
        <figure class="saving-linechart" aria-label="35年間の貯まり方イメージ（貯金のみ vs 年利5%運用）">
          <div class="saving-linechart-title">35年間の貯まり方の違い（プロパンガスの目安）</div>
          <svg viewBox="0 0 340 170" class="saving-linechart-svg" role="img">
            <line x1="36" y1="138" x2="316" y2="138" stroke="rgba(80,84,86,0.28)" stroke-width="1.5" />
            <line x1="36" y1="22" x2="36" y2="138" stroke="rgba(80,84,86,0.28)" stroke-width="1.5" />
            <line x1="36" y1="99" x2="316" y2="99" stroke="rgba(80,84,86,0.12)" stroke-dasharray="3 3" />
            <line x1="36" y1="60" x2="316" y2="60" stroke="rgba(80,84,86,0.12)" stroke-dasharray="3 3" />
            <!-- 貯金のみ（直線：0 -> 285万円） -->
            <path d="M 36 138 L 304 95" fill="none" stroke="#7C8E96" stroke-width="3" stroke-linecap="round" />
            <circle cx="304" cy="95" r="4.5" fill="#7C8E96" />
            <text x="296" y="114" text-anchor="end" font-size="11" font-weight="700" fill="#505456">貯金のみ 約285万円</text>
            <!-- 年利5%（曲線：0 -> 771万円） -->
            <path d="M 36 138 Q 190 124, 304 26" fill="none" stroke="#505456" stroke-width="3.5" stroke-linecap="round" />
            <circle cx="304" cy="26" r="5.5" fill="#505456" />
            <text x="292" y="24" text-anchor="end" font-size="12" font-weight="800" fill="#505456">年利5% 最大約771万円</text>
            <!-- X軸ラベル -->
            <text x="36" y="156" text-anchor="start" font-size="10.5" font-weight="600" fill="#505456">30歳</text>
            <text x="170" y="156" text-anchor="middle" font-size="10.5" font-weight="600" fill="#505456">45歳</text>
            <text x="304" y="156" text-anchor="end" font-size="10.5" font-weight="600" fill="#505456">65歳（35年後）</text>
          </svg>
        </figure>
      `;
    }

    function renderVsBanner(vs) {
      if (!vs) return "";
      return `
        <div class="saving-vs-banner">
          <div class="saving-vs-col">
            <div class="saving-vs-head">${escapeHtml(vs.leftTitle)}</div>
            <ul class="saving-vs-list">
              ${(vs.leftPoints || []).map((pt) => `<li><span class="saving-vs-mark">×</span>${escapeHtml(pt)}</li>`).join("")}
            </ul>
          </div>
          <div class="saving-vs-col saving-vs-col--good">
            <div class="saving-vs-head">${escapeHtml(vs.rightTitle)}</div>
            <ul class="saving-vs-list">
              ${(vs.rightPoints || []).map((pt) => `<li><span class="saving-vs-mark saving-vs-mark--good">○</span>${escapeHtml(pt)}</li>`).join("")}
            </ul>
          </div>
        </div>
      `;
    }

    function renderProsCons(list) {
      if (!Array.isArray(list) || list.length === 0) return "";
      return `
        <div class="saving-proscons-grid">
          ${list
            .map(
              (pc) => `
                <div class="saving-proscons-card">
                  <h3 class="saving-proscons-title">${escapeHtml(pc.title || "")}</h3>
                  ${
                    Array.isArray(pc.pros) && pc.pros.length > 0
                      ? `
                        <div class="saving-proscons-block">
                          <div class="saving-proscons-badge saving-proscons-badge--pro">${escapeHtml(pc.proLabel || "良い点")}</div>
                          <ul class="saving-proscons-list">
                            ${pc.pros.map((p) => `<li>${formatInlineBold(p)}</li>`).join("")}
                          </ul>
                        </div>
                      `
                      : ""
                  }
                  ${
                    Array.isArray(pc.cons) && pc.cons.length > 0
                      ? `
                        <div class="saving-proscons-block">
                          <div class="saving-proscons-badge saving-proscons-badge--con">${escapeHtml(pc.conLabel || "気になる点")}</div>
                          <ul class="saving-proscons-list">
                            ${pc.cons.map((c) => `<li>${formatInlineBold(c)}</li>`).join("")}
                          </ul>
                        </div>
                      `
                      : ""
                  }
                </div>
              `
            )
            .join("")}
        </div>
      `;
    }

    function renderGapPair(gp) {
      if (!gp || !gp.daily || !gp.special) return "";
      return `
        <div class="saving-gap-pair">
          <div class="saving-gap-item">
            <span class="saving-gap-kicker">${escapeHtml(gp.daily.kicker || "普段")}</span>
            <span class="saving-gap-label">${escapeHtml(gp.daily.label || "")}</span>
          </div>
          <div class="saving-gap-item saving-gap-item--special">
            <span class="saving-gap-kicker">${escapeHtml(gp.special.kicker || "特別な日")}</span>
            <span class="saving-gap-label">${escapeHtml(gp.special.label || "")}</span>
          </div>
        </div>
      `;
    }

    function renderHeadingIllust(key) {
      if (!key) return "";
      const svgs = {
        scale: `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- 天秤の支柱と横木 -->
          <line x1="120" y1="66" x2="120" y2="16" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <line x1="100" y1="66" x2="140" y2="66" stroke="#505456" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="56" y1="24" x2="184" y2="20" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <circle cx="120" cy="22" r="3.5" fill="#7C8E96" stroke="#505456" stroke-width="1.5"/>
          <!-- 左皿：エコキュート貯湯タンク -->
          <line x1="56" y1="24" x2="42" y2="48" stroke="#505456" stroke-width="1.3"/>
          <line x1="56" y1="24" x2="70" y2="48" stroke="#505456" stroke-width="1.3"/>
          <path d="M36 48 Q56 56 76 48" fill="none" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <rect x="46" y="29" width="16" height="19" rx="2.5" fill="#DBDBDA" stroke="#505456" stroke-width="1.6"/>
          <line x1="49" y1="34" x2="59" y2="34" stroke="#7C8E96" stroke-width="1.5"/>
          <!-- 右皿：ガス給湯器＋コイン -->
          <line x1="184" y1="20" x2="170" y2="44" stroke="#505456" stroke-width="1.3"/>
          <line x1="184" y1="20" x2="198" y2="44" stroke="#505456" stroke-width="1.3"/>
          <path d="M164 44 Q184 52 204 44" fill="none" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <rect x="172" y="27" width="13" height="16" rx="2" fill="#DBDBDA" stroke="#505456" stroke-width="1.6"/>
          <circle cx="193" cy="37" r="6" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.6"/>
          <text x="193" y="40" text-anchor="middle" font-size="8" font-weight="800" fill="#C47236">¥</text>
          <!-- 右端：電卓 -->
          <rect x="220" y="24" width="28" height="38" rx="4" fill="#DBDBDA" stroke="#505456" stroke-width="1.8"/>
          <rect x="224" y="29" width="20" height="8" rx="1.5" fill="#FFFFFF" stroke="#7C8E96" stroke-width="1.2"/>
          <circle cx="227" cy="43" r="1.6" fill="#505456"/><circle cx="234" cy="43" r="1.6" fill="#505456"/><circle cx="241" cy="43" r="1.6" fill="#505456"/>
          <circle cx="227" cy="49" r="1.6" fill="#505456"/><circle cx="234" cy="49" r="1.6" fill="#505456"/><circle cx="241" cy="49" r="1.6" fill="#C47236"/>
          <circle cx="227" cy="55" r="1.6" fill="#505456"/><circle cx="234" cy="55" r="1.6" fill="#505456"/><circle cx="241" cy="55" r="1.6" fill="#C47236"/>
        </svg>`,
        bathtub: `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- バスタブ -->
          <path d="M56 38 L156 38 L150 58 Q148 64 140 64 L72 64 Q64 64 62 58 Z" fill="#DBDBDA" stroke="#505456" stroke-width="2" stroke-linejoin="round"/>
          <line x1="50" y1="38" x2="162" y2="38" stroke="#505456" stroke-width="2.4" stroke-linecap="round"/>
          <line x1="72" y1="64" x2="68" y2="69" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <line x1="140" y1="64" x2="144" y2="69" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <!-- 湯気 -->
          <path d="M84 31 Q80 24 85 18 Q89 13 85 8" fill="none" stroke="#7C8E96" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M106 31 Q102 23 107 16 Q111 11 107 6" fill="none" stroke="#C47236" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M128 31 Q124 24 129 18 Q133 13 129 8" fill="none" stroke="#7C8E96" stroke-width="1.8" stroke-linecap="round"/>
          <!-- カレンダー（35年） -->
          <rect x="184" y="18" width="44" height="44" rx="5" fill="#FFFFFF" stroke="#505456" stroke-width="1.8"/>
          <path d="M184 29 L228 29" stroke="#505456" stroke-width="1.6"/>
          <rect x="185" y="19" width="42" height="10" rx="3" fill="rgba(124,142,150,0.28)"/>
          <line x1="196" y1="14" x2="196" y2="22" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <line x1="216" y1="14" x2="216" y2="22" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <text x="206" y="51" text-anchor="middle" font-size="14" font-weight="800" fill="#505456">35年</text>
        </svg>`,
        "shower-heater": `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- シャワーヘッド -->
          <path d="M56 64 L56 22 Q56 12 68 12 L88 12 Q96 12 99 18" fill="none" stroke="#505456" stroke-width="2.2" stroke-linecap="round"/>
          <path d="M90 18 L112 24 L106 31 L86 24 Z" fill="#DBDBDA" stroke="#505456" stroke-width="1.8" stroke-linejoin="round"/>
          <!-- 温かい水滴 -->
          <line x1="90" y1="33" x2="86" y2="44" stroke="#7C8E96" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 4"/>
          <line x1="98" y1="35" x2="95" y2="50" stroke="#7C8E96" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 4"/>
          <line x1="106" y1="37" x2="104" y2="48" stroke="#7C8E96" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 4"/>
          <!-- プラス記号 -->
          <line x1="138" y1="38" x2="152" y2="38" stroke="#7C8E96" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="145" y1="31" x2="145" y2="45" stroke="#7C8E96" stroke-width="2.2" stroke-linecap="round"/>
          <!-- ガスファンヒーター -->
          <rect x="172" y="24" width="52" height="38" rx="5" fill="#DBDBDA" stroke="#505456" stroke-width="2"/>
          <rect x="178" y="34" width="40" height="20" rx="2" fill="#FFFFFF" stroke="#505456" stroke-width="1.4"/>
          <line x1="181" y1="40" x2="215" y2="40" stroke="#505456" stroke-width="1.2"/>
          <line x1="181" y1="46" x2="215" y2="46" stroke="#505456" stroke-width="1.2"/>
          <line x1="181" y1="51" x2="215" y2="51" stroke="#505456" stroke-width="1.2"/>
          <circle cx="212" cy="29" r="2.2" fill="#C47236"/>
          <!-- オレンジ温風マーク -->
          <path d="M230 34 Q236 31 232 26" fill="none" stroke="#C47236" stroke-width="2" stroke-linecap="round"/>
          <path d="M232 45 Q240 42 235 37" fill="none" stroke="#C47236" stroke-width="2" stroke-linecap="round"/>
          <path d="M230 56 Q236 53 232 48" fill="none" stroke="#C47236" stroke-width="2" stroke-linecap="round"/>
        </svg>`,
        "seed-growth": `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- 砂時計（35年） -->
          <line x1="48" y1="16" x2="76" y2="16" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <line x1="48" y1="62" x2="76" y2="62" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <path d="M52 16 L52 24 L62 39 L72 24 L72 16" fill="#DBDBDA" stroke="#505456" stroke-width="1.7" stroke-linejoin="round"/>
          <path d="M52 62 L52 54 L62 39 L72 54 L72 62" fill="rgba(196,114,54,0.22)" stroke="#505456" stroke-width="1.7" stroke-linejoin="round"/>
          <!-- 50万円の種 -->
          <circle cx="108" cy="54" r="12" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.8"/>
          <text x="108" y="57.5" text-anchor="middle" font-size="9" font-weight="800" fill="#9A4E1A">50万</text>
          <!-- 複利成長カーブ -->
          <path d="M124 54 Q158 50 186 24" fill="none" stroke="#C47236" stroke-width="2.4" stroke-linecap="round"/>
          <polyline points="178,24 186,24 185,32" fill="none" stroke="#C47236" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- 大きく育った木 -->
          <line x1="214" y1="64" x2="214" y2="42" stroke="#505456" stroke-width="2.6" stroke-linecap="round"/>
          <circle cx="214" cy="30" r="14" fill="rgba(124,142,150,0.28)" stroke="#505456" stroke-width="1.8"/>
          <circle cx="202" cy="35" r="9" fill="rgba(124,142,150,0.24)" stroke="#505456" stroke-width="1.6"/>
          <circle cx="226" cy="35" r="9" fill="rgba(196,114,54,0.24)" stroke="#C47236" stroke-width="1.6"/>
          <line x1="196" y1="64" x2="232" y2="64" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
        </svg>`,
        "qa-check": `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- 吹き出し「？」 -->
          <path d="M68 16 L112 16 Q120 16 120 24 L120 44 Q120 52 112 52 L92 52 L82 61 L84 52 L68 52 Q60 52 60 44 L60 24 Q60 16 68 16 Z" fill="#DBDBDA" stroke="#505456" stroke-width="1.8" stroke-linejoin="round"/>
          <text x="90" y="42" text-anchor="middle" font-size="22" font-weight="800" fill="#505456">?</text>
          <!-- チェックリスト -->
          <rect x="148" y="14" width="46" height="50" rx="5" fill="#FFFFFF" stroke="#505456" stroke-width="1.8"/>
          <polyline points="156,28 159,31 165,24" fill="none" stroke="#C47236" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <line x1="170" y1="28" x2="186" y2="28" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
          <polyline points="156,40 159,43 165,36" fill="none" stroke="#7C8E96" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <line x1="170" y1="40" x2="186" y2="40" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
          <polyline points="156,52 159,55 165,48" fill="none" stroke="#7C8E96" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
          <line x1="170" y1="52" x2="186" y2="52" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
          <!-- 虫眼鏡 -->
          <circle cx="206" cy="44" r="11" fill="rgba(196,114,54,0.16)" stroke="#C47236" stroke-width="2"/>
          <line x1="214" y1="52" x2="223" y2="61" stroke="#C47236" stroke-width="2.6" stroke-linecap="round"/>
        </svg>`,
        "home-signpost": `<svg viewBox="0 0 280 76" class="saving-hd-svg" aria-hidden="true">
          <!-- シンプルな家 -->
          <polygon points="74,34 102,14 130,34" fill="#DBDBDA" stroke="#505456" stroke-width="2" stroke-linejoin="round"/>
          <rect x="82" y="34" width="40" height="28" fill="#FFFFFF" stroke="#505456" stroke-width="1.8"/>
          <rect x="96" y="45" width="12" height="17" rx="1.5" fill="rgba(124,142,150,0.28)" stroke="#505456" stroke-width="1.4"/>
          <!-- 道しるべ（左右2方向） -->
          <line x1="184" y1="16" x2="184" y2="64" stroke="#505456" stroke-width="2.2" stroke-linecap="round"/>
          <line x1="172" y1="64" x2="196" y2="64" stroke="#505456" stroke-width="2" stroke-linecap="round"/>
          <!-- 左矢印（電気） -->
          <path d="M184 22 L152 22 L144 29 L152 36 L184 36 Z" fill="rgba(124,142,150,0.26)" stroke="#505456" stroke-width="1.6" stroke-linejoin="round"/>
          <polyline points="166,24 161,29 166,29 162,34" fill="none" stroke="#505456" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/>
          <!-- 右矢印（炎・ガス） -->
          <path d="M184 34 L216 34 L224 41 L216 48 L184 48 Z" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.6" stroke-linejoin="round"/>
          <path d="M204 37 Q208 41 204 45 Q200 41 204 37 Z" fill="#C47236"/>
        </svg>`
      };
      const svg = svgs[key];
      if (!svg) return "";
      return `<div class="saving-hd-illust">${svg}</div>`;
    }

    function renderSubIcon(key) {
      if (!key) return "";
      const icons = {
        "blocks-receipt": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <rect x="4" y="21" width="12" height="10" rx="2" fill="#DBDBDA" stroke="#505456" stroke-width="1.6"/>
          <rect x="7" y="12" width="10" height="9" rx="2" fill="rgba(124,142,150,0.32)" stroke="#505456" stroke-width="1.6"/>
          <path d="M21 7 L31 7 L31 29 L28 27 L26 29 L24 27 L21 29 Z" fill="#FFFFFF" stroke="#505456" stroke-width="1.5" stroke-linejoin="round"/>
          <line x1="24" y1="13" x2="28" y2="13" stroke="#505456" stroke-width="1.4" stroke-linecap="round"/>
          <line x1="24" y1="18" x2="28" y2="18" stroke="#C47236" stroke-width="1.6" stroke-linecap="round"/>
        </svg>`,
        "sprout-arrow": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <circle cx="14" cy="26" r="6" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.6"/>
          <path d="M14 20 L14 13" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
          <path d="M14 15 Q9 10 7 13 Q9 17 14 15 Z" fill="rgba(124,142,150,0.38)" stroke="#505456" stroke-width="1.4"/>
          <path d="M14 13 Q19 8 21 11 Q19 15 14 13 Z" fill="rgba(124,142,150,0.38)" stroke="#505456" stroke-width="1.4"/>
          <path d="M22 22 L30 11" stroke="#C47236" stroke-width="2" stroke-linecap="round"/>
          <polyline points="25,11 30,11 30,16" fill="none" stroke="#C47236" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`,
        "slim-bars": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <line x1="6" y1="8" x2="6" y2="29" stroke="#505456" stroke-width="1.8" stroke-linecap="round"/>
          <rect x="9" y="10" width="20" height="5" rx="2" fill="#DBDBDA" stroke="#505456" stroke-width="1.4"/>
          <rect x="9" y="18" width="11" height="5" rx="2" fill="rgba(196,114,54,0.34)" stroke="#C47236" stroke-width="1.4"/>
          <circle cx="27" cy="24" r="5" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.5"/>
          <text x="27" y="26.8" text-anchor="middle" font-size="7" font-weight="800" fill="#9A4E1A">¥</text>
        </svg>`,
        "tree-coin": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <line x1="15" y1="30" x2="15" y2="19" stroke="#505456" stroke-width="2.2" stroke-linecap="round"/>
          <circle cx="15" cy="14" r="8" fill="rgba(124,142,150,0.32)" stroke="#505456" stroke-width="1.6"/>
          <circle cx="26" cy="23" r="6" fill="rgba(196,114,54,0.25)" stroke="#C47236" stroke-width="1.6"/>
          <text x="26" y="25.8" text-anchor="middle" font-size="8" font-weight="800" fill="#9A4E1A">¥</text>
          <path d="M27 8 L28 11 L31 12 L28 13 L27 16 L26 13 L23 12 L26 11 Z" fill="#C47236"/>
        </svg>`,
        "wrench-badge": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <path d="M23 8 A6 6 0 0 0 16 16 L8 24 A2.5 2.5 0 0 0 12 28 L20 20 A6 6 0 0 0 28 13 L24 15 L21 12 Z" fill="#DBDBDA" stroke="#505456" stroke-width="1.6" stroke-linejoin="round"/>
          <circle cx="26" cy="26" r="6" fill="rgba(196,114,54,0.22)" stroke="#C47236" stroke-width="1.6"/>
          <polyline points="23.5,26 25.3,27.8 28.8,24" fill="none" stroke="#C47236" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`,
        "contract-loupe": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <rect x="6" y="6" width="18" height="24" rx="3" fill="#FFFFFF" stroke="#505456" stroke-width="1.6"/>
          <line x1="10" y1="12" x2="20" y2="12" stroke="#505456" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="10" y1="17" x2="18" y2="17" stroke="#7C8E96" stroke-width="1.5" stroke-linecap="round"/>
          <line x1="10" y1="22" x2="16" y2="22" stroke="#7C8E96" stroke-width="1.5" stroke-linecap="round"/>
          <circle cx="24" cy="23" r="6" fill="rgba(196,114,54,0.18)" stroke="#C47236" stroke-width="1.8"/>
          <line x1="28.5" y1="27.5" x2="32" y2="31" stroke="#C47236" stroke-width="2.2" stroke-linecap="round"/>
        </svg>`,
        "calc-memo": `<svg viewBox="0 0 36 36" class="saving-sub-svg" aria-hidden="true">
          <rect x="6" y="6" width="18" height="24" rx="3" fill="#DBDBDA" stroke="#505456" stroke-width="1.6"/>
          <rect x="9.5" y="9.5" width="11" height="5" rx="1" fill="#FFFFFF" stroke="#7C8E96" stroke-width="1.2"/>
          <circle cx="11" cy="19" r="1.2" fill="#505456"/><circle cx="15" cy="19" r="1.2" fill="#505456"/><circle cx="19" cy="19" r="1.2" fill="#C47236"/>
          <circle cx="11" cy="24" r="1.2" fill="#505456"/><circle cx="15" cy="24" r="1.2" fill="#505456"/><circle cx="19" cy="24" r="1.2" fill="#C47236"/>
          <path d="M26 11 L31 11 L31 28 L26 28" fill="none" stroke="#505456" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/>
        </svg>`
      };
      const svg = icons[key];
      if (!svg) return "";
      return `<span class="saving-sub-icon">${svg}</span>`;
    }

    function renderCheckCards(cards) {
      if (!Array.isArray(cards) || cards.length === 0) return "";
      return `
        <div class="saving-check-grid">
          ${cards
            .map(
              (c) => `
                <div class="saving-check-card">
                  <div class="saving-check-head">
                    ${c.subIcon ? renderSubIcon(c.subIcon) : `<span class="saving-check-num">${escapeHtml(c.num || "")}</span>`}
                    <h3 class="saving-check-title">${escapeHtml(c.title || "")}</h3>
                  </div>
                  <p class="saving-check-text">${formatInlineBold(c.text || "")}</p>
                </div>
              `
            )
            .join("")}
        </div>
      `;
    }

    function renderCostCards(cards) {
      if (!Array.isArray(cards) || cards.length === 0) return "";
      return `
        <div class="saving-cost-grid">
          ${cards
            .map(
              (c) => `
                <div class="saving-cost-card ${c.free ? "saving-cost-card--free" : ""}">
                  <div class="saving-cost-label">${escapeHtml(c.label || "")}</div>
                  <div class="saving-cost-val">${escapeHtml(c.value || "")}</div>
                </div>
              `
            )
            .join("")}
        </div>
      `;
    }


    function renderChartPoint(text) {
      if (!text) return "";
      return `<div class="saving-chart-point"><span class="saving-chart-point-tag">この図のポイント</span><p>${formatInlineBold(text)}</p></div>`;
    }

    function renderTimeline35(tl) {
      if (!tl) return "";
      return `
        <div class="saving-viz-box">
          <div class="saving-viz-title">${escapeHtml(tl.title || "35年間の本体買い替え回数タイムライン")}</div>
          <div class="saving-tl-lane saving-tl-lane--base">
            <div class="saving-tl-head"><span>エコキュート（10年交換）</span><strong>計4回 ＝ 200万円</strong></div>
            <div class="saving-tl-track">
              <div class="saving-tl-node"><span>30歳</span><b>50万</b></div>
              <div class="saving-tl-node"><span>40歳</span><b>50万</b></div>
              <div class="saving-tl-node"><span>50歳</span><b>50万</b></div>
              <div class="saving-tl-node"><span>60歳</span><b>50万</b></div>
            </div>
          </div>
          <div class="saving-tl-lane saving-tl-lane--gas">
            <div class="saving-tl-head"><span>ガス給湯器（15年交換）</span><strong>計3回 ＝ 45万円（無料なら0円）</strong></div>
            <div class="saving-tl-track saving-tl-track--3">
              <div class="saving-tl-node saving-tl-node--gas"><span>30歳</span><b>15万</b></div>
              <div class="saving-tl-node saving-tl-node--gas"><span>45歳</span><b>15万</b></div>
              <div class="saving-tl-node saving-tl-node--gas"><span>60歳</span><b>15万</b></div>
            </div>
          </div>
          ${renderChartPoint(tl.point)}
        </div>
      `;
    }

    function renderStackedBar(sb) {
      if (!sb || !Array.isArray(sb.rows)) return "";
      const maxVal = Number(sb.max) || 450;
      const energyShort = sb.energyShort || "お湯";
      const clsNames = { c1: "初期", c2: "本体", c3: "基本", c4: energyShort };
      return `
        <div class="saving-viz-box">
          <div class="saving-viz-title">${escapeHtml(sb.title || "")}</div>
          <div class="saving-sb-legend">
            <span><i class="sb-c1"></i>初期工事</span>
            <span><i class="sb-c2"></i>本体・交換</span>
            <span><i class="sb-c3"></i>基本料金</span>
            <span><i class="sb-c4"></i>${escapeHtml(sb.energyLabel || "お湯張り代")}</span>
          </div>
          <div class="saving-sb-list">
            ${sb.rows
              .map((r) => {
                const activeParts = (r.parts || []).filter((p) => p.val > 0);
                const segs = activeParts
                  .map(
                    (p) =>
                      `<div class="saving-sb-seg sb-${escapeHtml(p.cls)}" style="width:${((p.val / maxVal) * 100).toFixed(2)}%;" title="${escapeHtml(p.label || "")}">${p.val >= 65 ? `<span>${p.val}万</span>` : ""}</div>`
                  )
                  .join("");
                const diffCls = r.diffTone === "high" ? "saving-sb-diff saving-sb-diff--high" : "saving-sb-diff";
                const diffHtml = r.diffBadge
                  ? `<span class="${diffCls}">${escapeHtml(r.diffBadge)}</span>`
                  : "";
                const breakdown = activeParts
                  .map(
                    (p) =>
                      `<span class="saving-sb-chip"><i class="sb-${escapeHtml(p.cls)}"></i>${escapeHtml(p.short || clsNames[p.cls] || "")}${p.val}万</span>`
                  )
                  .join("");
                return `
                  <div class="saving-sb-row ${r.isBase ? "saving-sb-row--base" : ""}">
                    ${r.baseBadge ? `<div class="saving-sb-base-tag">${escapeHtml(r.baseBadge)}</div>` : ""}
                    <div class="saving-sb-meta">
                      <span class="saving-sb-name">${escapeHtml(r.label)}</span>
                      <strong class="saving-sb-total">${escapeHtml(r.totalText)}</strong>
                    </div>
                    <div class="saving-sb-bar">${segs}</div>
                    ${diffHtml || breakdown ? `<div class="saving-sb-breakdown">${diffHtml}${breakdown}</div>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
          ${sb.note ? `<p class="saving-viz-note">${escapeHtml(sb.note)}</p>` : ""}
          ${renderChartPoint(sb.point)}
        </div>
      `;
    }

    function renderDivergingBar(db) {
      if (!db || !Array.isArray(db.rows)) return "";
      const maxAbs = Number(db.maxAbs) || 340;
      const baseHtml = db.baseText
        ? `
          <div class="saving-du-base">
            <span class="saving-sb-base-tag">比較の基準</span>
            <div class="saving-du-base-single">${escapeHtml(db.baseText)}</div>
          </div>
        `
        : db.baseLabel
          ? `
            <div class="saving-du-base">
              <span class="saving-sb-base-tag">比較の基準（±0円）</span>
              <div class="saving-du-base-row">
                <strong>${escapeHtml(db.baseLabel)}</strong>
                <span>${escapeHtml(db.baseAmount || "")}</span>
              </div>
            </div>
          `
          : "";
      return `
        <div class="saving-viz-box">
          <div class="saving-viz-title">${escapeHtml(db.title || "")}</div>
          ${baseHtml}
          <div class="saving-dv-axis-labels">
            <span>← 高い（マイナス）</span>
            <span>基準（±0）</span>
            <span>お得（プラス） →</span>
          </div>
          <div class="saving-dv-list">
            ${db.rows
              .map((r) => {
                const pct = Math.min(68, (Math.abs(r.val) / maxAbs) * 68).toFixed(1);
                const barLabel = escapeHtml(r.barText || r.text || "");
                const leftSide =
                  r.val < 0
                    ? `<span class="saving-dv-bar-lbl dv-neg-txt">${barLabel}</span><div class="saving-dv-bar saving-dv-bar--neg" style="width:${pct}%"></div>`
                    : "";
                const rightSide =
                  r.val > 0
                    ? `<div class="saving-dv-bar saving-dv-bar--pos" style="width:${pct}%"></div><span class="saving-dv-bar-lbl dv-pos-txt">${barLabel}</span>`
                    : "";
                return `
                  <div class="saving-dv-row ${r.isBase ? "saving-dv-row--base" : ""}">
                    <div class="saving-dv-meta">
                      <span>${escapeHtml(r.label)}</span>
                      <strong class="${r.val > 0 ? "dv-pos-txt" : r.val < 0 ? "dv-neg-txt" : ""}">${escapeHtml(r.text)}</strong>
                    </div>
                    <div class="saving-dv-track saving-dv-track--grid">
                      <div class="saving-dv-half saving-dv-half--left">${leftSide}</div>
                      <div class="saving-dv-zero"></div>
                      <div class="saving-dv-half saving-dv-half--right">${rightSide}</div>
                    </div>
                    ${r.simpleText ? `<div class="saving-dv-sub">${escapeHtml(r.simpleText)}</div>` : ""}
                  </div>
                `;
              })
              .join("")}
          </div>
          ${renderChartPoint(db.point)}
        </div>
      `;
    }

    function renderDualBar(du) {
      if (!du || !Array.isArray(du.rows)) return "";
      const scaleMax = Number(du.scaleMax) || 960;
      const ticks = Array.isArray(du.ticks) ? du.ticks : [0, 200, 400, 600, 800];
      const baseHtml = du.baseText
        ? `
          <div class="saving-du-base">
            <span class="saving-sb-base-tag">比較の基準</span>
            <div class="saving-du-base-single">${escapeHtml(du.baseText)}</div>
          </div>
        `
        : du.baseLabel
          ? `
            <div class="saving-du-base">
              <span class="saving-sb-base-tag">比較の基準（±0円）</span>
              <div class="saving-du-base-row">
                <strong>${escapeHtml(du.baseLabel)}</strong>
                <span>${escapeHtml(du.baseAmount || "")}</span>
              </div>
            </div>
          `
          : "";
      const gridLinesHtml = ticks
        .map((t) => `<span class="saving-du-grid-line" style="left:${((t / scaleMax) * 100).toFixed(2)}%"></span>`)
        .join("");
      const axisTicksHtml = ticks
        .map(
          (t, i) =>
            `<span class="saving-du-tick" style="left:${((t / scaleMax) * 100).toFixed(2)}%">${i === ticks.length - 1 ? `${t}万` : t}</span>`
        )
        .join("");
      return `
        <div class="saving-viz-box">
          <div class="saving-viz-title">${escapeHtml(du.title || "")}</div>
          ${baseHtml}
          <div class="saving-sb-legend">
            <span><i class="du-c1"></i>${escapeHtml(du.legendSimple || "そのまま貯金した場合")}</span>
            <span><i class="du-c2"></i>${escapeHtml(du.legendInvest || "年利5%で運用した場合（65歳時点）")}</span>
          </div>
          <div class="saving-du-axis">${axisTicksHtml}</div>
          <div class="saving-du-list">
            ${du.rows
              .map(
                (r) => `
                  <div class="saving-du-row ${r.isTop ? "saving-du-row--top" : ""}">
                    <div class="saving-du-head">
                      <span class="saving-du-name">${escapeHtml(r.label)}</span>
                      ${r.badge ? `<span class="saving-du-badge">${escapeHtml(r.badge)}</span>` : ""}
                    </div>
                    <div class="saving-du-bars saving-du-bars--grid">
                      <div class="saving-du-grid" aria-hidden="true">${gridLinesHtml}</div>
                      <div class="saving-du-line">
                        <div class="saving-du-bar saving-du-bar--simple" style="width:${((r.simple / scaleMax) * 100).toFixed(2)}%"></div>
                        <span class="saving-du-num">${escapeHtml(r.simpleText)}</span>
                      </div>
                      <div class="saving-du-line">
                        <div class="saving-du-bar saving-du-bar--invest" style="width:${((r.invest / scaleMax) * 100).toFixed(2)}%"></div>
                        <span class="saving-du-num saving-du-num--invest">${escapeHtml(r.investText)}</span>
                      </div>
                    </div>
                    ${r.boostText ? `<div class="saving-du-boost">${escapeHtml(r.boostText)}</div>` : ""}
                  </div>
                `
              )
              .join("")}
          </div>
          ${renderChartPoint(du.point)}
        </div>
      `;
    }

    function renderLumpSumChart(ls) {
      if (!ls) return "";
      return `
        <div class="saving-viz-box">
          <div class="saving-viz-title">${escapeHtml(ls.title || "")}</div>
          <div class="saving-sb-legend">
            <span><i class="du-c2"></i>年利5%で運用（約631万円）</span>
            <span><i class="du-c1"></i>貯金のみ（元本200万円）</span>
          </div>
          <div class="saving-ls-panel">
            <svg viewBox="0 0 340 218" class="saving-linechart-svg" role="img" aria-label="10年ごとの50万円を年利5%で運用した場合の累計推移：貯金のみ200万円に対し65歳時点で約631万円">
              <!-- グリッド線（Y軸：0万=182, 660万=26, 0.236px/万） -->
              <line x1="34" y1="182" x2="324" y2="182" stroke="rgba(80,84,86,0.32)" stroke-width="1.5" />
              <line x1="34" y1="24" x2="34" y2="182" stroke="rgba(80,84,86,0.32)" stroke-width="1.5" />
              <line x1="34" y1="135" x2="324" y2="135" stroke="rgba(80,84,86,0.12)" stroke-dasharray="3 3" />
              <line x1="34" y1="87" x2="324" y2="87" stroke="rgba(80,84,86,0.12)" stroke-dasharray="3 3" />
              <line x1="34" y1="40" x2="324" y2="40" stroke="rgba(80,84,86,0.12)" stroke-dasharray="3 3" />

              <!-- Y軸目盛 -->
              <text x="29" y="185" text-anchor="end" font-size="8.5" fill="#505456">0</text>
              <text x="29" y="138" text-anchor="end" font-size="8.5" fill="#505456">200</text>
              <text x="29" y="90" text-anchor="end" font-size="8.5" fill="#505456">400</text>
              <text x="29" y="43" text-anchor="end" font-size="8.5" fill="#505456">600</text>
              <text x="29" y="20" text-anchor="end" font-size="8" fill="#505456">万円</text>

              <!-- 2本の線の間の塗りつぶし（運用で増えた分） -->
              <path d="M 58 170 C 94 163, 114 157, 130 151 C 164 137, 184 128, 202 119 C 236 99, 256 82, 274 66 C 292 50, 304 41, 314 33 L 314 135 L 274 135 L 274 147 L 202 147 L 202 158 L 130 158 L 130 170 Z" fill="rgba(196,114,54,0.15)" />

              <!-- 貯金のみ（階段点線：50->100->150->200万円） -->
              <path d="M 58 170 L 130 170 L 130 158 L 202 158 L 202 147 L 274 147 L 274 135 L 314 135" fill="none" stroke="#7C8E96" stroke-width="2.4" stroke-dasharray="4 2.5" />
              <circle cx="314" cy="135" r="3.5" fill="#7C8E96" />

              <!-- 年利5%運用の累計実線（30歳50万 -> 40歳132万 -> 50歳268万 -> 60歳491万 -> 65歳約631万） -->
              <path d="M 58 170 C 94 163, 114 157, 130 151 C 164 137, 184 128, 202 119 C 236 99, 256 82, 274 66 C 292 50, 304 41, 314 33" fill="none" stroke="#C47236" stroke-width="3.2" stroke-linecap="round" />
              <circle cx="58" cy="170" r="3.2" fill="#C47236" />
              <circle cx="130" cy="151" r="3.2" fill="#C47236" />
              <circle cx="202" cy="119" r="3.2" fill="#C47236" />
              <circle cx="274" cy="66" r="3.2" fill="#C47236" />
              <circle cx="314" cy="33" r="5" fill="#C47236" />

              <!-- ラベル類 -->
              <rect x="166" y="10" width="144" height="21" rx="10.5" fill="#C47236" />
              <text x="238" y="24" text-anchor="middle" font-size="10.5" font-weight="800" fill="#FFFFFF">65歳合計 約631万円</text>

              <text x="255" y="106" text-anchor="middle" font-size="9.5" font-weight="800" fill="#9A4E1A" paint-order="stroke" stroke="#E7E7E5" stroke-width="3.5" stroke-linejoin="round">運用で増えた分</text>
              <text x="255" y="119" text-anchor="middle" font-size="10.5" font-weight="800" fill="#9A4E1A" paint-order="stroke" stroke="#E7E7E5" stroke-width="3.5" stroke-linejoin="round">＋約431万円</text>

              <text x="314" y="158" text-anchor="end" font-size="9.5" font-weight="700" fill="#505456" paint-order="stroke" stroke="#E7E7E5" stroke-width="3.5" stroke-linejoin="round">貯金のみ 200万円</text>

              <!-- X軸ラベル -->
              <text x="58" y="198" text-anchor="middle" font-size="9.5" font-weight="700" fill="#505456">30歳</text>
              <text x="130" y="198" text-anchor="middle" font-size="9.5" font-weight="700" fill="#505456">40歳</text>
              <text x="202" y="198" text-anchor="middle" font-size="9.5" font-weight="700" fill="#505456">50歳</text>
              <text x="274" y="198" text-anchor="middle" font-size="9.5" font-weight="700" fill="#505456">60歳</text>
              <text x="314" y="198" text-anchor="middle" font-size="9.5" font-weight="800" fill="#9A4E1A">65歳</text>
            </svg>
          </div>
          <div class="saving-ls-cards-title">各回の50万円は、65歳時点でいくらに育つ？</div>
          <div class="saving-ls-cards">
            <div class="saving-ls-card saving-ls-card--top">
              <div class="saving-ls-card-age">30歳（初回・35年運用）</div>
              <div class="saving-ls-card-val">50万 → <strong>約287万円</strong></div>
              <div class="saving-ls-card-mult">約5.7倍に成長</div>
            </div>
            <div class="saving-ls-card">
              <div class="saving-ls-card-age">40歳（2回目・25年運用）</div>
              <div class="saving-ls-card-val">50万 → <strong>約174万円</strong></div>
              <div class="saving-ls-card-mult">約3.5倍に成長</div>
            </div>
            <div class="saving-ls-card">
              <div class="saving-ls-card-age">50歳（3回目・15年運用）</div>
              <div class="saving-ls-card-val">50万 → <strong>約106万円</strong></div>
              <div class="saving-ls-card-mult">約2.1倍に成長</div>
            </div>
            <div class="saving-ls-card">
              <div class="saving-ls-card-age">60歳（4回目・5年運用）</div>
              <div class="saving-ls-card-val">50万 → <strong>約64万円</strong></div>
              <div class="saving-ls-card-mult">約1.3倍に成長</div>
            </div>
          </div>
          <div class="saving-ls-summary">4回分合計：元本 200万円 → 65歳時点で <strong>約631万円</strong></div>
          ${renderChartPoint(ls.point)}
        </div>
      `;
    }

    function renderRecommendPair(rp) {
      if (!rp || !rp.left || !rp.right) return "";
      return `
        <div class="saving-rec-grid">
          <div class="saving-rec-card">
            <div class="saving-rec-badge">${escapeHtml(rp.left.badge || "エコキュート向き")}</div>
            <div class="saving-rec-title">${escapeHtml(rp.left.title || "")}</div>
            <p class="saving-rec-text">${formatInlineBold(rp.left.text || "")}</p>
          </div>
          <div class="saving-rec-card saving-rec-card--gas">
            <div class="saving-rec-badge saving-rec-badge--gas">${escapeHtml(rp.right.badge || "ガス給湯器向き")}</div>
            <div class="saving-rec-title">${escapeHtml(rp.right.title || "")}</div>
            <p class="saving-rec-text">${formatInlineBold(rp.right.text || "")}</p>
          </div>
        </div>
      `;
    }

    function renderChapterSummary(cs) {
      if (!cs) return "";
      return `
        <div class="saving-chapter-summary">
          ${cs.label ? `<span class="saving-chapter-summary-label">${escapeHtml(cs.label)}</span>` : ""}
          <p class="saving-chapter-summary-text">${formatInlineBold(cs.text || "")}</p>
        </div>
      `;
    }

    function renderSubSections(list) {
      if (!Array.isArray(list) || list.length === 0) return "";
      return list
        .map(
          (ss) => `
            <div class="saving-subsec">
              ${
                ss.heading
                  ? `<h3 class="saving-table-subheading ${ss.subIcon ? "saving-table-subheading--with-icon" : ""}">${ss.subIcon ? renderSubIcon(ss.subIcon) : ""}<span>${escapeHtml(ss.heading)}</span></h3>`
                  : ""
              }
              ${renderParagraphs(ss.paragraphs)}
              ${renderBullets(ss.bullets)}
              ${renderCallout(ss.beforeCallout)}
              ${ss.timeline35 ? renderTimeline35(ss.timeline35) : ""}
              ${ss.stackedBar ? renderStackedBar(ss.stackedBar) : ""}
              ${ss.divergingBar ? renderDivergingBar(ss.divergingBar) : ""}
              ${ss.dualBar ? renderDualBar(ss.dualBar) : ""}
              ${ss.lumpSumChart ? renderLumpSumChart(ss.lumpSumChart) : ""}
              ${ss.table ? renderTableBlock(ss.table) : ""}
              ${renderParagraphs(ss.afterParagraphs)}
              ${renderCallout(ss.callout)}
            </div>
          `
        )
        .join("");
    }

    const tocItems = blocks
      .map((b, i) => (b && b.heading && b.type !== "intro" ? { id: `saving-blk-${i}`, title: b.heading } : null))
      .filter(Boolean);

    function renderToc() {
      if (tocItems.length === 0) return "";
      return `
        <nav class="saving-toc" aria-label="目次">
          <div class="saving-toc-title">目次（タップで移動）</div>
          <ul class="saving-toc-list">
            ${tocItems
              .map(
                (it) => `
                  <li>
                    <button type="button" class="saving-toc-btn" data-scroll-target="${escapeHtml(it.id)}">
                      <span>${escapeHtml(it.title)}</span>
                      <span class="saving-toc-arrow" aria-hidden="true">↓</span>
                    </button>
                  </li>
                `
              )
              .join("")}
          </ul>
        </nav>
      `;
    }

    return blocks
      .map((blk, idx) => {
        const headingId = `saving-blk-${idx}`;
        const secClass =
          blk.type === "summary"
            ? "detail-section saving-sec-summary"
            : blk.type === "bonus"
              ? "detail-section saving-sec-bonus"
              : "detail-section";
        const headingHtml = blk.heading
          ? blk.type === "intro"
            ? `<h2 id="${headingId}" class="saving-intro-heading">${escapeHtml(blk.heading)}</h2>`
            : `<h2 id="${headingId}" class="detail-subheading">${escapeHtml(blk.heading)}</h2>`
          : "";

        const subBoxHtml = blk.subBox
          ? blk.subBox.accordion
            ? `
              <details class="saving-accordion">
                <summary class="saving-accordion-summary">
                  <span class="saving-accordion-label">${blk.subBox.subIcon ? renderSubIcon(blk.subBox.subIcon) : ""}<span>${escapeHtml(blk.subBox.heading || "くわしい計算条件を見る（タップで開く）")}</span></span>
                </summary>
                <div class="saving-accordion-body">
                  ${renderBullets(blk.subBox.bullets)}
                  ${blk.subBox.note ? `<p class="saving-accordion-note">${escapeHtml(blk.subBox.note)}</p>` : ""}
                </div>
              </details>
            `
            : `
              <div class="saving-subbox">
                ${blk.subBox.heading ? `<h3 class="saving-subbox-title">${escapeHtml(blk.subBox.heading)}</h3>` : ""}
                ${renderBullets(blk.subBox.bullets)}
              </div>
            `
          : "";

        const inner = `
          ${headingHtml}
          ${blk.headingIllust ? renderHeadingIllust(blk.headingIllust) : ""}
          ${blk.figure ? renderSavingFigure(blk.figure) : ""}
          ${blk.barChart ? renderBarChart(blk.barChart) : ""}
          ${blk.lineChart35 ? renderLineChart35() : ""}
          ${blk.timeline35 ? renderTimeline35(blk.timeline35) : ""}
          ${blk.stackedBar ? renderStackedBar(blk.stackedBar) : ""}
          ${blk.divergingBar ? renderDivergingBar(blk.divergingBar) : ""}
          ${blk.dualBar ? renderDualBar(blk.dualBar) : ""}
          ${blk.lumpSumChart ? renderLumpSumChart(blk.lumpSumChart) : ""}
          ${blk.recommendPair ? renderRecommendPair(blk.recommendPair) : ""}
          ${blk.vsBanner ? renderVsBanner(blk.vsBanner) : ""}
          ${blk.gapPair ? renderGapPair(blk.gapPair) : ""}
          ${blk.costCards ? renderCostCards(blk.costCards) : ""}
          ${renderParagraphs(blk.paragraphs)}
          ${renderBullets(blk.bullets)}
          ${renderCallout(blk.guideBox)}
          ${blk.table ? renderTableBlock(blk.table) : ""}
          ${Array.isArray(blk.tables) ? blk.tables.map(renderTableBlock).join("") : ""}
          ${renderProsCons(blk.prosCons)}
          ${renderCheckCards(blk.checkCards)}
          ${renderSubSections(blk.subSections)}
          ${renderCallout(blk.midCallout)}
          ${renderParagraphs(blk.afterParagraphs)}
          ${renderCallout(blk.callout)}
          ${subBoxHtml}
          ${renderChapterSummary(blk.chapterSummary)}
          ${blk.showToc ? renderToc() : ""}
        `;
        return `<section class="${secClass}" ${blk.heading ? `aria-labelledby="${headingId}"` : ""}>${inner}</section>`;
      })
      .join("");
  }

  function renderSavingDetail(cat, item) {
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;
    const tags = Array.isArray(item.tags) ? item.tags : [];

    const hasColumnCards =
      item.monthlyImpact &&
      Array.isArray(item.monthlyImpact.cards) &&
      item.monthlyImpact.cards.some((c) => Array.isArray(c.columns) && c.columns.length > 0);

    const monthlyImpactHtml =
      item.monthlyImpact && Array.isArray(item.monthlyImpact.cards) && item.monthlyImpact.cards.length > 0
        ? `
          <section class="saving-impact" aria-labelledby="saving-impact-heading">
            <h2 id="saving-impact-heading" class="saving-impact-heading">${escapeHtml(item.monthlyImpact.heading || "お得になる金額の目安")}</h2>
            ${item.monthlyImpact.lead ? `<p class="saving-impact-lead">${formatInlineBold(item.monthlyImpact.lead)}</p>` : ""}
            <div class="saving-impact-grid ${hasColumnCards ? "saving-impact-grid--stack" : ""}">
              ${item.monthlyImpact.cards
                .map((c) => {
                  if (Array.isArray(c.columns) && c.columns.length > 0) {
                    return `
                      <div class="saving-impact-card">
                        <div class="saving-impact-label">${escapeHtml(c.label || "")}</div>
                        <div class="saving-impact-cols">
                          ${c.columns
                            .map(
                              (col) => `
                                <div class="saving-impact-col ${col.highlight ? "saving-impact-col--highlight" : ""}">
                                  <div class="saving-impact-period">${escapeHtml(col.period || "")}</div>
                                  <div class="saving-impact-amount">${escapeHtml(col.amount || "")}</div>
                                </div>
                              `
                            )
                            .join("")}
                        </div>
                      </div>
                    `;
                  }
                  return `
                    <div class="saving-impact-card ${c.fullWidth ? "saving-impact-card--full" : ""}">
                      <div class="saving-impact-label">${escapeHtml(c.label || "")}</div>
                      <div class="saving-impact-diff">${escapeHtml(c.diff || "")}</div>
                      ${c.detail ? `<div class="saving-impact-detail">${escapeHtml(c.detail)}</div>` : ""}
                    </div>
                  `;
                })
                .join("")}
            </div>
          </section>
        `
        : "";

    const conditionsHtml =
      Array.isArray(item.conditions) && item.conditions.length > 0
        ? `
          <section class="detail-section" aria-labelledby="saving-cond-heading">
            <h2 id="saving-cond-heading" class="detail-subheading">${escapeHtml(item.conditionsHeading || "比較の設定条件")}</h2>
            <dl class="saving-conditions">
              ${item.conditions
                .map(
                  (c) => `
                    <div class="saving-condition-row">
                      <dt class="saving-condition-label">${escapeHtml(c.label || "")}</dt>
                      <dd class="saving-condition-val">${formatInlineBold(c.value || "")}</dd>
                    </div>
                  `
                )
                .join("")}
            </dl>
          </section>
        `
        : "";

    const highlightsHtml =
      Array.isArray(item.priceHighlights) && item.priceHighlights.length > 0
        ? `
          <div class="saving-highlights">
            ${item.priceHighlights
              .map(
                (h) => `
                  <div class="saving-highlight-card ${h.accent ? "saving-highlight-card--accent" : ""}">
                    <div class="saving-highlight-label">${escapeHtml(h.label || "")}</div>
                    <div class="saving-highlight-price">${escapeHtml(h.price || "")}</div>
                    ${h.sub ? `<div class="saving-highlight-sub">${escapeHtml(h.sub)}</div>` : ""}
                  </div>
                `
              )
              .join("")}
          </div>
        `
        : "";

    function buildSavingTableSection(tableObj, headingId, defaultHeading, includeVisuals) {
      if (!tableObj || !Array.isArray(tableObj.headers) || !Array.isArray(tableObj.rows)) return "";
      return `
        <section class="detail-section" aria-labelledby="${headingId}">
          <h2 id="${headingId}" class="detail-subheading">${escapeHtml(tableObj.heading || defaultHeading)}</h2>
          ${includeVisuals ? renderSavingFigure(item.tableImage) : ""}
          ${includeVisuals ? highlightsHtml : ""}
          <div class="saving-table-wrap">
            <table class="saving-table">
              <thead>
                <tr>
                  ${tableObj.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join("")}
                </tr>
              </thead>
              <tbody>
                ${tableObj.rows
                  .map(
                    (row) => `
                      <tr>
                        ${row.map((cell) => `<td>${formatInlineBold(cell)}</td>`).join("")}
                      </tr>
                    `
                  )
                  .join("")}
              </tbody>
            </table>
          </div>
          ${
            tableObj.caption
              ? `<p class="saving-table-caption">${formatInlineBold(tableObj.caption)}</p>`
              : ""
          }
        </section>
      `;
    }

    const dailyTableHtml = buildSavingTableSection(
      item.dailyComparisonTable,
      "saving-daily-table-heading",
      "1日あたりの総額比較（1回）",
      true
    );
    const tableHtml =
      buildSavingTableSection(
        item.comparisonTable,
        "saving-table-heading",
        "1ヶ月あたりの総額比較（30日）",
        !dailyTableHtml
      ) || (!dailyTableHtml ? highlightsHtml : "");

    const gapCardHtml =
      item.gapCard && item.gapCard.daily && item.gapCard.special
        ? `
          <section class="detail-section" aria-labelledby="saving-gap-heading">
            <h2 id="saving-gap-heading" class="detail-subheading">${escapeHtml(item.gapCard.heading || "普段はシャワー、たまに湯船で「非日常」")}</h2>
            ${renderSavingFigure(item.gapCard.image)}
            <div class="saving-gap-pair">
              <div class="saving-gap-item">
                <span class="saving-gap-kicker">${escapeHtml(item.gapCard.daily.kicker || "日常")}</span>
                <span class="saving-gap-label">${escapeHtml(item.gapCard.daily.label || "")}</span>
              </div>
              <div class="saving-gap-item saving-gap-item--special">
                <span class="saving-gap-kicker">${escapeHtml(item.gapCard.special.kicker || "非日常")}</span>
                <span class="saving-gap-label">${escapeHtml(item.gapCard.special.label || "")}</span>
              </div>
            </div>
            ${item.gapCard.note ? `<p class="saving-gap-note">${formatInlineBold(item.gapCard.note)}</p>` : ""}
          </section>
        `
        : "";

    const prosConsHtml =
      Array.isArray(item.prosCons) && item.prosCons.length > 0
        ? `
          <section class="detail-section" aria-labelledby="saving-proscons-heading">
            <h2 id="saving-proscons-heading" class="detail-subheading">${escapeHtml(item.prosConsHeading || "メリット・デメリット")}</h2>
            <div class="saving-proscons-grid">
              ${item.prosCons
                .map(
                  (pc) => `
                    <div class="saving-proscons-card">
                      <h3 class="saving-proscons-title">${escapeHtml(pc.title || "")}</h3>
                      ${
                        Array.isArray(pc.pros) && pc.pros.length > 0
                          ? `
                            <div class="saving-proscons-block">
                              <div class="saving-proscons-badge saving-proscons-badge--pro">メリット</div>
                              <ul class="saving-proscons-list">
                                ${pc.pros.map((p) => `<li>${formatInlineBold(p)}</li>`).join("")}
                              </ul>
                            </div>
                          `
                          : ""
                      }
                      ${
                        Array.isArray(pc.cons) && pc.cons.length > 0
                          ? `
                            <div class="saving-proscons-block">
                              <div class="saving-proscons-badge saving-proscons-badge--con">デメリット</div>
                              <ul class="saving-proscons-list">
                                ${pc.cons.map((c) => `<li>${formatInlineBold(c)}</li>`).join("")}
                              </ul>
                            </div>
                          `
                          : ""
                      }
                    </div>
                  `
                )
                .join("")}
            </div>
          </section>
        `
        : "";

    const sectionsHtml = (Array.isArray(item.sections) ? item.sections : [])
      .map((sec) => {
        const parasHtml = (Array.isArray(sec.paragraphs) ? sec.paragraphs : [])
          .map((p) => `<p class="saving-paragraph">${formatInlineBold(p)}</p>`)
          .join("");
        const bulletsHtml =
          Array.isArray(sec.bullets) && sec.bullets.length > 0
            ? `<ul class="saving-bullets">${sec.bullets.map((b) => `<li>${formatInlineBold(b)}</li>`).join("")}</ul>`
            : "";
        return `
          <section class="detail-section">
            <h2 class="detail-subheading">${escapeHtml(sec.heading || "")}</h2>
            ${parasHtml}
            ${bulletsHtml}
          </section>
        `;
      })
      .join("");

    const retirementHtml =
      item.retirementBox && Array.isArray(item.retirementBox.rows) && item.retirementBox.rows.length > 0
        ? `
          <section class="saving-retire" aria-labelledby="saving-retire-heading">
            <h2 id="saving-retire-heading" class="saving-retire-heading">${escapeHtml(item.retirementBox.heading || "30歳〜65歳（35年間）で貯まる老後資金")}</h2>
            <div class="saving-retire-table-wrap">
              <table class="saving-retire-table">
                <thead>
                  <tr>
                    <th>種類</th>
                    <th>貯金のみ</th>
                    <th>年利5%で運用</th>
                  </tr>
                </thead>
                <tbody>
                  ${item.retirementBox.rows
                    .map(
                      (r) => `
                        <tr>
                          <td>${escapeHtml(r.label || "")}</td>
                          <td><strong>${escapeHtml(r.simple || "")}</strong></td>
                          <td class="saving-retire-invest"><strong>${escapeHtml(r.invest || "")}</strong></td>
                        </tr>
                      `
                    )
                    .join("")}
                </tbody>
              </table>
            </div>
          </section>
        `
        : "";

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
      </div>

      <article class="detail-article">
        <header class="detail-header">
          <div class="detail-meta-row">
            <span class="detail-kicker">${escapeHtml(cat.label)}</span>
            ${item.date ? `<span class="detail-date">${escapeHtml(item.date)}</span>` : ""}
          </div>
          <h1 class="detail-title">${escapeHtml(getItemTitle(item))}</h1>
          ${item.subtitle ? `<p class="detail-subtitle">${escapeHtml(item.subtitle)}</p>` : ""}
          ${tags.length > 0 ? renderTagsRow(tags) : ""}
        </header>

        ${
          item.greeting
            ? `<div class="saving-greeting"><p class="saving-greeting-text">${formatInlineBold(item.greeting)}</p></div>`
            : ""
        }
        ${renderSavingFigure(item.heroImage)}
        ${Array.isArray(item.blocks) && item.blocks.length > 0 ? renderSavingBlocks(item.blocks) : ""}
        ${
          item.background
            ? `
              <div class="saving-callout">
                ${item.backgroundLabel ? `<div class="saving-callout-label">${escapeHtml(item.backgroundLabel)}</div>` : ""}
                <p class="saving-callout-text">${formatInlineBold(item.background)}</p>
              </div>
            `
            : ""
        }
        ${monthlyImpactHtml}
        ${retirementHtml}

        ${dailyTableHtml}
        ${tableHtml}
        ${conditionsHtml}
        ${gapCardHtml || prosConsHtml ? '<hr class="saving-topic-divider">' : ""}
        ${gapCardHtml}
        ${prosConsHtml}
        ${sectionsHtml}

        ${
          item.conclusion
            ? `
              <section class="detail-section" aria-labelledby="saving-conclusion-heading">
                <h2 id="saving-conclusion-heading" class="detail-subheading">${escapeHtml(item.conclusionHeading || "まとめ")}</h2>
                <div class="saving-callout saving-callout--conclusion saving-callout--final">
                  <p class="saving-callout-text">${formatInlineBold(item.conclusion)}</p>
                </div>
              </section>
            `
            : ""
        }

        ${
          item.summaryNote
            ? `
              <section class="detail-section" aria-labelledby="saving-summary-heading">
                <h2 id="saving-summary-heading" class="detail-subheading">まとめ</h2>
                <div class="tips-box">${formatInlineBold(item.summaryNote)}</div>
              </section>
            `
            : ""
        }

        ${
          item.nextArticle && item.nextArticle.title
            ? `
              <section class="detail-section" aria-labelledby="saving-next-heading">
                <div class="saving-next-card">
                  <div id="saving-next-heading" class="saving-next-label">${escapeHtml(item.nextArticle.label || "次回記事（予定）")}</div>
                  <div class="saving-next-title">${escapeHtml(item.nextArticle.title)}</div>
                </div>
              </section>
            `
            : ""
        }
      </article>
    `;
  }

  function renderDetailByCategoryAndItem(cat, item) {
    if (cat.type === "recipe") {
      renderRecipeDetail(cat, item);
    } else if (cat.type === "haul") {
      renderHaulDetail(cat, item);
    } else if (cat.type === "gear") {
      renderGearDetail(cat, item);
    } else if (cat.type === "saving") {
      renderSavingDetail(cat, item);
    } else if (cat.type === "app") {
      renderAppDetail(cat, item);
    } else {
      renderGenericDetail(cat, item);
    }
  }

  /* ---------- Story Links View (#/links) ---------- */

  function buildLinksViewState() {
    const visibleCategories = getVisibleCategories();
    const selectedCat =
      state.linksCategory === "all"
        ? null
        : visibleCategories.find((c) => c.id === state.linksCategory) || null;
    if (state.linksCategory !== "all" && !selectedCat) {
      state.linksCategory = "all";
    }

    const isRecipeCategorySelected = Boolean(selectedCat && selectedCat.type === "recipe");
    const targetCategories = selectedCat ? [selectedCat] : visibleCategories;

    const groups = [];
    if (!selectedCat) {
      groups.push({
        title: "Home & Categories",
        items: [
          { title: "Home", hash: "#/", date: "" },
          ...visibleCategories.map((cat) => ({
            title: `${cat.label}${cat.ja ? `（${cat.ja}）` : ""}`,
            hash: `#/category/${encodeURIComponent(cat.id)}`,
            date: ""
          }))
        ]
      });
    }

    targetCategories.forEach((cat) => {
      if (cat.type === "gear") {
        const allGearItems = getItems(cat.id);
        const gearGroups = getGearCategoryGroups(allGearItems);
        const gearCategoryUrls = [
          {
            title: `${cat.label} — カテゴリー選択`,
            hash: `#/category/${encodeURIComponent(cat.id)}`,
            date: ""
          },
          {
            title: `${cat.label} — すべて表示（全${allGearItems.length}件）`,
            hash: `#/category/${encodeURIComponent(cat.id)}/all`,
            date: ""
          },
          ...gearGroups.map((grp) => ({
            title: `${cat.label} — ${grp.name}（${grp.count}件）`,
            hash: `#/category/${encodeURIComponent(cat.id)}/${encodeURIComponent(grp.name)}`,
            date: ""
          }))
        ];
        groups.push({
          title: `${cat.label} カテゴリー別 URL`,
          items: gearCategoryUrls
        });
      }

      let items = [...getItems(cat.id)];

      if (cat.type === "recipe" && isRecipeCategorySelected && state.linksRecipeTag !== "すべて") {
        items = items.filter((item) => {
          const tagSet = new Set([
            ...(Array.isArray(item.tier1) ? item.tier1 : []),
            ...(Array.isArray(item.categoryTags) ? item.categoryTags : [])
          ]);
          return tagSet.has(state.linksRecipeTag);
        });
      }

      const hasDatedItems = items.some((it) => parseDateValue(it?.date) !== -Infinity);
      if (cat.type === "recipe" || hasDatedItems) {
        items.sort((a, b) => compareItemsByDate(a, b, state.linksSortOrder));
      }

      groups.push({
        title: `${cat.label}${cat.ja ? ` — ${cat.ja}` : ""}`,
        items: items.map((item) => ({
          title: getItemTitle(item),
          hash: getItemUrlHash(cat, item),
          date: item.date ? String(item.date).trim() : ""
        }))
      });
    });

    const visibleGroups = groups.filter((g) => g.items.length > 0);
    const totalCount = visibleGroups.reduce((sum, g) => sum + g.items.length, 0);
    const showSortToggle =
      !selectedCat ||
      isRecipeCategorySelected ||
      visibleGroups.some((g) => g.items.some((it) => it.date));

    return {
      visibleCategories,
      isRecipeCategorySelected,
      visibleGroups,
      totalCount,
      showSortToggle
    };
  }

  function renderLinksControlsHtml(viewState) {
    const { visibleCategories, isRecipeCategorySelected, totalCount, showSortToggle } = viewState;
    const categoryChipsHtml = [
      `<button type="button" class="chip ${state.linksCategory === "all" ? "is-active" : ""}" data-links-category="all">すべて</button>`,
      ...visibleCategories.map((cat) => {
        const activeClass = state.linksCategory === cat.id ? "is-active" : "";
        return `<button type="button" class="chip ${activeClass}" data-links-category="${escapeHtml(cat.id)}">${escapeHtml(cat.label)}</button>`;
      })
    ].join("");

    const tier1List = state.filters.tier1 || [];
    const tier1BarHtml =
      isRecipeCategorySelected && tier1List.length > 0
        ? `
          <div id="links-tier1-bar" class="subtag-bar links-subtag-bar" aria-label="レシピタグで絞り込み">
            ${[
              `<button type="button" class="chip chip--sm ${state.linksRecipeTag === "すべて" ? "is-active" : ""}" data-links-tier1="すべて">すべて</button>`,
              ...tier1List.map((tag) => {
                const activeClass = state.linksRecipeTag === tag ? "is-active" : "";
                return `<button type="button" class="chip chip--sm ${activeClass}" data-links-tier1="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
              })
            ].join("")}
          </div>
        `
        : "";

    const sortToggleHtml = showSortToggle
      ? `
        <div class="sort-toggle" role="group" aria-label="投稿日付の並び順">
          <button
            type="button"
            class="sort-btn ${state.linksSortOrder === "desc" ? "is-active" : ""}"
            data-links-sort="desc"
            aria-pressed="${state.linksSortOrder === "desc" ? "true" : "false"}"
          >新しい順</button>
          <button
            type="button"
            class="sort-btn ${state.linksSortOrder === "asc" ? "is-active" : ""}"
            data-links-sort="asc"
            aria-pressed="${state.linksSortOrder === "asc" ? "true" : "false"}"
          >古い順</button>
        </div>
      `
      : "";

    return `
      <div id="links-category-bar" class="subtag-bar" aria-label="カテゴリー選択">
        ${categoryChipsHtml}
      </div>
      ${tier1BarHtml}
      <div class="filter-status-row">
        <div class="filter-status-left">
          <span id="links-count-text" class="filter-count-text">${totalCount}件</span>
          ${sortToggleHtml}
        </div>
      </div>
    `;
  }

  function renderLinksGroupsHtml(visibleGroups) {
    if (visibleGroups.length === 0) {
      return `<div class="empty-state">該当するリンクがありません。条件を変更してお試しください。</div>`;
    }

    return visibleGroups
      .map((group) => {
        const rowsHtml = group.items
          .map((item) => {
            const fullUrl = buildFullUrl(item.hash);
            return `
              <div class="link-row">
                <div class="link-row-meta">
                  <div class="link-row-head">
                    ${item.date ? `<span class="link-row-date">${escapeHtml(item.date)}</span>` : ""}
                    <span class="link-row-title">${escapeHtml(item.title)}</span>
                  </div>
                  <div class="link-row-url">${escapeHtml(fullUrl)}</div>
                </div>
                <div class="link-row-actions">
                  <button type="button" class="btn-minimal btn-minimal--accent" data-copy-url="${escapeHtml(fullUrl)}">コピー</button>
                  <a href="${escapeHtml(item.hash)}" class="btn-minimal">開く →</a>
                </div>
              </div>
            `;
          })
          .join("");

        return `
          <section class="links-group">
            <div class="links-group-head">
              <h2 class="links-group-title">${escapeHtml(group.title)}</h2>
              <span class="links-group-count">${group.items.length}件</span>
            </div>
            <div class="link-list">${rowsHtml}</div>
          </section>
        `;
      })
      .join("");
  }

  function renderLinksView() {
    const viewState = buildLinksViewState();

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/" class="text-link-arrow"><span aria-hidden="true">←</span> Home</a>
      </div>

      <header class="page-header">
        <h1 class="page-title">Story Links</h1>
        <p class="page-subtitle">Instagram ストーリーズのリンクスタンプ用 URL 一覧</p>
      </header>

      <p class="links-intro">
        各ページの直リンクを 1 タップでコピーできます。現在の公開 URL に合わせて自動生成されます。
      </p>

      <section id="links-controls" class="links-controls" aria-label="カテゴリー選択と並び順">
        ${renderLinksControlsHtml(viewState)}
      </section>

      <div id="links-results">
        ${renderLinksGroupsHtml(viewState.visibleGroups)}
      </div>
    `;
  }

  function updateLinksViewInPlace() {
    const controlsEl = document.getElementById("links-controls");
    const resultsEl = document.getElementById("links-results");
    if (!controlsEl || !resultsEl) {
      renderLinksView();
      return;
    }
    const viewState = buildLinksViewState();
    controlsEl.innerHTML = renderLinksControlsHtml(viewState);
    resultsEl.innerHTML = renderLinksGroupsHtml(viewState.visibleGroups);
  }

  function renderNotFound(message) {
    els.appMain.innerHTML = `
      <div class="empty-state">
        <p>${escapeHtml(message)}</p>
        <a href="#/" class="btn-minimal">Home へ戻る →</a>
      </div>
    `;
  }

  /* ---------- Render Controller ---------- */

  let lastRouteKey = "";

  function render() {
    const route = parseRoute();
    const activeMeta = { view: route.view, id: route.id || null, catId: route.catId || null };

    if (route.view === "home") {
      renderHomeView();
    } else if (route.view === "category") {
      renderCategoryView(route.id, route.subCategory, route.subSubCategory);
    } else if (route.view === "recipeOrGearOrApp") {
      const visibleEntries = getAllItemsByType(route.type);
      const foundVisible = visibleEntries.find((e) => e.item.id === route.id);
      if (foundVisible) {
        activeMeta.catId = foundVisible.cat.id;
        renderDetailByCategoryAndItem(foundVisible.cat, foundVisible.item);
      } else {
        const hiddenCat = getCategoriesByType(route.type, true).find((c) => !isCategoryVisible(c));
        if (hiddenCat) {
          renderNotFound(`「${hiddenCat.ja || hiddenCat.label}」は現在準備中です。`);
        } else {
          renderNotFound("指定されたページが見つかりませんでした。");
        }
      }
    } else if (route.view === "item") {
      const cat = getCategoryById(route.catId);
      if (cat && !isCategoryVisible(cat)) {
        renderNotFound(`「${cat.ja || cat.label}」は現在準備中です。`);
      } else {
        const item = cat ? getItems(cat.id).find((it) => it.id === route.id) : null;
        if (cat && item) {
          renderDetailByCategoryAndItem(cat, item);
        } else {
          renderNotFound("指定されたアイテムが見つかりませんでした。");
        }
      }
    } else if (route.view === "links") {
      renderLinksView();
    } else {
      renderHomeView();
    }

    renderDrawerNav(activeMeta);

    const routeKey = `${route.view}:${route.type || ""}:${route.catId || ""}:${route.id || ""}:${route.subCategory || ""}`;
    if (routeKey !== lastRouteKey) {
      lastRouteKey = routeKey;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ---------- Event Listeners ---------- */

  function resetAllFilters() {
    state.searchQuery = "";
    state.activeSubTag = "すべて";
    state.selectedTier1.clear();
    state.selectedTier2.clear();
    state.selectedIngredientStores.clear();
    state.selectedIngredientCategories.clear();
  }

  function bindEvents() {
    window.addEventListener("hashchange", () => {
      if (state.preserveFiltersOnce) {
        state.preserveFiltersOnce = false;
      } else {
        resetAllFilters();
        state.tier2Open = false;
        state.recipeSortOrder = "desc";
        state.haulSortOrder = "desc";
        state.linksCategory = "all";
        state.linksRecipeTag = "すべて";
        state.linksSortOrder = "desc";
      }
      closeDrawer();
      render();
    });

    if (els.menuToggle) {
      els.menuToggle.addEventListener("click", () => {
        if (state.drawerOpen) closeDrawer();
        else openDrawer();
      });
    }

    if (els.drawerClose) {
      els.drawerClose.addEventListener("click", closeDrawer);
    }

    if (els.drawerBackdrop) {
      els.drawerBackdrop.addEventListener("click", closeDrawer);
    }

    if (els.drawerNav) {
      els.drawerNav.addEventListener("click", (event) => {
        if (event.target.closest("[data-drawer-close]")) {
          closeDrawer();
        }
      });
    }

    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && state.drawerOpen) {
        closeDrawer();
      }
    });

    /* ---------- Staging Ingredients Editor (staging/ only) ---------- */

    function closeIngEditorModal() {
      const existing = document.getElementById("ing-editor-modal-root");
      if (existing) existing.remove();
    }

    async function postIngredientsToGas(payload) {
      const gasUrl = getStagingIngGasUrl();
      if (!gasUrl) {
        throw new Error("GAS WebアプリURLが設定されていません。");
      }
      const res = await fetch(gasUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(payload),
      });
      const text = await res.text();
      let data = null;
      try {
        data = JSON.parse(text);
      } catch (_) {
        throw new Error("GAS からの応答を読み取れませんでした（Webアプリ公開設定を確認してください）。");
      }
      if (!data || data.ok === false) {
        throw new Error((data && data.message) || "保存に失敗しました。");
      }
      return data;
    }

    function openIngPasscodeModal() {
      if (!IS_STAGING_ENV) return;
      closeIngEditorModal();
      const wrap = document.createElement("div");
      wrap.id = "ing-editor-modal-root";
      wrap.className = "ing-modal-backdrop";
      wrap.innerHTML = `
        <div class="ing-modal" role="dialog" aria-modal="true" aria-labelledby="ing-auth-title">
          <h2 id="ing-auth-title" class="ing-modal-title">✎ 編集モードの認証</h2>
          <p class="ing-modal-desc">GAS のスクリプトプロパティに設定したパスコード（<code>EDIT_PASSCODE</code>）を入力してください。初回のみ端末に記憶されます。</p>
          <form class="ing-modal-form" id="ing-auth-form">
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-auth-passcode">パスコード</label>
              <input id="ing-auth-passcode" type="password" class="ing-qe-input" placeholder="合言葉を入力" autocomplete="current-password" value="${escapeHtml(getStagingIngPasscode())}">
            </div>
            <div class="ing-modal-actions">
              <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-modal-close>キャンセル</button>
              <button type="button" class="ing-editor-btn" data-ing-preview-enter>プレビュー編集のみ</button>
              <button type="submit" class="ing-editor-btn ing-editor-btn--primary" id="ing-auth-submit">認証して開始</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(wrap);
      const input = wrap.querySelector("#ing-auth-passcode");
      if (input) input.focus();

      wrap.addEventListener("click", (ev) => {
        if (ev.target === wrap || ev.target.closest("[data-ing-modal-close]")) {
          closeIngEditorModal();
          return;
        }
        if (ev.target.closest("[data-ing-preview-enter]")) {
          ingEditorState.active = true;
          ingEditorState.previewOnly = true;
          localStorage.setItem(STAGING_ING_STORAGE_KEYS.editMode, "1");
          localStorage.setItem(STAGING_ING_STORAGE_KEYS.previewMode, "1");
          closeIngEditorModal();
          render();
          showToast("プレビュー編集モードで開きました（画面上のみ即時反映）");
        }
      });

      const form = wrap.querySelector("#ing-auth-form");
      if (form) {
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const pass = (input ? input.value : "").trim();
          if (!pass) {
            showToast("パスコードを入力してください");
            return;
          }
          const btn = wrap.querySelector("#ing-auth-submit");
          if (btn) {
            btn.disabled = true;
            btn.textContent = "認証中...";
          }
          try {
            await postIngredientsToGas({ mode: "ingredients_verify", passcode: pass });
            localStorage.setItem(STAGING_ING_STORAGE_KEYS.passcode, pass);
            localStorage.setItem(STAGING_ING_STORAGE_KEYS.editMode, "1");
            localStorage.setItem(STAGING_ING_STORAGE_KEYS.previewMode, "0");
            ingEditorState.active = true;
            ingEditorState.previewOnly = false;
            closeIngEditorModal();
            render();
            showToast("編集モードをONにしました");
          } catch (err) {
            showToast(err && err.message ? err.message : "認証に失敗しました");
            if (btn) {
              btn.disabled = false;
              btn.textContent = "認証して開始";
            }
          }
        });
      }
    }

    function openIngSettingsModal() {
      if (!IS_STAGING_ENV) return;
      closeIngEditorModal();
      const wrap = document.createElement("div");
      wrap.id = "ing-editor-modal-root";
      wrap.className = "ing-modal-backdrop";
      wrap.innerHTML = `
        <div class="ing-modal" role="dialog" aria-modal="true" aria-labelledby="ing-settings-title">
          <h2 id="ing-settings-title" class="ing-modal-title">⚙ 編集モード接続設定</h2>
          <p class="ing-modal-desc">GAS WebアプリURLの確認・変更や、保存済みパスコードの解除（ログアウト）ができます。</p>
          <form class="ing-modal-form" id="ing-settings-form">
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-gas-url-input">GAS WebアプリURL</label>
              <input id="ing-gas-url-input" type="url" class="ing-qe-input" value="${escapeHtml(getStagingIngGasUrl())}" placeholder="https://script.google.com/macros/s/.../exec">
            </div>
            <div class="ing-modal-actions">
              <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-logout>ログアウト</button>
              <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-modal-close>閉じる</button>
              <button type="submit" class="ing-editor-btn ing-editor-btn--primary">URLを保存</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(wrap);

      wrap.addEventListener("click", (ev) => {
        if (ev.target === wrap || ev.target.closest("[data-ing-modal-close]")) {
          closeIngEditorModal();
          return;
        }
        if (ev.target.closest("[data-ing-logout]")) {
          localStorage.removeItem(STAGING_ING_STORAGE_KEYS.passcode);
          localStorage.removeItem(STAGING_ING_STORAGE_KEYS.editMode);
          localStorage.removeItem(STAGING_ING_STORAGE_KEYS.previewMode);
          ingEditorState.active = false;
          ingEditorState.previewOnly = false;
          closeIngEditorModal();
          render();
          showToast("パスコードを解除し、編集モードを終了しました");
        }
      });

      const form = wrap.querySelector("#ing-settings-form");
      if (form) {
        form.addEventListener("submit", (ev) => {
          ev.preventDefault();
          const urlVal = (wrap.querySelector("#ing-gas-url-input")?.value || "").trim();
          if (urlVal) {
            localStorage.setItem(STAGING_ING_STORAGE_KEYS.gasUrl, urlVal);
          } else {
            localStorage.removeItem(STAGING_ING_STORAGE_KEYS.gasUrl);
          }
          closeIngEditorModal();
          showToast("GAS WebアプリURLを保存しました");
        });
      }
    }

    function openIngAddModal(defaultStore = "") {
      if (!IS_STAGING_ENV) return;
      closeIngEditorModal();
      const todayIso = formatDateSlashToIso(getTodaySlashDate());
      const storeOptions = ["ザ・ビッグ", "イオン", "ラ・ムー", "地産地消のスーパー", "その他"];
      if (defaultStore && !storeOptions.includes(defaultStore)) {
        storeOptions.unshift(defaultStore);
      }
      const selectedStore = defaultStore || "ザ・ビッグ";
      const catOptions = [
        "野菜", "果物", "魚介・海藻", "肉・加工肉", "豆腐・納豆・練り物", "乳製品・卵",
        "パン・米・麺", "冷凍食品", "加工食品", "調味料・だし", "調味料・スパイス", "お菓子", "飲料", "日用品", "クリスマス", "大晦日", "その他",
      ];

      const wrap = document.createElement("div");
      wrap.id = "ing-editor-modal-root";
      wrap.className = "ing-modal-backdrop";
      wrap.innerHTML = `
        <div class="ing-modal" role="dialog" aria-modal="true" aria-labelledby="ing-add-title">
          <h2 id="ing-add-title" class="ing-modal-title">＋ 新しい食材を追加</h2>
          <form class="ing-modal-form" id="ing-add-form">
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-store">スーパー</label>
              <select id="ing-add-store" class="ing-qe-select">
                ${storeOptions.map((s) => `<option value="${escapeHtml(s)}"${s === selectedStore ? " selected" : ""}>${escapeHtml(s)}</option>`).join("")}
              </select>
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-title-input">製品名（必須）</label>
              <input id="ing-add-title-input" type="text" class="ing-qe-input" required placeholder="例：トップバリュ 冷凍ブロッコリー">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-maker">メーカー（任意）</label>
              <input id="ing-add-maker" type="text" class="ing-qe-input" placeholder="例：トップバリュ">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-cat">食材カテゴリー</label>
              <select id="ing-add-cat" class="ing-qe-select">
                ${catOptions.map((c) => `<option value="${escapeHtml(c)}">${escapeHtml(c)}</option>`).join("")}
              </select>
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-price">税込価格（任意）</label>
              <input id="ing-add-price" type="text" class="ing-qe-input" placeholder="例：¥213">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-summary">一言メモ（任意）</label>
              <input id="ing-add-summary" type="text" class="ing-qe-input" placeholder="例：税抜¥198（8%対象）">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-freq">購入頻度</label>
              <select id="ing-add-freq" class="ing-qe-select">
                ${INGREDIENT_FREQUENCIES.map((f) => `<option value="${escapeHtml(f)}">${escapeHtml(f)}</option>`).join("")}
              </select>
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-date">最終購入日</label>
              <input id="ing-add-date" type="date" class="ing-qe-input" value="${escapeHtml(todayIso)}">
            </div>
            <div class="ing-qe-row">
              <label class="ing-qe-label" for="ing-add-tip">美味しい食べ方（任意）</label>
              <textarea id="ing-add-tip" class="ing-qe-textarea" rows="2" placeholder="例：ノンフライヤー200℃で8分"></textarea>
            </div>
            <div class="ing-modal-actions">
              <button type="button" class="ing-editor-btn ing-editor-btn--ghost" data-ing-modal-close>キャンセル</button>
              <button type="submit" class="ing-editor-btn ing-editor-btn--accent" id="ing-add-submit">追加して保存</button>
            </div>
          </form>
        </div>
      `;
      document.body.appendChild(wrap);

      wrap.addEventListener("click", (ev) => {
        if (ev.target === wrap || ev.target.closest("[data-ing-modal-close]")) {
          closeIngEditorModal();
        }
      });

      const form = wrap.querySelector("#ing-add-form");
      if (form) {
        form.addEventListener("submit", async (ev) => {
          ev.preventDefault();
          const newItem = {
            store: (wrap.querySelector("#ing-add-store")?.value || "ザ・ビッグ").trim(),
            title: (wrap.querySelector("#ing-add-title-input")?.value || "").trim(),
            maker: (wrap.querySelector("#ing-add-maker")?.value || "").trim(),
            foodCategory: (wrap.querySelector("#ing-add-cat")?.value || "その他").trim(),
            price: (wrap.querySelector("#ing-add-price")?.value || "").trim(),
            summary: (wrap.querySelector("#ing-add-summary")?.value || "").trim(),
            frequency: (wrap.querySelector("#ing-add-freq")?.value || "★よく買う").trim(),
            lastBoughtDate: formatDateIsoToSlash(wrap.querySelector("#ing-add-date")?.value || ""),
            cookingTip: (wrap.querySelector("#ing-add-tip")?.value || "").trim(),
            relatedRecipeIds: [],
            affiliateLinks: [],
          };
          if (!newItem.title) {
            showToast("製品名を入力してください");
            return;
          }
          const btn = wrap.querySelector("#ing-add-submit");
          if (btn) {
            btn.disabled = true;
            btn.textContent = "追加中...";
          }
          try {
            let assignedId = `ing-local-${Date.now()}`;
            let gasRes = null;
            if (!ingEditorState.previewOnly) {
              gasRes = await postIngredientsToGas({
                mode: "ingredients_add",
                passcode: getStagingIngPasscode(),
                item: newItem,
              });
              if (gasRes && gasRes.id) assignedId = gasRes.id;
            }
            const current = getItems("ingredients");
            const targetKey = normalizeIngredientMatchKey(newItem.store, newItem.title);
            const matchedIdx = current.findIndex(
              (entry) => normalizeIngredientMatchKey(entry.store, entry.title) === targetKey
            );

            let toastMsg = "";
            if (matchedIdx !== -1) {
              const prev = current[matchedIdx];
              const prevSig = extractIngredientPriceSig(prev.price, prev.summary);
              const nextPrice = newItem.price || String(prev.price || "").trim();
              const nextSummary = newItem.summary || String(prev.summary || "").trim();
              const nextSig = extractIngredientPriceSig(nextPrice, nextSummary);
              const isPriceDiff = Boolean(
                (gasRes && gasRes.priceChanged) || (nextSig && prevSig !== nextSig)
              );
              const nowIso = (gasRes && gasRes.priceChangedAt) || new Date().toISOString();
              const merged = {
                ...prev,
                maker: newItem.maker || prev.maker || "",
                foodCategory: newItem.foodCategory || prev.foodCategory || "その他",
                price: nextPrice,
                summary: nextSummary,
                frequency: newItem.frequency || prev.frequency || "★よく買う",
                lastBoughtDate: newItem.lastBoughtDate || prev.lastBoughtDate || "",
                lastPurchased: newItem.lastBoughtDate || prev.lastPurchased || "",
                cookingTip: newItem.cookingTip || prev.cookingTip || "",
              };
              delete merged.hidden;
              if (isPriceDiff) {
                merged.priceChanged = true;
                merged.priceChangedAt = nowIso;
              }
              const nextList = current.map((it, i) => (i === matchedIdx ? merged : it));
              state.categoryData.ingredients = sortIngredientsBySpec(nextList);
              toastMsg =
                (gasRes && gasRes.message) ||
                (isPriceDiff
                  ? `既存商品「${newItem.title}」の金額変更として更新しました（登録順も先頭へ移動）`
                  : `既存商品「${newItem.title}」の情報を更新しました`);
            } else {
              state.categoryData.ingredients = sortIngredientsBySpec([
                ...current,
                { ...newItem, id: assignedId, lastPurchased: newItem.lastBoughtDate },
              ]);
              toastMsg = ingEditorState.previewOnly
                ? `「${newItem.title}」をプレビューへ追加しました`
                : (gasRes && gasRes.message) || `「${newItem.title}」をスプレッドシート＆試験サイトへ追加しました`;
            }
            closeIngEditorModal();
            render();
            showToast(toastMsg);
          } catch (err) {
            showToast(err && err.message ? err.message : "追加に失敗しました");
            if (btn) {
              btn.disabled = false;
              btn.textContent = "追加して保存";
            }
          }
        });
      }
    }

    if (els.appMain) {
      function syncBulkSaveBarUi() {
        const count = ingEditorState.dirtyIds.size;
        const statusEl = document.getElementById("ing-bulk-save-status");
        const btnEl = document.getElementById("ing-bulk-save-btn");
        if (statusEl) {
          statusEl.textContent = count > 0
            ? `未保存の変更：${count}件`
            : "複数件編集してまとめて保存できます";
        }
        if (btnEl) {
          btnEl.disabled = count === 0 || ingEditorState.bulkSaving;
          btnEl.textContent = ingEditorState.bulkSaving
            ? "一括保存中..."
            : `まとめて保存（${count}件）`;
        }
      }

      function markIngCardDirty(card, autoTurnOnEdited = true) {
        if (!card || !IS_STAGING_ENV) return;
        const id = card.getAttribute("data-ing-qe-card") || "";
        if (!id) return;
        ingEditorState.dirtyIds.add(id);

        if (autoTurnOnEdited) {
          const editedInput = card.querySelector('[data-ing-qe-field="edited"]');
          const editedBtn = card.querySelector("[data-ing-qe-edited-toggle]");
          if (editedInput && editedInput.value !== "true") {
            editedInput.value = "true";
            if (editedBtn) {
              editedBtn.classList.add("is-on");
              editedBtn.setAttribute("aria-pressed", "true");
              editedBtn.textContent = "✓ 編集済み（ON）";
            }
          }
        }

        const article = card.closest(".ing-card");
        if (article) {
          article.classList.add("ing-card--dirty");
          const meta = article.querySelector(".ing-card-meta");
          if (meta && !meta.querySelector("[data-ing-dirty-badge]")) {
            const badge = document.createElement("span");
            badge.className = "ing-dirty-badge";
            badge.setAttribute("data-ing-dirty-badge", "");
            badge.textContent = "未保存";
            meta.appendChild(badge);
          }
        }
        syncBulkSaveBarUi();
      }

      function collectIngCardPayload(card, targetItem) {
        const frequency = (card.querySelector('[data-ing-qe-field="frequency"]')?.value || "たまに買う").trim();
        const lastBoughtDate = formatDateIsoToSlash(card.querySelector('[data-ing-qe-field="lastBoughtDate"]')?.value || "");
        const cookingTip = (card.querySelector('[data-ing-qe-field="cookingTip"]')?.value || "").trim();
        const prevCookingTip = String(targetItem.cookingTip || "").trim();
        const cookingTipChanged = cookingTip !== prevCookingTip;
        const relatedRecipeIds = (card.querySelector('[data-ing-qe-field="relatedRecipeIds"]')?.value || "")
          .split(/[,、\s]+/)
          .map((v) => v.trim())
          .filter(Boolean);
        const titleInput = (card.querySelector('[data-ing-qe-field="title"]')?.value || "").trim();
        const prevTitle = getItemTitle(targetItem).trim();
        const title = titleInput || prevTitle;
        const titleChanged = title !== prevTitle;
        const maker = (card.querySelector('[data-ing-qe-field="maker"]')?.value || "").trim();
        const prevMaker = String(targetItem.maker || "").trim();
        const makerChanged = maker !== prevMaker;
        const price = (card.querySelector('[data-ing-qe-field="price"]')?.value || "").trim();
        const summary = (card.querySelector('[data-ing-qe-field="summary"]')?.value || "").trim();
        const prevPriceSig = extractIngredientPriceSig(targetItem.price, targetItem.summary);
        const nextPriceSig = extractIngredientPriceSig(price, summary);
        const detectedPriceDiff = Boolean(prevPriceSig && nextPriceSig && prevPriceSig !== nextPriceSig);
        const priceChangedFieldVal = (card.querySelector('[data-ing-qe-field="priceChanged"]')?.value || "").trim();
        let nextPriceChanged = Boolean(targetItem.priceChanged === true);
        let nextPriceChangedAt = String(targetItem.priceChangedAt || "").trim();
        if (detectedPriceDiff) {
          nextPriceChanged = true;
          nextPriceChangedAt = new Date().toISOString();
        } else if (priceChangedFieldVal === "false") {
          nextPriceChanged = false;
          nextPriceChangedAt = "";
        } else if (priceChangedFieldVal === "true") {
          nextPriceChanged = true;
          if (!nextPriceChangedAt) nextPriceChangedAt = new Date().toISOString();
        }

        const edited = (card.querySelector('[data-ing-qe-field="edited"]')?.value || "false") === "true";
        const needsAiReview = (cookingTipChanged && Boolean(cookingTip)) || titleChanged || makerChanged;
        const nextManualFlag = needsAiReview
          ? "要AI要約"
          : !cookingTip && !titleChanged && !makerChanged && !String(targetItem.cookingTipManualFlag || "").trim()
            ? ""
            : String(targetItem.cookingTipManualFlag || "").trim();

        const updatedItem = {
          ...targetItem,
          title,
          frequency,
          lastBoughtDate,
          lastPurchased: lastBoughtDate || targetItem.lastPurchased || "",
          cookingTip,
          relatedRecipeIds,
          maker,
          price,
          summary,
          edited,
        };
        if (!edited) {
          delete updatedItem.edited;
        }
        if (nextPriceChanged) {
          updatedItem.priceChanged = true;
          updatedItem.priceChangedAt = nextPriceChangedAt;
        } else {
          delete updatedItem.priceChanged;
          delete updatedItem.priceChangedAt;
        }
        if (nextManualFlag) {
          updatedItem.cookingTipManualFlag = nextManualFlag;
        } else {
          delete updatedItem.cookingTipManualFlag;
        }

        return {
          updatedItem,
          gasEntry: {
            cookingTipChanged,
            titleChanged,
            makerChanged,
            needsAiReview,
            item: {
              ...updatedItem,
              edited,
              priceChanged: nextPriceChanged,
              priceChangedAt: nextPriceChangedAt,
            },
          },
        };
      }

      els.appMain.addEventListener("change", (event) => {
        const picker = event.target.closest && event.target.closest("[data-ing-qe-recipe-picker]");
        if (picker) {
          const val = (picker.value || "").trim();
          const card = picker.closest("[data-ing-qe-card]");
          const input = card ? card.querySelector('[data-ing-qe-field="relatedRecipeIds"]') : null;
          if (val && input) {
            const existing = input.value
              .split(/[,、\s]+/)
              .map((v) => v.trim())
              .filter(Boolean);
            if (!existing.includes(val)) {
              existing.push(val);
              input.value = existing.join(", ");
              markIngCardDirty(card, true);
            }
          }
          picker.value = "";
          return;
        }

        const qeField = event.target.closest && event.target.closest("[data-ing-qe-field]");
        if (qeField && IS_STAGING_ENV) {
          const card = qeField.closest("[data-ing-qe-card]");
          if (card) markIngCardDirty(card, true);
        }
      });

      els.appMain.addEventListener("input", (event) => {
        if (event.target && event.target.id === "cat-search-input") {
          state.searchQuery = event.target.value || "";
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }
        const qeField = event.target && event.target.closest && event.target.closest("[data-ing-qe-field]");
        if (qeField && IS_STAGING_ENV) {
          const card = qeField.closest("[data-ing-qe-card]");
          if (card) markIngCardDirty(card, true);
        }
      });

      els.appMain.addEventListener("click", async (event) => {
        const focusIngLink = event.target.closest("[data-focus-ing-id]");
        if (focusIngLink) {
          state.pendingFocusIngId = focusIngLink.getAttribute("data-focus-ing-id") || "";
        }

        const editToggleBtn = event.target.closest("[data-ing-edit-toggle]");
        if (editToggleBtn && IS_STAGING_ENV) {
          const action = editToggleBtn.getAttribute("data-ing-edit-toggle");
          if (action === "on") {
            if (getStagingIngPasscode()) {
              ingEditorState.active = true;
              ingEditorState.previewOnly = false;
              localStorage.setItem(STAGING_ING_STORAGE_KEYS.editMode, "1");
              localStorage.setItem(STAGING_ING_STORAGE_KEYS.previewMode, "0");
              render();
              showToast("編集モードをONにしました");
            } else {
              openIngPasscodeModal();
            }
          } else {
            ingEditorState.active = false;
            ingEditorState.dirtyIds.clear();
            localStorage.setItem(STAGING_ING_STORAGE_KEYS.editMode, "0");
            render();
            showToast("編集モードを終了しました");
          }
          return;
        }

        const addOpenBtn = event.target.closest("[data-ing-add-open]");
        if (addOpenBtn && IS_STAGING_ENV) {
          openIngAddModal(addOpenBtn.getAttribute("data-default-store") || "");
          return;
        }

        const settingsBtn = event.target.closest("[data-ing-settings-open]");
        if (settingsBtn && IS_STAGING_ENV) {
          openIngSettingsModal();
          return;
        }

        const editedToggleBtn = event.target.closest("[data-ing-qe-edited-toggle]");
        if (editedToggleBtn && IS_STAGING_ENV) {
          const card = editedToggleBtn.closest("[data-ing-qe-card]");
          if (card) {
            const hidden = card.querySelector('[data-ing-qe-field="edited"]');
            const nextOn = !(hidden && hidden.value === "true");
            if (hidden) hidden.value = nextOn ? "true" : "false";
            editedToggleBtn.classList.toggle("is-on", nextOn);
            editedToggleBtn.setAttribute("aria-pressed", nextOn ? "true" : "false");
            editedToggleBtn.textContent = nextOn ? "✓ 編集済み（ON）" : "未編集（OFF）";
            markIngCardDirty(card, false);
          }
          return;
        }

        const priceToggleBtn = event.target.closest("[data-ing-qe-price-toggle]");
        if (priceToggleBtn && IS_STAGING_ENV) {
          const card = priceToggleBtn.closest("[data-ing-qe-card]");
          if (card) {
            const hidden = card.querySelector('[data-ing-qe-field="priceChanged"]');
            const nextOn = !(hidden && hidden.value === "true");
            if (hidden) hidden.value = nextOn ? "true" : "false";
            priceToggleBtn.classList.toggle("is-on", nextOn);
            priceToggleBtn.setAttribute("aria-pressed", nextOn ? "true" : "false");
            priceToggleBtn.textContent = nextOn ? "金額変更（ON）" : "金額変更（OFF）";
            markIngCardDirty(card, false);
          }
          return;
        }

        const freqBtn = event.target.closest("[data-ing-qe-freq]");
        if (freqBtn && IS_STAGING_ENV) {
          const card = freqBtn.closest("[data-ing-qe-card]");
          const val = freqBtn.getAttribute("data-ing-qe-freq") || "たまに買う";
          if (card) {
            const hidden = card.querySelector('[data-ing-qe-field="frequency"]');
            if (hidden) hidden.value = val;
            card.querySelectorAll("[data-ing-qe-freq]").forEach((b) => {
              const active = b.getAttribute("data-ing-qe-freq") === val;
              b.classList.toggle("is-active", active);
              b.setAttribute("aria-pressed", active ? "true" : "false");
            });
            markIngCardDirty(card, true);
          }
          return;
        }

        const todayBtn = event.target.closest("[data-ing-qe-today]");
        if (todayBtn && IS_STAGING_ENV) {
          const card = todayBtn.closest("[data-ing-qe-card]");
          const dateInput = card ? card.querySelector('[data-ing-qe-field="lastBoughtDate"]') : null;
          if (dateInput) {
            dateInput.value = formatDateSlashToIso(getTodaySlashDate());
            markIngCardDirty(card, true);
            showToast(`最終購入日に今日（${getTodaySlashDate()}）をセットしました`);
          }
          return;
        }

        const bulkSaveBtn = event.target.closest("[data-ing-bulk-save]");
        if (bulkSaveBtn && IS_STAGING_ENV) {
          const dirtyList = Array.from(ingEditorState.dirtyIds);
          if (dirtyList.length === 0 || ingEditorState.bulkSaving) return;

          const currentItems = getItems("ingredients");
          const itemMap = new Map(currentItems.map((it) => [String(it.id || ""), it]));
          const gasEntries = [];
          const updatedMap = new Map();

          dirtyList.forEach((id) => {
            const card = els.appMain.querySelector(`[data-ing-qe-card="${CSS.escape(id)}"]`);
            const targetItem = itemMap.get(id);
            if (!card || !targetItem) return;
            const collected = collectIngCardPayload(card, targetItem);
            gasEntries.push(collected.gasEntry);
            updatedMap.set(id, collected.updatedItem);
          });

          if (gasEntries.length === 0) return;

          ingEditorState.bulkSaving = true;
          syncBulkSaveBarUi();

          try {
            let res = null;
            if (!ingEditorState.previewOnly) {
              res = await postIngredientsToGas({
                mode: "ingredients_bulk_update",
                passcode: getStagingIngPasscode(),
                items: gasEntries,
              });
            }
            state.categoryData.ingredients = sortIngredientsBySpec(
              currentItems.map((it) => updatedMap.get(String(it.id || "")) || it)
            );
            ingEditorState.dirtyIds.clear();
            ingEditorState.bulkSaving = false;
            render();
            showToast(
              ingEditorState.previewOnly
                ? `${gasEntries.length}件をプレビューへまとめて反映しました（GAS未送信）`
                : (res && res.message) || `${gasEntries.length}件をまとめて保存しました`
            );
          } catch (err) {
            ingEditorState.bulkSaving = false;
            syncBulkSaveBarUi();
            showToast(err && err.message ? err.message : "一括保存に失敗しました");
          }
          return;
        }

        const saveBtn = event.target.closest("[data-ing-qe-save]");
        if (saveBtn && IS_STAGING_ENV) {
          const id = saveBtn.getAttribute("data-ing-qe-save") || "";
          const card = saveBtn.closest("[data-ing-qe-card]");
          if (!id || !card) return;

          const currentItems = getItems("ingredients");
          const targetItem = currentItems.find((it) => String(it.id || "") === id);
          if (!targetItem) return;

          const { updatedItem, gasEntry } = collectIngCardPayload(card, targetItem);

          ingEditorState.savingIds.add(id);
          saveBtn.disabled = true;
          saveBtn.textContent = "保存中...";

          try {
            let res = null;
            if (!ingEditorState.previewOnly) {
              res = await postIngredientsToGas({
                mode: "ingredients_update",
                passcode: getStagingIngPasscode(),
                ...gasEntry,
              });
            }
            state.categoryData.ingredients = sortIngredientsBySpec(
              currentItems.map((it) => (String(it.id || "") === id ? updatedItem : it))
            );
            ingEditorState.savingIds.delete(id);
            ingEditorState.dirtyIds.delete(id);
            render();
            showToast(
              ingEditorState.previewOnly
                ? "プレビュー表示へ反映しました（GAS未送信）"
                : (res && res.message) || "スプレッドシート＆試験サイトへ保存しました"
            );
          } catch (err) {
            ingEditorState.savingIds.delete(id);
            saveBtn.disabled = false;
            saveBtn.textContent = "この1件だけ保存";
            showToast(err && err.message ? err.message : "保存に失敗しました");
          }
          return;
        }

        const recipeLinkBtn = event.target.closest("[data-recipe-link-ing-btn]");
        if (recipeLinkBtn && IS_STAGING_ENV) {
          const recipeId = recipeLinkBtn.getAttribute("data-recipe-id") || "";
          const selectEl = els.appMain.querySelector("[data-recipe-add-ing-select]");
          const ingId = (selectEl && selectEl.value ? selectEl.value : "").trim();
          if (!recipeId || !ingId) {
            showToast("追加する食材を選択してください");
            return;
          }
          if (!ingEditorState.previewOnly && !getStagingIngPasscode()) {
            openIngPasscodeModal();
            return;
          }
          const currentItems = getItems("ingredients");
          const targetItem = currentItems.find((it) => String(it.id || "") === ingId);
          if (!targetItem) return;

          const nextIds = Array.from(
            new Set([...(Array.isArray(targetItem.relatedRecipeIds) ? targetItem.relatedRecipeIds : []), recipeId])
          );
          const updatedItem = { ...targetItem, relatedRecipeIds: nextIds };

          recipeLinkBtn.disabled = true;
          recipeLinkBtn.textContent = "登録中...";
          try {
            if (!ingEditorState.previewOnly) {
              await postIngredientsToGas({
                mode: "ingredients_update",
                passcode: getStagingIngPasscode(),
                item: updatedItem,
              });
            }
            state.categoryData.ingredients = sortIngredientsBySpec(
              currentItems.map((it) => (String(it.id || "") === ingId ? updatedItem : it))
            );
            render();
            showToast(`「${getItemTitle(targetItem)}」をこのレシピへ登録しました`);
          } catch (err) {
            recipeLinkBtn.disabled = false;
            recipeLinkBtn.textContent = "＋ このレシピへ食材を登録";
            showToast(err && err.message ? err.message : "登録に失敗しました");
          }
          return;
        }

        const recipeUnlinkBtn = event.target.closest("[data-recipe-unlink-ing]");
        if (recipeUnlinkBtn && IS_STAGING_ENV) {
          const ingId = recipeUnlinkBtn.getAttribute("data-recipe-unlink-ing") || "";
          const recipeId = recipeUnlinkBtn.getAttribute("data-recipe-id") || "";
          if (!ingId || !recipeId) return;
          if (!ingEditorState.previewOnly && !getStagingIngPasscode()) {
            openIngPasscodeModal();
            return;
          }
          const currentItems = getItems("ingredients");
          const targetItem = currentItems.find((it) => String(it.id || "") === ingId);
          if (!targetItem) return;

          const nextIds = (Array.isArray(targetItem.relatedRecipeIds) ? targetItem.relatedRecipeIds : []).filter(
            (rid) => rid !== recipeId
          );
          const updatedItem = { ...targetItem, relatedRecipeIds: nextIds };

          recipeUnlinkBtn.disabled = true;
          recipeUnlinkBtn.textContent = "解除中...";
          try {
            if (!ingEditorState.previewOnly) {
              await postIngredientsToGas({
                mode: "ingredients_update",
                passcode: getStagingIngPasscode(),
                item: updatedItem,
              });
            }
            state.categoryData.ingredients = sortIngredientsBySpec(
              currentItems.map((it) => (String(it.id || "") === ingId ? updatedItem : it))
            );
            render();
            showToast(`「${getItemTitle(targetItem)}」の紐づけを解除しました`);
          } catch (err) {
            recipeUnlinkBtn.disabled = false;
            recipeUnlinkBtn.textContent = "解除";
            showToast(err && err.message ? err.message : "解除に失敗しました");
          }
          return;
        }

        const visBtn = event.target.closest("[data-ing-qe-visibility]");
        if (visBtn && IS_STAGING_ENV) {
          const id = visBtn.getAttribute("data-ing-qe-visibility") || "";
          const targetHidden = visBtn.getAttribute("data-target-hidden") === "true";
          if (!id) return;

          const currentItems = getItems("ingredients");
          const targetItem = currentItems.find((it) => String(it.id || "") === id);
          if (!targetItem) return;

          const updatedItem = { ...targetItem };
          if (targetHidden) {
            updatedItem.hidden = true;
          } else {
            delete updatedItem.hidden;
          }

          ingEditorState.savingIds.add(id);
          visBtn.disabled = true;
          visBtn.textContent = targetHidden ? "非表示中..." : "再表示中...";

          try {
            let res = null;
            if (!ingEditorState.previewOnly) {
              res = await postIngredientsToGas({
                mode: "ingredients_update",
                passcode: getStagingIngPasscode(),
                visibilityToggleOnly: true,
                item: { ...updatedItem, hidden: targetHidden },
              });
            }
            state.categoryData.ingredients = sortIngredientsBySpec(
              currentItems.map((it) => (String(it.id || "") === id ? updatedItem : it))
            );
            ingEditorState.savingIds.delete(id);
            render();
            showToast(
              ingEditorState.previewOnly
                ? targetHidden
                  ? "プレビュー上で非表示にしました（下部の「非表示中の食材」から再表示できます）"
                  : "プレビュー上で再表示しました"
                : (res && res.message) || (targetHidden ? "非表示にしました" : "再表示しました")
            );
          } catch (err) {
            ingEditorState.savingIds.delete(id);
            visBtn.disabled = false;
            visBtn.textContent = targetHidden ? "この食材を非表示にする" : "再表示する";
            showToast(err && err.message ? err.message : "更新に失敗しました");
          }
          return;
        }

        const tocBtn = event.target.closest("[data-scroll-target]");
        if (tocBtn) {
          const targetId = tocBtn.getAttribute("data-scroll-target");
          const targetEl = targetId ? document.getElementById(targetId) : null;
          if (targetEl) {
            targetEl.scrollIntoView({ behavior: "smooth", block: "start" });
          }
          return;
        }

        const clearBtn = event.target.closest("#cat-search-clear");
        if (clearBtn) {
          state.searchQuery = "";
          const inputEl = document.getElementById("cat-search-input");
          if (inputEl) {
            inputEl.value = "";
            inputEl.focus();
          }
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const resetBtn = event.target.closest("#filter-reset-btn");
        if (resetBtn) {
          resetAllFilters();
          const inputEl = document.getElementById("cat-search-input");
          if (inputEl) inputEl.value = "";
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const clearAllChip = event.target.closest("[data-recipe-clear-all]");
        if (clearAllChip) {
          state.selectedTier1.clear();
          state.selectedTier2.clear();
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const tier1Chip = event.target.closest("[data-tier1-tag]");
        if (tier1Chip) {
          const tag = tier1Chip.getAttribute("data-tier1-tag");
          if (tag) {
            if (state.selectedTier1.has(tag)) {
              state.selectedTier1.delete(tag);
            } else {
              state.selectedTier1.add(tag);
            }
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const tier2Toggle = event.target.closest("#tier2-toggle");
        if (tier2Toggle) {
          state.tier2Open = !state.tier2Open;
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const tier2Chip = event.target.closest("[data-tier2-tag]");
        if (tier2Chip) {
          const tag = tier2Chip.getAttribute("data-tier2-tag");
          if (tag) {
            if (state.selectedTier2.has(tag)) {
              state.selectedTier2.delete(tag);
            } else {
              state.selectedTier2.add(tag);
            }
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const ingClearAllChip = event.target.closest("[data-ing-clear-all]");
        if (ingClearAllChip) {
          state.selectedIngredientStores.clear();
          state.selectedIngredientCategories.clear();
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const ingStoreChip = event.target.closest("[data-ing-store]");
        if (ingStoreChip) {
          const store = ingStoreChip.getAttribute("data-ing-store");
          if (store) {
            if (state.selectedIngredientStores.has(store)) {
              state.selectedIngredientStores.delete(store);
            } else {
              state.selectedIngredientStores.add(store);
            }
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const ingCategoryChip = event.target.closest("[data-ing-category]");
        if (ingCategoryChip) {
          const catName = ingCategoryChip.getAttribute("data-ing-category");
          if (catName) {
            if (state.selectedIngredientCategories.has(catName)) {
              state.selectedIngredientCategories.delete(catName);
            } else {
              state.selectedIngredientCategories.add(catName);
            }
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const recipeSortBtn = event.target.closest("[data-recipe-sort]");
        if (recipeSortBtn) {
          const order = recipeSortBtn.getAttribute("data-recipe-sort");
          if (order === "asc" || order === "desc") {
            state.recipeSortOrder = order;
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const haulSortBtn = event.target.closest("[data-haul-sort]");
        if (haulSortBtn) {
          const order = haulSortBtn.getAttribute("data-haul-sort");
          if (order === "asc" || order === "desc") {
            state.haulSortOrder = order;
            const route = parseRoute();
            if (route.view === "category") {
              updateCategoryResultsInPlace(route.id, route.subCategory);
            }
          }
          return;
        }

        const linksCatBtn = event.target.closest("[data-links-category]");
        if (linksCatBtn) {
          const catId = linksCatBtn.getAttribute("data-links-category") || "all";
          if (state.linksCategory !== catId) {
            state.linksCategory = catId;
            state.linksRecipeTag = "すべて";
          }
          updateLinksViewInPlace();
          return;
        }

        const linksTier1Btn = event.target.closest("[data-links-tier1]");
        if (linksTier1Btn) {
          const tag = linksTier1Btn.getAttribute("data-links-tier1") || "すべて";
          state.linksRecipeTag = state.linksRecipeTag === tag ? "すべて" : tag;
          updateLinksViewInPlace();
          return;
        }

        const linksSortBtn = event.target.closest("[data-links-sort]");
        if (linksSortBtn) {
          const order = linksSortBtn.getAttribute("data-links-sort");
          if (order === "asc" || order === "desc") {
            state.linksSortOrder = order;
            updateLinksViewInPlace();
          }
          return;
        }

        const chip = event.target.closest("[data-subtag]");
        if (chip) {
          state.activeSubTag = chip.getAttribute("data-subtag") || "すべて";
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id, route.subCategory);
          }
          return;
        }

        const jumpTagBtn = event.target.closest("[data-jump-recipe-tag]");
        if (jumpTagBtn) {
          const tag = jumpTagBtn.getAttribute("data-jump-recipe-tag");
          const tier = jumpTagBtn.getAttribute("data-jump-tier");
          if (tag) {
            resetAllFilters();
            if (tier === "1") {
              state.selectedTier1.add(tag);
              state.tier2Open = false;
            } else {
              state.selectedTier2.add(tag);
              state.tier2Open = true;
            }
            state.preserveFiltersOnce = true;
            window.location.hash = "#/category/recipes";
          }
          return;
        }

        const memoCopyBtn = event.target.closest("#copy-shopping-memo");
        if (memoCopyBtn) {
          const article = memoCopyBtn.closest(".detail-article");
          const title = article ? article.getAttribute("data-recipe-title") || "レシピ" : "レシピ";
          const servings = article ? article.getAttribute("data-recipe-servings") || "" : "";
          const { count, text } = buildShoppingMemoText(title, servings);
          if (count === 0) {
            showToast("コピーする材料が選択されていません");
            return;
          }
          copyToClipboard(text, `買い物メモ用にコピーしました（${count}件）`);
          return;
        }

        const copyBtn = event.target.closest("[data-copy-url]");
        if (copyBtn) {
          const url = copyBtn.getAttribute("data-copy-url");
          if (url) copyToClipboard(url);
        }
      });

      els.appMain.addEventListener("change", (event) => {
        const checkbox = event.target.closest(".ingredient-check");
        if (checkbox) {
          const item = checkbox.closest(".ingredient-item");
          if (item) {
            item.classList.toggle("is-selected", checkbox.checked);
          }
        }
      });
    }
  }

  /* ---------- Bootstrap ---------- */

  async function init() {
    bindEvents();

    try {
      await loadAllData();
      hydrateSiteChrome();
      render();
    } catch (error) {
      console.error(error);
      if (els.appMain) {
        els.appMain.innerHTML = `
          <div class="empty-state">
            データの読み込みに失敗しました。<br>
            ローカルで確認する場合は HTTP サーバー（例：<code>python3 -m http.server</code>）経由で開いてください。
          </div>
        `;
      }
    }
  }

  document.addEventListener("DOMContentLoaded", init);
})();
