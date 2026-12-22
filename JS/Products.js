const ZakProducts = (() => {
  const FALLBACK_IMAGE = "Assets/Logo.png";
  let allProducts = [];
  let categoryList = [];
  let activeCategory = "All";
  let searchQuery = "";
  let selectedProduct = null;
  let selectedSize = "";
  let selectedQty = 1;
  let toastTimer = null;
  let closeAnimTimer = null;

  function escapeHtml(text) {
    return String(text || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMorphText(el, text) {
    if (!el) return;
    const parts = String(text || "").split(/(\s+)/);
    el.innerHTML = parts
      .map((part) => {
        if (!part) return "";
        if (/^\s+$/.test(part)) return part;
        return `<span class="morph-word">${escapeHtml(part)}</span>`;
      })
      .join("");
  }

  function resetFlipStyles(detailCardEl) {
    if (!detailCardEl) return;
    detailCardEl
      .querySelectorAll(".morph-word, .detail-size-block, .detail-about-block, .detail-benefits-block")
      .forEach((el) => {
        el.style.transition = "";
        el.style.transform = "";
      });
  }

  function setScrolledStateWithFlip(detailCardEl, shouldScroll) {
    if (!detailCardEl) return;
    const isCurrentlyScrolled = detailCardEl.classList.contains("is-scrolled");
    if (isCurrentlyScrolled === shouldScroll) return;

    const prefersReducedMotion =
      window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (prefersReducedMotion) {
      detailCardEl.classList.toggle("is-scrolled", shouldScroll);
      return;
    }

    const words = Array.from(detailCardEl.querySelectorAll(".detail-title-group .morph-word"));
    const siblingBlocks = Array.from(
      detailCardEl.querySelectorAll(
        ".detail-size-block:not([hidden]), .detail-about-block, .detail-benefits-block"
      )
    );
    const targets = [...words, ...siblingBlocks];

    const firstRects = targets.map((el) => el.getBoundingClientRect());

    targets.forEach((el) => {
      el.style.transition = "none";
      el.style.transform = "";
    });

    detailCardEl.classList.toggle("is-scrolled", shouldScroll);
    const lastRects = targets.map((el) => el.getBoundingClientRect());

    const movedTargets = [];
    targets.forEach((el, idx) => {
      const dx = firstRects[idx].left - lastRects[idx].left;
      const dy = firstRects[idx].top - lastRects[idx].top;
      if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
        el.style.transform = `translate3d(${dx.toFixed(2)}px, ${dy.toFixed(2)}px, 0)`;
        movedTargets.push({ el, isWord: idx < words.length });
      }
    });

    if (movedTargets.length === 0) return;

    void detailCardEl.offsetWidth;

    let wordMoveOrder = 0;
    movedTargets.forEach(({ el, isWord }) => {
      const delay = isWord ? Math.min(wordMoveOrder++, 10) * 14 : 0;
      el.style.transition = `transform 0.46s cubic-bezier(0.22, 1, 0.36, 1) ${delay}ms`;
      el.style.transform = "translate3d(0, 0, 0)";
    });
  }

  function getProductSizes(product) {
    if (!product) return [];
    if (Array.isArray(product.size)) {
      return product.size.map((s) => String(s).trim()).filter(Boolean);
    }
    if (Array.isArray(product.sizes)) {
      return product.sizes.map((s) => String(s).trim()).filter(Boolean);
    }
    if (product.packSize && String(product.packSize).trim()) {
      return [String(product.packSize).trim()];
    }
    return [];
  }

  async function init() {
    const grid = document.getElementById("productsGrid");
    if (!grid) return;

    bindDetailModalEvents();

    try {
      const [productsResponse, categoriesResponse] = await Promise.all([
        fetch("Data/Products.json"),
        fetch("Data/ProductCategories.json").catch(() => null)
      ]);

      if (!productsResponse.ok) throw new Error("Failed to load product catalog.");
      allProducts = await productsResponse.json();

      if (categoriesResponse && categoriesResponse.ok) {
        const parsedCategories = await categoriesResponse.json();
        categoryList = Array.isArray(parsedCategories)
          ? parsedCategories.map((cat) => String(cat).trim()).filter(Boolean)
          : [];
      }

      if (categoryList.length === 0) {
        categoryList = [...new Set(allProducts.map((item) => item.category).filter(Boolean))];
      }

      renderCategoryFilters();
      renderProducts();
      bindSearch();
      handleSharedProductRoute();

      window.addEventListener("hashchange", handleSharedProductRoute);
    } catch (error) {
      grid.dataset.count = "0";
      grid.innerHTML = `<div class="empty-state">Unable to load products right now. Please check <code>Data/Products.json</code> and <code>Data/ProductCategories.json</code>.</div>`;
    }
  }

  /* ==================== PRODUCT SHARE LINK & DEEP ROUTING ==================== */
  function buildProductShareUrl(productId) {
    const baseUrl = `${window.location.origin}${window.location.pathname}`;
    return `${baseUrl}#products/${encodeURIComponent(productId)}`;
  }

  function extractSharedProductId() {
    const hash = window.location.hash || "";
    const hashMatch = hash.match(/^#products\/([^/?#]+)/i);
    if (hashMatch && hashMatch[1]) {
      return decodeURIComponent(hashMatch[1]);
    }

    const params = new URLSearchParams(window.location.search);
    const queryProduct = params.get("product");
    return queryProduct ? queryProduct.trim() : null;
  }

  function handleSharedProductRoute() {
    const sharedId = extractSharedProductId();
    if (!sharedId) return;

    const matchedProduct = allProducts.find((item) => item.id === sharedId);
    if (!matchedProduct) return;

    if (typeof ZakNavigation !== "undefined" && ZakNavigation.switchTab) {
      ZakNavigation.switchTab("products", {
        syncUrl: false,
        preserveProductSubroute: true
      });
    }

    const sourceCard = document.querySelector(`.product-card[data-product-id="${CSS.escape(matchedProduct.id)}"]`);
    openProductDetail(matchedProduct.id, false, sourceCard);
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

  async function shareProduct(product) {
    if (!product) return;

    const sizes = getProductSizes(product);
    const sizeText = sizes.length > 0 ? ` — ${sizes.join(", ")}` : "";
    const shareUrl = buildProductShareUrl(product.id);
    const shareTitle = `${product.name} | Zak Agro Nutrition`;
    const shareText = `Check out *${product.name}* (${product.category}${sizeText}) from Zak Agro Nutrition:\n${product.tagline}`;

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
      showShareToast(`Link copied for ${product.name}`);
    } catch {
      const tempInput = document.createElement("input");
      tempInput.value = shareUrl;
      document.body.appendChild(tempInput);
      tempInput.select();
      document.execCommand("copy");
      document.body.removeChild(tempInput);
      showShareToast(`Link copied for ${product.name}`);
    }
  }

  function renderCategoryFilters() {
    const filterContainer = document.getElementById("categoryFilters");
    if (!filterContainer) return;

    const categories = ["All", ...categoryList];

    filterContainer.innerHTML = categories
      .map(
        (category) => `
        <button
          type="button"
          class="filter-pill ${category === activeCategory ? "active" : ""}"
          data-category="${category}">
          ${category}
        </button>`
      )
      .join("");

    filterContainer.querySelectorAll(".filter-pill").forEach((pill) => {
      pill.addEventListener("click", () => {
        activeCategory = pill.dataset.category;
        filterContainer.querySelectorAll(".filter-pill").forEach((p) => p.classList.remove("active"));
        pill.classList.add("active");
        renderProducts();
      });
    });
  }

  function bindSearch() {
    const searchInput = document.getElementById("productSearchInput");
    if (!searchInput) return;

    searchInput.addEventListener("input", (e) => {
      searchQuery = e.target.value.toLowerCase().trim();
      renderProducts();
    });
  }

  function renderSizeRadios(sizes) {
    const sizeBlock = document.getElementById("detailSizeBlock");
    const sizeGroup = document.getElementById("detailSizeOptions");
    if (!sizeBlock || !sizeGroup) return;

    if (!sizes || sizes.length === 0) {
      sizeBlock.hidden = true;
      sizeGroup.innerHTML = "";
      selectedSize = "";
      return;
    }

    sizeBlock.hidden = false;
    selectedSize = sizes[0];

    sizeGroup.innerHTML = sizes
      .map((sizeLabel, index) => {
        const isChecked = index === 0;
        const safeValue = sizeLabel.replace(/"/g, "&quot;");
        return `
          <label class="size-radio-option ${isChecked ? "selected" : ""}">
            <input
              type="radio"
              name="detailProductSize"
              value="${safeValue}"
              ${isChecked ? "checked" : ""}
            />
            <span>${sizeLabel}</span>
          </label>`;
      })
      .join("");

    sizeGroup.querySelectorAll('input[name="detailProductSize"]').forEach((radio) => {
      radio.addEventListener("change", () => {
        selectedSize = radio.value;
        sizeGroup.querySelectorAll(".size-radio-option").forEach((opt) => {
          opt.classList.toggle("selected", opt.contains(radio) && radio.checked);
        });
      });
    });
  }

  function setModalZoomOrigin(modal, sourceEl) {
    if (!modal) return;

    if (sourceEl && typeof sourceEl.getBoundingClientRect === "function") {
      const rect = sourceEl.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        const viewportCenterX = window.innerWidth / 2;
        const viewportCenterY = window.innerHeight / 2;
        const cardCenterX = rect.left + rect.width / 2;
        const cardCenterY = rect.top + rect.height / 2;

        const offsetX = Math.round(cardCenterX - viewportCenterX);
        const offsetY = Math.round(cardCenterY - viewportCenterY);
        const targetWidth = Math.min(560, window.innerWidth - 40);
        const scaleRatio = Math.max(0.55, Math.min(0.92, rect.width / targetWidth));

        modal.style.setProperty("--zoom-from-x", `${offsetX}px`);
        modal.style.setProperty("--zoom-from-y", `${offsetY}px`);
        modal.style.setProperty("--zoom-from-scale", scaleRatio.toFixed(3));
        return;
      }
    }

    modal.style.setProperty("--zoom-from-x", "0px");
    modal.style.setProperty("--zoom-from-y", "18px");
    modal.style.setProperty("--zoom-from-scale", "0.86");
  }

  function openProductDetail(productId, syncUrl = true, sourceCardEl = null) {
    const product = allProducts.find((item) => item.id === productId);
    const modal = document.getElementById("productDetailModal");
    if (!product || !modal) return;

    if (closeAnimTimer) {
      clearTimeout(closeAnimTimer);
      closeAnimTimer = null;
    }

    selectedProduct = product;
    selectedQty = 1;

    const detailCardEl = modal.querySelector(".product-detail-card");
    const imgEl = document.getElementById("detailProductImage");
    const catEl = document.getElementById("detailProductCategory");
    const nameEl = document.getElementById("detailProductName");
    const taglineEl = document.getElementById("detailProductTagline");
    const aboutEl = document.getElementById("detailProductAbout");
    const benefitsEl = document.getElementById("detailProductBenefits");
    const qtyEl = document.getElementById("detailQtyValue");
    const addBtn = document.getElementById("detailAddToCartBtn");
    const detailContentEl = modal.querySelector(".detail-content");

    const imgSrc = product.image && product.image.trim() ? product.image.trim() : FALLBACK_IMAGE;
    imgEl.setAttribute("referrerpolicy", "no-referrer");
    imgEl.classList.toggle("is-fallback", imgSrc === FALLBACK_IMAGE);
    imgEl.onerror = () => {
      imgEl.onerror = null;
      imgEl.src = FALLBACK_IMAGE;
      imgEl.classList.add("is-fallback");
    };
    imgEl.src = imgSrc;
    imgEl.alt = product.name;

    catEl.textContent = product.category;
    renderMorphText(nameEl, product.name);
    renderMorphText(taglineEl, product.tagline);

    const sizes = getProductSizes(product);
    renderSizeRadios(sizes);

    const benefitsList = Array.isArray(product.benefits) ? product.benefits : [];
    const packSummary = sizes.length > 0 ? ` available in ${sizes.join(", ")} packs` : "";
    aboutEl.textContent =
      product.description ||
      `${product.name} is an export-grade ${product.category.toLowerCase()} formulation${packSummary}. ${product.tagline}.`;

    benefitsEl.innerHTML = benefitsList.map((benefit) => `<li>${benefit}</li>`).join("");
    qtyEl.textContent = "1";
    addBtn.textContent = "Add to Cart";

    if (detailCardEl) {
      detailCardEl.classList.remove("is-scrolled");
      resetFlipStyles(detailCardEl);
    }

    if (syncUrl && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", `#products/${encodeURIComponent(product.id)}`);
    }

    const originCard =
      sourceCardEl || document.querySelector(`.product-card[data-product-id="${CSS.escape(product.id)}"]`);
    setModalZoomOrigin(modal, originCard);

    modal.classList.remove("is-closing", "is-opening");
    modal.hidden = false;
    if (detailContentEl) {
      detailContentEl.scrollTop = 0;
    }
    void modal.offsetWidth;
    modal.classList.add("is-opening");
  }

  function closeProductDetail() {
    const modal = document.getElementById("productDetailModal");
    if (!modal || modal.hidden || modal.classList.contains("is-closing")) return;

    const detailCardEl = modal.querySelector(".product-detail-card");

    if (selectedProduct) {
      const originCard = document.querySelector(
        `.product-card[data-product-id="${CSS.escape(selectedProduct.id)}"]`
      );
      setModalZoomOrigin(modal, originCard);
    }

    modal.classList.remove("is-opening");
    void modal.offsetWidth;
    modal.classList.add("is-closing");

    if (window.location.hash.startsWith("#products/") && window.history && window.history.replaceState) {
      window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#products`);
    }

    closeAnimTimer = setTimeout(() => {
      modal.hidden = true;
      modal.classList.remove("is-closing");
      if (detailCardEl) {
        detailCardEl.classList.remove("is-scrolled");
        resetFlipStyles(detailCardEl);
      }
      selectedProduct = null;
      selectedSize = "";
      closeAnimTimer = null;
    }, 350);
  }

  function bindDetailModalEvents() {
    const modal = document.getElementById("productDetailModal");
    const detailCardEl = modal ? modal.querySelector(".product-detail-card") : null;
    const detailContentEl = modal ? modal.querySelector(".detail-content") : null;
    const closeBtn = document.getElementById("closeProductDetailBtn");
    const minusBtn = document.getElementById("detailQtyMinus");
    const plusBtn = document.getElementById("detailQtyPlus");
    const qtyEl = document.getElementById("detailQtyValue");
    const addBtn = document.getElementById("detailAddToCartBtn");
    const shareBtn = document.getElementById("detailShareBtn");

    if (detailContentEl && detailCardEl) {
      let scrollTicking = false;
      detailContentEl.addEventListener(
        "scroll",
        () => {
          if (scrollTicking) return;
          scrollTicking = true;
          requestAnimationFrame(() => {
            const top = detailContentEl.scrollTop;
            if (top > 28) {
              setScrolledStateWithFlip(detailCardEl, true);
            } else if (top < 6) {
              setScrolledStateWithFlip(detailCardEl, false);
            }
            scrollTicking = false;
          });
        },
        { passive: true }
      );
    }

    if (closeBtn) {
      closeBtn.addEventListener("click", closeProductDetail);
    }

    if (modal) {
      modal.addEventListener("click", (e) => {
        if (e.target === modal) closeProductDetail();
      });
    }

    if (minusBtn && qtyEl) {
      minusBtn.addEventListener("click", () => {
        if (selectedQty > 1) {
          selectedQty -= 1;
          qtyEl.textContent = String(selectedQty);
        }
      });
    }

    if (plusBtn && qtyEl) {
      plusBtn.addEventListener("click", () => {
        selectedQty += 1;
        qtyEl.textContent = String(selectedQty);
      });
    }

    if (addBtn) {
      addBtn.addEventListener("click", () => {
        if (!selectedProduct) return;
        const chosenSize = selectedSize || getProductSizes(selectedProduct)[0] || "Standard Pack";
        ZakStorage.addToCart(
          {
            ...selectedProduct,
            selectedSize: chosenSize
          },
          selectedQty
        );
        addBtn.textContent = "Added to Cart ✓";
        setTimeout(() => {
          closeProductDetail();
        }, 420);
      });
    }

    if (shareBtn) {
      shareBtn.addEventListener("click", () => {
        if (selectedProduct) {
          shareProduct(selectedProduct);
        }
      });
    }

    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && modal && !modal.hidden) {
        closeProductDetail();
      }
    });
  }

  function renderProducts() {
    const grid = document.getElementById("productsGrid");
    if (!grid) return;

    const filtered = allProducts.filter((product) => {
      const matchesCategory =
        activeCategory === "All" ||
        String(product.category || "").toLowerCase() === activeCategory.toLowerCase();
      const benefitsText = Array.isArray(product.benefits) ? product.benefits.join(" ") : "";
      const sizesText = getProductSizes(product).join(" ");
      const searchableText = `${product.name} ${product.tagline} ${product.category} ${sizesText} ${benefitsText}`.toLowerCase();
      const matchesQuery = !searchQuery || searchableText.includes(searchQuery);
      return matchesCategory && matchesQuery;
    });

    grid.dataset.count = String(filtered.length);

    if (filtered.length === 0) {
      grid.innerHTML = `<div class="empty-state">No products matched your filter. Try another category or keyword.</div>`;
      return;
    }

    grid.innerHTML = filtered
      .map((product, index) => {
        const imgSrc = product.image && product.image.trim() ? product.image.trim() : FALLBACK_IMAGE;
        const isInitialFallback = imgSrc === FALLBACK_IMAGE;
        const staggerIndex = Math.min(index, 11);

        return `
        <article class="product-card" data-product-id="${product.id}" style="--stagger-index: ${staggerIndex};" tabindex="0" role="button" aria-label="View details for ${product.name}">
          <div>
            <div class="product-image-wrap">
              <img
                src="${imgSrc}"
                alt="${product.name}"
                class="product-image ${isInitialFallback ? "is-fallback" : ""}"
                loading="lazy"
                decoding="async"
                referrerpolicy="no-referrer"
                onerror="this.onerror=null; this.src='${FALLBACK_IMAGE}'; this.classList.add('is-fallback');"
              />
              <span class="product-category-badge">${product.category}</span>
              <button
                type="button"
                class="product-card-share-btn"
                data-share-id="${product.id}"
                aria-label="Share ${product.name}"
                title="Share product link">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                  <circle cx="18" cy="5" r="3" />
                  <circle cx="6" cy="12" r="3" />
                  <circle cx="18" cy="19" r="3" />
                  <path d="M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98" />
                </svg>
              </button>
            </div>

            <div class="product-body">
              <h3>${product.name}</h3>
              <p class="product-tagline">${product.tagline}</p>
            </div>
          </div>

          <div class="product-card-footer">
            <button type="button" class="btn btn-outline btn-full view-detail-btn" data-product-id="${product.id}">
              View Details &amp; Add to Cart
            </button>
          </div>
        </article>`;
      })
      .join("");

    grid.querySelectorAll(".product-card-share-btn").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const product = allProducts.find((item) => item.id === btn.dataset.shareId);
        if (product) {
          shareProduct(product);
        }
      });
    });

    grid.querySelectorAll(".product-card").forEach((card) => {
      card.addEventListener("click", () => {
        openProductDetail(card.dataset.productId, true, card);
      });

      card.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          openProductDetail(card.dataset.productId, true, card);
        }
      });
    });
  }

  return {
    init
  };
})();