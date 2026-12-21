if ("scrollRestoration" in window.history) {
  window.history.scrollRestoration = "manual";
}
window.scrollTo(0, 0);

document.addEventListener("DOMContentLoaded", () => {
  window.scrollTo(0, 0);

  const FALLBACK_IMAGE = "Assets/Logo.png";
  let cartCloseTimer = null;

  ZakStorage.initVisitorModal();
  ZakNavigation.init();

  // Support crawlable ?tab= URLs from sitemap.xml alongside #hash routes
  const initialTabParam = new URLSearchParams(window.location.search).get("tab");
  if (initialTabParam && ["home", "products", "contact", "about"].includes(initialTabParam.toLowerCase())) {
    ZakNavigation.switchTab(initialTabParam.toLowerCase(), { syncUrl: false });
  }

  ZakProducts.init();
  loadSiteCredentials();

  /* ==================== DYNAMIC CREDENTIALS LOADER (Data/Credential.json) ==================== */
  async function loadSiteCredentials() {
    try {
      const response = await fetch("Data/Credential.json");
      if (!response.ok) return;
      const creds = await response.json();
      ZakStorage.setCredentials(creds);
      applyCredentialsToDOM(creds);
    } catch {
      // Fallback values already present in HTML & ZakStorage
    }
  }

  function applyCredentialsToDOM(creds) {
    if (!creds || typeof creds !== "object") return;

    // 1. Update all Mail links (Home & Contact tabs)
    if (creds.email) {
      const subject = encodeURIComponent(
        creds.emailSubject || `Product & Export Inquiry - ${creds.brandName || "Zak Agro Nutrition"}`
      );
      const mailHref = `mailto:${creds.email}?subject=${subject}`;
      document.querySelectorAll("[data-credential-mail]").forEach((el) => {
        el.setAttribute("href", mailHref);
      });
    }

    // 2. Update all Instagram links (Home & Contact tabs)
    if (creds.instagramUrl) {
      document.querySelectorAll("[data-credential-instagram]").forEach((el) => {
        el.setAttribute("href", creds.instagramUrl);
      });
    }

    // 3. Populate Contact Tab metadata list (Primary Phone, Secondary Phone, Email, Hours, Export)
    const contactMetaList = document.getElementById("contactMetaList");
    if (contactMetaList) {
      const metaItems = [];

      if (creds.primaryContactNumber) {
        const cleanPrimary = String(creds.primaryContactNumber).replace(/[^\d+]/g, "");
        metaItems.push(
          `<li><strong>Primary Contact:</strong> <a href="tel:${cleanPrimary}" style="color: inherit; text-decoration: none;">${creds.primaryContactNumber}</a></li>`
        );
      }

      if (creds.secondaryContactNumber) {
        const cleanSecondary = String(creds.secondaryContactNumber).replace(/[^\d+]/g, "");
        metaItems.push(
          `<li><strong>Secondary Contact:</strong> <a href="tel:${cleanSecondary}" style="color: inherit; text-decoration: none;">${creds.secondaryContactNumber}</a></li>`
        );
      }

      if (creds.email) {
        metaItems.push(
          `<li><strong>Email Desk:</strong> <a href="mailto:${creds.email}" style="color: inherit; text-decoration: none;">${creds.email}</a></li>`
        );
      }

      if (creds.businessHours) {
        metaItems.push(`<li><strong>Business Hours:</strong> ${creds.businessHours}</li>`);
      }

      if (creds.exportCoverage) {
        metaItems.push(`<li><strong>Export Coverage:</strong> ${creds.exportCoverage}</li>`);
      }

      if (metaItems.length > 0) {
        contactMetaList.innerHTML = metaItems.join("");
      }
    }

    // 4. Populate About Tab Headquarters Address & Map Iframe
    if (creds.location && typeof creds.location === "object") {
      const addressEl = document.getElementById("aboutAddressText");
      if (addressEl) {
        const titleLine = creds.location.title || creds.brandName || "Zak Agro Nutrition";
        const addrLine = creds.location.addressLine || "";
        addressEl.innerHTML = addrLine ? `${titleLine}<br />${addrLine}` : titleLine;
      }

      const mapIframe = document.getElementById("aboutMapIframe");
      if (mapIframe && creds.location.mapEmbedUrl) {
        mapIframe.src = creds.location.mapEmbedUrl;
      }
    }
  }

  /* ==================== BEHIND-THE-GLASS CIRCULAR MOUSE FOLLOWER ==================== */
  const cursorOrb = document.getElementById("cursorGlowOrb");
  const supportsFinePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  if (cursorOrb && supportsFinePointer && !prefersReducedMotion) {
    const ORB_HALF = 110;
    let pointerX = 0;
    let pointerY = 0;
    let rafPending = false;
    let isPointerActive = false;

    function renderOrbPosition() {
      rafPending = false;
      cursorOrb.style.transform = `translate3d(${(pointerX - ORB_HALF).toFixed(1)}px, ${(pointerY - ORB_HALF).toFixed(1)}px, 0)`;
    }

    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType && e.pointerType !== "mouse" && e.pointerType !== "pen") return;
        pointerX = e.clientX;
        pointerY = e.clientY;

        if (!isPointerActive) {
          isPointerActive = true;
          cursorOrb.classList.add("is-visible");
        }

        if (!rafPending) {
          rafPending = true;
          requestAnimationFrame(renderOrbPosition);
        }
      },
      { passive: true }
    );

    document.addEventListener("mouseleave", () => {
      isPointerActive = false;
      cursorOrb.classList.remove("is-visible");
    });

    window.addEventListener("blur", () => {
      isPointerActive = false;
      cursorOrb.classList.remove("is-visible");
    });
  }

  /* ==================== CART DRAWER & VISITOR DETAILS UI ==================== */
  const openCartBtn = document.getElementById("openCartBtn");
  const closeCartBtn = document.getElementById("closeCartBtn");
  const editVisitorBtn = document.getElementById("editVisitorBtn");
  const cartModal = document.getElementById("cartModal");
  const cartItemsContainer = document.getElementById("cartItemsContainer");
  const cartDrawerSubtitle = document.getElementById("cartDrawerSubtitle");
  const cartDrawerFooter = document.getElementById("cartDrawerFooter");
  const sendCartWhatsappBtn = document.getElementById("sendCartWhatsappBtn");

  function renderCartDrawer() {
    if (!cartItemsContainer || !cartDrawerSubtitle || !cartDrawerFooter) return;

    const items = ZakStorage.getCart();
    const totalCount = ZakStorage.getCartCount();

    cartDrawerSubtitle.textContent =
      totalCount === 1 ? "1 item selected" : `${totalCount} items selected`;

    if (items.length === 0) {
      cartDrawerFooter.hidden = true;
      cartItemsContainer.innerHTML = `
        <div class="cart-empty-state">
          <h3>Your Inquiry Cart is Empty</h3>
          <p>Tap any product in our catalog to select a pack size and add items to your inquiry list.</p>
          <button type="button" id="browseProductsFromCartBtn" class="btn btn-primary">
            Browse Products
          </button>
        </div>`;

      const browseBtn = document.getElementById("browseProductsFromCartBtn");
      if (browseBtn) {
        browseBtn.addEventListener("click", () => {
          closeCartDrawer();
          ZakNavigation.switchTab("products");
        });
      }
      return;
    }

    cartDrawerFooter.hidden = false;
    cartItemsContainer.innerHTML = items
      .map((item) => {
        const imgSrc = item.image && item.image.trim() ? item.image.trim() : FALLBACK_IMAGE;
        const isFallback = imgSrc === FALLBACK_IMAGE;
        const itemKey = (item.cartKey || item.id).replace(/"/g, "&quot;");

        return `
        <div class="cart-item-row">
          <img
            src="${imgSrc}"
            alt="${item.name}"
            class="cart-item-thumb ${isFallback ? "is-fallback" : ""}"
            referrerpolicy="no-referrer"
            onerror="this.onerror=null; this.src='${FALLBACK_IMAGE}'; this.classList.add('is-fallback');"
          />
          <div class="cart-item-info">
            <h4>${item.name}</h4>
            <span class="cart-item-meta">${item.category} &bull; ${item.packSize}</span>
            <div class="cart-item-controls">
              <div class="cart-qty-box">
                <button type="button" class="cart-qty-btn" data-action="decrease" data-key="${itemKey}" aria-label="Decrease quantity">&minus;</button>
                <span class="cart-qty-num">${item.quantity}</span>
                <button type="button" class="cart-qty-btn" data-action="increase" data-key="${itemKey}" aria-label="Increase quantity">&plus;</button>
              </div>
              <button type="button" class="cart-remove-btn" data-action="remove" data-key="${itemKey}">
                Remove
              </button>
            </div>
          </div>
        </div>`;
      })
      .join("");

    cartItemsContainer.querySelectorAll("[data-action]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const { action, key } = btn.dataset;
        if (action === "increase") {
          ZakStorage.updateCartQuantity(key, 1);
        } else if (action === "decrease") {
          ZakStorage.updateCartQuantity(key, -1);
        } else if (action === "remove") {
          ZakStorage.removeFromCart(key);
        }
      });
    });
  }

  function openCartDrawer() {
    if (!cartModal) return;

    if (cartCloseTimer) {
      clearTimeout(cartCloseTimer);
      cartCloseTimer = null;
    }

    renderCartDrawer();
    cartModal.classList.remove("is-closing", "is-opening");
    cartModal.hidden = false;
    void cartModal.offsetWidth;
    cartModal.classList.add("is-opening");
  }

  function closeCartDrawer() {
    if (!cartModal || cartModal.hidden || cartModal.classList.contains("is-closing")) return;

    cartModal.classList.remove("is-opening");
    void cartModal.offsetWidth;
    cartModal.classList.add("is-closing");

    cartCloseTimer = setTimeout(() => {
      cartModal.hidden = true;
      cartModal.classList.remove("is-closing");
      cartCloseTimer = null;
    }, 350);
  }

  ZakStorage.onCartChange(renderCartDrawer);

  if (openCartBtn) {
    openCartBtn.addEventListener("click", openCartDrawer);
  }

  if (closeCartBtn) {
    closeCartBtn.addEventListener("click", closeCartDrawer);
  }

  if (editVisitorBtn) {
    editVisitorBtn.addEventListener("click", () => {
      ZakStorage.openVisitorModal({ isCartInquiry: false });
    });
  }

  if (cartModal) {
    cartModal.addEventListener("click", (e) => {
      if (e.target === cartModal) closeCartDrawer();
    });
  }

  if (sendCartWhatsappBtn) {
    sendCartWhatsappBtn.addEventListener("click", () => {
      ZakStorage.sendCartWhatsApp();
    });
  }

  document.addEventListener("keydown", (e) => {
    const visitorModal = document.getElementById("visitorModal");
    if (e.key === "Escape" && cartModal && !cartModal.hidden && (!visitorModal || visitorModal.hidden)) {
      closeCartDrawer();
    }
  });

  /* ==================== EXISTING WHATSAPP CTAs ==================== */
  const heroWhatsappBtn = document.getElementById("heroWhatsappBtn");
  if (heroWhatsappBtn) {
    heroWhatsappBtn.addEventListener("click", () => {
      ZakStorage.openWhatsApp("I visited your website and would like to explore Zak Agro Nutrition products.");
    });
  }

  const contactForm = document.getElementById("whatsappContactForm");
  if (contactForm) {
    contactForm.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = document.getElementById("contactName").value.trim();
      const location = document.getElementById("contactLocation").value.trim();
      const topic = document.getElementById("contactTopic").value;
      const msg = document.getElementById("contactMessage").value.trim();

      if (name && location) {
        ZakStorage.saveVisitor(name, location);
      }

      const formattedBody = [
        `*Inquiry Type:* ${topic}`,
        `*Details:* ${msg}`
      ].join("\n");

      ZakStorage.openWhatsApp(formattedBody);
    });
  }

  const quickDirectBtn = document.getElementById("quickDirectWhatsappBtn");
  if (quickDirectBtn) {
    quickDirectBtn.addEventListener("click", () => {
      ZakStorage.openWhatsApp("I would like to connect with the Zak Agro Nutrition trade desk.");
    });
  }

  const aboutWhatsappBtn = document.getElementById("aboutWhatsappBtn");
  if (aboutWhatsappBtn) {
    aboutWhatsappBtn.addEventListener("click", () => {
      ZakStorage.openWhatsApp("I would like to know more about Zak Agro Nutrition and schedule a discussion.");
    });
  }
});