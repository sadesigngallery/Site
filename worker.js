// sa-editions.com: everything is static (public/), except /members, the private collections
// (Love Collection, Future Fossils). Those paths run this Worker first (wrangler.jsonc
// assets.run_worker_first), which asks for the members' password before serving anything.
//
// The password is never in this repository: it is the Worker secret MEMBERS_PASSWORD, set by
// the owner in the Cloudflare dashboard (Workers & Pages > site > Settings > Variables and Secrets).
// A device that entered it keeps a cookie (an HMAC of the password, so changing the password signs
// every device out). The cookie is renewed on each visit, so a device stays signed in.

const COOKIE = "sa_members";
const KEEP = 400 * 24 * 3600; // browsers cap cookies at about 400 days; renewed on every visit

const enc = new TextEncoder();
async function tokenOf(password) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode("sa-editions-members-v1"));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
function same(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}
function cookieOf(req) {
  const c = (req.headers.get("Cookie") || "").split(/;\s*/).find((x) => x.startsWith(COOKIE + "="));
  return c ? c.slice(COOKIE.length + 1) : "";
}
const setCookie = (t) => `${COOKIE}=${t}; Path=/; Max-Age=${KEEP}; HttpOnly; Secure; SameSite=Lax`;

function loginPage(state) {
  const msg = state === "wrong" ? `<p class="m">Incorrect password</p>`
    : state === "unset" ? `<p class="m">Not open yet</p>` : "";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>Alireza Emtiaz &amp; Saqar Khakdan · Private Collections</title><link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@200;300;400&display=swap">
<style>
:root{color-scheme:dark;--ink:#d8d8d3;--dim:#6f6f6b}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;color:var(--ink);font-family:"IBM Plex Sans",-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);min-height:100%;overflow-x:hidden}
.art{position:relative;order:2;min-height:100vh;overflow:hidden;background:#000}
.art img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:grayscale(1) contrast(1.08) brightness(.82);transform:scale(1.04);animation:art 3.4s ease-out both}
.art::after{content:"";position:absolute;inset:0;background:linear-gradient(270deg,transparent 70%,rgba(0,0,0,.6));pointer-events:none}
@keyframes art{from{opacity:0;transform:scale(1.1)}}
.side{position:relative;order:1;display:flex;flex-direction:column;justify-content:center;padding:12vh 6vw 12vh 8vw}
.names{margin:0;font-weight:200;font-size:clamp(28px,3.2vw,50px);line-height:1.12;letter-spacing:.04em;color:var(--ink);animation:in 2s .5s ease-out both}
.names span{display:block}
.names em{display:block;font-style:normal;font-weight:200;font-size:.42em;color:var(--dim);margin:.5em 0 .45em .1em}
.rule{width:44px;height:1px;background:#3a3a38;margin:40px 0 22px;animation:in 2s .8s ease-out both}
.kick{margin:0;font-size:10px;letter-spacing:.46em;text-transform:uppercase;color:var(--dim);animation:in 2s .9s ease-out both}
form{margin-top:64px;display:flex;flex-direction:column;align-items:flex-start;width:min(290px,100%);animation:in 2s 1.2s ease-out both}
input{width:100%;font:inherit;font-size:16px;font-weight:300;letter-spacing:.3em;padding:11px 0;border:0;border-bottom:1px solid #2c2c2a;background:none;color:var(--ink);outline:none;transition:border-color .8s}
input:focus{border-color:#8f8f8b}
input::placeholder{color:#4f4f4c;letter-spacing:.44em;text-transform:uppercase;font-size:9px}
button{display:flex;align-items:center;gap:10px;font:inherit;font-size:10px;font-weight:500;letter-spacing:.34em;text-transform:uppercase;padding:20px 0 4px;border:0;background:none;color:var(--ink);cursor:pointer;transition:color .5s}
button svg{width:22px;height:10px;transition:transform .5s cubic-bezier(.2,.7,.2,1)}
button:hover{color:#fff}button:hover svg{transform:translateX(5px)}
.m{margin:20px 0 0;font-size:9px;letter-spacing:.34em;text-transform:uppercase;color:#9a6a5e}
.foot{position:absolute;left:8vw;bottom:30px;font-size:9px;letter-spacing:.3em;color:#3f3f3d;text-decoration:none;transition:color .6s}
.foot:hover{color:var(--dim)}
.dots{position:fixed;left:34px;top:34px;z-index:5;width:30px;height:44px;padding:0;border:0;background:none;color:var(--ink);cursor:pointer;animation:in 1.6s ease-out both}
.dots svg{width:14px;height:22px;display:block;margin:auto}
.menu{position:fixed;inset:0;z-index:4;background:#000;display:flex;flex-direction:column;justify-content:center;padding:0 8vw;opacity:0;pointer-events:none;transition:opacity .6s}
.menu.on{opacity:1;pointer-events:auto}
.menu a{display:block;width:max-content;margin:10px 0;font-size:clamp(20px,2.4vw,30px);font-weight:200;letter-spacing:.04em;color:var(--ink);text-decoration:none;transition:color .4s}
.menu a:hover{color:#fff}
.menu a.sa{margin-top:38px;font-size:12px;letter-spacing:.3em;color:var(--dim)}
@media(max-width:760px){.dots{left:16px;top:20px}}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
@media(max-width:760px){.side{padding:10vh 18px 80px 22px}.names{font-size:clamp(19px,5.6vw,26px)}.names em{margin:.4em 0 .35em}.rule{margin:24px 0 16px;width:32px}.kick{font-size:8px;letter-spacing:.34em}form{margin-top:38px}.names span{white-space:nowrap}.m{font-size:8px}.foot{left:22px;bottom:24px;font-size:8px}.art::after{background:linear-gradient(270deg,transparent 75%,rgba(0,0,0,.5))}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<button class="dots" type="button" aria-label="Menu" aria-expanded="false" onclick="var m=document.getElementById('mn'),o=m.classList.toggle('on');this.setAttribute('aria-expanded',o)"><svg viewBox="0 0 30 44" fill="currentColor"><circle cx="15" cy="7" r="4.05"/><circle cx="15" cy="22" r="4.05"/><circle cx="15" cy="37" r="4.05"/></svg></button>
<nav class="menu" id="mn" aria-label="Menu"><a href="/members">Love Collection</a><a href="/members">Future Fossils Collection</a><a href="/members#/about">About</a><a href="/#/contact">Contact</a><a class="sa" href="/">Sa Editions &#8599;</a></nav>
<div class="wrap">
<div class="art" aria-hidden="true"><img src="/pc/entry.webp" alt=""></div>
<section class="side">
<h1 class="names"><span>Alireza Emtiaz</span><em>&amp;</em><span>Saqar Khakdan</span></h1>
<div class="rule" aria-hidden="true"></div>
<p class="kick">Private Collections</p>
<form method="post" action="/members/login"><input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" autofocus required><button type="submit">Enter<svg viewBox="0 0 22 10" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M0 5h20M16 1l4 4-4 4"/></svg></button></form>
${msg}
<a class="foot" href="/">sa-editions.com</a>
</section>
</div>
</body></html>`;
  return new Response(html, {
    status: state === "unset" ? 503 : 401,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store", "X-Robots-Tag": "noindex" },
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const p = url.pathname;
    const members = p === "/members" || p === "/members.html" || p.startsWith("/members/");
    if (!members) return env.ASSETS.fetch(req);

    const password = env.MEMBERS_PASSWORD;
    if (!password) return loginPage("unset");
    const want = await tokenOf(password);

    if (p === "/members/login") {
      if (req.method === "POST") {
        const form = await req.formData().catch(() => null);
        const got = form ? String(form.get("password") || "") : "";
        if (got && same(await tokenOf(got), want)) {
          return new Response(null, { status: 303, headers: { Location: "/members", "Set-Cookie": setCookie(want), "Cache-Control": "no-store" } });
        }
        return loginPage("wrong");
      }
      return Response.redirect(new URL("/members", url), 303);
    }

    if (!same(cookieOf(req), want)) return loginPage("");

    const res = await env.ASSETS.fetch(req);
    const h = new Headers(res.headers);
    h.set("Cache-Control", "private, no-store");
    h.set("X-Robots-Tag", "noindex");
    if (p === "/members" || p === "/members.html") h.append("Set-Cookie", setCookie(want)); // stay signed in
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  },
};
