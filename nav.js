// The one menu every page shares. A page needs only:
//   <link rel="stylesheet" href="nav.css?v=1">
//   <script src="nav.js?v=1" defer></script>
//   <nav id="site-menu" aria-label="Pages"></nav>
// To add a page, add one line to PAGES.
(function () {
  "use strict";

  const PAGES = [
    { href: "index.html", icon: "🧩", name: "Squad Sandbox" },
    { href: "battle.html", icon: "⚔️", name: "Meadow Battle" },
    { href: "sword-qi.html", icon: "🏯", name: "Song Courtyard" },
    { href: "combat-field.html", icon: "🐉", name: "Clan Fields" },
    { href: "town.html", icon: "🏘️", name: "Market Town 3D" },
    { href: "battle3d.html", icon: "🛡️", name: "Clan Battle 3D" },
  ];

  function currentHref(mount) {
    if (mount.dataset.current) return mount.dataset.current;
    const file = location.pathname.split("/").pop();
    return file || "index.html";
  }

  function el(tag, cls, text) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function init() {
    const mount = document.getElementById("site-menu");
    if (!mount || mount.dataset.ready) return;
    mount.dataset.ready = "1";
    const here = currentHref(mount);
    const current = PAGES.find(p => p.href === here) || { icon: "☰", name: "Pages" };

    // the button, in the page's bar
    const btn = el("button", "site-menu-btn");
    btn.type = "button";
    btn.setAttribute("aria-expanded", "false");
    btn.setAttribute("aria-controls", "site-menu-panel");
    btn.setAttribute("aria-label", "Pages menu, current page: " + current.name);
    const bIcon = el("span", "site-menu-icon", current.icon);
    bIcon.setAttribute("aria-hidden", "true");
    const chev = el("span", "site-menu-chev");
    chev.setAttribute("aria-hidden", "true");
    btn.append(bIcon, el("span", "site-menu-name", current.name), chev);
    mount.textContent = "";
    mount.classList.add("site-menu");
    mount.append(btn);

    // the panel, on <body> so no bar can clip it
    const panel = el("div", "site-menu-panel");
    panel.id = "site-menu-panel";
    panel.hidden = true;
    const list = el("ul");
    list.setAttribute("aria-label", "Pages");
    for (const p of PAGES) {
      const li = el("li");
      const a = el("a");
      a.href = p.href;
      if (p.href === here) a.setAttribute("aria-current", "page");
      const ic = el("span", "site-menu-icon", p.icon);
      ic.setAttribute("aria-hidden", "true");
      a.append(ic, el("span", "site-menu-name", p.name));
      li.append(a);
      list.append(li);
    }
    panel.append(list);
    document.body.append(panel);
    const links = Array.from(panel.querySelectorAll("a"));

    const isOpen = () => !panel.hidden;

    function place() {
      const r = btn.getBoundingClientRect();
      const vw = document.documentElement.clientWidth, vh = document.documentElement.clientHeight;
      const gap = 6, edge = 8;
      panel.style.maxHeight = "";
      panel.style.left = "0px";
      panel.style.top = "0px";
      const w = panel.offsetWidth;
      let top = r.bottom + gap;
      const below = vh - top - edge;
      // not enough room below and more above: open upwards
      if (panel.offsetHeight > below && r.top - gap - edge > below) {
        const h = Math.min(panel.offsetHeight, r.top - gap - edge);
        panel.style.maxHeight = h + "px";
        top = r.top - gap - h;
      } else {
        panel.style.maxHeight = Math.max(80, below) + "px";
      }
      const left = Math.max(edge, Math.min(r.left, vw - w - edge));
      panel.style.left = left + "px";
      panel.style.top = Math.max(edge, top) + "px";
    }

    function open(focusLink) {
      if (isOpen()) return;
      panel.hidden = false;
      btn.setAttribute("aria-expanded", "true");
      place();
      if (focusLink) (panel.querySelector('a[aria-current="page"]') || links[0]).focus();
    }
    function close(focusBtn) {
      if (!isOpen()) return;
      panel.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      if (focusBtn) btn.focus();
    }

    btn.addEventListener("click", e => {
      // e.detail is 0 when the click came from the keyboard: then move focus into the list
      if (isOpen()) close(false); else open(e.detail === 0);
    });
    btn.addEventListener("keydown", e => {
      if (e.key === "ArrowDown") { e.preventDefault(); open(false); (panel.querySelector('a[aria-current="page"]') || links[0]).focus(); }
    });
    panel.addEventListener("keydown", e => {
      const i = links.indexOf(document.activeElement);
      if (e.key === "ArrowDown") { e.preventDefault(); links[(i + 1) % links.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); links[(i - 1 + links.length) % links.length].focus(); }
      else if (e.key === "Home") { e.preventDefault(); links[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); links[links.length - 1].focus(); }
      else if (e.key === "Tab") {
        // the panel sits at the end of <body>: leaving it by Tab goes back to the button's place in the page
        if (e.shiftKey && i <= 0) { e.preventDefault(); close(true); }
        else if (!e.shiftKey && i === links.length - 1) close(true);
      }
    });
    // Escape closes the menu first; the page's own Escape handlers only see it when the menu is shut
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && isOpen()) { e.stopPropagation(); e.preventDefault(); close(true); }
    }, true);
    document.addEventListener("pointerdown", e => {
      if (isOpen() && !panel.contains(e.target) && !btn.contains(e.target)) close(false);
    }, true);
    window.addEventListener("blur", () => close(false));
    window.addEventListener("resize", () => { if (isOpen()) place(); });
    window.addEventListener("scroll", e => { if (isOpen() && !panel.contains(e.target)) place(); }, true);
    window.addEventListener("pageshow", e => { if (e.persisted) close(false); });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init);
  else init();
})();
