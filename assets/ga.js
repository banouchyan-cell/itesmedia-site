// Google Analytics. ԵՄ երկրներում cookie չի պահում, մինչև այցելուն չհամաձայնի. «Հրաժարվել» = ընդհանրապես չի հաշվում
(() => {
  const el = document.currentScript, id = el.dataset.ga, bar = document.getElementById("ck");
  let c = null; try { c = localStorage.getItem("ck"); } catch {}
  const w = window; w.dataLayer = w.dataLayer || []; w.gtag = function () { w.dataLayer.push(arguments); };
  const ads = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
  const live = /(^|\.)itesmedia\.am$/.test(location.hostname);
  if (c !== "0") {
    gtag("consent", "default", { ...ads, analytics_storage: "denied", region: el.dataset.eea.split(",") });
    gtag("consent", "default", { ...ads, analytics_storage: "granted" });
    if (c === "1") gtag("consent", "update", { analytics_storage: "granted" });
    gtag("js", new Date()); gtag("config", id);
    if (live) { const s = document.createElement("script"); s.async = true; s.src = "https://www.googletagmanager.com/gtag/js?id=" + id; document.head.append(s); }
  }
  if (c || !bar) return;
  bar.hidden = false;
  bar.addEventListener("click", e => {
    const v = e.target.dataset.ck; if (!v) return;
    try { localStorage.setItem("ck", v); } catch {}
    gtag("consent", "update", { analytics_storage: v === "1" ? "granted" : "denied" });
    if (v === "0") w["ga-disable-" + id] = true;
    bar.hidden = true;
  });
})();
