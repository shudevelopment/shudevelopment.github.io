(function () {
  "use strict";

  const DEFAULT_CATEGORIES = [
    { id: "recipes", label: "Recipe", ja: "レシピ", dataFile: "./data/recipes.json", type: "recipe" },
    { id: "gear", label: "Gear", ja: "使用している道具", dataFile: "./data/gear.json", type: "gear" },
    { id: "apps", label: "Apps", ja: "アプリ開発", dataFile: "./data/apps.json", type: "app" }
  ];

  const state = {
    site: null,
    categories: [],
    categoryData: {},
    searchQuery: "",
    activeSubTag: "すべて",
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

  function safeUrl(url) {
    if (!url || typeof url !== "string") return "#";
    const trimmed = url.trim();
    if (
      trimmed.startsWith("https://") ||
      trimmed.startsWith("http://") ||
      trimmed.startsWith("./") ||
      trimmed.startsWith("#")
    ) {
      return trimmed;
    }
    return "#";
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

  async function copyToClipboard(text) {
    try {
      if (navigator.clipboard && window.isSecureContext) {
        await navigator.clipboard.writeText(text);
        showToast("コピーしました");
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
      showToast("コピーしました");
    } catch (_) {
      showToast("コピーできませんでした");
    } finally {
      document.body.removeChild(textarea);
    }
  }

  /* ---------- Category Helpers ---------- */

  function getCategoryById(id) {
    return state.categories.find((c) => c.id === id) || null;
  }

  function getCategoriesByType(type) {
    return state.categories.filter((c) => c.type === type);
  }

  function getItems(catId) {
    return Array.isArray(state.categoryData[catId]) ? state.categoryData[catId] : [];
  }

  function getAllItemsByType(type) {
    return getCategoriesByType(type).flatMap((cat) =>
      getItems(cat.id).map((item) => ({ cat, item }))
    );
  }

  function getItemTitle(item) {
    return item.title || item.name || "Untitled";
  }

  function getItemSubtitle(item) {
    return item.subtitle || item.summary || item.review || "";
  }

  function getItemUrlHash(cat, item) {
    if (cat.type === "recipe") return `#/recipe/${encodeURIComponent(item.id)}`;
    if (cat.type === "gear") return `#/gear/${encodeURIComponent(item.id)}`;
    if (cat.type === "app") return `#/app/${encodeURIComponent(item.id)}`;
    return `#/item/${encodeURIComponent(cat.id)}/${encodeURIComponent(item.id)}`;
  }

  function getItemCategoryTags(item, cat) {
    if (Array.isArray(item.categoryTags) && item.categoryTags.length > 0) {
      return item.categoryTags;
    }
    if (cat.type === "gear" && item.category) {
      return [item.category];
    }
    if (Array.isArray(item.tags) && item.tags.length > 0) {
      return item.tags;
    }
    return [];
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
    const isLinks = activeRoute && activeRoute.view === "links";

    const categoryLinksHtml = state.categories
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

      <a href="#/links" class="drawer-link ${isLinks ? "is-active" : ""}" data-drawer-close>
        <span class="drawer-link-left">
          <span class="drawer-link-en">Story Links</span>
        </span>
        <span class="drawer-link-arrow" aria-hidden="true">→</span>
      </a>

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
      return { view: "category", id: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "recipes") {
      return { view: "category", id: "recipes" };
    }
    if (parts[0] === "gear") {
      if (parts[1]) {
        return { view: "recipeOrGearOrApp", type: "gear", id: decodeURIComponent(parts[1]) };
      }
      return { view: "category", id: "gear" };
    }
    if (parts[0] === "apps") {
      return { view: "category", id: "apps" };
    }
    if (parts[0] === "recipe" && parts[1]) {
      return { view: "recipeOrGearOrApp", type: "recipe", id: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "app" && parts[1]) {
      return { view: "recipeOrGearOrApp", type: "app", id: decodeURIComponent(parts[1]) };
    }
    if (parts[0] === "item" && parts[1] && parts[2]) {
      return {
        view: "item",
        catId: decodeURIComponent(parts[1]),
        id: decodeURIComponent(parts[2])
      };
    }
    if (parts[0] === "links") {
      return { view: "links" };
    }
    // Fallback: match category id directly if someone navigates to #/<catId>
    if (getCategoryById(decodeURIComponent(parts[0]))) {
      return { view: "category", id: decodeURIComponent(parts[0]) };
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
    const site = await fetchJson("./data/site.json");
    state.site = site || {};
    state.categories =
      Array.isArray(site?.categories) && site.categories.length > 0
        ? site.categories
        : DEFAULT_CATEGORIES;

    const entries = await Promise.all(
      state.categories.map(async (cat) => {
        try {
          const data = await fetchJson(safeUrl(cat.dataFile));
          return [cat.id, Array.isArray(data) ? data : []];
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
    if (els.prNotice && state.site.prNotice) {
      els.prNotice.textContent = state.site.prNotice;
    }
    if (els.siteCopyright && state.site.copyright) {
      els.siteCopyright.textContent = state.site.copyright;
    }
    if (state.site.siteTitle && state.site.handle) {
      document.title = `${state.site.siteTitle}｜${state.site.handle}`;
    }
  }

  /* ---------- UI Fragments ---------- */

  function renderOptionalImage(item, altText, className) {
    if (!item.image || typeof item.image !== "string" || item.image.trim() === "") {
      return "";
    }
    return `
      <div class="${className}">
        <img
          src="${escapeHtml(safeUrl(item.image))}"
          alt="${escapeHtml(altText)}"
          loading="lazy"
          onerror="this.parentElement.style.display='none';"
        >
      </div>
    `;
  }

  function renderAffiliateButtons(links) {
    if (!Array.isArray(links) || links.length === 0) return "";
    return links
      .map((link) => {
        const isExternal = /^https?:\/\//i.test(link.url || "");
        const rel = link.type === "amazon" || link.type === "rakuten" ? "noopener noreferrer nofollow" : "noopener noreferrer";
        return `
          <a
            href="${escapeHtml(safeUrl(link.url))}"
            ${isExternal ? `target="_blank" rel="${rel}"` : ""}
            class="btn-minimal"
          >
            <span>${escapeHtml(link.label || "詳しく見る")}</span>
            <span aria-hidden="true">${isExternal ? "↗" : "→"}</span>
          </a>
        `;
      })
      .join("");
  }

  function renderTagsRow(tags) {
    if (!Array.isArray(tags) || tags.length === 0) return "";
    return `
      <div class="tag-row">
        ${tags.map((t) => `<span class="tag-label">${escapeHtml(t)}</span>`).join("")}
      </div>
    `;
  }

  /* ---------- Home View (#/) ---------- */

  function getLatestPicks() {
    const picks = [];

    // Pick newest recipes (sorted by date desc)
    const recipes = getAllItemsByType("recipe").sort((a, b) =>
      String(b.item.date || "").localeCompare(String(a.item.date || ""))
    );
    recipes.slice(0, 2).forEach(({ cat, item }) => {
      picks.push({
        cat,
        item,
        meta: [item.date, item.timeText].filter(Boolean).join(" · ")
      });
    });

    // Pick featured gear (or first gear)
    const gear = getAllItemsByType("gear");
    const featuredGear = gear.find((g) => g.item.featured) || gear[0];
    if (featuredGear) {
      picks.push({
        cat: featuredGear.cat,
        item: featuredGear.item,
        meta: [featuredGear.item.brand, featuredGear.item.category].filter(Boolean).join(" · ")
      });
    }

    // Pick first app
    const apps = getAllItemsByType("app");
    if (apps[0]) {
      picks.push({
        cat: apps[0].cat,
        item: apps[0].item,
        meta: [apps[0].item.status, apps[0].item.platform].filter(Boolean).join(" · ")
      });
    }

    // Include first item from any additional custom categories
    state.categories.forEach((cat) => {
      if (cat.type !== "recipe" && cat.type !== "gear" && cat.type !== "app") {
        const items = getItems(cat.id);
        if (items[0]) {
          picks.push({
            cat,
            item: items[0],
            meta: items[0].date || ""
          });
        }
      }
    });

    return picks;
  }

  function renderHomeView() {
    const site = state.site || {};
    const avatarSrc = safeUrl(site.avatarPath || "./assets/avatar.svg");
    const instagramUrl = safeUrl(site.instagramUrl || "https://www.instagram.com/shu_dailyvlog/");
    const handle = site.handle || "@shu_dailyvlog";
    const title = site.siteTitle || "Shu Daily Note";
    const bio = site.bio || "日々の自炊レシピ、愛用の道具、Androidアプリ開発の記録。";

    const categoriesHtml = state.categories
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
                <span>${count}件</span>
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

    els.appMain.innerHTML = `
      <section class="home-profile" aria-label="プロフィール">
        <div class="home-profile-top">
          <img src="${escapeHtml(avatarSrc)}" alt="${escapeHtml(title)}" class="avatar-img" width="52" height="52">
          <div class="home-title-wrap">
            <h1 class="home-title">${escapeHtml(title)}</h1>
            <a href="${escapeHtml(instagramUrl)}" target="_blank" rel="noopener noreferrer" class="home-handle">${escapeHtml(handle)}</a>
          </div>
        </div>
        <p class="home-bio">${escapeHtml(bio)}</p>
      </section>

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
    `;
  }

  /* ---------- Category List View (#/category/<id>) ---------- */

  function getSubTagsForCategory(cat, items) {
    const tags = new Set(["すべて"]);
    items.forEach((item) => {
      getItemCategoryTags(item, cat).forEach((t) => tags.add(t));
    });
    return Array.from(tags);
  }

  function filterCategoryItems(cat, items) {
    const q = state.searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      const itemTags = getItemCategoryTags(item, cat);
      const tagOk = state.activeSubTag === "すべて" || itemTags.includes(state.activeSubTag);
      if (!tagOk) return false;
      if (!q) return true;

      const ingredients = Array.isArray(item.ingredients)
        ? item.ingredients.map((i) => i.name).join(" ")
        : "";
      const fields = [
        item.title,
        item.name,
        item.subtitle,
        item.summary,
        item.review,
        item.brand,
        item.category,
        item.platform,
        itemTags.join(" "),
        ingredients
      ];
      return fields.some((f) => String(f || "").toLowerCase().includes(q));
    });
  }

  function renderCategoryItemCard(cat, item) {
    const href = getItemUrlHash(cat, item);
    const title = getItemTitle(item);
    const summary = getItemSubtitle(item);
    const tags = getItemCategoryTags(item, cat);

    let metaHtml = "";
    if (cat.type === "recipe") {
      metaHtml = [item.timeText, item.servings, item.date]
        .filter(Boolean)
        .map((v) => `<span>${escapeHtml(v)}</span>`)
        .join("");
    } else if (cat.type === "gear") {
      metaHtml = `
        ${item.brand ? `<span class="item-kicker">${escapeHtml(item.brand)}</span>` : ""}
        ${item.category ? `<span>${escapeHtml(item.category)}</span>` : ""}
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

    const actionsHtml =
      cat.type === "gear" && Array.isArray(item.links) && item.links.length > 0
        ? `
          <div class="item-actions">
            ${renderAffiliateButtons(item.links)}
          </div>
          <a href="${escapeHtml(href)}" class="text-link-arrow">詳細を見る <span aria-hidden="true">→</span></a>
        `
        : `
          <div>${renderTagsRow(tags)}</div>
          <a href="${escapeHtml(href)}" class="text-link-arrow">開く <span aria-hidden="true">→</span></a>
        `;

    return `
      <article class="item-card">
        ${renderOptionalImage(item, title, "item-card-media")}
        <div class="item-card-body">
          ${metaHtml ? `<div class="item-meta-row">${metaHtml}</div>` : ""}
          <h2 class="item-title">
            <a href="${escapeHtml(href)}">${escapeHtml(title)}</a>
          </h2>
          ${summary ? `<p class="item-summary">${escapeHtml(summary)}</p>` : ""}
          <div class="item-card-footer">
            ${actionsHtml}
          </div>
        </div>
      </article>
    `;
  }

  function renderCategoryView(catId) {
    const cat = getCategoryById(catId);
    if (!cat) {
      renderNotFound("指定されたカテゴリーが見つかりませんでした。");
      return;
    }

    const allItems = getItems(cat.id);
    const subTags = getSubTagsForCategory(cat, allItems);
    if (!subTags.includes(state.activeSubTag)) {
      state.activeSubTag = "すべて";
    }
    const filtered = filterCategoryItems(cat, allItems);

    const chipsHtml =
      subTags.length > 1
        ? subTags
            .map((tag) => {
              const activeClass = state.activeSubTag === tag ? "is-active" : "";
              return `<button type="button" class="chip ${activeClass}" data-subtag="${escapeHtml(tag)}">${escapeHtml(tag)}</button>`;
            })
            .join("")
        : "";

    const cardsHtml =
      filtered.length > 0
        ? `<div class="item-list">${filtered.map((item) => renderCategoryItemCard(cat, item)).join("")}</div>`
        : `<div class="empty-state">該当する項目がありません。検索条件を変更してお試しください。</div>`;

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="#/" class="text-link-arrow"><span aria-hidden="true">←</span> Home</a>
      </div>

      <header class="page-header">
        <div class="page-title-row">
          <h1 class="page-title">${escapeHtml(cat.label)}</h1>
          <span class="page-count">${filtered.length} / ${allItems.length}件</span>
        </div>
        ${cat.ja ? `<p class="page-subtitle">${escapeHtml(cat.ja)}</p>` : ""}
      </header>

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

      <div id="cat-results">
        ${cardsHtml}
      </div>
    `;
  }

  function updateCategoryResultsInPlace(catId) {
    const cat = getCategoryById(catId);
    if (!cat) return;
    const allItems = getItems(cat.id);
    const filtered = filterCategoryItems(cat, allItems);

    const resultsEl = document.getElementById("cat-results");
    const countEl = document.querySelector(".page-count");
    const clearEl = document.getElementById("cat-search-clear");
    const subtagBarEl = document.getElementById("cat-subtag-bar");

    if (clearEl) {
      clearEl.hidden = state.searchQuery.length === 0;
    }
    if (countEl) {
      countEl.textContent = `${filtered.length} / ${allItems.length}件`;
    }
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

  function renderRecipeDetail(cat, recipe) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, recipe));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;

    const ingredientsHtml = (recipe.ingredients || [])
      .map(
        (ing) => `
          <li class="ingredient-item">
            <label class="ingredient-left">
              <input type="checkbox" class="ingredient-check">
              <span class="ingredient-name">${escapeHtml(ing.name)}</span>
            </label>
            <span class="ingredient-amount">${escapeHtml(ing.amount)}</span>
          </li>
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
                  return `
                    <div class="gear-inline-card">
                      ${g.brand || g.category ? `<div class="gear-inline-brand">${escapeHtml([g.brand, g.category].filter(Boolean).join(" · "))}</div>` : ""}
                      <a href="${escapeHtml(gearHref)}" class="gear-inline-name">${escapeHtml(g.name)}</a>
                      ${g.review ? `<p class="gear-inline-review">${escapeHtml(g.review)}</p>` : ""}
                      <div class="item-actions">
                        ${renderAffiliateButtons(g.links)}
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

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(recipe, recipe.title, "detail-hero")}

        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml(cat.label)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(recipe.title)}</h1>
        ${recipe.subtitle ? `<p class="detail-subtitle">${escapeHtml(recipe.subtitle)}</p>` : ""}

        <div class="detail-meta-strip">
          ${recipe.timeText ? `<span>所要時間：${escapeHtml(recipe.timeText)}</span>` : ""}
          ${recipe.servings ? `<span>分量：${escapeHtml(recipe.servings)}</span>` : ""}
          ${recipe.date ? `<span>${escapeHtml(recipe.date)}</span>` : ""}
        </div>

        ${recipe.summary ? `<p class="detail-summary">${escapeHtml(recipe.summary)}</p>` : ""}

        <div class="detail-cta-row">
          ${
            recipe.instagramUrl
              ? `<a href="${escapeHtml(safeUrl(recipe.instagramUrl))}" target="_blank" rel="noopener noreferrer" class="btn-minimal btn-minimal--accent">Instagram リールを見る ↗</a>`
              : ""
          }
          <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
        </div>

        ${renderTagsRow(recipe.categoryTags)}

        <section class="detail-section" aria-labelledby="ingredients-heading">
          <h2 id="ingredients-heading" class="detail-subheading">材料</h2>
          <ul class="ingredients-list">${ingredientsHtml}</ul>
        </section>

        <section class="detail-section" aria-labelledby="steps-heading">
          <h2 id="steps-heading" class="detail-subheading">作り方</h2>
          <ol class="steps-list">${stepsHtml}</ol>
        </section>

        ${usedGearHtml}
      </article>
    `;
  }

  function renderGearDetail(cat, item) {
    const shareUrl = buildFullUrl(getItemUrlHash(cat, item));
    const backHref = `#/category/${encodeURIComponent(cat.id)}`;
    const backLabel = cat.ja || cat.label;

    const relatedRecipes = getAllItemsByType("recipe").filter(
      ({ item: r }) => Array.isArray(r.usedGearIds) && r.usedGearIds.includes(item.id)
    );

    const relatedRecipesHtml = `
      <section class="detail-section" aria-labelledby="related-recipes-heading">
        <h2 id="related-recipes-heading" class="detail-subheading">この道具を使っているレシピ</h2>
        ${
          relatedRecipes.length > 0
            ? `
              <ul class="latest-list">
                ${relatedRecipes
                  .map(({ cat: rCat, item: r }) => {
                    const rHref = getItemUrlHash(rCat, r);
                    return `
                      <li class="latest-item">
                        <a href="${escapeHtml(rHref)}" class="latest-row">
                          <div class="latest-main">
                            <div class="latest-meta">
                              <span>${escapeHtml([r.timeText, r.date].filter(Boolean).join(" · "))}</span>
                            </div>
                            <div class="latest-title">${escapeHtml(r.title)}</div>
                          </div>
                          <span class="latest-arrow" aria-hidden="true">→</span>
                        </a>
                      </li>
                    `;
                  })
                  .join("")}
              </ul>
            `
            : `<p class="item-summary">この道具を紐づけたレシピはまだありません。</p>`
        }
      </section>
    `;

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(item, item.name, "detail-hero")}

        <div class="detail-kicker">
          <span class="selvedge-dot" aria-hidden="true"></span>
          <span>${escapeHtml([item.brand, item.category].filter(Boolean).join(" · ") || cat.label)}</span>
        </div>
        <h1 class="detail-title">${escapeHtml(item.name)}</h1>

        <div class="detail-meta-strip">
          ${item.category ? `<span>カテゴリー：${escapeHtml(item.category)}</span>` : ""}
          ${item.featured ? `<span>定番愛用品</span>` : ""}
        </div>

        ${item.review ? `<p class="detail-summary">${escapeHtml(item.review)}</p>` : ""}

        <div class="detail-cta-row">
          ${renderAffiliateButtons(item.links)}
          <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
        </div>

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
        ${renderOptionalImage(app, app.title, "detail-hero")}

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
          ${renderAffiliateButtons(app.links)}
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

    els.appMain.innerHTML = `
      <div class="page-topbar">
        <a href="${escapeHtml(backHref)}" class="text-link-arrow"><span aria-hidden="true">←</span> ${escapeHtml(backLabel)}</a>
        <button type="button" class="btn-minimal" data-copy-url="${escapeHtml(shareUrl)}">URLをコピー</button>
      </div>

      <article class="detail-article">
        ${renderOptionalImage(item, title, "detail-hero")}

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
          Array.isArray(item.links) && item.links.length > 0
            ? `<div class="detail-cta-row">${renderAffiliateButtons(item.links)}</div>`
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

  function renderDetailByCategoryAndItem(cat, item) {
    if (cat.type === "recipe") {
      renderRecipeDetail(cat, item);
    } else if (cat.type === "gear") {
      renderGearDetail(cat, item);
    } else if (cat.type === "app") {
      renderAppDetail(cat, item);
    } else {
      renderGenericDetail(cat, item);
    }
  }

  /* ---------- Story Links View (#/links) ---------- */

  function renderLinksView() {
    const groups = [
      {
        title: "Home & Categories",
        items: [
          { title: "Home", hash: "#/" },
          ...state.categories.map((cat) => ({
            title: `${cat.label}${cat.ja ? `（${cat.ja}）` : ""}`,
            hash: `#/category/${encodeURIComponent(cat.id)}`
          }))
        ]
      },
      ...state.categories.map((cat) => ({
        title: `${cat.label}${cat.ja ? ` — ${cat.ja}` : ""}`,
        items: getItems(cat.id).map((item) => ({
          title: getItemTitle(item),
          hash: getItemUrlHash(cat, item)
        }))
      }))
    ];

    const groupsHtml = groups
      .filter((g) => g.items.length > 0)
      .map((group) => {
        const rowsHtml = group.items
          .map((item) => {
            const fullUrl = buildFullUrl(item.hash);
            return `
              <div class="link-row">
                <div class="link-row-meta">
                  <div class="link-row-title">${escapeHtml(item.title)}</div>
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
            <h2 class="links-group-title">${escapeHtml(group.title)}</h2>
            <div class="link-list">${rowsHtml}</div>
          </section>
        `;
      })
      .join("");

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

      ${groupsHtml}
    `;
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
    let activeMeta = { view: route.view, id: route.id || null, catId: route.catId || null };

    if (route.view === "home") {
      renderHomeView();
    } else if (route.view === "category") {
      renderCategoryView(route.id);
    } else if (route.view === "recipeOrGearOrApp") {
      const entries = getAllItemsByType(route.type);
      const found = entries.find((e) => e.item.id === route.id);
      if (found) {
        activeMeta.catId = found.cat.id;
        renderDetailByCategoryAndItem(found.cat, found.item);
      } else {
        renderNotFound("指定されたページが見つかりませんでした。");
      }
    } else if (route.view === "item") {
      const cat = getCategoryById(route.catId);
      const item = cat ? getItems(cat.id).find((it) => it.id === route.id) : null;
      if (cat && item) {
        renderDetailByCategoryAndItem(cat, item);
      } else {
        renderNotFound("指定されたアイテムが見つかりませんでした。");
      }
    } else if (route.view === "links") {
      renderLinksView();
    } else {
      renderHomeView();
    }

    renderDrawerNav(activeMeta);

    const routeKey = `${route.view}:${route.type || ""}:${route.catId || ""}:${route.id || ""}`;
    if (routeKey !== lastRouteKey) {
      lastRouteKey = routeKey;
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  }

  /* ---------- Event Listeners ---------- */

  function bindEvents() {
    window.addEventListener("hashchange", () => {
      state.searchQuery = "";
      state.activeSubTag = "すべて";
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

    if (els.appMain) {
      els.appMain.addEventListener("input", (event) => {
        if (event.target && event.target.id === "cat-search-input") {
          state.searchQuery = event.target.value || "";
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id);
          }
        }
      });

      els.appMain.addEventListener("click", (event) => {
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
            updateCategoryResultsInPlace(route.id);
          }
          return;
        }

        const chip = event.target.closest("[data-subtag]");
        if (chip) {
          state.activeSubTag = chip.getAttribute("data-subtag") || "すべて";
          const route = parseRoute();
          if (route.view === "category") {
            updateCategoryResultsInPlace(route.id);
          }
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
            item.classList.toggle("is-checked", checkbox.checked);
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
