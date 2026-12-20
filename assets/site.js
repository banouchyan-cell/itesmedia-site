// Նախագծերի ընտրություն, վիդեոյի պատուհան, հղման պատճենում
(() => {
  const modal = document.getElementById("m"), box = modal && modal.querySelector("div");
  const close = () => { modal.classList.remove("on"); box.innerHTML = ""; };
  document.addEventListener("click", e => {
    const tab = e.target.closest("[role=tab]");
    if (tab) {
      document.querySelectorAll("[role=tab]").forEach(t => t.setAttribute("aria-selected", t === tab));
      document.querySelectorAll("[role=tabpanel]").forEach(p => p.hidden = p.id !== tab.getAttribute("aria-controls"));
      return;
    }
    const v = e.target.closest("[data-v]");
    if (v && modal) {
      e.preventDefault();
      box.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${encodeURIComponent(v.dataset.v)}?autoplay=1" allow="autoplay; fullscreen; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe>`;
      modal.classList.toggle("tall", "tall" in v.dataset); modal.classList.add("on"); modal.querySelector("button").focus();
      return;
    }
    if (modal && (e.target === modal || e.target.closest("#m button"))) return close();
    const c = e.target.closest("[data-copy]");
    if (c) navigator.clipboard.writeText(c.dataset.copy).then(() => { const t = c.textContent; c.textContent = "Պատճենված է"; setTimeout(() => c.textContent = t, 1800); }).catch(() => {});
  });
  document.addEventListener("keydown", e => { if (e.key === "Escape" && modal && modal.classList.contains("on")) close(); });
})();
