// sa-editions.com: everything is static (public/), except /members, the private collections
// (Love Collection, Future Fossils). Those paths run this Worker first (wrangler.jsonc
// assets.run_worker_first), which asks for the members' password before serving anything.
//
// The password is never in this repository: it is the Worker secret MEMBERS_PASSWORD, set by
// the owner in the Cloudflare dashboard (Workers & Pages > site > Settings > Variables and Secrets).
// Entering it sets a session cookie (an HMAC of the password). Leaving the private collections
// signs the visitor out, so the password is asked for again on every return.

const COOKIE = "sa_members";
// sa-editions.com/EMTIAZ-KHAKDAN is a second address for the private collections: same page, same password,
// and the address bar keeps the name (any letter case, with or without a closing slash).
const ALIAS = "/EMTIAZ-KHAKDAN";
const isAlias = (p) => p.replace(/\/+$/, "").toLowerCase() === ALIAS.toLowerCase();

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
// Session cookie: no Max-Age, so it ends with the browser session. Reloading the private pages
// keeps the visitor in; landing on the main site calls /members/logout, so coming back from
// the main site asks for the password again.
const setCookie = (t) => `${COOKIE}=${t}; Path=/; HttpOnly; Secure; SameSite=Lax`;
const clearCookie = `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax`;

function loginPage(state, next) {
  const msg = state === "wrong" ? `<p class="m">Incorrect password</p>`
    : state === "unset" ? `<p class="m">Not open yet</p>` : "";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>Alireza Emtiaz &amp; Saqar Khakdan · Private Collections</title><link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@200;300;400&display=swap">
<style>
:root{color-scheme:dark;--ink:#d8d8d3;--dim:#6f6f6b}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;color:var(--ink);font-family:"IBM Plex Sans",-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
.wrap{display:flex;align-items:center;justify-content:center;min-height:100%;overflow-x:hidden}
.side{position:relative;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:16vh 28px}
.names{margin:0;font-weight:200;font-size:clamp(28px,3.2vw,50px);line-height:1.12;letter-spacing:.04em;color:var(--ink);animation:in 2s .5s ease-out both}
.names span{display:block}
.names em{display:block;font-style:normal;font-weight:200;font-size:.42em;color:var(--dim);margin:.5em 0 .45em}
.rule{width:44px;height:1px;background:#3a3a38;margin:40px 0 22px;animation:in 2s .8s ease-out both}
.kick{margin:0;font-size:10px;letter-spacing:.46em;text-transform:uppercase;color:var(--dim);animation:in 2s .9s ease-out both}
form{margin-top:64px;display:flex;flex-direction:column;align-items:center;width:min(290px,100%);animation:in 2s 1.2s ease-out both}
input{width:100%;text-align:center;font:inherit;font-size:16px;font-weight:300;letter-spacing:.3em;padding:11px 0;border:0;border-bottom:1px solid #2c2c2a;background:none;color:var(--ink);outline:none;transition:border-color .8s}
input:focus{border-color:#8f8f8b}
form.busy input{background:#1C6159;border-color:#1C6159;color:#fff}
input{transition:border-color .8s,background-color .35s,color .35s}
input::placeholder{color:#4f4f4c;letter-spacing:.44em;text-transform:uppercase;font-size:9px}
form button{display:flex;align-items:center;gap:10px;font:inherit;font-size:10px;font-weight:500;letter-spacing:.34em;text-transform:uppercase;padding:20px 0 4px;border:0;background:none;color:var(--ink);cursor:pointer;transition:color .5s}
form button svg{width:22px;height:10px;transition:transform .5s cubic-bezier(.2,.7,.2,1)}
form button:hover{color:#fff}form button:hover svg{transform:translateX(5px)}
.m{margin:20px 0 0;font-size:9px;letter-spacing:.34em;text-transform:uppercase;color:#9a6a5e}
.foot{position:fixed;left:0;right:0;width:max-content;margin:auto;bottom:26px;font-size:9px;letter-spacing:.3em;color:#3f3f3d;text-decoration:none;transition:color .6s}
.foot:hover{color:var(--dim)}
.dots{position:fixed;left:0;right:0;bottom:64px;margin:0 auto;z-index:5;width:56px;height:56px;padding:0;border:0;background:none;color:var(--ink);cursor:pointer;display:flex;align-items:center;justify-content:center;animation:in 1.6s 1.4s ease-out both}
.dots svg{width:26px;height:36px;display:block;overflow:visible}
.dots circle{transform-box:fill-box;transform-origin:center;transition:transform .55s cubic-bezier(.2,.8,.2,1);animation:dot 2.4s ease-in-out infinite}
.dots circle:nth-child(2){animation-delay:.3s}.dots circle:nth-child(3){animation-delay:.6s}
@keyframes dot{0%,60%,100%{opacity:.35}30%{opacity:1}}
.dots:hover circle{animation-play-state:paused;opacity:1}
.dots[aria-expanded=true] circle{animation:none;opacity:1}
.dots[aria-expanded=true] circle:nth-child(1){transform:translateY(15px)}.dots[aria-expanded=true] circle:nth-child(3){transform:translateY(-15px)}
.menu{position:fixed;inset:0;z-index:4;background:#000;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 8vw;text-align:center;opacity:0;pointer-events:none;transition:opacity .6s}
.menu.on{opacity:1;pointer-events:auto}
.menu a{display:block;width:max-content;margin:10px auto;font-size:clamp(20px,2.4vw,30px);font-weight:200;letter-spacing:.04em;color:var(--ink);text-decoration:none;transition:color .4s}
.menu a:hover{color:#fff}
.menu a.sa{margin-top:38px;font-size:12px;letter-spacing:.3em;color:var(--dim)}
@keyframes in{from{opacity:0;transform:translateY(6px)}}
@media(max-width:760px){.side{padding:14vh 24px}.names{font-size:clamp(24px,7vw,32px)}.kick{letter-spacing:.38em}form{margin-top:46px}.dots{bottom:58px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<button class="dots" type="button" aria-label="Menu" aria-expanded="false" onclick="var m=document.getElementById('mn'),o=m.classList.toggle('on');this.setAttribute('aria-expanded',o)"><svg viewBox="0 0 30 44" fill="currentColor"><circle cx="15" cy="7" r="4.05"/><circle cx="15" cy="22" r="4.05"/><circle cx="15" cy="37" r="4.05"/></svg></button>
<nav class="menu" id="mn" aria-label="Menu"><a href="/members">Love Collection</a><a href="/members">Future Fossils Collection</a><a href="/members#/about">About</a><a href="/#/contact">Contact</a><a class="sa" href="/">Sa Editions &#8599;</a></nav>
<div class="wrap">
<section class="side">
<h1 class="names"><span>Alireza Emtiaz</span><em>&amp;</em><span>Saqar Khakdan</span></h1>
<div class="rule" aria-hidden="true"></div>
<p class="kick">Private Collections</p>
<form method="post" action="/members/login" onsubmit="this.classList.add('busy')">${next ? `<input type="hidden" name="next" value="${ALIAS}">` : ""}<input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" autofocus required><button type="submit">Enter<svg viewBox="0 0 22 10" fill="none" stroke="currentColor" stroke-width="1.2" aria-hidden="true"><path d="M0 5h20M16 1l4 4-4 4"/></svg></button></form>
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
    const alias = isAlias(p);
    const members = alias || p === "/members" || p === "/members.html" || p.startsWith("/members/");
    if (!members) return env.ASSETS.fetch(req);

    const password = env.MEMBERS_PASSWORD;
    if (!password) return loginPage("unset", alias);
    const want = await tokenOf(password);

    if (p === "/members/logout") {
      return new Response(null, { status: 204, headers: { "Set-Cookie": clearCookie, "Cache-Control": "no-store" } });
    }

    if (p === "/members/login") {
      if (req.method === "POST") {
        const form = await req.formData().catch(() => null);
        const got = form ? String(form.get("password") || "") : "";
        if (got && same(await tokenOf(got), want)) {
          const back = form && isAlias(String(form.get("next") || "")) ? ALIAS : "/members";
          return new Response(null, { status: 303, headers: { Location: back, "Set-Cookie": setCookie(want), "Cache-Control": "no-store" } });
        }
        return loginPage("wrong", form && isAlias(String(form.get("next") || "")));
      }
      return Response.redirect(new URL("/members", url), 303);
    }

    if (!same(cookieOf(req), want)) return loginPage("", alias);

    const res = await env.ASSETS.fetch(alias ? new Request(new URL("/members", url), req) : req);
    const h = new Headers(res.headers);
    h.set("Cache-Control", "private, no-store");
    h.set("X-Robots-Tag", "noindex");
    if (alias || p === "/members" || p === "/members.html") h.append("Set-Cookie", setCookie(want)); // stay signed in
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: h });
  },
};
