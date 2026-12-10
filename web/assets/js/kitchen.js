(function () {
  const { sb, cfg, $, money, escapeHtml, toast, timeAgo, initials } = window.mesaya;

  const state = {
    session: null,
    staff: null,
    restaurant: null,
    orders: [],
    todayOrders: [],
    channel: null,
    refreshTimer: null,
    poll: null,
    clock: null,
    reRender: null,
    hasLoaded: false,
    soundEnabled: localStorage.getItem("mesaya_sound") !== "0",
    audioCtx: null,
  };

  const els = {
    loginView: $("#loginView"),
    boardView: $("#boardView"),
    loginForm: $("#loginForm"),
    loginEmail: $("#loginEmail"),
    loginPassword: $("#loginPassword"),
    loginBtn: $("#loginBtn"),
    loginError: $("#loginError"),
    boardResto: $("#boardResto"),
    boardRole: $("#boardRole"),
    connPill: $("#connPill"),
    connText: $("#connText"),
    clock: $("#clock"),
    soundBtn: $("#soundBtn"),
    logoutBtn: $("#logoutBtn"),
    statActive: $("#statActive"),
    statPreparing: $("#statPreparing"),
    statReady: $("#statReady"),
    statRevenue: $("#statRevenue"),
    countNew: $("#countNew"),
    countPreparing: $("#countPreparing"),
    countReady: $("#countReady"),
    colNew: $("#colNew"),
    colPreparing: $("#colPreparing"),
    colReady: $("#colReady"),
    demoEmail: $("#demoEmail"),
    demoPassword: $("#demoPassword"),
  };

  init().catch((error) => {
    console.error(error);
    toast("Error al iniciar la cocina", "error");
  });

  async function init() {
    els.demoEmail.textContent = cfg.demoStaff.email;
    els.demoPassword.textContent = cfg.demoStaff.password;
    els.loginEmail.value = cfg.demoStaff.email;
    els.loginPassword.value = cfg.demoStaff.password;
    updateSoundButton();
    bindEvents();

    const { data, error } = await sb.auth.getSession();
    if (error) console.error(error);

    if (data?.session) {
      await enterBoard(data.session);
    } else {
      showLogin();
    }
  }

  /* ---------------- Login ---------------- */

  function bindEvents() {
    els.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      unlockAudio();
      setLoginError("");
      els.loginBtn.disabled = true;
      els.loginBtn.textContent = "Entrando…";

      const { data, error } = await sb.auth.signInWithPassword({
        email: els.loginEmail.value.trim(),
        password: els.loginPassword.value,
      });

      els.loginBtn.disabled = false;
      els.loginBtn.textContent = "Entrar a la cocina";

      if (error) {
        setLoginError(error.message);
        return;
      }

      await enterBoard(data.session);
    });

    els.soundBtn.addEventListener("click", () => {
      state.soundEnabled = !state.soundEnabled;
      localStorage.setItem("mesaya_sound", state.soundEnabled ? "1" : "0");
      updateSoundButton();
      if (state.soundEnabled) {
        unlockAudio();
        playChime();
        toast("Sonido activado 🔔");
      } else {
        toast("Sonido silenciado 🔇");
      }
    });

    els.logoutBtn.addEventListener("click", async () => {
      stopTimers();
      if (state.channel) await sb.removeChannel(state.channel);
      await sb.auth.signOut();
      window.location.reload();
    });

    document.addEventListener("visibilitychange", () => {
      if (!document.hidden) loadOrders();
    });
  }

  function setLoginError(message) {
    els.loginError.textContent = message || "";
    els.loginError.classList.toggle("is-visible", Boolean(message));
  }

  function showLogin() {
    els.boardView.classList.add("hidden");
    els.loginView.classList.remove("hidden");
    document.title = "Cocina · MesaYa";
  }

  async function enterBoard(session) {
    state.session = session;

    const { data, error } = await sb
      .from("staff")
      .select("restaurant_id, role, restaurants(*)")
      .eq("user_id", session.user.id)
      .limit(1)
      .maybeSingle();

    if (error) {
      setLoginError(error.message);
      showLogin();
      return;
    }

    if (!data) {
      setLoginError("Tu usuario no tiene un restaurante asignado. Pide que te agreguen al staff.");
      await sb.auth.signOut();
      showLogin();
      return;
    }

    state.staff = data;
    state.restaurant = Array.isArray(data.restaurants) ? data.restaurants[0] : data.restaurants;

    if (!state.restaurant) {
      const fallback = await sb
        .from("restaurants")
        .select("*")
        .eq("id", data.restaurant_id)
        .maybeSingle();
      state.restaurant = fallback.data;
    }

    if (!state.restaurant) {
      setLoginError("No se encontró el restaurante asociado.");
      showLogin();
      return;
    }

    els.loginView.classList.add("hidden");
    els.boardView.classList.remove("hidden");
    els.boardResto.textContent = state.restaurant.name;
    els.boardRole.textContent = `Cocina · ${state.staff.role}`;
    document.title = `Cocina · ${state.restaurant.name}`;

    await loadOrders();
    state.hasLoaded = true;
    subscribe();
    startTimers();
    setConn("SUBSCRIBED");
  }

  /* ---------------- Datos ---------------- */

  function startOfToday() {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    return date.toISOString();
  }

  async function loadOrders() {
    if (!state.restaurant) return;

    const [activeResult, todayResult] = await Promise.all([
      sb
        .from("orders")
        .select("*, order_items(*)")
        .eq("restaurant_id", state.restaurant.id)
        .in("status", ["pending", "confirmed", "preparing", "ready"])
        .order("created_at", { ascending: true }),
      sb
        .from("orders")
        .select("total,status,created_at")
        .eq("restaurant_id", state.restaurant.id)
        .gte("created_at", startOfToday()),
    ]);

    if (activeResult.error) {
      console.error(activeResult.error);
      toast(`No se pudieron cargar las comandas: ${activeResult.error.message}`, "error");
      return;
    }

    state.orders = activeResult.data || [];
    state.todayOrders = todayResult.data || [];
    renderBoard();
  }

  function renderBoard() {
    const fresh = state.orders.filter((order) => ["pending", "confirmed"].includes(order.status));
    const preparing = state.orders.filter((order) => order.status === "preparing");
    const ready = state.orders.filter((order) => order.status === "ready");

    renderColumn(els.colNew, fresh, "Sin comandas nuevas. Respira.");
    renderColumn(els.colPreparing, preparing, "Nada en el fuego ahora mismo.");
    renderColumn(els.colReady, ready, "Los platos listos aparecerán aquí.");

    els.countNew.textContent = String(fresh.length);
    els.countPreparing.textContent = String(preparing.length);
    els.countReady.textContent = String(ready.length);

    els.statActive.textContent = String(state.orders.length);
    els.statPreparing.textContent = String(preparing.length);
    els.statReady.textContent = String(ready.length);

    const revenue = state.todayOrders
      .filter((order) => order.status !== "cancelled")
      .reduce((sum, order) => sum + Number(order.total || 0), 0);
    els.statRevenue.textContent = money(revenue);
  }

  function renderColumn(target, orders, emptyText) {
    if (!orders.length) {
      target.innerHTML = `<div class="empty-column">${escapeHtml(emptyText)}</div>`;
      return;
    }
    target.innerHTML = orders.map(renderOrderCard).join("");
  }

  function renderOrderCard(order) {
    const items = order.order_items || [];
    const elapsed = timeAgo(order.created_at);
    const late = Date.now() - new Date(order.created_at).getTime() > 10 * 60 * 1000;
    const cardClass =
      order.status === "pending" || order.status === "confirmed"
        ? "is-new"
        : order.status === "preparing"
          ? "is-preparing"
          : "is-ready";

    const itemsHtml = items
      .map(
        (item) => `
          <li>
            <b>${item.qty}×</b>
            <span>${escapeHtml(item.name_snapshot)}</span>
            <span>${money(item.line_total)}</span>
          </li>
        `
      )
      .join("");

    const notes = order.notes
      ? `<div class="order-notes">📝 ${escapeHtml(order.notes)}</div>`
      : "";

    const actions = [];
    if (order.status === "pending") {
      actions.push(
        `<button class="btn btn-primary btn-xs" type="button" data-order="${order.id}" data-next="confirmed">Aceptar</button>`
      );
      actions.push(
        `<button class="btn btn-soft btn-xs" type="button" data-order="${order.id}" data-next="preparing">Preparar</button>`
      );
    } else if (order.status === "confirmed") {
      actions.push(
        `<button class="btn btn-primary btn-xs" type="button" data-order="${order.id}" data-next="preparing">Preparar</button>`
      );
    } else if (order.status === "preparing") {
      actions.push(
        `<button class="btn btn-primary btn-xs" type="button" data-order="${order.id}" data-next="ready">Listo</button>`
      );
    } else if (order.status === "ready") {
      actions.push(
        `<button class="btn btn-primary btn-xs" type="button" data-order="${order.id}" data-next="delivered">Entregado</button>`
      );
    }

    if (["pending", "confirmed", "preparing"].includes(order.status)) {
      actions.push(
        `<button class="icon-btn" style="width:30px;height:30px;font-size:.8rem" type="button" data-order="${order.id}" data-next="cancelled" title="Cancelar comanda" aria-label="Cancelar comanda">✕</button>`
      );
    }

    return `
      <article class="order-card ${cardClass}" data-id="${order.id}">
        <div class="order-top">
          <span class="table-badge">Mesa <b>${order.table_number}</b></span>
          <span class="elapsed ${late ? "is-late" : ""}" data-created="${order.created_at}">${elapsed}</span>
        </div>
        <div class="order-customer">
          <span class="avatar">${escapeHtml(initials(order.customer_name))}</span>
          <span>${escapeHtml(order.customer_name || "Cliente")}</span>
          <span class="status-pill ${order.status}" style="margin-left:auto">${statusLabel(order.status)}</span>
        </div>
        <ul class="order-items">${itemsHtml}</ul>
        ${notes}
        <div class="order-foot">
          <span class="order-total">${money(order.total)}</span>
          <div class="order-actions">${actions.join("")}</div>
        </div>
      </article>
    `;
  }

  function statusLabel(status) {
    return (
      {
        pending: "Nueva",
        confirmed: "Aceptada",
        preparing: "Preparando",
        ready: "Lista",
        delivered: "Entregada",
        cancelled: "Cancelada",
      }[status] || status
    );
  }

  /* ---------------- Acciones ---------------- */

  document.addEventListener("click", async (event) => {
    const button = event.target.closest("[data-order][data-next]");
    if (!button) return;

    const orderId = button.dataset.order;
    const next = button.dataset.next;
    const order = state.orders.find((entry) => entry.id === orderId);

    if (next === "cancelled" && !window.confirm("¿Cancelar esta comanda?")) return;

    button.disabled = true;
    const original = button.textContent;
    button.textContent = "…";

    try {
      const { error } = await sb.rpc("set_order_status", {
        p_order_id: orderId,
        p_status: next,
      });
      if (error) throw error;

      await broadcastStatus(orderId, next);
      toast(
        next === "cancelled"
          ? `Comanda de mesa ${order?.table_number || ""} cancelada`
          : `Mesa ${order?.table_number || ""} → ${statusLabel(next)}`,
        "success"
      );
      await loadOrders();
    } catch (error) {
      console.error(error);
      toast(`No se pudo actualizar: ${error.message}`, "error");
      button.disabled = false;
      button.textContent = original;
    }
  });

  async function broadcastStatus(orderId, status) {
    return new Promise((resolve) => {
      const channel = sb.channel(`order-${orderId}`);
      let settled = false;

      const finish = async () => {
        if (settled) return;
        settled = true;
        setTimeout(() => sb.removeChannel(channel), 300);
        resolve();
      };

      channel.subscribe(async (subscriptionStatus) => {
        if (subscriptionStatus === "SUBSCRIBED" && !settled) {
          try {
            await channel.send({
              type: "broadcast",
              event: "status",
              payload: { status },
            });
          } catch (error) {
            console.error("Broadcast falló", error);
          }
          finish();
        }
      });

      setTimeout(finish, 2500);
    });
  }

  /* ---------------- Realtime ---------------- */

  function subscribe() {
    if (state.channel) sb.removeChannel(state.channel);

    state.channel = sb
      .channel(`kitchen-${state.restaurant.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "orders",
          filter: `restaurant_id=eq.${state.restaurant.id}`,
        },
        (payload) => {
          if (state.hasLoaded) {
            playChime();
            toast(`🔔 Nueva comanda · mesa ${payload.new.table_number}`, "success");
            flashOrder(payload.new.id);
          }
          scheduleRefresh();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "orders" },
        () => scheduleRefresh()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "order_items" },
        () => scheduleRefresh()
      )
      .subscribe((status) => {
        setConn(status);
      });
  }

  function setConn(status) {
    const online = status === "SUBSCRIBED";
    els.connPill.classList.toggle("is-offline", !online);
    els.connText.textContent = online ? "En vivo" : "Reconectando…";
  }

  function scheduleRefresh() {
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    state.refreshTimer = setTimeout(() => {
      loadOrders();
      state.refreshTimer = null;
    }, 350);
  }

  function flashOrder(orderId) {
    setTimeout(() => {
      document.querySelector(`.order-card[data-id="${orderId}"]`)?.classList.add("is-flash");
    }, 450);
  }

  /* ---------------- Timers ---------------- */

  function startTimers() {
    stopTimers();
    updateClock();
    state.clock = setInterval(updateClock, 1000);
    state.poll = setInterval(() => {
      if (!document.hidden) loadOrders();
    }, 20000);
    state.reRender = setInterval(() => {
      if (!document.hidden) renderBoard();
    }, 30000);
  }

  function stopTimers() {
    if (state.clock) clearInterval(state.clock);
    if (state.poll) clearInterval(state.poll);
    if (state.reRender) clearInterval(state.reRender);
    if (state.refreshTimer) clearTimeout(state.refreshTimer);
    state.clock = null;
    state.poll = null;
    state.reRender = null;
    state.refreshTimer = null;
  }

  function updateClock() {
    els.clock.textContent = new Date().toLocaleTimeString("es-MX", { hour12: false });
  }

  /* ---------------- Sonido ---------------- */

  function updateSoundButton() {
    els.soundBtn.textContent = state.soundEnabled ? "🔊" : "🔇";
  }

  function unlockAudio() {
    if (!state.audioCtx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      state.audioCtx = new AudioCtx();
    }
    if (state.audioCtx.state === "suspended") state.audioCtx.resume();
  }

  function playChime() {
    if (!state.soundEnabled) return;
    unlockAudio();
    const ctx = state.audioCtx;
    if (!ctx) return;

    const now = ctx.currentTime;
    [880, 1174.66].forEach((frequency, index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + index * 0.15;

      oscillator.type = "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.18, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.36);

      oscillator.connect(gain);
      gain.connect(ctx.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.4);
    });
  }
})();
