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
  const msg = state === "wrong" ? `<p class="m">That password is not correct.</p>`
    : state === "unset" ? `<p class="m">The collections are not open yet.</p>` : "";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><title>Alireza Emtiaz &amp; Saqar Khakdan · Private Collections</title><link rel="icon" href="data:,">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans:wght@200;300;400&display=swap">
<style>
:root{color-scheme:dark;--ink:#f3f3f1;--dim:#8d8d8a}
*{box-sizing:border-box}
html,body{margin:0;height:100%;background:#000;color:var(--ink);font-family:"IBM Plex Sans",-apple-system,"Helvetica Neue",Arial,sans-serif;-webkit-font-smoothing:antialiased}
body{overflow:hidden}
.aura{position:fixed;inset:-20%;pointer-events:none;filter:blur(70px);opacity:.55}
.aura i{position:absolute;border-radius:50%;mix-blend-mode:screen}
.aura i:nth-child(1){width:46vmax;height:34vmax;left:18%;top:30%;background:radial-gradient(closest-side,#3f6fb5,transparent);animation:d1 26s ease-in-out infinite alternate}
.aura i:nth-child(2){width:38vmax;height:40vmax;left:48%;top:22%;background:radial-gradient(closest-side,#2f8f7f,transparent);animation:d2 31s ease-in-out infinite alternate}
.aura i:nth-child(3){width:28vmax;height:22vmax;left:38%;top:52%;background:radial-gradient(closest-side,#b0703a,transparent);opacity:.5;animation:d3 37s ease-in-out infinite alternate}
@keyframes d1{to{transform:translate(14vmax,-6vmax) scale(1.18) rotate(18deg)}}
@keyframes d2{to{transform:translate(-16vmax,8vmax) scale(.86) rotate(-22deg)}}
@keyframes d3{to{transform:translate(8vmax,-10vmax) scale(1.3)}}
.grain{position:fixed;inset:0;pointer-events:none;opacity:.08;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E")}
main{position:relative;min-height:100%;display:grid;grid-template-rows:auto 1fr auto;padding:max(34px,env(safe-area-inset-top)) 28px max(30px,env(safe-area-inset-bottom))}
.names{display:flex;justify-content:center;gap:2.2em;font-size:12px;letter-spacing:.38em;text-transform:uppercase;font-weight:400;white-space:nowrap}
.mid{display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.kick{font-size:10px;letter-spacing:.5em;text-transform:uppercase;color:var(--dim);margin:0 0 26px;padding-left:.5em}
h1{margin:0;font-weight:200;font-size:clamp(52px,11vw,150px);line-height:.92;letter-spacing:-.02em}
h1 span{display:block}
h1 span+span{font-weight:300;font-style:italic;letter-spacing:-.035em;padding-left:.9em}
form{margin-top:clamp(44px,7vh,76px);display:flex;align-items:center;width:min(340px,100%);border-bottom:1px solid rgba(243,243,241,.45);transition:border-color .4s}
form:focus-within{border-color:var(--ink)}
input{flex:1;min-width:0;font:inherit;font-size:16px;font-weight:300;letter-spacing:.18em;padding:12px 4px;border:0;background:none;color:var(--ink);outline:none;text-align:left}
input::placeholder{color:var(--dim);letter-spacing:.32em;text-transform:uppercase;font-size:11px}
button{font:inherit;font-size:20px;font-weight:200;padding:6px 4px 6px 14px;border:0;background:none;color:var(--ink);cursor:pointer;transition:transform .4s}
button:hover{transform:translateX(5px)}
.m{margin:22px 0 0;font-size:12px;letter-spacing:.12em;color:#e3a593}
footer{display:flex;justify-content:center}
footer a{font-size:10px;letter-spacing:.24em;color:var(--dim);text-decoration:none;opacity:.8}
@media(max-width:560px){.names{flex-direction:column;align-items:center;gap:8px;font-size:10px;letter-spacing:.32em}h1 span+span{padding-left:.4em}}
@media(prefers-reduced-motion:reduce){.aura i{animation:none}}
</style></head><body>
<div class="aura" aria-hidden="true"><i></i><i></i><i></i></div><div class="grain" aria-hidden="true"></div>
<main>
<div class="names"><span>Alireza Emtiaz</span><span>&amp;</span><span>Saqar Khakdan</span></div>
<div class="mid">
<p class="kick">By invitation</p>
<h1><span>Private</span><span>Collections</span></h1>
<form method="post" action="/members/login"><input type="password" name="password" placeholder="Password" aria-label="Password" autocomplete="current-password" autofocus required><button type="submit" aria-label="Enter">&rarr;</button></form>
${msg}
</div>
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
