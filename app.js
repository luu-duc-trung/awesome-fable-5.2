(function () {
  "use strict";

  var THEMES = [
    { id: "glass", name: "Glass", note: "Dark glass, cyan, violet, gold" },
    { id: "daylight", name: "Daylight", note: "Light and minimal" },
    { id: "ink", name: "Ink", note: "Warm paper and black ink" },
    { id: "ember", name: "Ember", note: "Charcoal and copper" },
    { id: "tide", name: "Tide", note: "Deep sea and pearl" }
  ];
  var THEME_COLOR = {
    glass: "#09080f",
    daylight: "#f6f4ef",
    ink: "#f3ecdf",
    ember: "#140e0c",
    tide: "#071416"
  };
  var SORTS = ["original", "az", "category", "loved", "newest"];

  var state = {
    works: [],
    categories: [],
    meta: null,
    theme: document.documentElement.getAttribute("data-theme") || "glass",
    sort: "original",
    view: "grid",
    cat: "all",
    q: "",
    open: "",
    zen: false,
    lastFocus: null
  };

  var els = {
    status: document.getElementById("status"),
    results: document.getElementById("results"),
    chips: document.getElementById("chips"),
    q: document.getElementById("q"),
    qClear: document.getElementById("q-clear"),
    sort: document.getElementById("sort"),
    catalog: document.getElementById("catalog"),
    heroCount: document.getElementById("hero-count"),
    heroUpdated: document.getElementById("hero-updated"),
    themes: document.getElementById("themes"),
    settings: document.getElementById("settings"),
    settingsPanel: document.querySelector("#settings .panel"),
    settingsOpen: document.getElementById("settings-open"),
    settingsClose: document.getElementById("settings-close"),
    modal: document.getElementById("modal"),
    sheet: document.querySelector("#modal .sheet"),
    modalClose: document.getElementById("modal-close"),
    modalMedia: document.getElementById("modal-media"),
    modalKicker: document.getElementById("modal-kicker"),
    modalTitle: document.getElementById("modal-title"),
    modalByline: document.getElementById("modal-byline"),
    modalDesc: document.getElementById("modal-desc"),
    modalTags: document.getElementById("modal-tags"),
    modalHint: document.getElementById("modal-hint"),
    modalActions: document.getElementById("modal-actions"),
    modalPrev: document.getElementById("modal-prev"),
    modalNext: document.getElementById("modal-next"),
    zen: document.getElementById("zen"),
    full: document.getElementById("full"),
    aboutVersion: document.getElementById("about-version"),
    aboutUpdated: document.getElementById("about-updated"),
    page: document.getElementById("page")
  };

  function prefs() {
    try {
      return JSON.parse(localStorage.getItem("fable-shelf-prefs") || "{}");
    } catch (err) {
      return {};
    }
  }

  function savePrefs() {
    try {
      localStorage.setItem("fable-shelf-prefs", JSON.stringify({
        sort: state.sort,
        view: state.view
      }));
    } catch (err) {}
  }

  function readBoot() {
    var params = new URLSearchParams(location.search);
    var stored = prefs();
    var theme = params.get("theme");
    if (THEMES.some(function (item) { return item.id === theme; })) {
      state.theme = theme;
      try { localStorage.setItem("fable-shelf-theme", theme); } catch (err) {}
    }
    var sort = params.get("sort") || stored.sort;
    if (SORTS.indexOf(sort) !== -1) state.sort = sort;
    var view = params.get("view") || stored.view;
    if (view === "grid" || view === "list") state.view = view;
    var cat = params.get("cat");
    if (cat) state.cat = cat;
    state.q = params.get("q") || "";
    var hash = location.hash || "";
    if (hash.indexOf("#w=") === 0) state.open = decodeURIComponent(hash.slice(3));
  }

  function applyTheme(id) {
    if (!THEMES.some(function (item) { return item.id === id; })) id = "glass";
    state.theme = id;
    document.documentElement.setAttribute("data-theme", id);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute("content", THEME_COLOR[id] || "#09080f");
    try { localStorage.setItem("fable-shelf-theme", id); } catch (err) {}
    var buttons = els.themes.querySelectorAll("[data-theme-choice]");
    for (var i = 0; i < buttons.length; i++) {
      var on = buttons[i].getAttribute("data-theme-choice") === id;
      buttons[i].setAttribute("aria-checked", on ? "true" : "false");
    }
  }

  function catName(id) {
    for (var i = 0; i < state.categories.length; i++) {
      if (state.categories[i].id === id) return state.categories[i].name;
    }
    return id;
  }

  function hue(text) {
    var h = 0;
    for (var i = 0; i < text.length; i++) h = (h * 33 + text.charCodeAt(i)) >>> 0;
    return h % 360;
  }

  function poster(work) {
    var h = hue(work.title + work.category);
    var h2 = (h + 48) % 360;
    return "background:" +
      "radial-gradient(120% 90% at 18% 8%, hsl(" + h + " 72% 62% / .62), transparent 52%)," +
      "radial-gradient(90% 80% at 90% 100%, hsl(" + h2 + " 64% 46% / .55), transparent 48%)," +
      "linear-gradient(165deg, hsl(" + h + " 28% 16%), hsl(" + h2 + " 32% 9%));";
  }

  function initials(title) {
    var words = title.replace(/[^A-Za-z0-9 ]/g, " ").trim().split(/\s+/).filter(Boolean);
    if (!words.length) return "FS";
    if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
    return (words[0][0] + words[1][0]).toUpperCase();
  }

  function safeUrl(url) {
    if (!url) return "";
    try {
      var parsed = new URL(url, location.href);
      if (parsed.protocol === "http:" || parsed.protocol === "https:") return parsed.href;
    } catch (err) {}
    return "";
  }

  function sameUrl(a, b) {
    return safeUrl(a) && safeUrl(a) === safeUrl(b);
  }

  function matchesQuery(work, terms) {
    if (!terms.length) return true;
    var hay = [
      work.title,
      work.tagline,
      work.description,
      work.author,
      catName(work.category),
      (work.tags || []).join(" ")
    ].join(" ").toLowerCase();
    return terms.every(function (term) { return hay.indexOf(term) !== -1; });
  }

  function searchedWorks() {
    var terms = state.q.toLowerCase().trim().split(/\s+/).filter(Boolean);
    return state.works.filter(function (work) { return matchesQuery(work, terms); });
  }

  function visibleWorks() {
    return searchedWorks().filter(function (work) {
      return state.cat === "all" || work.category === state.cat;
    });
  }

  function sortedWorks(list) {
    var copy = list.slice();
    var order = {};
    state.categories.forEach(function (cat, index) { order[cat.id] = index; });
    copy.sort(function (a, b) {
      if (state.sort === "az") {
        return a.title.localeCompare(b.title, "en", { sensitivity: "base" }) || a.order - b.order;
      }
      if (state.sort === "loved") return b.likes - a.likes || a.order - b.order;
      if (state.sort === "newest") {
        if (a.added !== b.added) {
          if (!a.added) return 1;
          if (!b.added) return -1;
          return a.added < b.added ? 1 : -1;
        }
        if (a.recent !== b.recent) return a.recent ? -1 : 1;
        return a.order - b.order;
      }
      if (state.sort === "category") {
        return (order[a.category] - order[b.category]) || a.order - b.order;
      }
      return a.order - b.order;
    });
    return copy;
  }

  function currentItems() {
    return sortedWorks(visibleWorks());
  }

  function renderChips() {
    var pool = searchedWorks();
    var counts = { all: pool.length };
    state.categories.forEach(function (cat) {
      counts[cat.id] = pool.filter(function (work) { return work.category === cat.id; }).length;
    });
    els.chips.replaceChildren();
    var all = [{ id: "all", name: "All" }].concat(state.categories);
    all.forEach(function (cat) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "chip";
      button.setAttribute("aria-pressed", state.cat === cat.id ? "true" : "false");
      button.dataset.cat = cat.id;
      button.append(document.createTextNode(cat.name));
      var count = document.createElement("small");
      count.textContent = String(counts[cat.id] || 0);
      button.append(count);
      els.chips.append(button);
    });
  }

  function makeMedia(work, eager) {
    var media = document.createElement("div");
    media.className = "media";
    media.setAttribute("style", poster(work));
    var mark = document.createElement("span");
    mark.className = "mark";
    mark.setAttribute("aria-hidden", "true");
    mark.textContent = initials(work.title);
    media.append(mark);
    if (work.featured) {
      var loved = document.createElement("span");
      loved.className = "loved";
      loved.textContent = "Loved";
      media.append(loved);
    }
    var pill = document.createElement("span");
    pill.className = "pill";
    pill.textContent = catName(work.category);
    media.append(pill);
    if (work.preview && work.hasPreview !== false) {
      var img = document.createElement("img");
      img.src = work.preview;
      img.alt = "";
      img.decoding = "async";
      if (eager) img.setAttribute("fetchpriority", "high");
      else img.loading = "lazy";
      img.addEventListener("error", function () { img.remove(); });
      media.append(img);
    }
    return media;
  }

  function renderResults() {
    var items = currentItems();
    var total = state.works.length;
    els.status.textContent = items.length === total
      ? total + " works"
      : items.length + " of " + total;
    els.results.replaceChildren();
    if (!items.length) {
      var empty = document.createElement("div");
      empty.className = "empty";
      var message = document.createElement("p");
      message.textContent = "Nothing on the shelf matches that.";
      var clear = document.createElement("button");
      clear.type = "button";
      clear.id = "clear-filters";
      clear.textContent = "Clear search and filters";
      empty.append(message, clear);
      els.results.append(empty);
      return;
    }
    var group = "";
    items.forEach(function (work, index) {
      if (state.sort === "category" && state.cat === "all" && work.category !== group) {
        group = work.category;
        var heading = document.createElement("h2");
        heading.className = "group";
        heading.textContent = catName(work.category);
        els.results.append(heading);
      }
      var card = document.createElement("article");
      card.className = "card";
      var button = document.createElement("button");
      button.type = "button";
      button.className = "card-open";
      button.dataset.slug = work.slug;
      var who = work.author ? ", by @" + work.author : "";
      button.setAttribute("aria-label", "View " + work.title + who);
      button.append(makeMedia(work, index < 4));
      var copy = document.createElement("div");
      copy.className = "copy";
      var num = document.createElement("p");
      num.className = "index";
      num.textContent = "No. " + work.id;
      var title = document.createElement("h3");
      title.textContent = work.title;
      copy.append(num, title);
      if (work.tagline) {
        var tagline = document.createElement("p");
        tagline.className = "tagline";
        tagline.textContent = work.tagline;
        copy.append(tagline);
      }
      var meta = document.createElement("p");
      meta.className = "meta";
      var maker = document.createElement("span");
      maker.textContent = work.author ? "@" + work.author : "Maker";
      var likes = document.createElement("span");
      likes.textContent = work.likesLabel ? "♥ " + work.likesLabel : "";
      meta.append(maker, likes);
      copy.append(meta);
      button.append(copy);
      card.append(button);
      els.results.append(card);
    });
  }

  function render() {
    els.catalog.classList.toggle("list", state.view === "list");
    document.getElementById("view-grid").setAttribute("aria-pressed", state.view === "grid" ? "true" : "false");
    document.getElementById("view-list").setAttribute("aria-pressed", state.view === "list" ? "true" : "false");
    els.sort.value = state.sort;
    els.q.value = state.q;
    els.qClear.hidden = !state.q;
    renderChips();
    renderResults();
    if (state.open) fillModal(state.open);
  }

  function syncUrl() {
    var params = new URLSearchParams();
    if (state.q) params.set("q", state.q);
    if (state.cat !== "all") params.set("cat", state.cat);
    if (state.sort !== "original") params.set("sort", state.sort);
    if (state.view !== "list" && state.view !== "grid") state.view = "grid";
    if (state.view !== "grid") params.set("view", state.view);
    if (state.theme !== "glass") params.set("theme", state.theme);
    var query = params.toString();
    var hash = state.open ? "#w=" + encodeURIComponent(state.open) : "";
    var next = location.pathname + (query ? "?" + query : "") + hash;
    history.replaceState({ open: state.open }, "", next);
  }

  function findWork(slug) {
    for (var i = 0; i < state.works.length; i++) {
      if (state.works[i].slug === slug) return state.works[i];
    }
    return null;
  }

  function neighbors(slug) {
    var list = currentItems();
    var index = -1;
    for (var i = 0; i < list.length; i++) {
      if (list[i].slug === slug) { index = i; break; }
    }
    var source = list;
    if (index < 0) {
      source = state.works;
      for (var j = 0; j < source.length; j++) {
        if (source[j].slug === slug) { index = j; break; }
      }
    }
    return {
      prev: index > 0 ? source[index - 1] : null,
      next: index >= 0 && index < source.length - 1 ? source[index + 1] : null
    };
  }

  function addAction(href, label, primary) {
    var url = safeUrl(href);
    if (!url) return;
    var link = document.createElement("a");
    link.className = primary ? "btn primary" : "btn";
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = label;
    els.modalActions.append(link);
  }

  function fillModal(slug) {
    var work = findWork(slug);
    if (!work) return;
    els.modalKicker.textContent = "No. " + work.id + "  ·  " + catName(work.category);
    els.modalTitle.textContent = work.title;
    els.modalByline.replaceChildren();
    if (work.author) {
      els.modalByline.append(document.createTextNode("by "));
      if (safeUrl(work.authorUrl)) {
        var author = document.createElement("a");
        author.href = safeUrl(work.authorUrl);
        author.target = "_blank";
        author.rel = "noopener noreferrer";
        author.textContent = "@" + work.author;
        els.modalByline.append(author);
      } else {
        els.modalByline.append(document.createTextNode("@" + work.author));
      }
    }
    var bits = [];
    if (work.likesLabel) bits.push("♥ " + work.likesLabel);
    if (work.added) bits.push("Added " + work.added);
    if (bits.length) {
      if (els.modalByline.childNodes.length) els.modalByline.append(document.createTextNode(" · "));
      els.modalByline.append(document.createTextNode(bits.join(" · ")));
    }
    els.modalDesc.textContent = work.description || "No description was written for this entry.";
    els.modalTags.replaceChildren();
    var tags = [catName(work.category)].concat(work.tags || []);
    var seen = {};
    tags.forEach(function (tag) {
      if (!tag || seen[tag]) return;
      seen[tag] = true;
      var li = document.createElement("li");
      li.textContent = tag;
      els.modalTags.append(li);
    });
    els.modalMedia.replaceChildren(makeMedia(work, true));
    els.modalMedia.querySelectorAll(".pill, .loved").forEach(function (node) { node.remove(); });
    if (!work.live) {
      els.modalHint.hidden = false;
      els.modalHint.textContent = "Video demo. Try it opens the original post.";
    } else {
      els.modalHint.hidden = true;
      els.modalHint.textContent = "";
    }
    els.modalActions.replaceChildren();
    addAction(work.tryUrl, "Try it", true);
    (work.sources || []).forEach(function (source) {
      addAction(source.url, source.label || "Source", false);
    });
    if (work.postUrl && !sameUrl(work.postUrl, work.tryUrl)) {
      addAction(work.postUrl, work.postLabel || "Video", false);
    }
    if (work.promptUrl) addAction(work.promptUrl, "Prompt", false);
    (work.extras || []).forEach(function (extra) {
      if (!sameUrl(extra.url, work.tryUrl)) addAction(extra.url, extra.label, false);
    });
    var near = neighbors(slug);
    els.modalPrev.disabled = !near.prev;
    els.modalNext.disabled = !near.next;
    els.modalPrev.dataset.slug = near.prev ? near.prev.slug : "";
    els.modalNext.dataset.slug = near.next ? near.next.slug : "";
  }

  function setOverlay(open) {
    var on = open || !els.settings.hidden;
    document.body.classList.toggle("lock", on || !els.modal.hidden);
    document.body.classList.toggle("has-overlay", !els.modal.hidden || !els.settings.hidden);
    if (els.page) els.page.inert = !els.modal.hidden || !els.settings.hidden;
  }

  function openWork(slug, fromHash) {
    if (!findWork(slug)) return;
    if (!state.open) state.lastFocus = document.activeElement;
    state.open = slug;
    fillModal(slug);
    els.modal.hidden = false;
    setOverlay(true);
    els.sheet.focus();
    if (!fromHash) syncUrl();
  }

  function closeWork(fromPop) {
    state.open = "";
    els.modal.hidden = true;
    setOverlay(false);
    if (!fromPop) syncUrl();
    if (state.lastFocus && state.lastFocus.focus) state.lastFocus.focus();
  }

  function openSettings() {
    els.settings.hidden = false;
    els.settingsOpen.setAttribute("aria-expanded", "true");
    setOverlay(true);
    els.settingsPanel.focus();
  }

  function closeSettings() {
    els.settings.hidden = true;
    els.settingsOpen.setAttribute("aria-expanded", "false");
    setOverlay(false);
    els.settingsOpen.focus();
  }

  function focusables(root) {
    return Array.prototype.slice.call(root.querySelectorAll("a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled])"))
      .filter(function (node) { return !node.closest("[hidden]"); });
  }

  function trap(event, root) {
    if (event.key !== "Tab") return;
    var nodes = focusables(root);
    if (!nodes.length) return;
    var first = nodes[0];
    var last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setZen(on) {
    state.zen = on;
    document.body.classList.toggle("is-zen", on);
    els.zen.setAttribute("aria-pressed", on ? "true" : "false");
    els.zen.querySelector("span").textContent = on ? "Exit" : "Zen";
    els.zen.setAttribute("aria-label", on ? "Exit zen mode" : "Zen mode");
    els.zen.title = on ? "Exit zen mode" : "Zen mode";
  }

  function buildThemes() {
    els.themes.replaceChildren();
    THEMES.forEach(function (theme) {
      var button = document.createElement("button");
      button.type = "button";
      button.className = "theme-option";
      button.setAttribute("role", "radio");
      button.setAttribute("data-theme-choice", theme.id);
      button.setAttribute("aria-checked", theme.id === state.theme ? "true" : "false");
      var swatch = document.createElement("span");
      swatch.className = "swatch";
      swatch.setAttribute("data-swatch", theme.id);
      swatch.setAttribute("aria-hidden", "true");
      var text = document.createElement("span");
      var name = document.createElement("strong");
      name.textContent = theme.name;
      var note = document.createElement("small");
      note.textContent = theme.note;
      text.append(name, note);
      button.append(swatch, text);
      els.themes.append(button);
    });
  }

  function onCatalog(data) {
    state.works = data.works || [];
    state.categories = data.categories || [];
    state.meta = data.meta || {};
    if (state.cat !== "all" && !state.categories.some(function (cat) { return cat.id === state.cat; })) {
      state.cat = "all";
    }
    var meta = state.meta;
    els.heroCount.textContent = String(meta.total || state.works.length);
    var updated = meta.updated || "2026-12-11";
    els.heroUpdated.textContent = updated;
    els.heroUpdated.setAttribute("datetime", updated);
    els.aboutUpdated.textContent = updated;
    els.aboutUpdated.setAttribute("datetime", updated);
    if (meta.version) els.aboutVersion.textContent = meta.version;
    buildThemes();
    applyTheme(state.theme);
    render();
    if (state.open) {
      if (findWork(state.open)) openWork(state.open, true);
      else state.open = "";
    }
  }

  function boot() {
    readBoot();
    applyTheme(state.theme);
    buildThemes();
    els.sort.value = state.sort;
    els.q.value = state.q;

    els.chips.addEventListener("click", function (event) {
      var button = event.target.closest("[data-cat]");
      if (!button) return;
      state.cat = button.dataset.cat;
      render();
      syncUrl();
    });
    els.results.addEventListener("click", function (event) {
      var opener = event.target.closest("[data-slug]");
      if (opener && opener.dataset.slug) {
        openWork(opener.dataset.slug);
        return;
      }
      if (event.target.id === "clear-filters") {
        state.q = "";
        state.cat = "all";
        render();
        syncUrl();
      }
    });
    els.q.addEventListener("input", function () {
      state.q = els.q.value;
      render();
      syncUrl();
    });
    els.qClear.addEventListener("click", function () {
      state.q = "";
      els.q.focus();
      render();
      syncUrl();
    });
    els.sort.addEventListener("change", function () {
      state.sort = els.sort.value;
      savePrefs();
      render();
      syncUrl();
    });
    document.getElementById("view-grid").addEventListener("click", function () {
      state.view = "grid";
      savePrefs();
      render();
      syncUrl();
    });
    document.getElementById("view-list").addEventListener("click", function () {
      state.view = "list";
      savePrefs();
      render();
      syncUrl();
    });
    els.themes.addEventListener("click", function (event) {
      var choice = event.target.closest("[data-theme-choice]");
      if (!choice) return;
      applyTheme(choice.getAttribute("data-theme-choice"));
      syncUrl();
    });
    els.settingsOpen.addEventListener("click", openSettings);
    els.settingsClose.addEventListener("click", closeSettings);
    els.settings.addEventListener("click", function (event) {
      if (event.target === els.settings) closeSettings();
    });
    els.modalClose.addEventListener("click", closeWork);
    els.modal.addEventListener("click", function (event) {
      if (event.target === els.modal) closeWork();
    });
    els.modalPrev.addEventListener("click", function () {
      if (els.modalPrev.dataset.slug) openWork(els.modalPrev.dataset.slug);
    });
    els.modalNext.addEventListener("click", function () {
      if (els.modalNext.dataset.slug) openWork(els.modalNext.dataset.slug);
    });
    els.zen.addEventListener("click", function () { setZen(!state.zen); });
    els.full.addEventListener("click", function () {
      var root = document.documentElement;
      var request = root.requestFullscreen || root.webkitRequestFullscreen;
      if (!document.fullscreenElement && request) {
        Promise.resolve(request.call(root)).catch(function () {});
      } else if (document.exitFullscreen) {
        document.exitFullscreen();
      }
    });
    document.addEventListener("fullscreenchange", function () {
      var on = !!document.fullscreenElement;
      els.full.setAttribute("aria-pressed", on ? "true" : "false");
      els.full.setAttribute("aria-label", on ? "Exit fullscreen" : "Fullscreen");
      els.full.title = on ? "Exit fullscreen" : "Fullscreen";
    });
    document.addEventListener("keydown", function (event) {
      var typing = /^(INPUT|TEXTAREA|SELECT)$/.test((event.target.tagName || ""));
      if (event.key === "/" && !typing) {
        event.preventDefault();
        if (state.zen) setZen(false);
        els.q.focus();
        return;
      }
      if (event.key === "Escape") {
        if (!els.settings.hidden) { closeSettings(); return; }
        if (!els.modal.hidden) { closeWork(); return; }
        if (state.q && document.activeElement === els.q) {
          state.q = "";
          render();
          syncUrl();
          return;
        }
        if (state.zen) setZen(false);
        return;
      }
      if (!els.modal.hidden) {
        trap(event, els.sheet);
        if (!typing && (event.key === "ArrowRight" || event.key === "ArrowLeft")) {
          var target = event.key === "ArrowRight" ? els.modalNext : els.modalPrev;
          if (target.dataset.slug) openWork(target.dataset.slug);
        }
      } else if (!els.settings.hidden) {
        trap(event, els.settingsPanel);
      }
    });
    window.addEventListener("popstate", function () {
      var hash = location.hash || "";
      var slug = hash.indexOf("#w=") === 0 ? decodeURIComponent(hash.slice(3)) : "";
      if (slug && findWork(slug)) openWork(slug, true);
      else if (!els.modal.hidden) closeWork(true);
    });

    fetch("data/catalog.json")
      .then(function (response) {
        if (!response.ok) throw new Error("catalog");
        return response.json();
      })
      .then(onCatalog)
      .catch(function () {
        els.status.textContent = "The catalog didn’t load. Start a static server in the repo root, then open this page again.";
      });
  }

  boot();
})();
