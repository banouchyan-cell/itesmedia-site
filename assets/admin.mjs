// ITES MEDIA ադմինկա։ Աշխատում է առանց սերվերի՝ գրում է ուղիղ GitHub-ի պահոցում,
// որից հետո կայքն ինքն իրեն հավաքվում և հրապարակվում է։ Բանալին պահվում է միայն այս սարքում։
import { esc, url, body } from "./text.mjs";

const REPO = "banouchyan-cell/itesmedia-site", BRANCH = "main";
const LOCAL = /^(localhost|127\.0\.0\.1)$/.test(location.hostname);
const API = (LOCAL ? location.origin + "/gh" : "https://api.github.com") + `/repos/${REPO}`;
const KEY_URL = "https://github.com/settings/personal-access-tokens/new?name=ITES+MEDIA+admin&description=itesmedia.am+admin&expires_in=365&contents=write";
const $ = (s, r = document) => r.querySelector(s), app = $("#app"), nav = $("#nav");
const store = { get: k => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } }, del: k => { try { localStorage.removeItem(k); } catch {} } };
let token = store.get("itm-key") || "", arts = null, news = null, toastT, leave = null; // leave՝ էջից դուրս գալիս պահում է սևագիրը

if (top !== self) { document.documentElement.innerHTML = ""; throw Error("framed"); }

const toast = (t, err) => { const e = $("#toast"); e.textContent = t; e.className = "on" + (err ? " err" : ""); clearTimeout(toastT); toastT = setTimeout(() => e.className = "", err ? 8000 : 4000); };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

// ---------- GitHub ----------
class ApiError extends Error { constructor(status, msg) { super(msg); this.status = status; } }
async function gh(p, opt = {}) {
  let r;
  try {
    r = await fetch(API + p, { method: opt.method || "GET", cache: "no-store", headers: { Accept: "application/vnd.github+json", Authorization: `Bearer ${token}`, ...(opt.body ? { "Content-Type": "application/json" } : {}) }, body: opt.body && JSON.stringify(opt.body) });
  } catch { throw new ApiError(0, "Ինտերնետ կապ չկա։ Գրածդ պահված է այս սարքում, փորձիր նորից։"); }
  if (r.ok) return r.json();
  const bad = { 401: "Բանալին այլևս չի գործում։ Դուրս արի և մուտքագրիր նորը։", 403: "Բանալին այս գործողության իրավունք չունի։", 404: "Բանալին կայքի պահոցին հասանելիություն չունի։" };
  throw new ApiError(r.status, bad[r.status] || `GitHub-ը մերժեց (${r.status})։ Մի քիչ հետո փորձիր նորից։`);
}
const decode = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0)));
const blob = async sha => decode((await gh(`/git/blobs/${sha}`)).content);
async function head() {
  const sha = (await gh(`/git/ref/heads/${BRANCH}`)).object.sha, tree = (await gh(`/git/commits/${sha}`)).tree.sha;
  return { sha, tree, files: (await gh(`/git/trees/${tree}?recursive=1`)).tree };
}
const readArts = async h => Promise.all(h.files.filter(f => /^articles\/[a-z0-9-]+\.json$/.test(f.path)).map(async f => ({ slug: f.path.slice(9, -5), ...JSON.parse(await blob(f.sha)) })));
const readContent = h => blob(h.files.find(f => f.path === "content.js").sha);

// make(head) → [{path, text} | {path, b64} | {path, del:true}]. Եթե մեզ հետ միաժամանակ լուրերի ռոբոտն է գրել, նորից ենք փորձում նրա տարբերակի վրա
const uploaded = new Map();
async function commit(message, make) {
  for (let i = 0; ; i++) {
    const h = await head(), tree = [];
    for (const c of await make(h)) {
      const e = { path: c.path, mode: "100644", type: "blob" };
      if (c.del) e.sha = null;
      else if (c.b64) { if (!uploaded.has(c.path)) uploaded.set(c.path, (await gh("/git/blobs", { method: "POST", body: { content: c.b64, encoding: "base64" } })).sha); e.sha = uploaded.get(c.path); }
      else e.content = c.text;
      tree.push(e);
    }
    const t = await gh("/git/trees", { method: "POST", body: { base_tree: h.tree, tree } });
    const c = await gh("/git/commits", { method: "POST", body: { message, tree: t.sha, parents: [h.sha] } });
    try { await gh(`/git/refs/heads/${BRANCH}`, { method: "PATCH", body: { sha: c.sha, force: false } }); return c.sha; }
    catch (e) { if (e.status !== 422 && e.status !== 409 || i >= 4) throw e; }
  }
}
async function waitLive(sha) {
  for (let i = 0; i < 40; i++) {
    await new Promise(r => setTimeout(r, LOCAL ? 300 : 6000));
    try { if ((await (await fetch(`/build.json?${Date.now()}`, { cache: "no-store" })).json()).sha === sha) return true; } catch {}
  }
  return false;
}

// ---------- լուրերը content.js-ում ----------
const STR = '"(?:[^"\\\\\\n]|\\\\.)*"';
const ITEM = new RegExp(`\\{\\s*date:\\s*(${STR}),\\s*title:\\s*(${STR}),\\s*text:\\s*(${STR}),\\s*source:\\s*(${STR}),\\s*url:\\s*(${STR})(,\\s*hidden:\\s*true)?,?\\s*\\}`, "g");
function newsIn(src) {
  const from = src.indexOf("news: ["), to = src.indexOf("\n  ],", from);
  if (from < 0 || to < 0) throw Error("Լուրերի ֆայլը չի կարդացվում։");
  const part = src.slice(from, to), list = [...part.matchAll(ITEM)].map(m => {
    const [date, title, text, source, link] = m.slice(1, 6).map(x => JSON.parse(x));
    return { date, title, text, source, url: link, hidden: !!m[6], at: from + m.index, len: m[0].length };
  });
  if (list.length !== (part.match(/^\s*(?:\{\s*)?date:/gm) || []).length) throw Error("Լուրերի ֆայլում անսպասելի ձևաչափ կա, չեմ փոխում, որ չվնասեմ։");
  return { list, start: from + "news: [".length };
}
const q = s => JSON.stringify(String(s).replace(/\s+/g, " ").trim());
const item = n => `{\n      date: ${q(n.date)},\n      title: ${q(n.title)},\n      text: ${q(n.text)},\n      source: ${q(n.source)}, url: ${q(n.url)}${n.hidden ? ", hidden: true" : ""}\n    }`;
const same = (a, b) => a.url ? a.url === b.url && a.date === b.date : a.title === b.title && a.date === b.date;
const saveNews = (msg, old, next) => commit(msg, async h => {
  const src = await readContent(h), { list, start } = newsIn(src);
  if (!old) return [{ path: "content.js", text: src.slice(0, start) + "\n    " + item(next) + (list.length ? "," : "") + src.slice(start) }];
  const x = list.find(n => same(n, old));
  if (!x) throw Error("Այս լուրն այլևս ցանկում չկա։");
  return [{ path: "content.js", text: src.slice(0, x.at) + item(next) + src.slice(x.at + x.len) }];
});

// ---------- նկար ----------
async function shrink(file) {
  const img = new Image(), u = URL.createObjectURL(file);
  try {
    img.src = u; await img.decode();
    const k = Math.min(1, 1600 / Math.max(img.naturalWidth, img.naturalHeight)), c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    const g = c.getContext("2d"); g.fillStyle = "#fff"; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", .85);
  } catch { throw Error("Այս նկարը չի բացվում։ Փորձիր JPG կամ PNG։"); }
  finally { URL.revokeObjectURL(u); }
}
const pickImage = () => new Promise(ok => { const i = document.createElement("input"); i.type = "file"; i.accept = "image/*"; i.hidden = true; document.body.append(i); i.onchange = () => { i.remove(); ok(i.files[0]); }; i.oncancel = () => { i.remove(); ok(); }; i.click(); });
const imgPath = () => `/media/${today()}-${Date.now().toString(36)}.jpg`;

// ---------- հասցե վերնագրից ----------
const LAT = { ա: "a", բ: "b", գ: "g", դ: "d", ե: "e", զ: "z", է: "e", ը: "y", թ: "t", ժ: "zh", ի: "i", լ: "l", խ: "kh", ծ: "ts", կ: "k", հ: "h", ձ: "dz", ղ: "gh", ճ: "ch", մ: "m", յ: "y", ն: "n", շ: "sh", ո: "o", չ: "ch", պ: "p", ջ: "j", ռ: "r", ս: "s", վ: "v", տ: "t", ր: "r", ց: "ts", ւ: "v", փ: "p", ք: "q", օ: "o", ֆ: "f" };
function slugOf(title, taken) {
  const s = title.toLowerCase().replace(/և/g, "ev").replace(/ու/g, "u").replace(/[ա-ֆ]/g, c => LAT[c] || "").replace(/[^a-z0-9]+/g, "-").slice(0, 60).replace(/^-+|-+$/g, "") || "hodvac";
  let r = s; for (let i = 2; taken.has(r); i++) r = `${s}-${i}`;
  return r;
}

// ---------- էջեր ----------
const fail = e => { console.error(e); toast(e.message || "Սխալ եղավ", true); };
const shell = on => nav.innerHTML = token ? `<a href="#/" class="${on === "a" ? "on" : ""}">Հոդվածներ</a><a href="#/news" class="${on === "n" ? "on" : ""}">Լրահոս</a><button id="out">Դուրս գալ</button>` : "";
nav.onclick = e => { if (e.target.id === "out" && confirm("Դուրս գա՞մ այս սարքից։ Հետո նորից պետք կլինի բանալին։")) { token = ""; arts = news = null; store.del("itm-key"); route(); } };

function login(msg) {
  shell();
  app.innerHTML = `<div class="top"><h1>Մուտք</h1></div>${msg ? `<div class="note err" role="alert">${esc(msg)}</div>` : ""}
  ${/iPhone|iPad|Android/.test(navigator.userAgent) && !navigator.standalone && !matchMedia("(display-mode: standalone)").matches ? `<div class="note"><p><b>Նախ տեղադրիր հեռախոսում, հետո մուտք գործիր տեղադրվածից։</b></p>${/Android/.test(navigator.userAgent) ? `<p>Chrome-ի մենյուից (երեք կետ) ընտրիր «Add to Home screen» կամ «Установить приложение»։</p>` : `<p>1. Safari-ում սեղմիր «Կիսվել» կոճակը՝ քառակուսի՝ դեպի վերև սլաքով։</p><p>2. Ընտրիր «Add to Home Screen» կամ «На экран „Домой“», հետո՝ «Add» կամ «Добавить»։</p><p>3. Փակիր Safari-ն և բացիր ITES MEDIA պատկերակը։</p>`}</div>` : ""}
  <p>Սա արվում է մեկ անգամ ամեն սարքի համար։ Հետո ադմինկան քեզ կհիշի։</p>
  <ol class="steps">
    <li><a class="btn" href="${KEY_URL}" target="_blank" rel="noopener noreferrer">Բացել GitHub-ը</a><br>Մտիր քո հաշիվ, եթե խնդրի։</li>
    <li><b>Repository access</b> բաժնում ընտրիր <b>Only select repositories</b> և նշիր <b>itesmedia-site</b>։</li>
    <li>Ներքևում սեղմիր <b>Generate token</b> և պատճենիր բանալին։</li>
    <li>Տեղադրիր այստեղ։</li>
  </ol>
  <form id="f"><label for="k">Բանալի</label><input id="k" type="password" autocomplete="current-password" autocapitalize="off" spellcheck="false" required>
  <p class="saved">Բանալին մնում է միայն այս սարքում։ Ոչ մեկին մի ուղարկիր։</p><p><button class="btn main">Մտնել</button></p></form>`;
  $("#f").onsubmit = async e => {
    e.preventDefault(); const b = $("#f button"); b.disabled = true; b.textContent = "Ստուգում եմ…"; token = $("#k").value.trim();
    try { await gh("/git/blobs", { method: "POST", body: { content: "ok", encoding: "utf-8" } }); store.set("itm-key", token); route(); } // ստուգում ենք հենց գրելու իրավունքը
    catch (x) { token = ""; login(x.status === 401 ? "Բանալին սխալ է։ Պատճենիր ամբողջությամբ և փորձիր նորից։" : x.status === 403 || x.status === 404 ? "Բանալին իրավունք չունի։ Ստուգիր, որ ընտրված է itesmedia-site պահոցը, իսկ Contents-ը՝ Read and write։" : x.message); }
  };
}

const drafts = () => { const o = []; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k.startsWith("itm-d:")) o.push({ id: k.slice(6), ...JSON.parse(localStorage[k]) }); } } catch {} return o; };
const pic = (p, imgs) => p ? (imgs && imgs[p]) || uploadedView.get(p) || url(p) : "";
const uploadedView = new Map(); // հենց նոր վերբեռնված նկարները ցույց ենք տալիս տեղից, մինչև կայքում հայտնվեն

async function listPage() {
  shell("a");
  app.innerHTML = `<div class="top"><h1>Հոդվածներ</h1><a class="btn main" href="#/new">Նոր հոդված</a></div><div id="l"><p class="wait">Բեռնվում է…</p></div>`;
  arts = await readArts(await head());
  if (!$("#l") || location.hash.replace(/^#\/?/, "")) return;
  arts.sort((a, b) => String(b.date).localeCompare(String(a.date)) || String(b.created || "").localeCompare(String(a.created || "")));
  const row = (h, a, tag, imgs) => `<a class="row" href="${h}"><span class="ph">${a.image ? `<img src="${pic(a.image, imgs)}" alt="">` : ""}</span><span><strong>${esc(a.title || "Առանց վերնագրի")}</strong><small>${tag ? `<span class="tag">${tag}</span>, ` : ""}${esc(a.date)}</small></span></a>`;
  const ds = drafts(), edited = new Set(ds.map(d => d.id));
  $("#l").innerHTML = ds.filter(d => d.id.startsWith("new")).map(d => row(`#/${d.id}`, d.a, "Սևագիր՝ այս սարքում", d.imgs)).join("")
    + arts.map(a => row(`#/a/${a.slug}`, a, [a.draft && "Հանված է կայքից", a.featured && "Գլխավոր", edited.has("a/" + a.slug) && "Չհրապարակված փոփոխություն"].filter(Boolean).join(", "))).join("") || `<p>Դեռ հոդված չկա։ Սեղմիր «Նոր հոդված»։</p>`;
}

async function editPage(id) {
  shell("a"); app.innerHTML = `<p class="wait">Բեռնվում է…</p>`;
  if (!arts) arts = await readArts(await head());
  const slug = id.startsWith("a/") ? id.slice(2) : "", orig = slug && arts.find(a => a.slug === slug);
  if (slug && !orig) { location.hash = "#/"; return toast("Այս հոդվածը չկա", true); }
  let saved = null; try { saved = JSON.parse(store.get("itm-d:" + id)); } catch {}
  const a = saved ? saved.a : orig ? { ...orig } : { title: "", kicker: "Հոդված", dek: "", author: store.get("itm-author") || "Ռուբեն Բանուչյան", date: today(), image: "", body: "" };
  const imgs = saved ? saved.imgs || {} : {};
  app.innerHTML = `<div class="top"><h1>${orig ? "Խմբագրել" : "Նոր հոդված"}</h1><a class="btn" href="#/">Ցանկ</a></div>
  ${saved && orig ? `<div class="note"><p>Այստեղ չհրապարակված փոփոխություններ կան։</p><button class="btn" id="drop">Չեղարկել դրանք</button></div>` : ""}
  <div id="ed">
    <label for="title">Վերնագիր</label><textarea id="title" rows="2">${esc(a.title)}</textarea>
    <p class="lab">Գլխավոր նկար</p><button class="pick" id="pick" type="button"></button>
    <label class="chk"><input type="checkbox" id="imageText"${a.imageText ? " checked" : ""}> <span>Նկարի վրա գրություն կա <small>(վերնագիրը նկարը չի փակի)</small></span></label>
    <label for="dek">Կարճ ներածություն <small>երևում է գլխավոր էջում և Facebook-ում</small></label><textarea id="dek" rows="3">${esc(a.dek)}</textarea>
    <label for="body">Տեքստ</label>
    <div class="tools" id="tools"><button data-t="h">Ենթավերնագիր</button><button data-t="b">Թավ</button><button data-t="q">Մեջբերում</button><button data-t="l">Ցանկ</button><button data-t="a">Հղում</button><button data-t="i">Նկար</button></div>
    <textarea id="body" placeholder="Գրիր կամ տեղադրիր տեքստը։ Պարբերությունների միջև թող մեկ դատարկ տող։">${esc(a.body)}</textarea>
    <div class="two">
      <div><label for="kicker">Տեսակը</label><input type="text" id="kicker" list="ks" value="${esc(a.kicker)}"><datalist id="ks">${["Հոդված", "Հայտարարություն", "Վերլուծություն", "Ռեպորտաժ", "Հարցազրույց", "Կարծիք"].map(k => `<option>${k}`).join("")}</datalist></div>
      <div><label for="author">Հեղինակ</label><input type="text" id="author" value="${esc(a.author)}"></div>
      <div><label for="date">Ամսաթիվ</label><input type="date" id="date" value="${esc(a.date)}"></div>
      <div><label for="video">YouTube հղում <small>եթե կա</small></label><input type="url" id="video" value="${esc(a.video)}"></div>
    </div>
    <label class="chk"><input type="checkbox" id="featured"${a.featured ? " checked" : ""}> <span>Պահել գլխավոր էջի վերևում <small>(այլապես վերևում նորագույն հոդվածն է)</small></span></label>
    <p class="saved" id="saved"></p>
    <div class="more">${orig ? `${orig.draft ? "" : `<button class="btn" id="hide">Հանել կայքից</button>`}<button class="btn red" id="kill">Ջնջել հոդվածը</button>` : `<button class="btn red" id="wipe">Ջնջել սևագիրը</button>`}</div>
  </div><div id="pv" class="pv" hidden></div>
  <div class="bar"><div><button class="btn" id="see">Նայել</button><button class="btn main" id="go">${orig && !orig.draft ? "Պահպանել" : "Հրապարակել"}</button></div></div>`;

  const F = ["title", "dek", "body", "kicker", "author", "date", "video"], T = $("#body");
  let gone = false, dirty = false, timer;
  const read = () => { for (const k of F) a[k] = $("#" + k).value; for (const k of ["imageText", "featured"]) a[k] = $("#" + k).checked; };
  const keep = () => {
    clearTimeout(timer); if (gone || !dirty || !T.isConnected) return; read();
    const used = Object.fromEntries(Object.entries(imgs).filter(([p]) => p === a.image || a.body.includes(p)));
    const ok = store.set("itm-d:" + id, JSON.stringify({ a, imgs: used }));
    $("#saved").textContent = ok ? "Պահված է այս սարքում։ Կայքում կհայտնվի, երբ հրապարակես։" : "Այս սարքում տեղ չկա սևագիրը պահելու համար։ Մինչև հրապարակելը էջը մի փակիր։";
  };
  const later = () => { dirty = true; clearTimeout(timer); timer = setTimeout(keep, 500); };
  const drop = () => { gone = true; clearTimeout(timer); store.del("itm-d:" + id); };
  const showPic = () => $("#pick").innerHTML = a.image ? `<img src="${pic(a.image, imgs)}" alt="Ընտրված նկարը, սեղմիր փոխելու համար">` : "Ընտրել նկար";
  showPic();
  $("#ed").oninput = later;
  leave = keep;
  const add = async () => { const f = await pickImage(); if (!f) return; const p = imgPath(); imgs[p] = await shrink(f); return p; };
  $("#pick").onclick = () => add().then(p => { if (p) { a.image = p; showPic(); dirty = true; keep(); } }).catch(fail);
  // Facebook-ից կամ Word-ից եկած տեքստում պարբերությունները հաճախ մեկ տողով են բաժանված
  T.onpaste = e => {
    const t = (e.clipboardData.getData("text/plain") || "").replace(/\r\n?/g, "\n"); if (!/\n/.test(t)) return;
    e.preventDefault(); ins(/\n\s*\n/.test(t) ? t : t.replace(/\n+/g, "\n\n"));
  };
  const ins = t => { T.focus(); if (!document.execCommand("insertText", false, t)) T.setRangeText(t, T.selectionStart, T.selectionEnd, "end"); later(); };
  const block = t => { const b = T.value.slice(0, T.selectionStart), z = T.value.slice(T.selectionEnd); ins((!b || b.endsWith("\n\n") ? "" : b.endsWith("\n") ? "\n" : "\n\n") + t + (z.startsWith("\n\n") ? "" : z.startsWith("\n") ? "\n" : "\n\n")); };
  $("#tools").onclick = async e => {
    const k = e.target.dataset.t; if (!k) return; const s = T.value.slice(T.selectionStart, T.selectionEnd).trim();
    if (k === "b") ins(`**${s || "թավ տեքստ"}**`);
    if (k === "h") block(`## ${s.replace(/\n+/g, " ") || "Ենթավերնագիր"}`);
    if (k === "q") block((s || "Մեջբերում").split(/\n+/).map(l => "> " + l).join("\n"));
    if (k === "l") block((s || "Առաջին կետ\nԵրկրորդ կետ").split(/\n+/).map(l => "- " + l).join("\n"));
    if (k === "a") { const from = T.selectionStart, to = T.selectionEnd, u = (prompt("Հղման հասցեն", "https://") || "").trim(); if (/^https?:\/\/[^\s)]+\.[^\s)]+$/.test(u)) { T.setSelectionRange(from, to); ins(`[${s || "հղման տեքստը"}](${u})`); } else if (u && u !== "https://") toast("Հղումը պետք է սկսվի https://-ով", true); }
    if (k === "i") { const at = T.selectionEnd; try { const p = await add(); if (p) { T.setSelectionRange(at, at); block(`![](${p})`); keep(); } } catch (x) { fail(x); } }
  };
  $("#see").onclick = () => {
    const pv = $("#pv"), on = pv.hidden; read();
    if (on) {
      let h = body(a.body); for (const [p, d] of [...uploadedView, ...Object.entries(imgs)]) h = h.split(`src="${p}"`).join(`src="${d}"`);
      pv.innerHTML = `${a.image ? `<img class="hero" src="${pic(a.image, imgs)}" alt="">` : ""}<span class="k b">${esc(a.kicker || "Հոդված")}</span><h1>${esc(a.title)}</h1><p class="dek">${esc(a.dek)}</p>${h}`;
    }
    pv.hidden = !on; $("#ed").hidden = on; $("#see").textContent = on ? "Խմբագրել" : "Նայել"; scrollTo(0, 0);
  };
  if ($("#drop")) $("#drop").onclick = () => { if (confirm("Չեղարկե՞մ չհրապարակված փոփոխությունները։")) { drop(); route(); } };
  if ($("#wipe")) $("#wipe").onclick = () => { if (confirm("Ջնջե՞մ այս սևագիրը։")) { drop(); location.hash = "#/"; } };

  const run = async (btn, label, work, done) => {
    const all = app.querySelectorAll("button"), t = btn.textContent; all.forEach(b => b.disabled = true); btn.textContent = label;
    try { const sha = await work(); drop(); arts = null; done(sha); }
    catch (x) { fail(x); all.forEach(b => b.disabled = false); btn.textContent = t; }
  };
  const write = draft => commit(`${draft ? "Unpublish" : orig ? "Edit" : "Article"}: ${a.title}`.slice(0, 120), async h => {
    const others = await readArts(h), now = new Date().toISOString();
    a.slug = slug || a.slug && !others.some(o => o.slug === a.slug) && a.slug || slugOf(a.title, new Set(others.map(o => o.slug)));
    const { slug: _, ...rest } = a, data = { ...rest, title: a.title.replace(/\s+/g, " ").trim(), dek: a.dek.replace(/\s+/g, " ").trim(), imageAlt: a.imageAlt || a.title.trim(), created: a.created || now, updated: now, draft: !!draft, featured: a.featured && !draft };
    for (const k of Object.keys(data)) if (data[k] === "" || data[k] === false || data[k] == null) delete data[k];
    const out = [{ path: `articles/${a.slug}.json`, text: JSON.stringify(data, null, 1) + "\n" }];
    for (const [p, d] of Object.entries(imgs)) if (p === a.image || a.body.includes(p)) out.push({ path: p.slice(1), b64: d.split(",")[1] });
    if (data.featured) for (const { slug: s, featured, ...o } of others) if (featured && s !== a.slug) out.push({ path: `articles/${s}.json`, text: JSON.stringify(o, null, 1) + "\n" }); // գլխավորը մեկն է
    return out;
  });
  $("#go").onclick = () => {
    if (T.isConnected && !$("#ed").hidden) keep(); else read();
    if (!a.title.trim()) return toast("Գրիր վերնագիրը", true);
    if (!a.body.trim()) return toast("Գրիր տեքստը", true);
    if (!/^\d{4}-\d\d-\d\d$/.test(a.date)) return toast("Ընտրիր ամսաթիվը", true);
    if (!a.image && !confirm("Նկար չկա։ Հրապարակե՞մ առանց նկարի։")) return;
    store.set("itm-author", a.author);
    run($("#go"), "Ուղարկում եմ…", () => write(false), sha => { for (const [p, d] of Object.entries(imgs)) uploadedView.set(p, d); donePage(sha, `/hodvacner/${a.slug}/`); });
  };
  if ($("#hide")) $("#hide").onclick = () => { if (confirm("Հանե՞մ հոդվածը կայքից։ Այստեղ կմնա, կարող ես նորից հրապարակել։")) { read(); run($("#hide"), "Հանում եմ…", () => write(true), () => { location.hash = "#/"; toast("Մոտ մեկ րոպեից կայքում չի երևա"); }); } };
  if ($("#kill")) $("#kill").onclick = () => { if (confirm(`Ջնջե՞մ «${orig.title}» հոդվածը։ Այստեղից հետ բերել չի լինի։`)) run($("#kill"), "Ջնջում եմ…", () => commit(`Delete: ${orig.title}`.slice(0, 120), async h => { if (!h.files.some(f => f.path === `articles/${slug}.json`)) throw Error("Հոդվածն արդեն ջնջված է"); return [{ path: `articles/${slug}.json`, del: true }]; }), () => { location.hash = "#/"; toast("Ջնջված է։ Մոտ մեկ րոպեից կայքում չի երևա"); }); };
}

async function donePage(sha, link) {
  history.replaceState(null, "", "#/done"); scrollTo(0, 0);
  const full = "https://itesmedia.am" + link;
  app.innerHTML = `<div class="top"><h1 id="dh">Հրապարակվում է…</h1></div><p id="dt">Սովորաբար մեկ րոպե է տևում։ Կարող ես փակել էջը, ինքը կշարունակի։</p><p id="dl"></p><p><a class="btn" href="#/">Ցանկ</a></p>`;
  const live = await waitLive(sha); if (!$("#dh")) return;
  $("#dh").textContent = live ? "Կայքում է" : "Ուղարկված է";
  $("#dt").textContent = live ? "Հոդվածը բաց է բոլորի համար։" : "Կայքը սովորականից դանդաղ է թարմանում։ Մի քանի րոպեից բացիր հղումը։";
  $("#dl").innerHTML = `<a class="btn main" href="${link}" target="_blank" rel="noopener">Բացել հոդվածը</a> <button class="btn" id="sh">Կիսվել</button>`;
  $("#sh").onclick = () => navigator.share ? navigator.share({ url: full }).catch(() => {}) : navigator.clipboard.writeText(full).then(() => toast("Հղումը պատճենված է"), () => prompt("Պատճենիր հղումը", full));
}

async function newsPage() {
  shell("n");
  app.innerHTML = `<div class="top"><h1>Լրահոս</h1><a class="btn main" href="#/news/new">Նոր լուր</a></div><p>Լուրերն ինքնաշխատ ավելանում են։ Այստեղ կարող ես ուղղել կամ թաքցնել։</p><div id="l"><p class="wait">Բեռնվում է…</p></div>`;
  news = newsIn(await readContent(await head())).list;
  const draw = () => { if ($("#l") && location.hash === "#/news") $("#l").innerHTML = news.map((n, i) => `<div class="row n${n.hidden ? " off" : ""}"><div><strong>${esc(n.title)}</strong><small>${n.hidden ? `<span class="tag">Թաքցված</span>, ` : ""}${esc(n.source)}${n.source ? ", " : ""}${esc(n.date)}</small></div><div class="act"><a class="btn" href="#/news/${i}">Ուղղել</a><button class="btn" data-i="${i}">${n.hidden ? "Ցույց տալ" : "Թաքցնել"}</button></div></div>`).join(""); };
  draw();
  $("#l").onclick = async e => {
    const i = e.target.dataset.i; if (i == null) return; const n = news[i], next = { ...n, hidden: !n.hidden };
    app.querySelectorAll("button").forEach(b => b.disabled = true); e.target.textContent = "Սպասիր…";
    try { await saveNews(`News: ${next.hidden ? "hide" : "show"}`, n, next); news[i] = next; toast("Պահված է։ Մոտ մեկ րոպեից կերևա կայքում"); } catch (x) { fail(x); }
    draw();
  };
}
async function newsEdit(i) {
  shell("n"); if (!news && i !== "new") news = newsIn(await readContent(await head())).list;
  const old = i === "new" ? null : news[i]; if (!old && i !== "new") { location.hash = "#/news"; return; }
  const n = old || { date: today(), title: "", text: "", source: "", url: "" };
  app.innerHTML = `<div class="top"><h1>${old ? "Ուղղել լուրը" : "Նոր լուր"}</h1><a class="btn" href="#/news">Ցանկ</a></div><form id="f">
  <label for="t">Վերնագիր</label><textarea id="t" rows="2" required>${esc(n.title)}</textarea>
  <label for="x">Տեքստ <small>1-2 նախադասություն</small></label><textarea id="x" rows="5" required>${esc(n.text)}</textarea>
  <div class="two"><div><label for="s">Աղբյուր <small>օրինակ՝ azatutyun.am</small></label><input type="text" id="s" value="${esc(n.source)}"></div><div><label for="u">Աղբյուրի հղում</label><input type="url" id="u" value="${esc(n.url)}"></div></div>
  <p style="margin-top:24px"><button class="btn main">${old ? "Պահպանել" : "Հրապարակել"}</button></p></form>`;
  $("#f").onsubmit = async e => {
    e.preventDefault(); const b = $("#f button"), t = b.textContent; b.disabled = true; b.textContent = "Ուղարկում եմ…";
    const next = { ...n, title: $("#t").value, text: $("#x").value, source: $("#s").value, url: $("#u").value };
    try { await saveNews(old ? "News: edit" : "News: add", old, next); news = null; location.hash = "#/news"; toast("Պահված է։ Մոտ մեկ րոպեից կերևա կայքում"); }
    catch (x) { fail(x); b.disabled = false; b.textContent = t; }
  };
}

async function route() {
  if (leave) leave(); leave = null;
  if (!token) return login();
  const p = location.hash.replace(/^#\/?/, ""); scrollTo(0, 0);
  if (p === "done") return;
  try {
    if (p === "new") return void location.replace(`#/new-${Date.now().toString(36)}`);
    if (p === "news") await newsPage();
    else if (p.startsWith("news/")) await newsEdit(p.slice(5));
    else if (p.startsWith("new-") || p.startsWith("a/")) await editPage(p);
    else await listPage();
  } catch (e) {
    if (e.status === 401) { token = ""; store.del("itm-key"); return login("Բանալին այլևս չի գործում։ Ստեղծիր նորը։ Սևագրերդ պահված են։"); }
    console.error(e); app.innerHTML = `<div class="note err" role="alert"><p>${esc(e.message)}</p><button class="btn" id="re">Փորձել նորից</button></div>`; $("#re").onclick = route;
  }
}
addEventListener("hashchange", route); addEventListener("pagehide", () => leave && leave()); route();
