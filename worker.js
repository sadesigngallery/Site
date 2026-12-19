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
:root{color-scheme:dark;--ink:#e9e9e6;--dim:#6f6f6c}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;color:var(--ink);font-family:"IBM Plex Sans",-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
body{overflow:hidden}
.spot{position:fixed;left:50%;top:-30vh;width:120vmin;height:130vh;transform:translateX(-50%);pointer-events:none;background:radial-gradient(50% 60% at 50% 0%,rgba(255,255,255,.075),rgba(255,255,255,.02) 55%,transparent 75%);animation:in 3.2s ease-out both}
main{position:relative;min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:max(40px,env(safe-area-inset-top)) 28px max(36px,env(safe-area-inset-bottom));text-align:center}
.names{font-size:10px;letter-spacing:.46em;text-transform:uppercase;font-weight:400;padding-left:.46em;animation:in 1.8s .2s ease-out both}
.names b{font-weight:400;margin:0 1.4em}
.rule{width:1px;height:64px;background:linear-gradient(transparent,rgba(233,233,230,.5));margin:34px 0;animation:in 2s .6s ease-out both}
h1{margin:0;font-weight:200;font-size:13px;letter-spacing:.62em;text-transform:uppercase;padding-left:.62em;color:var(--ink);animation:in 2s .9s ease-out both}
form{margin-top:74px;display:flex;align-items:center;width:min(240px,100%);border-bottom:1px solid #2a2a29;transition:border-color .8s;animation:in 2s 1.3s ease-out both}
form:focus-within{border-color:#8a8a87}
input{flex:1;min-width:0;font:inherit;font-size:16px;font-weight:300;letter-spacing:.3em;padding:10px 0;border:0;background:none;color:var(--ink);outline:none;text-align:center}
input::placeholder{color:#4d4d4b;letter-spacing:.44em;text-transform:uppercase;font-size:9px}
button{position:absolute;width:1px;height:1px;opacity:0;pointer-events:none}
.m{margin:24px 0 0;font-size:10px;letter-spacing:.3em;text-transform:uppercase;color:#9a6a5e}
footer{position:fixed;left:0;right:0;bottom:max(26px,env(safe-area-inset-bottom));text-align:center}
footer a{font-size:9px;letter-spacing:.34em;color:#4d4d4b;text-decoration:none;transition:color .6s}
footer a:hover{color:var(--dim)}
@keyframes in{from{opacity:0}}
@media(max-width:560px){.names b{display:block;margin:10px 0}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<div class="spot" aria-hidden="true"></div>
<main>
<div class="names">Alireza Emtiaz<b>&amp;</b>Saqar Khakdan</div>
<div class="rule" aria-hidden="true"></div>
<h1>Private Collections</h1>
<form method="post" action="/members/login"><input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" autofocus required><button type="submit" tabindex="-1">Enter</button></form>
${msg}
</main>
<footer><a href="/">sa-editions.com</a></footer>
</main></body></html>`;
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
