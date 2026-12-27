import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { test, beforeEach, afterEach } from "node:test";
import worker from "../worker/src/index.js";

const origin = "https://mackley.co";
const api = "https://api.mackley.co";
const stripeSessions = "https://api.stripe.com/v1/checkout/sessions";
const env = { STRIPE_SECRET_KEY: "mocked-stripe-key", STRIPE_WEBHOOK_SECRET: "mocked-webhook-secret" };
const checkout = "/nextbatch/checkout";
const status = "/nextbatch/status";
const order = () => ({
  name: "Jo O’Connor", email: "jo+studio@example.org", quantity: 4, unitCents: 4000, requestId: crypto.randomUUID()
});
const checkoutId = "cs_live_example";
const sessionId = "cs_live_example1";
const checkoutURL = "https://checkout.stripe.com/c/pay/" + checkoutId;
const session = { id: checkoutId, livemode: true, url: checkoutURL };
const paid = {
  id: sessionId, livemode: true, mode: "payment", payment_status: "paid", status: "complete",
  metadata: { channel: "teacher-preorder", quantity: "4" }, currency: "usd", amount_subtotal: 16000,
  customer_details: { email: "private@example.org", name: "Private Name" }
};
const originalFetch = globalThis.fetch;
let calls, reply;
beforeEach((t) => {
  const realNow = Date.now;
  Date.now = () => Date.parse("2026-12-27T12:00:00Z");
  t.after(() => { Date.now = realNow; });
  calls = [];
  reply = () => Response.json(session);
  globalThis.fetch = async (input, init) => {
    const req = new Request(input, init);
    calls.push({ url: req.url, method: req.method, headers: req.headers, fields: new URLSearchParams(await req.text()) });
    return reply();
  };
});
afterEach(() => {
  globalThis.fetch = originalFetch;
  for (const call of calls) {
    assert.equal(new URL(call.url).origin, "https://api.stripe.com");
    assert.equal(call.headers.get("authorization"), "Bearer " + env.STRIPE_SECRET_KEY);
  }
});

function request(path, body, options = {}) {
  const method = options.method ?? "POST";
  const headers = new Headers({ "Content-Type": "application/json", ...options.headers });
  if (options.origin !== null) headers.set("Origin", options.origin ?? origin);
  return worker.fetch(new Request(api + path, {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body)
  }), env);
}

function assertClientError(res, label) {
  assert.ok(res.status >= 400 && res.status < 500, label + " returned " + res.status);
}
function assertCORS(res) {
  assert.equal(res.headers.get("access-control-allow-origin"), origin);
}
function checkOrder(call, data) {
  assert.equal(call.url, stripeSessions);
  assert.equal(call.method, "POST");
  const p = call.fields;
  for (const [key, value] of Object.entries({
    mode: "payment",
    customer_email: data.email,
    "payment_intent_data[receipt_email]": data.email,
    "line_items[0][quantity]": String(data.quantity),
    "line_items[0][price_data][unit_amount]": String(data.unitCents),
    "line_items[0][price_data][currency]": "usd",
    "line_items[0][price_data][product]": "prod_TjrlBklHSKvSEf",
    "metadata[channel]": "teacher-preorder",
    "metadata[quantity]": String(data.quantity)
  })) assert.deepEqual(p.getAll(key), [value], key);
  assert.ok([...p.values()].includes(data.name), "name must be recorded with the order");
  assert.deepEqual([...p].filter(([k]) => k.startsWith("shipping_address_collection[allowed_countries]")).map(([,v]) => v), ["US"]);
  assert.ok([null, "automatic", "automatic_async"].includes(p.get("payment_intent_data[capture_method]")));
  assert.doesNotMatch(p.get("custom_text[submit][message]"), /@/);
  assert.equal(p.has("line_items[0][price]"), false);
  assert.equal(p.has("line_items[1][quantity]"), false);
  assert.notEqual(p.get("line_items[0][adjustable_quantity][enabled]"), "true");
  assert.match(p.get("success_url") ?? "", /^https:\/\/mackley\.co\/nextbatch[/?].*\{CHECKOUT_SESSION_ID\}/);
  assert.match(p.get("cancel_url") ?? "", /^https:\/\/mackley\.co\/nextbatch[/?]/);
}
test("all 24 quantities produce an exact, one-time US Stripe preorder with receipt", async () => {
  for (let quantity = 1; quantity <= 24; quantity++) {
    const data = { ...order(), quantity, unitCents: quantity <= 4 ? 4000 : 4200 - 50 * quantity };
    const res = await request(checkout, data);
    assert.equal(res.status, 200);
    assertCORS(res);
    assert.deepEqual(await res.json(), { url: checkoutURL });
    assert.equal(calls.length, quantity);
    checkOrder(calls.at(-1), data);
  }
});
test("browser retries carry the same Stripe idempotency key", async () => {
  const data = order();
  for (const body of [data, data, order()]) assert.equal((await request(checkout, body)).status, 200);
  const keys = calls.map(c => c.headers.get("idempotency-key"));
  assert.ok(keys[0]);
  assert.equal(keys[0], keys[1]);
  assert.notEqual(keys[1], keys[2]);
});
test("the client cannot lower the price, replace the product or alter payment instructions", async () => {
  const data = order();
  const res = await request(checkout, {
    ...data, amount: 1, currency: "eur", unit_amount: 1, product: "prod_fake", price: "price_fake",
    line_items: [{ price: "price_fake", quantity: 1 }], success_url: "https://other.example/",
    metadata: { channel: "fake", quantity: "1" }, receipt_email: "other@example.org"
  });
  if (res.ok) {
    assert.equal(calls.length, 1);
    checkOrder(calls[0], data);
    assert.doesNotMatch(calls[0].fields.toString(), /other\.example|price_fake|prod_fake|other%40example/);
  } else {
    assertClientError(res, "injected order");
    assert.equal(calls.length, 0);
  }
});
test("invalid contact details, request IDs and quantities are rejected before Stripe", async () => {
  for (const [key, invalid] of Object.entries({
    name: [undefined, "", "   ", "Jo\nSmith", "Jo\u0000Smith", 7],
    email: [undefined, "", " ", "jo", "bad@@example.org", "a b@example.org", "jo\rsmith@example.org", 7],
    quantity: [undefined, null, 0, -1, 25, 26, 27, 1.2, "4", "0", true, [4], {}],
    requestId: [undefined, "", "bad\r\nkey"]
  })) {
    for (const value of invalid) {
      const res = await request(checkout, { ...order(), [key]: value });
      assertClientError(res, key + " " + JSON.stringify(value));
      assert.equal(calls.length, 0);
    }
  }
});
for (const route of [checkout, status]) {
  test(route + " allows only HTTPS apex origin, including preflight", async () => {
    const data = route === checkout ? order() : { sessionId };
    for (const bad of [null, "null", "https://mackley.co.example.org", "https://www.mackley.co", "http://mackley.co", "http://localhost:8000"]) {
      const res = await request(route, data, { origin: bad, headers: { Referer: origin + "/nextbatch/" } });
      assertClientError(res, String(bad));
      const pre = await request(route, undefined, { method: "OPTIONS", origin: bad });
      assert.ok(!pre.ok || !pre.headers.has("access-control-allow-origin"));
    }
    const pre = await request(route, undefined, {
      method: "OPTIONS", headers: { "Access-Control-Request-Method": "POST", "Access-Control-Request-Headers": "content-type" }
    });
    assert.ok(pre.ok);
    assertCORS(pre);
    assert.match(pre.headers.get("access-control-allow-methods") ?? "", /POST/);
    assert.match(pre.headers.get("access-control-allow-headers") ?? "", /content-type/i);
    assertClientError(await request(route, undefined, { method: "GET" }), "GET");
    assert.equal(calls.length, 0);
  });
  test(route + " never discloses Stripe errors", async () => {
    reply = () => Response.json({ error: { message: "INTERNAL_DIAGNOSTIC private@example.org", code: "stripe_private_code" } }, { status: 400 });
    const res = await request(route, route === checkout ? order() : { sessionId });
    assert.equal(calls.length, 1);
    assert.doesNotMatch(await res.text(), /INTERNAL_DIAGNOSTIC|private@example.org|stripe_private_code|sk_live_mock_only|"paid":true/);
  });
}
test("status looks up the Stripe session and exposes only confirmed quantity and paid state", async () => {
  reply = () => Response.json(paid);
  const res = await request(status, { sessionId });
  assert.equal(res.status, 200);
  assertCORS(res);
  assert.deepEqual(await res.json(), { paid: true, quantity: 4 });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].method, "GET");
  assert.equal(calls[0].url.split("?")[0], stripeSessions + "/" + sessionId);
});
test("invalid session identifiers never reach Stripe", async () => {
  for (const id of [undefined, "", "cs_test_example", "cs_live_", "cs_live_a/../bad", "cs_live_a?query", 4]) {
    assertClientError(await request(status, { sessionId: id }), JSON.stringify(id));
  }
  assert.equal(calls.length, 0);
});
test("status rejects unpaid, unrelated or inconsistent sessions when Stripe returns a mismatch", async () => {
  for (const overrides of [
    { livemode: false }, { id: "cs_live_unrelated" }, { payment_status: "unpaid" }, { payment_status: "no_payment_required" }, { mode: "subscription" },
    { currency: "eur" }, { amount_subtotal: 15999 }, { metadata: {} },
    { metadata: { ...paid.metadata, channel: "other" } },
    { metadata: { ...paid.metadata, quantity: "4abc" } },
    { metadata: { ...paid.metadata, quantity: "26" }, amount_subtotal: 78000 },
    { metadata: { ...paid.metadata, quantity: "0" }, amount_subtotal: 0 }
  ]) {
    reply = () => Response.json({ ...paid, ...overrides });
    const previous = calls.length;
    const res = await request(status, { sessionId });
    assert.equal(calls.length, previous + 1);
    const data = await res.json();
    assert.notEqual(data.paid, true, JSON.stringify(overrides));
    assert.doesNotMatch(JSON.stringify(data), /private@example.org|Private Name/);
  }
});
test("only signed teacher checkout events bypass provider review and manual capture", async () => {
  const event = { type: "checkout.session.completed", data: { object: paid } };
  const stamp = Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", env.STRIPE_WEBHOOK_SECRET).update(stamp + "." + JSON.stringify(event)).digest("hex");
  const send = (signature) => request("/stripe/webhook", event, {
    origin: null, headers: { "Stripe-Signature": "t=" + stamp + ",v1=" + signature }
  });
  assert.equal((await send("invalid")).status, 400);
  const res = await send(sig);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { received: true });
  assert.equal(calls.length, 0);
});
test("no redirect to a test session or untrusted address", async () => {
  for (const overrides of [
    { livemode: false }, { url: "https://checkout.stripe.com.example.org/c/pay/" + checkoutId },
    { url: "https://checkout.stripe.com/c/pay/cs_live_wrong" }
  ]) {
    reply = () => Response.json({ ...session, ...overrides });
    const res = await request(checkout, order());
    assert.ok(!res.ok);
    assert.equal((await res.json()).url, undefined);
  }
});
test("email rejects control characters other than whitespace", async () => {
  for (const email of ["jo\u0000smith@example.org", "jo\u007fsmith@example.org"]) {
    assertClientError(await request(checkout, { ...order(), email }), "control character in email");
  }
  assert.equal(calls.length, 0);
});
test("Stripe quantity metadata must be a canonical string", async () => {
  for (const quantity of [4, "4.0", "04", "0x4"]) {
    reply = () => Response.json({ ...paid, metadata: { ...paid.metadata, quantity } });
    const res = await request(status, { sessionId });
    assert.notEqual((await res.json()).paid, true, JSON.stringify(quantity));
  }
});

test("the same Denver cutoff closes new orders on the server and accommodates payment in progress", async (t) => {

  const end = Date.parse("2027-01-11T03:00:00Z");

  Date.now = () => end - 1;
  const windowRes = await worker.fetch(new Request(api + "/nextbatch/window", { headers: { Origin: origin } }), env);
  assert.deepEqual(await windowRes.json(), { now: end - 1, closesAt: end, expiresAt: end + 3600000 });
  const res = await request(checkout, order());
  assert.equal(res.status, 200);
  assert.equal(Number(calls.at(-1).fields.get("expires_at")), (end + 3600000) / 1000);
  for (const offset of [0, 1, 3600000, 24 * 3600000]) {
    Date.now = () => end + offset;
    assert.equal((await request(checkout, order())).status, 410);
  }
  assert.equal(calls.length, 1);
  reply = () => Response.json(paid);
  assert.equal((await request(status, { sessionId })).status, 200);
});

test("only an explicit bulk contact request above 24 can reveal the address", async () => {
  const path = "/nextbatch/bulk-contact";
  for (const quantity of [8, 24, "25", 25.5, null]) {
    const res = await request(path, { quantity });
    assert.equal(res.status, 400);
    assert.doesNotMatch(await res.text(), /@/);
  }
  assert.equal((await request(path, { quantity: 25 }, { origin: null })).status, 403);
  const res = await request(path, { quantity: 25 });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  assert.equal((await res.json()).email, "whoismackley@icloud.com");
  assert.equal(calls.length, 0);
});

test("payment verification accepts the default and largest paid order", async () => {
  for (const quantity of [8, 24]) {
    reply = () => Response.json({ ...paid, amount_subtotal: (quantity === 8 ? 3800 : 3000) * quantity,
      metadata: { ...paid.metadata, quantity: String(quantity) } });
    const res = await request(status, { sessionId });
    assert.deepEqual(await res.json(), { paid: true, quantity });
  }
});
test("Stripe determines the Checkout path but the host and live session must match", async () => {
  const url = "https://checkout.stripe.com/pay/" + checkoutId + "#checkout";
  reply = () => Response.json({ ...session, url });
  assert.deepEqual(await (await request(checkout, order())).json(), { url });
  for (const invalid of [url.replace("stripe.com", "stripe.com.example.org"), url.replace(checkoutId, checkoutId + "2"), url.replace("https:", "http:")]) {
    reply = () => Response.json({ ...session, url: invalid });
    assert.equal((await request(checkout, order())).status, 503);
  }
});

test("stale or altered teacher quotes cannot create a charge", async () => {
  for (const unitCents of [undefined, 1, 3000, 3999]) {
    assert.equal((await request(checkout, { ...order(), unitCents })).status, 409);
  }
  assert.equal(calls.length, 0);
});
