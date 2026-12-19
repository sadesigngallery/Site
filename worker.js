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
.wrap{display:grid;grid-template-columns:1fr 1fr;min-height:100%}
.art{position:relative;display:flex;align-items:center;justify-content:center;padding:8vh 6vw;border-right:1px solid #141414;overflow:hidden}
.art img{width:min(78%,520px);height:auto;display:block;-webkit-mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 6%,#000 90%,transparent);-webkit-mask-composite:source-in;mask-image:linear-gradient(90deg,transparent,#000 6%,#000 94%,transparent),linear-gradient(transparent,#000 6%,#000 90%,transparent);mask-composite:intersect;animation:in 2.4s ease-out both}
.art figcaption{position:absolute;left:34px;bottom:30px;font-size:9px;letter-spacing:.34em;text-transform:uppercase;color:#4f4f4c;animation:in 2s 1s ease-out both}
.side{position:relative;display:flex;flex-direction:column;justify-content:center;padding:10vh 7vw}
.names{margin:0;font-weight:200;font-size:clamp(26px,3vw,44px);line-height:1.18;letter-spacing:.06em;color:var(--ink);animation:in 1.8s .3s ease-out both}
.names span{display:block}
.names em{display:block;font-style:normal;font-size:.5em;color:var(--dim);margin:.35em 0}
.kick{margin:34px 0 0;font-size:10px;letter-spacing:.46em;text-transform:uppercase;color:var(--dim);animation:in 1.8s .6s ease-out both}
form{margin-top:58px;display:flex;align-items:center;width:min(300px,100%);border-bottom:1px solid #2c2c2a;transition:border-color .8s;animation:in 1.8s .9s ease-out both}
form:focus-within{border-color:#8f8f8b}
input{flex:1;min-width:0;font:inherit;font-size:16px;font-weight:300;letter-spacing:.3em;padding:11px 0;border:0;background:none;color:var(--ink);outline:none}
input::placeholder{color:#4f4f4c;letter-spacing:.44em;text-transform:uppercase;font-size:9px}
button{font:inherit;font-size:9px;letter-spacing:.4em;text-transform:uppercase;padding:11px 0 11px 16px;border:0;background:none;color:var(--dim);cursor:pointer;transition:color .5s}
button:hover{color:var(--ink)}
.m{margin:20px 0 0;font-size:9px;letter-spacing:.34em;text-transform:uppercase;color:#9a6a5e}
.foot{position:absolute;right:34px;bottom:30px;font-size:9px;letter-spacing:.3em;color:#4f4f4c;text-decoration:none;transition:color .6s}
.foot:hover{color:var(--dim)}
@keyframes in{from{opacity:0}}
@media(max-width:760px){.wrap{grid-template-columns:1fr;grid-template-rows:auto 1fr}.art{border-right:0;border-bottom:1px solid #141414;padding:9vh 10vw 7vh}.art img{width:min(70%,340px)}.art figcaption{left:24px;bottom:18px}.side{padding:44px 28px 90px}.foot{right:auto;left:28px;bottom:28px}}
@media(prefers-reduced-motion:reduce){*{animation:none!important}}
</style></head><body>
<div class="wrap">
<figure class="art" style="margin:0"><img src="/pc/entry.webp" alt="Love Seat, White"><figcaption>Love Seat &middot; White</figcaption></figure>
<section class="side">
<h1 class="names"><span>Alireza Emtiaz</span><em>&amp;</em><span>Saqar Khakdan</span></h1>
<p class="kick">Private Collections</p>
<form method="post" action="/members/login"><input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" autofocus required><button type="submit">Enter</button></form>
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
