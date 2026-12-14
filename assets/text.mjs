// Ընդհանուր կոդ՝ կայքի հավաքման (tools/build.mjs) և ադմինկայի (assets/admin.mjs) համար
export const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
export const ytId = u => (String(u || "").match(/(?:v=|youtu\.be\/|embed\/|live\/|shorts\/|^)([\w-]{11})(?:[?&#/]|$)/) || [])[1];
export const url = u => /^(https?:\/\/|\/(?!\/))/i.test(u) ? esc(u) : "#";

// տեքստի պարզ ձևավորում՝ ## ենթավերնագիր, > մեջբերում, - ցանկ, **թավ**, [տեքստ](հղում), ![նկարագիր](նկար)
export const inline = s => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => `<a href="${url(u.replace(/&amp;/g, "&"))}"${/^http/.test(u) ? ' target="_blank" rel="noopener"' : ""}>${t}</a>`);
export const body = t => String(t || "").replace(/\r/g, "").replace(/!\[[^\]\n]*\]\([^\s)]+\)|^##\s+.+$/gm, "\n\n$&\n\n").split(/\n\s*\n/).map(b => b.trim()).filter(Boolean).map(b => {
  let m;
  if ((m = b.match(/^##\s+(.+)$/))) return `<h2 class="b">${inline(m[1])}</h2>`;
  if ((m = b.match(/^!\[([^\]]*)\]\((\S+)\)$/))) return `<figure><img src="${url(m[2])}" alt="${esc(m[1])}" loading="lazy">${m[1] ? `<figcaption>${esc(m[1])}</figcaption>` : ""}</figure>`;
  if (/^>/.test(b)) return `<blockquote><p>${b.split("\n").map(l => inline(l.replace(/^>\s?/, ""))).join("<br>")}</p></blockquote>`;
  if (b.split("\n").every(l => /^-\s/.test(l))) return `<ul>${b.split("\n").map(l => `<li>${inline(l.slice(2))}</li>`).join("")}</ul>`;
  return `<p>${b.split("\n").map(inline).join("<br>")}</p>`;
}).join("\n");
