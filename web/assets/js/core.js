/* Utilidades compartidas + cliente de Supabase. */
(function () {
  const cfg = window.MESAYA_CONFIG || {};

  if (!window.supabase) {
    console.error("supabase-js no se cargó desde el CDN.");
    return;
  }

  const sb = window.supabase.createClient(cfg.supabaseUrl, cfg.supabaseAnonKey, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
  });

  const moneyFmt = new Intl.NumberFormat("es-MX", {
    style: "currency",
    currency: cfg.currency || "MXN",
    minimumFractionDigits: 2,
  });

  const $ = (selector, root = document) => root.querySelector(selector);
  const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];

  const param = (name) => new URLSearchParams(window.location.search).get(name);

  const isUuid = (value) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
      String(value || "")
    );

  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => {
      const map = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;",
      };
      return map[char] || char;
    });
  }

  const money = (value) => moneyFmt.format(Number(value || 0));

  function toast(message, type = "info") {
    let stack = $("#toast-stack");
    if (!stack) {
      stack = document.createElement("div");
      stack.id = "toast-stack";
      stack.className = "toast-stack";
      document.body.appendChild(stack);
    }
    const item = document.createElement("div");
    item.className = `toast toast-${type}`;
    item.textContent = message;
    stack.appendChild(item);
    requestAnimationFrame(() => item.classList.add("is-visible"));
    setTimeout(() => {
      item.classList.remove("is-visible");
      setTimeout(() => item.remove(), 250);
    }, 3600);
  }

  function publicUrl(bucket, path) {
    if (!path) return null;
    if (/^https?:\/\//i.test(path)) return path;
    return sb.storage.from(bucket).getPublicUrl(path).data.publicUrl;
  }

  const emojiRules = [
    [/ensalada|salad|verde/i, "🥗"],
    [/bruschetta|pan|tostada/i, "🍞"],
    [/croqueta|queso|cheese/i, "🧀"],
    [/hamburguesa|burger/i, "🍔"],
    [/pasta|alfredo|fideo/i, "🍝"],
    [/taco|arrachera/i, "🌮"],
    [/pastel|tarta|cake|chocolate/i, "🍰"],
    [/flan|vainilla|postre/i, "🍮"],
    [/caf[eé]|capuchino/i, "☕"],
    [/cerveza|birra/i, "🍺"],
    [/agua|limonada|jugo/i, "🥤"],
    [/pizza/i, "🍕"],
    [/sushi/i, "🍣"],
    [/pollo|pollo/i, "🍗"],
    [/pescado|salm[oó]n/i, "🐟"],
  ];

  function itemEmoji(item) {
    const name = `${item?.name || ""} ${item?.description || ""}`;
    const rule = emojiRules.find(([regex]) => regex.test(name));
    return rule ? rule[1] : "🍽️";
  }

  const gradientFor = (item) => `dish-g${(Math.abs(Number(item?.id) || 0) % 5) + 1}`;

  function timeAgo(iso) {
    const date = new Date(iso);
    const seconds = Math.max(0, Math.floor((Date.now() - date.getTime()) / 1000));
    if (seconds < 60) return `hace ${seconds}s`;
    const minutes = Math.floor(seconds / 60);
    if (minutes < 60) return `hace ${minutes} min`;
    const hours = Math.floor(minutes / 60);
    if (hours < 24) return `hace ${hours} h`;
    return `hace ${Math.floor(hours / 24)} d`;
  }

  function initials(name) {
    return String(name || "?")
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() || "")
      .join("");
  }

  window.mesaya = {
    cfg,
    sb,
    $,
    $$,
    param,
    isUuid,
    escapeHtml,
    money,
    toast,
    publicUrl,
    itemEmoji,
    gradientFor,
    timeAgo,
    initials,
  };
})();
