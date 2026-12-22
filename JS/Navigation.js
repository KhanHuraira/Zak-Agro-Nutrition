const ZakNavigation = (() => {
  const VALID_TABS = ["home", "products", "contact", "about"];
  const TAB_LABELS = {
    home: "Home",
    products: "Products",
    contact: "Contact",
    about: "About & Location"
  };

  let currentIndex = 0;
  let sliderEl = null;
  let toastTimer = null;

  function ensureSlider() {
    const nav = document.querySelector(".bottom-pill-nav");
    if (!nav) return null;

    if (!sliderEl) {
      sliderEl = document.createElement("span");
      sliderEl.className = "nav-active-slider";
      sliderEl.setAttribute("aria-hidden", "true");
      nav.prepend(sliderEl);
    }
    return sliderEl;
  }

  function updateSliderPosition(immediate = false) {
    const slider = ensureSlider();
    const activeBtn = document.querySelector(".nav-pill-btn.active");
    if (!slider || !activeBtn) return;

    const width = activeBtn.offsetWidth;
    if (!width) return;

    if (immediate) {
      slider.style.transition = "none";
    }

    slider.style.width = `${width}px`;
    slider.style.transform = `translateX(${activeBtn.offsetLeft}px)`;

    if (immediate) {
      slider.getBoundingClientRect();
      slider.style.transition = "";
    }
  }

  function extractTabFromUrl() {
    const rawHash = (window.location.hash || "").replace(/^#/, "").trim().toLowerCase();
    if (rawHash) {
      const baseSegment = rawHash.split("/")[0];
      if (VALID_TABS.includes(baseSegment)) {
        return baseSegment;
      }
    }

    const params = new URLSearchParams(window.location.search);
    const queryTab = (params.get("tab") || "").trim().toLowerCase();
    if (VALID_TABS.includes(queryTab)) {
      return queryTab;
    }

    return null;
  }

  function syncUrlHash(targetTab, preserveProductSubroute = false) {
    if (!window.history || !window.history.replaceState) return;

    const currentHash = window.location.hash || "";
    if (preserveProductSubroute && /^#products\/[^/?#]+/i.test(currentHash)) {
      return;
    }

    const nextHash = `#${targetTab}`;
    if (currentHash !== nextHash) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}${nextHash}`);
    }
  }

  function switchTab(tabName, options = {}) {
    const {
      syncUrl = true,
      immediate = false,
      preserveProductSubroute = false
    } = options;

    const target = VALID_TABS.includes(tabName) ? tabName : "home";
    const nextIndex = VALID_TABS.indexOf(target);
    const targetPanel = document.getElementById(`tab-${target}`);

    if (!targetPanel) return;

    if (nextIndex === currentIndex && targetPanel.classList.contains("active")) {
      if (syncUrl) {
        syncUrlHash(target, preserveProductSubroute);
      }
      requestAnimationFrame(() => updateSliderPosition(immediate));
      return;
    }

    const directionClass = nextIndex < currentIndex ? "slide-prev" : "slide-next";
    currentIndex = nextIndex;

    if (!immediate && window.scrollY > 0) {
      window.scrollTo({ top: 0, behavior: "instant" });
    }

    document.querySelectorAll(".tab-panel").forEach((panel) => {
      panel.classList.remove("active", "slide-prev", "slide-next");
      if (panel === targetPanel) {
        void panel.offsetWidth;
        panel.classList.add("active");
        if (!immediate) {
          panel.classList.add(directionClass);
        }
      }
    });

    document.querySelectorAll(".nav-pill-btn").forEach((btn) => {
      const isSelected = btn.dataset.tab === target;
      btn.classList.toggle("active", isSelected);
      btn.setAttribute("aria-current", isSelected ? "page" : "false");
    });

    if (syncUrl) {
      syncUrlHash(target, preserveProductSubroute);
    }

    requestAnimationFrame(() => updateSliderPosition(immediate));
  }

  function getCurrentTab() {
    return VALID_TABS[currentIndex] || "home";
  }

  function showShareToast(message) {
    const toastEl = document.getElementById("shareToast");
    if (!toastEl) return;

    toastEl.textContent = message;
    toastEl.hidden = false;

    if (toastTimer) {
      clearTimeout(toastTimer);
    }
    toastTimer = setTimeout(() => {
      toastEl.hidden = true;
      toastTimer = null;
    }, 2600);
  }

  async function shareCurrentTab() {
    const activeTab = getCurrentTab();
    const tabLabel = TAB_LABELS[activeTab] || "Home";
    const shareUrl = `${window.location.origin}${window.location.pathname}#${activeTab}`;
    const shareTitle = `Zak Agro Nutrition — ${tabLabel}`;
    const shareText = `Explore ${tabLabel} at Zak Agro Nutrition — Power in every bite:`;

    if (navigator.share) {
      try {
        await navigator.share({
          title: shareTitle,
          text: shareText,
          url: shareUrl
        });
        return;
      } catch (err) {
        if (err && err.name === "AbortError") return;
      }
    }

    try {
      await navigator.clipboard.writeText(shareUrl);
      showShareToast(`${tabLabel} link copied to clipboard`);
    } catch {
      const tempInput = document.createElement("input");
      tempInput.value = shareUrl;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand("copy");
      document.body.removeChild(tempInput);
      showShareToast(`${tabLabel} link copied to clipboard`);
    }
  }

  function init() {
    ensureSlider();

    document.querySelectorAll(".nav-pill-btn").forEach((btn) => {
      btn.addEventListener("click", () => switchTab(btn.dataset.tab));
    });

    document.querySelectorAll("[data-nav-target]").forEach((trigger) => {
      trigger.addEventListener("click", () => switchTab(trigger.dataset.navTarget));
    });

    const sharePageBtn = document.getElementById("sharePageBtn");
    if (sharePageBtn) {
      sharePageBtn.addEventListener("click", shareCurrentTab);
    }

    const initialTab = extractTabFromUrl();
    if (initialTab) {
      switchTab(initialTab, {
        syncUrl: true,
        immediate: true,
        preserveProductSubroute: true
      });
    } else {
      requestAnimationFrame(() => updateSliderPosition(true));
    }

    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(() => updateSliderPosition(true));
    }

    window.addEventListener("pageshow", () => updateSliderPosition(true));
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) {
        updateSliderPosition(true);
      }
    });

    window.addEventListener("hashchange", () => {
      const targetFromHash = extractTabFromUrl();
      if (targetFromHash) {
        switchTab(targetFromHash, {
          syncUrl: false,
          preserveProductSubroute: true
        });
      }
    });

    window.addEventListener("resize", () => updateSliderPosition(true));
  }

  return {
    init,
    switchTab,
    getCurrentTab,
    shareCurrentTab
  };
})();

/* Scroll smoothly to top when re-clicking the already-active bottom nav button */
document.querySelectorAll(".bottom-pill-nav .nav-pill-btn").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (btn.classList.contains("active") && window.scrollY > 10) {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  });
});