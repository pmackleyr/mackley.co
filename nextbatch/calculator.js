(() => {
  "use strict";

  const get = (id) => document.getElementById(id);
  const cost = Number(get("cost").value);
  const retail = Number(get("retail").value);
  const slider = get("sold");
  const maxCheckout = Number(slider.max) - 1;
  const bulk = get("large-order");
  const address = get("bulk-address");
  const presets = document.querySelectorAll(".presets button");
  const form = get("interactive");
  const preorder = get("preorder");
  const query = new URLSearchParams(location.search);
  const money = (amount) => "$" + amount.toLocaleString("en-US");
  const pots = (n) => n + (n === 1 ? " pot" : " pots");
  let busy = false;
  let requestId = "";
  let closesAt = Date.parse(get("cutoff").dateTime);
  let expiresAt = closesAt + 3600000;
  let offset = 0;
  let closed = false;

  function tick() {
    const now = Date.now() + offset;
    const remaining = Math.max(0, Math.ceil((closesAt - now) / 1000));
    closed = remaining === 0;
    form.hidden = closed;
    get("closed").hidden = !closed;
    get("deadline").hidden = closed;
    get("grace").hidden = now >= expiresAt;
    const two = (value) => String(Math.floor(value)).padStart(2, "0");
    get("clock").textContent = Math.floor(remaining / 86400) + "d " +
      two(remaining / 3600 % 24) + "h " + two(remaining / 60 % 60) + "m " + two(remaining % 60) + "s";
  }

  async function syncTime() {
    try {
      const response = await fetch("https://api.mackley.co/nextbatch/window", {
        cache: "no-store", credentials: "omit", signal: AbortSignal.timeout(8000)
      });
      if (!response.ok) return;
      const times = await response.json();
      if (![times.now, times.closesAt, times.expiresAt].every(Number.isFinite)) return;
      offset = times.now - Date.now();
      closesAt = times.closesAt;
      expiresAt = times.expiresAt;
      tick();
    } catch {
      // The printed deadline still works offline. Checkout enforces it on the server.
    }
  }

  function render() {
    const n = Number(slider.value);
    const custom = n > maxCheckout;
    if (!custom) {
      get("bulk-fallback").hidden = true;
      address.removeAttribute("href");
      address.textContent = "";
    }
    get("count").textContent = custom ? "26+" : n;
    slider.setAttribute("aria-valuetext", custom ? "More than 25 pots" : pots(n));
    get("less").disabled = busy || n === 1;
    get("more").disabled = busy || custom;
    slider.disabled = busy;
    for (const button of presets) {
      button.disabled = busy;
      button.setAttribute("aria-pressed", String(Number(button.value) === n));
    }

    get("label").textContent = custom ? "Orders over 25" : "You earn if all sell";
    get("amount").textContent = custom ? "" : money(n * (retail - cost));
    get("math").textContent = custom
      ? "Let Mackley know how many pots you’d like for your studio."
      : money(n * retail) + " in sales − " + money(n * cost) + " in cost";
    for (const id of ["note", "contact", "details", "preorder"]) get(id).hidden = custom;
    bulk.hidden = !custom;
    get("contact").disabled = custom || busy;
    preorder.disabled = custom || busy;
    preorder.textContent = busy ? "Opening checkout…" : "Preorder " + pots(n) + " · " + money(n * cost);
  }

  function edited() {
    requestId = "";
    get("error").hidden = true;
    render();
  }

  async function post(url, payload) {
    const response = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "omit",
      redirect: "error",
      signal: AbortSignal.timeout(20000)
    });
    if (response.status === 410) {
      closesAt = Date.now() + offset;
      tick();
    }
    const result = await response.json();
    if (!response.ok) throw new Error("Checkout unavailable");
    return result;
  }

  bulk.addEventListener("click", async () => {
    const quantity = Number(slider.value);
    tick();
    if (closed || quantity <= maxCheckout || busy) return;
    bulk.disabled = true;
    get("error").hidden = true;
    try {
      const result = await post("https://api.mackley.co/nextbatch/bulk-contact", { quantity });
      if (closed || Number(slider.value) <= maxCheckout) return;
      const subject = encodeURIComponent("Copper neti pots · 26 or more");
      address.href = "mailto:" + result.email + "?subject=" + subject;
      address.textContent = result.email;
      get("bulk-fallback").hidden = false;
      location.href = address.href;
    } catch {
      if (Number(slider.value) <= maxCheckout) return;
      get("error").textContent = "We couldn’t open the email link. Please try again.";
      get("error").hidden = false;
    } finally {
      bulk.disabled = false;
    }
  });

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const quantity = Number(slider.value);
    tick();
    if (closed || busy || !Number.isInteger(quantity) || quantity < 1 || quantity > maxCheckout) return;
    const name = get("name").value.trim();
    const email = get("email").value.trim();
    if (!name || !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)) {
      get("error").textContent = !name ? "Enter your full name." : "Enter a valid email address.";
      get("error").hidden = false;
      get(!name ? "name" : "email").focus();
      return;
    }
    get("error").hidden = true;
    busy = true;
    render();
    try {
      requestId ||= crypto.randomUUID();
      const result = await post(form.action, { name, email, quantity, requestId });
      const url = new URL(result.url);
      if (url.origin !== "https://checkout.stripe.com" || url.username || url.password || !/\/cs_live_[A-Za-z0-9]+$/.test(url.pathname)) {
        throw new Error("Invalid checkout");
      }
      location.assign(url.href);
    } catch {
      busy = false;
      render();
      get("error").textContent = "We couldn’t open Stripe. Please try again.";
      get("error").hidden = false;
    }
  });

  async function verify(sessionId) {
    get("confirmation").hidden = false;
    get("retry").hidden = true;
    get("status-title").textContent = "Checking your payment…";
    get("status-body").textContent = "";
    get("status-title").focus();
    try {
      const result = await post("https://api.mackley.co/nextbatch/status", { sessionId });
      if (result.paid !== true) throw new Error("Pending");
      get("status-title").textContent = "Thank you. Your preorder is paid.";
      get("status-body").textContent = "We’ve reserved " + pots(result.quantity) +
        " from the next batch. We’ll email you the shipping quote and ship date for approval.";
      history.replaceState(null, "", location.pathname);
    } catch {
      get("status-title").textContent = "Payment not yet confirmed";
      get("status-body").textContent = "Check your receipt or retry payment status before placing another order.";
      get("retry").hidden = false;
    }
  }

  get("per-pot").textContent = money(retail - cost);
  const sessionId = query.get("session_id");
  if (sessionId) {
    get("deadline").hidden = true;
    get("retry").addEventListener("click", () => verify(sessionId));
    verify(sessionId);
    return;
  }
  const previous = Number(query.get("quantity"));
  if (Number.isInteger(previous) && previous >= 1 && previous <= maxCheckout) slider.value = previous;
  form.addEventListener("input", edited);
  get("less").addEventListener("click", () => { slider.stepDown(); edited(); });
  get("more").addEventListener("click", () => { slider.stepUp(); edited(); });
  for (const button of presets) {
    button.addEventListener("click", () => { slider.value = button.value; edited(); });
  }
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      busy = false;
      render();
      syncTime();
    }
  });
  render();
  tick();
  syncTime();
  window.setInterval(tick, 1000);
})();
