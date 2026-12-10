(function () {
  const { sb, cfg, money, escapeHtml, itemEmoji, gradientFor, toast } = window.mesaya;

  const year = document.getElementById("year");
  if (year) year.textContent = new Date().getFullYear();

  const nav = document.getElementById("nav");
  const onScroll = () => nav?.classList.toggle("is-scrolled", window.scrollY > 8);
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  async function loadMenu() {
    const target = document.getElementById("landingMenu");
    if (!target) return;

    const { data, error } = await sb
      .from("menu_items")
      .select("id,name,description,price,image_path,category_id")
      .eq("restaurant_id", cfg.restaurantId)
      .eq("available", true)
      .order("sort_order", { ascending: true })
      .limit(6);

    if (error) {
      target.innerHTML = `<p class="muted">No se pudo cargar el menú: ${escapeHtml(error.message)}</p>`;
      return;
    }

    if (!data?.length) {
      target.innerHTML = `<p class="muted">El menú está vacío por ahora.</p>`;
      return;
    }

    target.innerHTML = data
      .map((item) => {
        const img = item.image_path
          ? `<img src="${escapeHtml(window.mesaya.publicUrl("menu-images", item.image_path))}" alt="" loading="lazy" />`
          : `<span aria-hidden="true">${itemEmoji(item)}</span>`;
        return `
          <article class="landing-dish">
            <div class="dish-thumb ${gradientFor(item)}">${img}</div>
            <div>
              <h3>${escapeHtml(item.name)}</h3>
              <p>${escapeHtml(item.description || "Preparado en casa, servido al momento.")}</p>
              <strong>${money(item.price)}</strong>
            </div>
          </article>
        `;
      })
      .join("");
  }

  function renderQR() {
    const canvas = document.getElementById("qrCanvas");
    if (!canvas) return;

    const url = new URL("menu.html?mesa=1", window.location.href).href;

    if (!window.QRCode) {
      canvas.replaceWith(Object.assign(document.createElement("p"), { textContent: url }));
      return;
    }

    window.QRCode.toCanvas(
      canvas,
      url,
      {
        width: 180,
        margin: 1,
        color: { dark: "#0b0c09", light: "#f8f2e4" },
      },
      (error) => {
        if (error) {
          console.error(error);
          canvas.replaceWith(Object.assign(document.createElement("p"), { textContent: url }));
        }
      }
    );
  }

  loadMenu().catch((error) => {
    console.error(error);
    toast("No se pudo cargar el menú", "error");
  });
  renderQR();
})();
