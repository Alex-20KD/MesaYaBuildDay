(function () {
  const { sb, cfg, $, param, money, escapeHtml, publicUrl, itemEmoji, gradientFor, toast, isUuid } =
    window.mesaya;

  const state = {
    restaurant: null,
    tables: [],
    categories: [],
    items: [],
    cart: new Map(),
    tableNumber: null,
    customerName: "",
    filter: "",
    orderId: null,
    lastStatus: null,
    channel: null,
    broadcast: null,
    poll: null,
    loadingOrder: false,
  };

  const els = {
    restoName: $("#restoName"),
    restoDesc: $("#restoDesc"),
    restoLogo: $("#restoLogo"),
    restoCurrency: $("#restoCurrency"),
    restoTableInfo: $("#restoTableInfo"),
    tablePill: $("#tablePill"),
    tableNumber: $("#tableNumber"),
    cartButton: $("#cartButton"),
    cartCount: $("#cartCount"),
    categoryNav: $("#categoryNav"),
    menuList: $("#menuList"),
    searchInput: $("#searchInput"),
    cartBar: $("#cartBar"),
    cartBarCount: $("#cartBarCount"),
    cartBarTotal: $("#cartBarTotal"),
    openCartBtn: $("#openCartBtn"),
    cartOverlay: $("#cartOverlay"),
    cartLines: $("#cartLines"),
    cartTotal: $("#cartTotal"),
    checkoutBtn: $("#checkoutBtn"),
    orderNotes: $("#orderNotes"),
    welcomeOverlay: $("#welcomeOverlay"),
    welcomeForm: $("#welcomeForm"),
    welcomeResto: $("#welcomeResto"),
    customerName: $("#customerName"),
    tableSelect: $("#tableSelect"),
    menuMain: $("#menuMain"),
    statusPage: $("#statusPage"),
    statusCard: $("#statusCard"),
  };

  const STATUS_META = {
    pending: {
      label: "Recibido",
      icon: "📨",
      banner: "Pedido recibido. La cocina lo tiene en la fila.",
      step: 0,
    },
    confirmed: {
      label: "Confirmado",
      icon: "✅",
      banner: "La cocina confirmó tu pedido.",
      step: 0,
    },
    preparing: {
      label: "En preparación",
      icon: "👨‍🍳",
      banner: "Tu pedido se está preparando ahora mismo.",
      step: 1,
    },
    ready: {
      label: "Listo",
      icon: "🔔",
      banner: "¡Tu pedido está listo! En breve lo llevan a tu mesa.",
      step: 2,
    },
    delivered: {
      label: "Entregado",
      icon: "🎉",
      banner: "¡Buen provecho! Tu pedido fue entregado.",
      step: 3,
    },
    cancelled: {
      label: "Cancelado",
      icon: "❌",
      banner: "El pedido fue cancelado. Habla con el personal si tienes dudas.",
      step: -1,
    },
  };

  const orderKey = () => `mesaya_order_${state.restaurant?.id || cfg.restaurantId}`;

  init().catch((error) => {
    console.error(error);
    els.menuList.innerHTML = `<div class="empty-menu">No se pudo cargar el menú. ${escapeHtml(
      error.message || ""
    )}</div>`;
    toast("No se pudo conectar con Supabase", "error");
  });

  async function init() {
    bindEvents();
    await loadRestaurant();
    await Promise.all([loadTables(), loadMenu()]);
    hydrateIdentity();
    updateTableUI();

    const saved = readSavedOrder();
    if (saved && Number(saved.table) === Number(state.tableNumber)) {
      showStatus(saved.id);
      return;
    }

    if (!state.customerName || !state.tableNumber) {
      openWelcome();
    }
  }

  /* ---------------- Datos ---------------- */

  async function loadRestaurant() {
    const ref = param("r");
    let query = sb.from("restaurants").select("*").eq("is_active", true);

    if (ref && isUuid(ref)) query = query.eq("id", ref);
    else query = query.eq("slug", ref || cfg.restaurantSlug || "demo");

    let { data, error } = await query.limit(1).maybeSingle();

    if ((error || !data) && ref && isUuid(ref)) {
      const fallback = await sb
        .from("restaurants")
        .select("*")
        .eq("id", ref)
        .limit(1)
        .maybeSingle();
      data = fallback.data;
      error = fallback.error;
    }

    if (error) throw error;
    if (!data) throw new Error("Restaurante no encontrado");

    state.restaurant = data;
    document.title = `${data.name} · MesaYa`;

    els.restoName.textContent = data.name;
    els.restoDesc.textContent =
      data.description || "Cocina de barrio, pedidos sin espera.";
    els.welcomeResto.textContent = data.name;
    els.restoCurrency.textContent = data.currency || cfg.currency;

    if (data.logo_path) {
      els.restoLogo.innerHTML = `<img src="${escapeHtml(
        publicUrl("restaurant-assets", data.logo_path)
      )}" alt="" />`;
    } else {
      els.restoLogo.textContent = (data.name || "M").trim().charAt(0).toUpperCase();
    }

    if (data.cover_path) {
      els.restoName.closest(".resto-hero").style.backgroundImage = `linear-gradient(90deg, rgba(24,26,19,.92), rgba(24,26,19,.62)), url("${publicUrl(
        "restaurant-assets",
        data.cover_path
      )}")`;
      els.restoName.closest(".resto-hero").style.backgroundSize = "cover";
      els.restoName.closest(".resto-hero").style.backgroundPosition = "center";
    }
  }

  async function loadTables() {
    const { data, error } = await sb
      .from("restaurant_tables")
      .select("id,number,label,is_active")
      .eq("restaurant_id", state.restaurant.id)
      .eq("is_active", true)
      .order("number", { ascending: true });

    if (error) throw error;
    state.tables = data || [];

    const options = state.tables.length
      ? state.tables
      : Array.from({ length: 6 }, (_, i) => ({ number: i + 1, label: `Mesa ${i + 1}` }));

    els.tableSelect.innerHTML = options
      .map(
        (table) =>
          `<option value="${Number(table.number)}">${escapeHtml(
            table.label || `Mesa ${table.number}`
          )}</option>`
      )
      .join("");
  }

  async function loadMenu() {
    const [categoriesResult, itemsResult] = await Promise.all([
      sb
        .from("categories")
        .select("id,name,sort_order")
        .eq("restaurant_id", state.restaurant.id)
        .order("sort_order", { ascending: true }),
      sb
        .from("menu_items")
        .select("id,restaurant_id,category_id,name,description,price,image_path,available,sort_order")
        .eq("restaurant_id", state.restaurant.id)
        .eq("available", true)
        .order("sort_order", { ascending: true }),
    ]);

    if (categoriesResult.error) throw categoriesResult.error;
    if (itemsResult.error) throw itemsResult.error;

    state.categories = categoriesResult.data || [];
    state.items = itemsResult.data || [];
    renderMenu();
  }

  /* ---------------- Identidad / mesa ---------------- */

  function hydrateIdentity() {
    const urlTable = Number(param("mesa"));
    const savedName = localStorage.getItem("mesaya_customer_name") || "";
    const savedTable = Number(localStorage.getItem("mesaya_table")) || null;

    state.customerName = savedName;
    state.tableNumber =
      (Number.isFinite(urlTable) && urlTable > 0 ? urlTable : null) ||
      (Number.isFinite(savedTable) && savedTable > 0 ? savedTable : null) ||
      Number(state.tables[0]?.number) ||
      cfg.defaultTable ||
      1;

    if (els.customerName) els.customerName.value = state.customerName;
    if (els.tableSelect) els.tableSelect.value = String(state.tableNumber);

    if (urlTable > 0) localStorage.setItem("mesaya_table", String(urlTable));
  }

  function updateTableUI() {
    els.tableNumber.textContent = state.tableNumber || "—";
    els.restoTableInfo.textContent = state.tableNumber
      ? `Pides desde la mesa ${state.tableNumber}`
      : "Pide desde tu mesa";
  }

  function openWelcome() {
    els.customerName.value = state.customerName || "";
    els.tableSelect.value = String(state.tableNumber || state.tables[0]?.number || 1);
    setOverlay(els.welcomeOverlay, true);
    setTimeout(() => els.customerName.focus(), 120);
  }

  function saveIdentity(name, table) {
    state.customerName = name.trim();
    state.tableNumber = Number(table);
    localStorage.setItem("mesaya_customer_name", state.customerName);
    localStorage.setItem("mesaya_table", String(state.tableNumber));
    updateTableUI();
  }

  /* ---------------- Render del menú ---------------- */

  function renderCategoryNav() {
    const categories = state.categories.length
      ? state.categories
      : [{ id: 0, name: "Menú" }];

    els.categoryNav.innerHTML = categories
      .map(
        (category, index) =>
          `<button class="chip ${index === 0 ? "is-active" : ""}" type="button" data-category="${category.id}">${escapeHtml(
            category.name
          )}</button>`
      )
      .join("");
  }

  function renderMenu() {
    const query = state.filter.trim().toLowerCase();

    if (!state.categories.length) {
      state.categories = [{ id: 0, name: "Menú" }];
      renderCategoryNav();
    }

    const matches = (item) =>
      !query ||
      `${item.name} ${item.description || ""}`.toLowerCase().includes(query);

    const blocks = state.categories
      .map((category) => ({
        category,
        items: state.items.filter(
          (item) => Number(item.category_id || 0) === Number(category.id) && matches(item)
        ),
      }))
      .filter((block) => block.items.length);

    const uncategorized = state.items.filter(
      (item) =>
        !state.categories.some((cat) => Number(cat.id) === Number(item.category_id)) && matches(item)
    );

    if (uncategorized.length) {
      blocks.push({ category: { id: 0, name: "Otros" }, items: uncategorized });
    }

    if (!blocks.length) {
      els.menuList.innerHTML = `<div class="empty-menu">No encontramos platos con “${escapeHtml(
        state.filter
      )}”. Prueba otra búsqueda.</div>`;
      return;
    }

    els.menuList.innerHTML = blocks
      .map(
        ({ category, items }) => `
          <section class="category-block" id="cat-${category.id}">
            <div class="category-title">
              <h2>${escapeHtml(category.name)}</h2>
              <span>${items.length} ${items.length === 1 ? "plato" : "platos"}</span>
            </div>
            <div class="menu-grid">
              ${items.map(renderDishCard).join("")}
            </div>
          </section>
        `
      )
      .join("");
  }

  function renderDishCard(item) {
    const image = item.image_path
      ? `<img src="${escapeHtml(publicUrl("menu-images", item.image_path))}" alt="" loading="lazy" />`
      : `<span aria-hidden="true">${itemEmoji(item)}</span>`;

    return `
      <article class="dish-card">
        <div class="dish-media ${gradientFor(item)}">${image}</div>
        <div class="dish-body">
          <h3>${escapeHtml(item.name)}</h3>
          <p>${escapeHtml(item.description || "Preparado al momento.")}</p>
          <div class="dish-foot">
            <span class="dish-price">${money(item.price)}</span>
            <div data-qty-for="${item.id}">${qtyControl(item.id)}</div>
          </div>
        </div>
      </article>
    `;
  }

  function qtyControl(itemId) {
    const line = state.cart.get(Number(itemId));
    if (!line) {
      return `<button class="add-btn" type="button" data-add="${itemId}" aria-label="Agregar al pedido">+</button>`;
    }
    return `
      <div class="qty-control">
        <button type="button" data-dec="${itemId}" aria-label="Quitar uno">−</button>
        <span>${line.qty}</span>
        <button type="button" data-inc="${itemId}" aria-label="Agregar uno">+</button>
      </div>
    `;
  }

  function updateQtyControl(itemId) {
    document.querySelectorAll(`[data-qty-for="${itemId}"]`).forEach((node) => {
      node.innerHTML = qtyControl(itemId);
    });
  }

  /* ---------------- Carrito ---------------- */

  function addItem(itemId) {
    const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
    if (!item) return;
    const line = state.cart.get(Number(itemId)) || { item, qty: 0 };
    line.qty += 1;
    state.cart.set(Number(itemId), line);
    afterCartChange(itemId);
  }

  function removeItem(itemId) {
    const line = state.cart.get(Number(itemId));
    if (!line) return;
    line.qty -= 1;
    if (line.qty <= 0) state.cart.delete(Number(itemId));
    afterCartChange(itemId);
  }

  function afterCartChange(itemId) {
    updateQtyControl(itemId);
    renderCart();
  }

  function cartTotals() {
    let count = 0;
    let total = 0;
    state.cart.forEach(({ item, qty }) => {
      count += qty;
      total += Number(item.price) * qty;
    });
    return { count, total };
  }

  function renderCart() {
    const { count, total } = cartTotals();

    els.cartCount.textContent = String(count);
    els.cartBarCount.textContent = `${count} ${count === 1 ? "producto" : "productos"}`;
    els.cartBarTotal.textContent = money(total);
    els.cartBar.classList.toggle("is-visible", count > 0 && !state.orderId);
    els.cartTotal.textContent = money(total);
    els.checkoutBtn.disabled = count === 0;

    if (!count) {
      els.cartLines.innerHTML = `<p class="muted">Tu pedido está vacío. Agrega algo rico del menú.</p>`;
      return;
    }

    els.cartLines.innerHTML = [...state.cart.values()]
      .map(({ item, qty }) => {
        const image = item.image_path
          ? `<img src="${escapeHtml(publicUrl("menu-images", item.image_path))}" alt="" loading="lazy" />`
          : `<span aria-hidden="true">${itemEmoji(item)}</span>`;
        return `
          <div class="cart-line">
            <div class="dish-thumb ${gradientFor(item)}">${image}</div>
            <div class="cart-line-body">
              <strong>${escapeHtml(item.name)}</strong>
              <span>${money(item.price)} c/u</span>
            </div>
            <div class="qty-control">
              <button type="button" data-dec="${item.id}" aria-label="Quitar uno">−</button>
              <span>${qty}</span>
              <button type="button" data-inc="${item.id}" aria-label="Agregar uno">+</button>
            </div>
          </div>
        `;
      })
      .join("");
  }

  /* ---------------- Pedido ---------------- */

  async function checkout() {
    if (!state.cart.size) return;

    if (!state.customerName || !state.tableNumber) {
      setOverlay(els.cartOverlay, false);
      openWelcome();
      return;
    }

    els.checkoutBtn.disabled = true;
    els.checkoutBtn.textContent = "Enviando pedido…";

    const payload = {
      p_restaurant_id: state.restaurant.id,
      p_table_number: Number(state.tableNumber),
      p_customer_name: state.customerName,
      p_notes: els.orderNotes.value.trim() || null,
      p_items: [...state.cart.values()].map(({ item, qty }) => ({
        menu_item_id: Number(item.id),
        qty: Number(qty),
        notes: null,
      })),
    };

    try {
      const { data, error } = await sb.rpc("place_order", payload);
      if (error) throw error;

      const orderId = String(data).replace(/"/g, "");
      localStorage.setItem(
        orderKey(),
        JSON.stringify({ id: orderId, table: state.tableNumber, at: Date.now() })
      );

      state.cart.clear();
      state.orderId = orderId;
      renderCart();
      renderMenu();
      setOverlay(els.cartOverlay, false);
      els.orderNotes.value = "";
      toast("Pedido enviado a la cocina 🎉", "success");
      showStatus(orderId);
    } catch (error) {
      console.error(error);
      toast(`No se pudo enviar: ${error.message}`, "error");
    } finally {
      els.checkoutBtn.disabled = false;
      els.checkoutBtn.textContent = "Enviar pedido";
    }
  }

  function readSavedOrder() {
    try {
      const raw = localStorage.getItem(orderKey());
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function clearSavedOrder() {
    localStorage.removeItem(orderKey());
  }

  /* ---------------- Estado del pedido ---------------- */

  async function showStatus(orderId) {
    state.orderId = orderId;
    state.lastStatus = null;
    els.menuMain.classList.add("hidden");
    els.statusPage.classList.remove("hidden");
    els.cartBar.classList.remove("is-visible");
    window.scrollTo({ top: 0, behavior: "auto" });
    els.statusCard.innerHTML = `<p class="muted">Cargando tu pedido…</p>`;

    await fetchStatus();
    subscribeToOrder(orderId);
    startPolling();
  }

  async function fetchStatus() {
    if (!state.orderId || state.loadingOrder) return;
    state.loadingOrder = true;

    try {
      const { data, error } = await sb.rpc("get_order_status", {
        p_order_id: state.orderId,
      });
      if (error) throw error;
      if (!data) throw new Error("Pedido no encontrado");

      renderStatus(data);

      if (state.lastStatus && state.lastStatus !== data.status) {
        if (data.status === "ready" || data.status === "delivered") launchConfetti();
      }
      state.lastStatus = data.status;

      if (data.status === "delivered" || data.status === "cancelled") stopPolling();
    } catch (error) {
      console.error(error);
      els.statusCard.innerHTML = `
        <div class="status-top">
          <div>
            <h1>No pudimos cargar tu pedido</h1>
            <p>${escapeHtml(error.message || "Intenta de nuevo.")}</p>
          </div>
          <div class="status-icon">⚠️</div>
        </div>
        <div class="status-actions">
          <button class="btn btn-primary" type="button" data-status-action="refresh">Reintentar</button>
          <button class="btn btn-ghost" type="button" data-status-action="menu">Volver al menú</button>
        </div>
      `;
    } finally {
      state.loadingOrder = false;
    }
  }

  function renderStatus(order) {
    const meta = STATUS_META[order.status] || STATUS_META.pending;
    const shortId = String(state.orderId).split("-")[0].toUpperCase();
    const steps = ["Recibido", "Preparando", "Listo", "Entregado"];
    const current = meta.step;

    const stepper = steps
      .map((label, index) => {
        const done = current > index || current === 3;
        const active = current === index && current !== 3;
        return `<span class="step ${done ? "is-done" : ""} ${active ? "is-current" : ""}">
          <i>${done && !active ? "✓" : index + 1}</i>${label}
        </span>`;
      })
      .join("");

    const items = (order.items || [])
      .map(
        (item) => `
          <div class="status-item">
            <span>${item.qty}×</span>
            <span class="item-name">${escapeHtml(item.name_snapshot)}</span>
            <span>${money(item.line_total)}</span>
          </div>
        `
      )
      .join("");

    const celebration =
      order.status === "delivered"
        ? `<div class="celebration is-visible">🎉 ¡Pedido entregado! Buen provecho.</div>`
        : "";

    const closed = order.status === "delivered" || order.status === "cancelled";

    els.statusCard.innerHTML = `
      <div class="status-top">
        <div>
          <span class="status-pill ${order.status}">${meta.label}</span>
          <h1 style="margin-top:.6rem">Pedido #${shortId}</h1>
          <p>${escapeHtml(order.restaurant_name)} · Mesa ${order.table_number} · ${escapeHtml(
            order.customer_name || state.customerName
          )}</p>
        </div>
        <div class="status-icon" aria-hidden="true">${meta.icon}</div>
      </div>

      <div class="stepper">${stepper}</div>
      <div class="status-banner"><span class="dot"></span>${escapeHtml(meta.banner)}</div>

      <div class="status-items">${items}</div>
      <div class="status-total"><span>Total</span><strong>${money(order.total)}</strong></div>
      ${celebration}

      <div class="status-actions">
        ${
          closed
            ? `<button class="btn btn-primary" type="button" data-status-action="new">Nuevo pedido</button>`
            : `<button class="btn btn-ghost" type="button" data-status-action="refresh">Actualizar</button>
               <button class="btn btn-soft" type="button" data-status-action="again">Pedir algo más</button>`
        }
        <a class="btn btn-ghost" href="index.html">Salir</a>
      </div>
    `;
  }

  function subscribeToOrder(orderId) {
    if (state.channel) sb.removeChannel(state.channel);

    state.channel = sb
      .channel(`order-${orderId}`)
      .on("broadcast", { event: "status" }, ({ payload }) => {
        if (payload?.status && payload.status !== state.lastStatus) {
          fetchStatus();
        }
      })
      .subscribe();

    // Respaldo por si el broadcast no llega (RLS no expone orders al cliente).
    state.broadcast = state.channel;
  }

  function startPolling() {
    stopPolling();
    state.poll = setInterval(() => {
      if (!document.hidden) fetchStatus();
    }, 4500);
  }

  function stopPolling() {
    if (state.poll) clearInterval(state.poll);
    state.poll = null;
  }

  function returnToMenu({ clearOrder = false } = {}) {
    if (clearOrder) clearSavedOrder();
    stopPolling();
    if (state.channel) {
      sb.removeChannel(state.channel);
      state.channel = null;
    }
    state.orderId = null;
    els.statusPage.classList.add("hidden");
    els.menuMain.classList.remove("hidden");
    renderCart();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function launchConfetti() {
    const colors = ["#ff6a3d", "#f4c95d", "#48d597", "#7aa7ff", "#f8f2e4"];
    for (let i = 0; i < 42; i += 1) {
      const piece = document.createElement("span");
      piece.className = "confetti";
      piece.style.left = `${Math.random() * 100}vw`;
      piece.style.background = colors[i % colors.length];
      piece.style.animationDelay = `${Math.random() * 0.5}s`;
      piece.style.animationDuration = `${1.8 + Math.random() * 1.6}s`;
      piece.style.transform = `rotate(${Math.random() * 360}deg)`;
      document.body.appendChild(piece);
      setTimeout(() => piece.remove(), 4200);
    }
  }

  /* ---------------- UI / eventos ---------------- */

  function setOverlay(overlay, open) {
    overlay.classList.toggle("is-open", open);
    const anyOpen = document.querySelector(".overlay.is-open");
    document.body.style.overflow = anyOpen ? "hidden" : "";
  }

  function bindEvents() {
    els.searchInput.addEventListener("input", (event) => {
      state.filter = event.target.value;
      renderMenu();
    });

    els.categoryNav.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-category]");
      if (!chip) return;
      document.querySelectorAll("[data-category]").forEach((node) => node.classList.remove("is-active"));
      chip.classList.add("is-active");
      document.getElementById(`cat-${chip.dataset.category}`)?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      });
    });

    els.menuList.addEventListener("click", (event) => {
      const add = event.target.closest("[data-add]");
      const inc = event.target.closest("[data-inc]");
      const dec = event.target.closest("[data-dec]");
      if (add) addItem(add.dataset.add);
      if (inc) addItem(inc.dataset.inc);
      if (dec) removeItem(dec.dataset.dec);
    });

    els.cartLines.addEventListener("click", (event) => {
      const inc = event.target.closest("[data-inc]");
      const dec = event.target.closest("[data-dec]");
      if (inc) addItem(inc.dataset.inc);
      if (dec) removeItem(dec.dataset.dec);
    });

    els.cartButton.addEventListener("click", () => {
      if (state.cart.size) setOverlay(els.cartOverlay, true);
      else toast("Tu pedido está vacío. Agrega algo del menú 🙂");
    });

    els.openCartBtn.addEventListener("click", () => {
      if (state.cart.size) setOverlay(els.cartOverlay, true);
    });

    document.querySelectorAll("[data-close]").forEach((button) => {
      button.addEventListener("click", () => {
        const overlay = document.getElementById(button.dataset.close);
        if (overlay) setOverlay(overlay, false);
      });
    });

    [els.cartOverlay, els.welcomeOverlay].forEach((overlay) => {
      overlay.addEventListener("click", (event) => {
        if (event.target === overlay && overlay === els.cartOverlay) {
          setOverlay(overlay, false);
        }
      });
    });

    els.checkoutBtn.addEventListener("click", checkout);

    els.welcomeForm.addEventListener("submit", (event) => {
      event.preventDefault();
      const name = els.customerName.value.trim();
      const table = Number(els.tableSelect.value);
      if (!name) {
        els.customerName.focus();
        return;
      }
      saveIdentity(name, table);
      setOverlay(els.welcomeOverlay, false);
      toast(`Listo, ${name}. Pides desde la mesa ${table}.`, "success");
    });

    els.tablePill.addEventListener("click", openWelcome);

    els.statusCard.addEventListener("click", (event) => {
      const button = event.target.closest("[data-status-action]");
      if (!button) return;
      const action = button.dataset.statusAction;
      if (action === "refresh") fetchStatus();
      if (action === "menu") returnToMenu();
      if (action === "again") {
        clearSavedOrder();
        returnToMenu({ clearOrder: true });
        toast("Puedes pedir algo más; la comanda anterior sigue en cocina.");
      }
      if (action === "new") {
        clearSavedOrder();
        returnToMenu({ clearOrder: true });
      }
    });
  }
})();
