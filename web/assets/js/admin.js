(function () {
  const { sb, cfg, $, money, escapeHtml, publicUrl, itemEmoji, gradientFor, toast } = window.mesaya;

  const state = {
    session: null,
    staff: null,
    restaurant: null,
    categories: [],
    items: [],
    search: "",
    category: "all",
  };

  const els = {
    loginView: $("#loginView"),
    adminView: $("#adminView"),
    loginForm: $("#loginForm"),
    loginEmail: $("#loginEmail"),
    loginPassword: $("#loginPassword"),
    loginBtn: $("#loginBtn"),
    loginError: $("#loginError"),
    demoEmail: $("#demoEmail"),
    demoPassword: $("#demoPassword"),
    adminResto: $("#adminResto"),
    adminRole: $("#adminRole"),
    logoutBtn: $("#logoutBtn"),
    kpiTotal: $("#kpiTotal"),
    kpiPhotos: $("#kpiPhotos"),
    kpiAvailable: $("#kpiAvailable"),
    logoPreview: $("#logoPreview"),
    coverPreview: $("#coverPreview"),
    adminSearch: $("#adminSearch"),
    adminCategories: $("#adminCategories"),
    adminItems: $("#adminItems"),
  };

  init().catch((error) => {
    console.error(error);
    toast("No se pudo iniciar el panel", "error");
  });

  async function init() {
    els.demoEmail.textContent = cfg.demoStaff.email;
    els.demoPassword.textContent = cfg.demoStaff.password;
    els.loginEmail.value = cfg.demoStaff.email;
    els.loginPassword.value = cfg.demoStaff.password;
    bindEvents();

    const { data, error } = await sb.auth.getSession();
    if (error) console.error(error);
    if (data?.session) await enterAdmin(data.session);
    else showLogin();
  }

  function bindEvents() {
    els.loginForm.addEventListener("submit", async (event) => {
      event.preventDefault();
      setLoginError("");
      els.loginBtn.disabled = true;
      els.loginBtn.textContent = "Entrando…";

      const { data, error } = await sb.auth.signInWithPassword({
        email: els.loginEmail.value.trim(),
        password: els.loginPassword.value,
      });

      els.loginBtn.disabled = false;
      els.loginBtn.textContent = "Entrar";

      if (error) {
        setLoginError(error.message);
        return;
      }
      await enterAdmin(data.session);
    });

    els.logoutBtn.addEventListener("click", async () => {
      await sb.auth.signOut();
      window.location.href = "index.html";
    });

    els.adminSearch.addEventListener("input", (event) => {
      state.search = event.target.value.trim().toLowerCase();
      renderItems();
    });

    els.adminCategories.addEventListener("click", (event) => {
      const chip = event.target.closest("[data-admin-cat]");
      if (!chip) return;
      state.category = chip.dataset.adminCat;
      renderCategories();
      renderItems();
    });

    els.adminItems.addEventListener("click", async (event) => {
      const remove = event.target.closest("[data-remove-item]");
      if (remove) {
        await removeItemImage(remove.dataset.removeItem);
      }
    });

    els.adminItems.addEventListener("change", async (event) => {
      const upload = event.target.closest("[data-upload-item]");
      if (upload && upload.files?.[0]) {
        await uploadItemImage(upload.dataset.uploadItem, upload.files[0], upload);
        upload.value = "";
      }

      const toggle = event.target.closest("[data-toggle-item]");
      if (toggle) {
        await toggleAvailability(toggle.dataset.toggleItem, toggle.checked, toggle);
      }
    });

    const logoInput = document.querySelector("[data-upload-logo]");
    const coverInput = document.querySelector("[data-upload-cover]");
    logoInput?.addEventListener("change", async () => {
      if (logoInput.files?.[0]) {
        await uploadIdentity("logo", logoInput.files[0]);
        logoInput.value = "";
      }
    });
    coverInput?.addEventListener("change", async () => {
      if (coverInput.files?.[0]) {
        await uploadIdentity("cover", coverInput.files[0]);
        coverInput.value = "";
      }
    });

    document.querySelector("[data-remove-logo]")?.addEventListener("click", () => removeIdentity("logo"));
    document.querySelector("[data-remove-cover]")?.addEventListener("click", () => removeIdentity("cover"));
  }

  function setLoginError(message) {
    els.loginError.textContent = message || "";
    els.loginError.classList.toggle("is-visible", Boolean(message));
  }

  function showLogin() {
    els.adminView.classList.add("hidden");
    els.loginView.classList.remove("hidden");
    document.title = "Menú y fotos · MesaYa";
  }

  async function enterAdmin(session) {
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
      setLoginError("Tu usuario no tiene un restaurante asignado.");
      await sb.auth.signOut();
      showLogin();
      return;
    }

    state.staff = data;
    state.restaurant = Array.isArray(data.restaurants) ? data.restaurants[0] : data.restaurants;

    if (!state.restaurant) {
      const fallback = await sb.from("restaurants").select("*").eq("id", data.restaurant_id).maybeSingle();
      state.restaurant = fallback.data;
    }

    if (!state.restaurant) {
      setLoginError("No se encontró el restaurante asociado.");
      showLogin();
      return;
    }

    els.loginView.classList.add("hidden");
    els.adminView.classList.remove("hidden");
    els.adminResto.textContent = state.restaurant.name;
    els.adminRole.textContent = `Menú y fotos · ${state.staff.role}`;
    document.title = `Menú y fotos · ${state.restaurant.name}`;

    await loadData();
  }

  async function loadData() {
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
        .order("sort_order", { ascending: true }),
    ]);

    if (categoriesResult.error || itemsResult.error) {
      toast(`No se pudo cargar el menú: ${(categoriesResult.error || itemsResult.error).message}`, "error");
      return;
    }

    state.categories = categoriesResult.data || [];
    state.items = itemsResult.data || [];
    renderIdentity();
    renderCategories();
    renderItems();
  }

  function renderIdentity() {
    if (state.restaurant.logo_path) {
      els.logoPreview.innerHTML = `<img src="${escapeHtml(
        publicUrl("restaurant-assets", state.restaurant.logo_path)
      )}" alt="Logo del restaurante" />`;
    } else {
      els.logoPreview.innerHTML = `<span>${escapeHtml(
        (state.restaurant.name || "M").trim().charAt(0).toUpperCase()
      )}</span>`;
    }

    if (state.restaurant.cover_path) {
      els.coverPreview.innerHTML = `<img src="${escapeHtml(
        publicUrl("restaurant-assets", state.restaurant.cover_path)
      )}" alt="Portada del restaurante" />`;
      els.coverPreview.classList.add("has-image");
    } else {
      els.coverPreview.innerHTML = `<span>Portada</span>`;
      els.coverPreview.classList.remove("has-image");
    }
  }

  function renderCategories() {
    const options = [{ id: "all", name: "Todos" }, ...state.categories];
    els.adminCategories.innerHTML = options
      .map(
        (category) =>
          `<button class="chip ${String(state.category) === String(category.id) ? "is-active" : ""}" type="button" data-admin-cat="${category.id}">${escapeHtml(
            category.name
          )}</button>`
      )
      .join("");
  }

  function categoryName(id) {
    return state.categories.find((category) => Number(category.id) === Number(id))?.name || "Otros";
  }

  function renderItems() {
    const filtered = state.items.filter((item) => {
      const matchesSearch =
        !state.search || `${item.name} ${item.description || ""}`.toLowerCase().includes(state.search);
      const matchesCategory =
        state.category === "all" || Number(item.category_id) === Number(state.category);
      return matchesSearch && matchesCategory;
    });

    els.kpiTotal.textContent = String(state.items.length);
    els.kpiPhotos.textContent = String(state.items.filter((item) => item.image_path).length);
    els.kpiAvailable.textContent = String(state.items.filter((item) => item.available).length);

    if (!filtered.length) {
      els.adminItems.innerHTML = `<div class="empty-menu">No hay platos con ese filtro.</div>`;
      return;
    }

    els.adminItems.innerHTML = filtered.map(renderItemCard).join("");
  }

  function renderItemCard(item) {
    const image = item.image_path
      ? `<img src="${escapeHtml(publicUrl("menu-images", item.image_path))}" alt="" loading="lazy" />`
      : `<span aria-hidden="true">${itemEmoji(item)}</span>`;

    const status = item.available
      ? `<span class="status-pill ready">Disponible</span>`
      : `<span class="status-pill cancelled">Agotado</span>`;

    return `
      <article class="admin-card" data-item-card="${item.id}">
        <div class="admin-preview ${gradientFor(item)}">${image}</div>
        <div class="admin-card-body">
          <div class="admin-title-row">
            <h3>${escapeHtml(item.name)}</h3>
            ${status}
          </div>
          <p class="admin-cat">${escapeHtml(categoryName(item.category_id))} · ${money(item.price)}</p>
          <p class="admin-desc">${escapeHtml(item.description || "Sin descripción.")}</p>
          <div class="admin-actions">
            <label class="btn btn-sm btn-soft upload-label">
              📷 ${item.image_path ? "Cambiar foto" : "Subir foto"}
              <input type="file" accept="image/png,image/jpeg,image/webp,image/avif" data-upload-item="${item.id}" hidden />
            </label>
            <button class="btn btn-sm btn-ghost" type="button" data-remove-item="${item.id}" ${
              item.image_path ? "" : "disabled"
            }>Quitar foto</button>
            <label class="switch">
              <input type="checkbox" data-toggle-item="${item.id}" ${item.available ? "checked" : ""} />
              <span>Disponible</span>
            </label>
          </div>
          <p class="admin-status" data-status-item="${item.id}"></p>
        </div>
      </article>
    `;
  }

  /* ---------------- Subidas ---------------- */

  function validateFile(file) {
    const allowed = ["image/png", "image/jpeg", "image/webp", "image/avif"];
    if (!allowed.includes(file.type)) {
      throw new Error("Formato no soportado. Usa PNG, JPG, WEBP o AVIF.");
    }
    if (file.size > 5 * 1024 * 1024) {
      throw new Error("La imagen supera el límite de 5 MB.");
    }
  }

  function extensionFor(file) {
    const map = {
      "image/png": "png",
      "image/jpeg": "jpg",
      "image/webp": "webp",
      "image/avif": "avif",
    };
    return map[file.type] || "png";
  }

  function setItemStatus(itemId, message, isError = false) {
    const node = document.querySelector(`[data-status-item="${itemId}"]`);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("is-error", isError);
    if (message) {
      clearTimeout(node._timer);
      node._timer = setTimeout(() => {
        node.textContent = "";
      }, 4500);
    }
  }

  function setIdentityStatus(key, message, isError = false) {
    const node = document.querySelector(`[data-status="${key}"]`);
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("is-error", isError);
    if (message) {
      clearTimeout(node._timer);
      node._timer = setTimeout(() => {
        node.textContent = "";
      }, 4500);
    }
  }

  async function uploadItemImage(itemId, file, input) {
    const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
    if (!item) return;

    try {
      validateFile(file);
      setItemStatus(itemId, "Subiendo imagen…");
      input.disabled = true;

      const path = `${state.restaurant.id}/${item.id}/${Date.now()}.${extensionFor(file)}`;
      const { error: uploadError } = await sb.storage
        .from("menu-images")
        .upload(path, file, { cacheControl: "3600", upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const { error: updateError } = await sb
        .from("menu_items")
        .update({ image_path: path })
        .eq("id", item.id);
      if (updateError) throw updateError;

      const oldPath = item.image_path;
      item.image_path = path;
      if (oldPath && oldPath !== path) {
        await sb.storage.from("menu-images").remove([oldPath]);
      }

      setItemStatus(itemId, "Foto actualizada ✓");
      toast("Foto del plato actualizada", "success");
      renderItems();
    } catch (error) {
      console.error(error);
      setItemStatus(itemId, error.message, true);
      toast(`No se pudo subir: ${error.message}`, "error");
    } finally {
      input.disabled = false;
    }
  }

  async function removeItemImage(itemId) {
    const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
    if (!item?.image_path) return;

    try {
      setItemStatus(itemId, "Quitando foto…");
      await sb.storage.from("menu-images").remove([item.image_path]);
      const { error } = await sb.from("menu_items").update({ image_path: null }).eq("id", item.id);
      if (error) throw error;
      item.image_path = null;
      setItemStatus(itemId, "Foto eliminada");
      toast("Foto eliminada", "success");
      renderItems();
    } catch (error) {
      console.error(error);
      setItemStatus(itemId, error.message, true);
      toast(`No se pudo quitar: ${error.message}`, "error");
    }
  }

  async function toggleAvailability(itemId, available, input) {
    const item = state.items.find((entry) => Number(entry.id) === Number(itemId));
    if (!item) return;

    try {
      const { error } = await sb.from("menu_items").update({ available }).eq("id", item.id);
      if (error) throw error;
      item.available = available;
      toast(available ? "Plato disponible" : "Plato marcado como agotado", "success");
      renderItems();
    } catch (error) {
      console.error(error);
      input.checked = !available;
      toast(`No se pudo cambiar: ${error.message}`, "error");
    }
  }

  async function uploadIdentity(kind, file) {
    try {
      validateFile(file);
      setIdentityStatus(kind, "Subiendo imagen…");

      const path = `${state.restaurant.id}/${kind}.${extensionFor(file)}`;
      const { error: uploadError } = await sb.storage
        .from("restaurant-assets")
        .upload(path, file, { cacheControl: "3600", upsert: true, contentType: file.type });
      if (uploadError) throw uploadError;

      const column = kind === "logo" ? "logo_path" : "cover_path";
      const { error: updateError } = await sb
        .from("restaurants")
        .update({ [column]: path })
        .eq("id", state.restaurant.id);
      if (updateError) throw updateError;

      state.restaurant[column] = path;
      setIdentityStatus(kind, "Imagen actualizada ✓");
      toast(kind === "logo" ? "Logo actualizado" : "Portada actualizada", "success");
      renderIdentity();
    } catch (error) {
      console.error(error);
      setIdentityStatus(kind, error.message, true);
      toast(`No se pudo subir: ${error.message}`, "error");
    }
  }

  async function removeIdentity(kind) {
    const column = kind === "logo" ? "logo_path" : "cover_path";
    const path = state.restaurant[column];
    if (!path) return;

    try {
      setIdentityStatus(kind, "Quitando imagen…");
      await sb.storage.from("restaurant-assets").remove([path]);
      const { error } = await sb.from("restaurants").update({ [column]: null }).eq("id", state.restaurant.id);
      if (error) throw error;
      state.restaurant[column] = null;
      setIdentityStatus(kind, "Imagen eliminada");
      toast("Imagen eliminada", "success");
      renderIdentity();
    } catch (error) {
      console.error(error);
      setIdentityStatus(kind, error.message, true);
      toast(`No se pudo quitar: ${error.message}`, "error");
    }
  }
})();
