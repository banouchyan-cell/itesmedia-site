// Կայքի հավաքում.  node tools/build.mjs  →  _site/
//   content.js        — լուրեր, նախագծեր, տվյալներ
//   videos.js         — թողարկումներ (tools/update_videos.py)
//   articles/*.json   — հոդվածներ {title, kicker, dek, author, date, image, imageAlt, imageText, video, body, featured, draft, created, updated}
//   admin/            — ադմինկան (itesmedia.am/admin/), գրում է articles/, media/ և content.js
//   --samples         — samples/*.json օրինակներն էլ (միայն համակարգչում)
import fs from "node:fs"; import path from "node:path"; import vm from "node:vm"; import { createHash } from "node:crypto"; import { fileURLToPath } from "node:url";
import { esc, ytId, url, body } from "../assets/text.mjs";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."), OUT = path.join(ROOT, "_site"), BASE = "https://itesmedia.am";
const SAMPLES = process.argv.includes("--samples");
const at = (...p) => path.join(ROOT, ...p);
const ctx = { window: {} }; vm.createContext(ctx);
for (const f of ["content.js", "videos.js"]) vm.runInContext(fs.readFileSync(at(f), "utf8"), ctx, { filename: f });
const S = ctx.window.SITE, V = ctx.window.VIDEOS || {};
S.news = S.news.filter(n => !n.hidden); // hidden: true — ադմինկայից թաքցված լուր

const MON = ["հունվարի", "փետրվարի", "մարտի", "ապրիլի", "մայիսի", "հունիսի", "հուլիսի", "օգոստոսի", "սեպտեմբերի", "հոկտեմբերի", "նոյեմբերի", "դեկտեմբերի"];
const fmt = d => { const [y, m, x] = String(d).slice(0, 10).split("-").map(Number); return m ? `${x} ${MON[m - 1]} ${y}` : ""; };
const hash = s => createHash("sha1").update(s).digest("hex").slice(0, 8);
// ---- հոդվածներ ----
const load = dir => fs.existsSync(at(dir)) ? fs.readdirSync(at(dir)).filter(f => f.endsWith(".json")).map(f => {
  const slug = f.slice(0, -5);
  if (!/^[a-z0-9-]+$/.test(slug)) throw Error(`articles: bad file name ${f}`);
  try { return { slug, ...JSON.parse(fs.readFileSync(at(dir, f), "utf8")) }; } catch (e) { throw Error(`${dir}/${f}: ${e.message}`); }
}) : [];
const arts = [...load("articles"), ...(SAMPLES ? load("samples") : [])].filter(a => a.title && !a.draft)
  .sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created || "").localeCompare(String(a.created || "")));
const href = a => `/hodvacner/${a.slug}/`;

// ---- ընդհանուր կաղապար ----
const ver = f => `/assets/${f}?v=${hash(fs.readFileSync(at("assets", f)))}`;
const [w2, w1] = (() => { const w = S.slogan.trim().split(/\s+/); return [w.pop(), w.join(" ")]; })();
const nav = [["/#projects", "Նախագծեր", 1], ["/lrahos/", "Լրահոս", 1], ["/hodvacner/", "Հոդվածներ", arts.length], ["/#about", "Մեր մասին", 1]].filter(n => n[2]);
const pages = [];
// ---- Google Analytics ---- միայն itesmedia.am-ում, ոչ ադմինկայում. դատարկ GA = անջատված
const GA = "G-672J429THP";
if (GA && !/^G-[A-Z0-9]{6,14}$/.test(GA)) throw Error("bad GA id");
const EEA = "AT,BE,BG,HR,CY,CZ,DK,EE,FI,FR,DE,GR,HU,IE,IT,LV,LT,LU,MT,NL,PL,PT,RO,SK,SI,ES,SE,IS,LI,NO,GB,CH".split(",");
const gaHead = GA ? `<script src="${ver("ga.js")}" data-ga="${GA}" data-eea="${EEA.join()}" defer></script>\n` : "";
const gaBar = GA ? `<div class="ck" id="ck" hidden><p>Կայքն օգտագործում է cookie-ներ՝ այցելությունները հաշվելու համար։</p><button data-ck="1">Լավ</button><button data-ck="0">Հրաժարվել</button></div>\n` : "";
function page({ p, title, desc, image, type = "website", main, head = "" }) {
  const full = p === "/" ? `ITES MEDIA — ${S.slogan}` : `${title} — ITES MEDIA`, img = new URL(image || "/assets/og.jpg", BASE).href;
  const html = `<!doctype html>
<html lang="hy">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(full)}</title>
<meta name="description" content="${esc(desc)}">
<link rel="canonical" href="${BASE}${p}">
<meta property="og:site_name" content="ITES MEDIA"><meta property="og:locale" content="hy_AM"><meta property="og:type" content="${type}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:url" content="${BASE}${p}"><meta property="og:image" content="${esc(img)}"><meta name="twitter:card" content="summary_large_image">
<link rel="icon" href="/assets/logo.jpg">
<link rel="preload" href="/assets/ArmBebas.ttf" as="font" type="font/ttf" crossorigin>
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Noto+Sans+Armenian:wght@400;500;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="${ver("site.css")}">
${head}${gaHead}</head>
<body>
<header><div class="w bar">
  <a class="logo" href="/"><img src="/assets/logo.jpg" alt="ITES MEDIA"></a>
  <span class="slogan b">${esc(w1)} <em>${esc(w2)}</em></span>
  <nav class="b">${nav.map(([h, t]) => `<a href="${h}">${t}</a>`).join("")}</nav>
</div></header>
<main>
${main}
</main>
<footer><div class="w">© ${new Date().getFullYear()} ITES MEDIA</div></footer>
<div class="modal" id="m"><button aria-label="Փակել">×</button><div></div></div>
${gaBar}<script src="${ver("site.js")}" defer></script>
</body>
</html>
`;
  const f = p.endsWith(".html") ? path.join(OUT, p) : path.join(OUT, p, "index.html");
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, html);
  if (!p.endsWith(".html")) pages.push(p);
}
const by = a => [a.author, fmt(a.date)].filter(Boolean).map(esc).join(", ");
const artImg = a => a.image || (ytId(a.video) ? `https://i.ytimg.com/vi/${ytId(a.video)}/hqdefault.jpg` : "");
const card = a => `<a class="card" href="${href(a)}"><div class="pic${a.imageText ? " face" : ""}">${artImg(a) ? `<img src="${url(artImg(a))}" alt="" loading="lazy">` : ""}</div><div><span class="kick b">${esc(a.kicker || "Հոդված")}</span><h3>${esc(a.title)}</h3><p class="by">${by(a)}</p></div></a>`;
const nid = n => "n" + hash(n.url || n.title);

// ---- գլխավոր էջ ----
const projects = S.projects.map(p => ({ ...p, v: V[p.id] || [] })).filter(p => p.v.length).sort((a, b) => b.v[0].date.localeCompare(a.v[0].date));
const lead = arts.find(a => a.featured) || arts[0], rest = arts.filter(a => a !== lead).slice(0, 3);
// «Վերջինները»՝ սկզբում ալիքի ամենանոր վիդեոն, հետո յուրաքանչյուր նախագծի վերջինը (և ալիքի նորերը, որ նախագծի մեջ չեն)
const newer = (a, b) => b.date.localeCompare(a.date), key = v => v.title.trim().toLowerCase();
const inProj = projects.flatMap(p => p.v.map(v => ({ ...v, project: p.title })));
const known = new Set(inProj.flatMap(v => [v.id, key(v)]));
const loose = (V.latest || []).filter(v => !known.has(v.id) && !known.has(key(v)));
// «Հակիրճ»-ի ամենանոր ռիլն էլ է մտնում «Վերջինները» (ուղղահայաց պատուհանով)
const shortNew = !SAMPLES && (V.shorts || [])[0] ? [{ ...V.shorts[0], project: "Հակիրճ", tall: true }] : [];
const first = [...shortNew, ...inProj, ...loose].sort(newer)[0];
const newest = first ? [first, ...[...shortNew, ...projects.map(p => inProj.find(v => v.project === p.title && v.id !== first.id)).filter(Boolean), ...loose].filter(v => v !== first).sort(newer)] : [];
const tabs = [{ title: "Վերջինները", v: newest, all: S.socials.YouTube, allText: "Մեր YouTube ալիքը →" },
  ...projects.map(p => ({ ...p, all: `https://www.youtube.com/playlist?list=${p.id}`, allText: "Բոլոր թողարկումները YouTube-ում →" }))].filter(t => t.v.length);
const sel = 0;
const latest = newest[0] && { project: "Նոր վիդեո", ...newest[0] };
const leadHtml = lead ? `<article class="lead${lead.imageText ? " whole" : ""}">
      <a href="${href(lead)}"><div class="pic">${artImg(lead) ? `<img src="${url(artImg(lead))}" alt="${esc(lead.imageAlt)}">` : ""}</div>
      <div class="cap"><span class="kick b">${esc(lead.kicker || "Հոդված")}</span><h1 class="b">${esc(lead.title)}</h1></div></a>
      ${rest.length ? `<p class="dek">${esc(lead.dek)}</p><p class="by">${by(lead)}</p>` : ""}
    </article>` : latest ? `<article class="lead">
      <a href="https://www.youtube.com/watch?v=${latest.id}" data-v="${latest.id}"><div class="pic play"><img src="https://i.ytimg.com/vi/${latest.id}/maxres2.jpg" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${latest.id}/hqdefault.jpg'" alt=""></div>
      <div class="cap"><span class="kick b">${esc(latest.project)}</span><h1 class="b">${esc(latest.title)}</h1></div></a>
      <p class="by">${fmt(latest.date)}</p>
    </article>` : "";
// «Հակիրճ»՝ YouTube Shorts. շարքը երևում է, երբ կա գոնե 4 ռիլ
const shorts = SAMPLES ? JSON.parse(fs.readFileSync(at("mock/shorts.json"), "utf8")) : (V.shorts || []).filter(v => !(newest[0] && newest[0].id === v.id)); // «Վերջինները»-ի մեծ պատուհանում արդեն երևացողը չենք կրկնում
const short = v => `<a class="short" href="https://www.youtube.com/shorts/${esc(v.id)}" data-v="${esc(v.id)}" data-tall><span class="pic"><img src="${esc(v.image || `https://i.ytimg.com/vi/${v.id}/maxresdefault.jpg`)}" onerror="this.onerror=null;this.src='https://i.ytimg.com/vi/${esc(v.id)}/hqdefault.jpg'" alt="" loading="lazy"></span><span class="t">${esc(v.title)}</span><span class="d">${fmt(v.date)}</span></a>`;
const shortsHtml = shorts.length >= 4 ? `<section class="w shorts" id="shorts">
    <div class="sec"><h2 class="b">Հակիրճ</h2><a class="all" href="${url(S.socials.YouTube)}/shorts" target="_blank" rel="noopener">Բոլորը →</a></div>
    <div class="reel">${shorts.slice(0, 5).map(short).join("")}</div>
  </section>` : "";
const ep = (v, k) => `<button class="ep${v.tall ? " tall" : ""}" data-v="${esc(v.id)}"${v.tall ? " data-tall" : ""}><span class="pic">${v.tall ? `<img class="bg" src="https://i.ytimg.com/vi/${esc(v.id)}/mqdefault.jpg" alt="" loading="lazy">` : ""}<img src="https://i.ytimg.com/vi/${esc(v.id)}/${k && !v.tall ? "mqdefault" : "maxresdefault"}.jpg" alt="" loading="lazy"></span><span><span class="t">${esc(v.title)}</span><span class="d">${v.project ? esc(v.project) + ", " : ""}${fmt(v.date)}</span></span></button>`;
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT);
page({ p: "/", title: `ITES MEDIA — ${S.slogan}`, desc: S.about, image: lead && artImg(lead), main: `
  <section class="w proj top" id="projects">
    <div class="sec"><h2 class="b">Նախագծեր</h2></div>
    <div class="tabs b" role="tablist">${tabs.map((p, i) => `<button role="tab" id="t${i}" aria-controls="p${i}" aria-selected="${i === sel}">${esc(p.title)}</button>`).join("")}</div>
    ${tabs.map((p, i) => `<div class="eps" role="tabpanel" id="p${i}" aria-labelledby="t${i}"${i !== sel ? " hidden" : ""}>${p.v.slice(0, 5).map(ep).join("")}<a class="all" href="${url(p.all)}" target="_blank" rel="noopener">${p.allText}</a></div>`).join("")}
  </section>
  ${shortsHtml}
  ${S.news.length ? `<section class="w news" id="news">
    <div class="sec"><h2 class="b">Լրահոս</h2><a class="all" href="/lrahos/">Բոլորը →</a></div>
    <ol>${S.news.slice(0, 6).map(n => `<li><a href="/lrahos/#${nid(n)}">${esc(n.title)}<small>${esc(n.source)}, ${fmt(n.date)}</small></a></li>`).join("")}</ol>
  </section>` : ""}
  ${lead ? `<section class="w arts" id="articles">
    <div class="sec"><h2 class="b">Հոդվածներ</h2><a class="all" href="/hodvacner/">Բոլորը →</a></div>
    <div class="front">
    ${leadHtml}
    <div class="side">${rest.length ? rest.map(card).join("") : `<p class="dek">${esc(lead.dek)}</p><p class="by">${by(lead)}</p><a class="all" href="${href(lead)}">Կարդալ →</a>`}</div>
    </div>
  </section>` : ""}
  <section class="w about" id="about">
    <div><h2 class="b">Մեր մասին</h2><p>${esc(S.about)}</p>${S.contact.email ? `<p class="ct"><a href="mailto:${esc(S.contact.email)}">${esc(S.contact.email)}</a></p>` : ""}${S.contact.phone ? `<p class="ct"><a href="tel:${esc(S.contact.phone.replace(/[^\d+]/g, ""))}">${esc(S.contact.phone)}</a></p>` : ""}</div>
    <div class="soc b">${Object.entries(S.socials).map(([k, u]) => `<a href="${url(u)}" target="_blank" rel="noopener">${esc(k)}</a>`).join("")}</div>
  </section>` });

// ---- հոդվածների էջեր ----
for (const a of arts) {
  const u = BASE + href(a), vid = ytId(a.video), more = arts.filter(x => x !== a).slice(0, 3), img = artImg(a);
  const ld = { "@context": "https://schema.org", "@type": "NewsArticle", headline: a.title, datePublished: a.date, image: img ? [new URL(img, BASE).href] : undefined, author: a.author ? { "@type": "Person", name: a.author } : undefined, publisher: { "@type": "Organization", name: "ITES MEDIA" } };
  page({ p: href(a), title: a.title, desc: a.dek || a.title, image: img, type: "article",
    head: `<meta property="article:published_time" content="${esc(a.date)}">\n<script type="application/ld+json">${JSON.stringify(ld).replace(/</g, "\\u003c")}</script>\n`,
    main: `<article class="w art${a.image ? (a.imageText ? " whole" : "") : " nopic"}">
    ${a.image ? `<div class="pic"><img src="${url(a.image)}" alt="${esc(a.imageAlt)}"></div>` : ""}
    <div class="cap"><span class="kick b">${esc(a.kicker || "Հոդված")}</span><h1 class="b">${esc(a.title)}</h1></div>
    <div class="txt">
      ${a.dek ? `<p class="dek">${esc(a.dek)}</p>` : ""}
      <p class="by">${by(a)}</p>
      ${vid ? `<div class="vid"><iframe src="https://www.youtube-nocookie.com/embed/${vid}" title="${esc(a.title)}" loading="lazy" allow="fullscreen; encrypted-media" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>` : ""}
${body(a.body)}
      <div class="share"><a class="sh" href="https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(u)}" target="_blank" rel="noopener">Կիսվել Facebook-ում</a><a class="sh" href="https://t.me/share/url?url=${encodeURIComponent(u)}&amp;text=${encodeURIComponent(a.title)}" target="_blank" rel="noopener">Telegram</a><button class="sh" data-copy="${u}">Պատճենել հղումը</button></div>
    </div>
  </article>
  ${more.length ? `<section class="w page next"><div class="sec"><h2 class="b">Կարդա նաև</h2></div><div class="cards">${more.map(card).join("")}</div></section>` : ""}` });
}
page({ p: "/hodvacner/", title: "Հոդվածներ", desc: "ITES MEDIA-ի հոդվածներն ու հարցազրույցները", main: `<div class="w page"><h1 class="b">Հոդվածներ</h1>${arts.length ? `<div class="cards">${arts.map(card).join("")}</div>` : `<p class="empty">Առաջին հոդվածները շուտով կլինեն այստեղ։</p>`}</div>` });

// ---- բոլոր լուրերը ----
const days = new Map(); for (const n of S.news) (days.get(n.date) || days.set(n.date, []).get(n.date)).push(n);
page({ p: "/lrahos/", title: "Լրահոս", desc: "Օրվա կարևոր լուրերը՝ կարճ", main: `<div class="w page"><h1 class="b">Լրահոս</h1>${[...days].map(([d, ns]) => `<section class="day"><h2 class="b">${fmt(d)}</h2><div>${ns.map(n => `<article class="n" id="${nid(n)}"><h3>${esc(n.title)}</h3><p>${esc(n.text)}</p>${n.url ? `<p class="by"><a href="${url(n.url)}" target="_blank" rel="noopener">Աղբյուրը՝ ${esc(n.source)} →</a></p>` : ""}</article>`).join("")}</div></section>`).join("")}</div>` });
page({ p: "/404.html", title: "Էջը չի գտնվել", desc: "", main: `<div class="w page"><h1 class="b">Էջը չի գտնվել</h1><p class="empty">Հղումը սխալ է, կամ նյութը հեռացվել է։ <a class="all" href="/">Գնալ գլխավոր էջ →</a></p></div>` });

// ---- ֆայլեր ----
fs.cpSync(at("assets"), path.join(OUT, "assets"), { recursive: true });
fs.cpSync(at("media"), path.join(OUT, "media"), { recursive: true });
if (SAMPLES) fs.cpSync(at("mock"), path.join(OUT, "media"), { recursive: true });
const adm = fs.readFileSync(at("admin/index.html"), "utf8").replace(/\/assets\/(admin\.(?:css|mjs))/g, (_, f) => ver(f));
fs.cpSync(at("admin"), path.join(OUT, "admin"), { recursive: true }); fs.writeFileSync(path.join(OUT, "admin/index.html"), adm);
fs.writeFileSync(path.join(OUT, "build.json"), JSON.stringify({ sha: process.env.GITHUB_SHA || "", time: new Date().toISOString() }));
fs.copyFileSync(at("CNAME"), path.join(OUT, "CNAME"));
fs.writeFileSync(path.join(OUT, "robots.txt"), `User-agent: *\nAllow: /\nSitemap: ${BASE}/sitemap.xml\n`);
fs.writeFileSync(path.join(OUT, "sitemap.xml"), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pages.map(p => `<url><loc>${BASE}${p}</loc></url>`).join("")}</urlset>\n`);
console.log(`_site: ${arts.length} articles, ${S.news.length} news, ${projects.length} projects`);
