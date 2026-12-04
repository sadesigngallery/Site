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
  const msg = state === "wrong" ? `<p class="m err">Incorrect password<br><span>رمز درست نیست</span></p>`
    : state === "unset" ? `<p class="m err">The members' area is not open yet.<br><span>بخش اعضا هنوز باز نشده است.</span></p>` : "";
  const html = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Sa Editions · Members</title><link rel="icon" href="/favicon.ico">
<style>
:root{color-scheme:light}*{box-sizing:border-box}html,body{margin:0;height:100%;background:#fff;color:#111;font-family:"IBM Plex Sans",-apple-system,"Helvetica Neue",Arial,sans-serif}
main{min-height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:48px 20px;text-align:center}
img{width:132px;height:auto;margin-bottom:34px}
h1{font-weight:300;font-size:13px;letter-spacing:.32em;text-transform:uppercase;margin:0 0 6px}
.fa{font-family:Vazirmatn,Tahoma,sans-serif;font-size:14px;color:#777;margin:0 0 34px}
form{display:flex;flex-direction:column;gap:12px;width:min(300px,100%)}
input{font:inherit;font-size:16px;padding:13px 14px;border:1px solid #cfcfcf;border-radius:0;text-align:center;letter-spacing:.08em;outline:none;background:#fff}
input:focus{border-color:#111}
button{font:inherit;font-size:11px;font-weight:500;letter-spacing:.26em;text-transform:uppercase;padding:15px;border:0;background:#111;color:#fff;cursor:pointer}
.m{font-size:12px;line-height:1.7;margin:0 0 18px}.err{color:#a3271f}.m span{font-family:Vazirmatn,Tahoma,sans-serif}
a.back{margin-top:42px;font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:#888;text-decoration:none}
</style></head><body><main>
<img src="/sa-logo.png" alt="Sa Editions">
<h1>Private Collections</h1><p class="fa">کالکشن‌های خصوصی</p>${msg}
<form method="post" action="/members/login"><input type="password" name="password" placeholder="Password · رمز" autocomplete="current-password" autofocus required>
<button type="submit">Enter</button></form>
<a class="back" href="/">sa-editions.com</a>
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
