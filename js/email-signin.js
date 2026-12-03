/* The sign-in window, opened by any .js-signin-open (or older .js-email-signin) element: "Continue
   with Google" (the usual Google redirect) or "Continue with email" (passwordless).
   Email: Step 1 sends a one-time link + code to the address; step 2 accepts the code (for when the
   email is opened on another device, or a mail filter breaks the link). Google sign-in is untouched. */
(function () {
  const Auth = window.SciCoProofAuth;
  if (!Auth) return;
  const RESEND_SECONDS = 60;
  let dlg = null, email = "", timer = null;

  const css = `
  .esi{position:fixed;inset:0;margin:auto;height:fit-content;max-height:calc(100vh - 32px);overflow:auto;
       border:1px solid var(--border,#e3d4b4);border-radius:16px;padding:0;max-width:min(420px,calc(100vw - 32px));
       width:100%;background:var(--surface,#fffdf8);color:var(--text,#2c2416);box-shadow:0 8px 24px -12px rgba(44,36,22,.25)}
  .esi::backdrop{background:rgba(44,36,22,.35)}
  .esi__body{padding:24px;position:relative}
  .esi h2{font-family:"Cutive Mono",monospace;font-size:1.25rem;margin:0 0 6px}
  .esi p{font-family:"Lora",Georgia,serif;font-size:.95rem;line-height:1.5;margin:0 0 14px;color:var(--muted,#6f6452)}
  .esi label{display:block;font-family:"Cutive Mono",monospace;font-size:.85rem;margin:0 0 6px}
  .esi input{width:100%;box-sizing:border-box;font:inherit;font-size:1rem;padding:10px 12px;border-radius:10px;
       border:1px solid var(--border,#e3d4b4);background:#fff;color:inherit;margin:0 0 12px}
  .esi input:focus{outline:2px solid var(--accent,#5576a6);outline-offset:1px}
  .esi input.esi__code{letter-spacing:.35em;font-family:"Cutive Mono",monospace;text-align:center;font-size:1.3rem}
  .esi__row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
  .esi__row .btn{flex:1 1 auto;padding:12px 18px;font-size:.95rem;line-height:1.2;min-height:44px}
  .esi__link{background:none;border:0;padding:0;font:inherit;font-size:.85rem;color:var(--accent,#5576a6);
       text-decoration:underline;cursor:pointer}
  .esi__link[disabled]{color:var(--muted,#6f6452);text-decoration:none;cursor:default}
  .esi__msg{min-height:1.2em;font-size:.85rem;margin:8px 0 0;font-family:"Lora",Georgia,serif}
  .esi .esi__msg--err{color:var(--del-text,#b23a3a)} .esi .esi__msg--ok{color:var(--ins-text,#2f7a33)}
  .esi__close{position:absolute;z-index:2;top:10px;right:12px;padding:4px 8px;background:none;border:0;font-size:1.4rem;line-height:1;
       cursor:pointer;color:var(--muted,#6f6452)}
  .esi__body{text-align:left}
  .esi__logo{display:block;height:56px;width:auto;margin:4px auto 10px}
  .esi__step--email h2{text-align:center;margin-bottom:2px}
  .esi__lead{text-align:center;margin-bottom:18px!important}
  .esi__google,.esi__emailbtn{display:flex;width:100%;align-items:center;justify-content:center;gap:10px;
       min-height:46px;padding:10px 16px;border-radius:10px;font:600 .98rem/1.2 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
       cursor:pointer;box-sizing:border-box}
  .esi__google{background:#fff;color:#1f1f1f;border:1px solid #c9c2b3}
  .esi__google:hover{background:#f7f4ee;border-color:#a99f8b}
  .esi__emailbtn{background:#F9C7C7;color:#B33A3B;border:1px solid #F9C7C7}
  .esi__emailbtn:hover{background:#f5b5b5}
  .esi__google:focus-visible,.esi__emailbtn:focus-visible{outline:2px solid var(--accent,#5576a6);outline-offset:2px}
  .esi__google[disabled],.esi__emailbtn[disabled]{opacity:.6;cursor:default}
  .esi__or{display:flex;align-items:center;gap:12px;margin:16px 0 14px;color:var(--muted,#6f6452);
       font-family:"Cutive Mono",monospace;font-size:.85rem}
  .esi__or::before,.esi__or::after{content:"";flex:1;height:1px;background:var(--border,#e3d4b4)}
  .esi .esi__fine{font-size:.8rem;line-height:1.45;margin:10px 0 0;text-align:center}
  .esi .esi__fine a{color:var(--accent,#5576a6)}
  .esi-alt{display:block;margin-top:12px;font-size:.9rem}
  .hero__actions + .esi-alt{margin:-1.4rem 0 2rem}
  .esi-alt button{background:none;border:0;padding:0;font:inherit;color:var(--muted,#6f6452);text-decoration:underline;cursor:pointer}
  .esi-alt button:hover{color:#317B3C}`;

  function el(html) { const t = document.createElement("template"); t.innerHTML = html.trim(); return t.content.firstChild; }

  const style = document.createElement("style");
  style.textContent = css;
  document.head.appendChild(style);

  function build() {
    dlg = el(`
      <dialog class="esi" aria-labelledby="esi-title">
        <button class="esi__close" type="button" aria-label="Close">×</button>
        <div class="esi__body">
          <form class="esi__step esi__step--email" novalidate>
            <img class="esi__logo" src="Benjamin_name.svg" alt="Benjamin">
            <h2 id="esi-title">Sign in to Benjamin</h2>
            <p class="esi__lead">Free to start. No card needed.</p>
            <button class="esi__google js-signin" type="button">
              <svg viewBox="0 0 48 48" width="20" height="20" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
              Continue with Google
            </button>
            <div class="esi__or"><span>or</span></div>
            <label for="esi-email">Email address</label>
            <input id="esi-email" type="email" autocomplete="email" required placeholder="you@university.edu">
            <button class="esi__emailbtn" type="submit">Continue with email</button>
            <p class="esi__msg" role="status"></p>
            <p class="esi__fine">With email there's no password: we send you a sign-in link and a code. Already
               use Google with Benjamin? Use that same address to keep your plan and history.
               Temporary or disposable email addresses aren't accepted.</p>
            <p class="esi__fine">By continuing you agree to the <a href="terms.html">Terms</a> and
               <a href="privacy.html">Privacy Policy</a>.</p>
          </form>
          <form class="esi__step esi__step--code" hidden>
            <h2>Check your inbox</h2>
            <p>We sent a sign-in link to <strong class="esi__to"></strong>. Click it on this device, or enter
               the code from the email here. Not there? Check spam or promotions.</p>
            <label for="esi-code">Code</label>
            <input id="esi-code" class="esi__code" inputmode="numeric" autocomplete="one-time-code"
                   pattern="[0-9]{6,10}" maxlength="10" required placeholder="123456">
            <div class="esi__row"><button class="btn btn--primary" type="submit">Sign in</button></div>
            <div class="esi__row" style="margin-top:10px;justify-content:space-between">
              <button class="esi__link esi__resend" type="button" disabled>Resend</button>
              <button class="esi__link esi__other" type="button">Use a different email</button>
            </div>
            <p class="esi__msg" role="status"></p>
          </form>
        </div>
      </dialog>`);
    document.body.appendChild(dlg);
    const fEmail = dlg.querySelector(".esi__step--email"), fCode = dlg.querySelector(".esi__step--code");
    dlg.querySelector(".esi__close").addEventListener("click", () => dlg.close());
    dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
    fEmail.addEventListener("submit", async e => { e.preventDefault(); await send(fEmail, fCode); });
    fCode.addEventListener("submit", async e => { e.preventDefault(); await verify(fCode); });
    dlg.querySelector(".esi__resend").addEventListener("click", () => send(fEmail, fCode, true));
    dlg.querySelector(".esi__other").addEventListener("click", () => showStep(fEmail, fCode, "email"));
    dlg.querySelector(".esi__google").addEventListener("click", google);
  }

  function msg(form, text, kind) {
    const m = form.querySelector(".esi__msg");
    m.textContent = text || "";
    m.className = "esi__msg" + (kind ? " esi__msg--" + kind : "");
  }

  function busy(form, on) { form.querySelectorAll("button,input").forEach(x => { if (!x.classList.contains("esi__resend")) x.disabled = on; }); }

  function showStep(fEmail, fCode, step) {
    fEmail.hidden = step !== "email";
    fCode.hidden = step !== "code";
    msg(fEmail, ""); msg(fCode, "");
    (step === "email" ? fEmail.querySelector("input") : fCode.querySelector("input")).focus();
  }

  function startResendTimer() {
    const b = dlg.querySelector(".esi__resend");
    let left = RESEND_SECONDS;
    clearInterval(timer);
    b.disabled = true;
    b.textContent = `Resend in ${left}s`;
    timer = setInterval(() => {
      left -= 1;
      if (left <= 0) { clearInterval(timer); b.disabled = false; b.textContent = "Resend"; return; }
      b.textContent = `Resend in ${left}s`;
    }, 1000);
  }

  function friendly(err) {
    const t = (err && (err.message || err.msg || "")) + "";
    if (/rate|too many|security purposes/i.test(t)) return "Too many requests: please wait a minute and try again.";
    if (/invalid.*email|email.*invalid/i.test(t)) return "Please enter a valid email address.";
    if (/expired|invalid|token/i.test(t)) return "That code is wrong or has expired: request a new one.";
    return "Something went wrong. Please try again, or write to contact@scicoagent.com.";
  }

  // Ask the backend whether the address is a throwaway inbox (it refuses those for proofreading).
  // Any problem (slow, offline) -> carry on: the backend still checks on use.
  async function isDisposable(addr) {
    const base = ((window.SCICOPROOF_CONFIG || {}).API_BASE || "").replace(/\/$/, "");
    if (!base) return false;
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 3000);
      const r = await fetch(base + "/client/email-check", {
        method: "POST", headers: { "Content-Type": "text/plain" },   // simple request: no CORS preflight
        body: JSON.stringify({ email: addr }), signal: ctl.signal });
      clearTimeout(t);
      const d = await r.json();
      return !!(d && d.disposable);
    } catch (_) { return false; }
  }

  async function send(fEmail, fCode, resend) {
    const input = fEmail.querySelector("input");
    if (!resend) email = input.value.trim().toLowerCase();
    if (!email || !input.checkValidity()) { msg(fEmail, "Please enter a valid email address.", "err"); return; }
    if (!resend && window.SciCoSigninSteps) window.SciCoSigninSteps.step("email_click");
    const form = resend ? fCode : fEmail;
    busy(form, true);
    msg(form, resend ? "Sending a new link…" : "Sending…");
    if (!resend && await isDisposable(email)) {
      msg(fEmail, "Temporary or disposable email addresses can't be used with Benjamin. Please use your " +
                  "institutional or personal email, or continue with Google.", "err");
      busy(form, false);
      return;
    }
    try {
      await Auth.signInWithEmail(email);
      dlg.querySelector(".esi__to").textContent = email;
      if (!resend) showStep(fEmail, fCode, "code");
      msg(fCode, resend ? "A new link and code are on the way." : "", "ok");
      startResendTimer();
    } catch (err) {
      msg(form, friendly(err), "err");
      if (window.SciCoSigninReport) window.SciCoSigninReport("email_send", (err && (err.message || err.msg)) || String(err), { email: email });
    } finally {
      busy(form, false);
    }
  }

  async function verify(fCode) {
    const code = fCode.querySelector("input").value.replace(/\D/g, "");
    if (code.length < 6) { msg(fCode, "Enter the code from the email.", "err"); return; }
    busy(fCode, true);
    msg(fCode, "Signing in…");
    try {
      await Auth.verifyEmailCode(email, code);
      msg(fCode, "Signed in. Opening Benjamin…", "ok");
      location.href = "app.html";
    } catch (err) {
      msg(fCode, friendly(err), "err");
      busy(fCode, false);
      if (window.SciCoSigninReport) window.SciCoSigninReport("email_code", (err && (err.message || err.msg)) || String(err), { email: email });
    }
  }

  // "Continue with Google": the same redirect sign-in the page buttons used to start. The page's own
  // click listener (index.html) already put up the "Signing you in via Google" screen; the window
  // closes so that screen is visible.
  async function google() {
    if (dlg.open) dlg.close();
    try {
      const user = await Auth.getUser();
      if (user) { location.href = "app.html"; return; }
      await Auth.signInWithGoogle();
    } catch (err) {
      if (window.SciCoSigninReport) window.SciCoSigninReport("google_start", (err && err.message) || String(err));
      if (window.__signinWait) window.__signinWait(false);
      open();                                   // back to the choice so they can try again
    }
  }

  async function open() {
    try {
      const user = await Auth.getUser();
      if (user) { location.href = "app.html"; return; }
    } catch (_) {}
    if (!dlg) build();
    const fEmail = dlg.querySelector(".esi__step--email"), fCode = dlg.querySelector(".esi__step--code");
    if (typeof dlg.showModal === "function") dlg.showModal(); else dlg.setAttribute("open", "");
    showStep(fEmail, fCode, "email");
    dlg.querySelector(".esi__google").focus();     // not the email box: on phones that pops up the keyboard
  }

  window.SciCoEmailSignIn = { open: open };
  document.addEventListener("click", e => {
    const t = e.target.closest && e.target.closest(".js-email-signin, .js-signin-open");
    if (t) { e.preventDefault(); open(); }
  });
})();
