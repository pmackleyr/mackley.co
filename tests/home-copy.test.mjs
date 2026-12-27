import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the three film lines, product, Bihar story, guide and note stay in order", () => {
  const copy = [
    "MACKLEY means <strong>REVOLUTION</strong>.",
    "from <strong>WHO</strong> you are inside,",
    "to what <strong>YOU</strong> do outside.",
    '<h2 class="what-title">What</h2>',
    '<h1 id="product-title">Pure Copper <em>Neti Pot</em></h1>',
    "Where, When, Why",
    "In the Bihar School of Yoga in Bihar, India",
    "fill them with clean warm water, rinse each nostril",
    "the most important habit that can change the trajectory of your life.",
    '<h2 id="how-title">How</h2>',
    'id="ritual"',
    'id="faq"',
    "Breath is life. Hari Om Tat Sat.",
    "A note from <strong>Mackley</strong>"
  ];
  let previous = -1;
  for (const text of copy) {
    const position = home.indexOf(text);
    assert.ok(position > previous, `Missing or out-of-order copy: ${text}`);
    previous = position;
  }
  assert.doesNotMatch(home, /<h[1-6][^>]*>Who<|<dialog/i);
  for (const link of home.matchAll(/href="#([^"]+)"/g)) {
    assert.equal(home.split(`id="${link[1]}"`).length, 2, `Missing or duplicate #${link[1]}`);
  }
});

test("both buy links, product schema, policy and FAQ agree on the retail price", () => {
  const graph = JSON.parse(home.match(/<script type="application\/ld\+json">([^<]+)<\/script>/)[1])["@graph"];
  const offer = graph.find(item => item["@type"] === "Product").offers;
  assert.equal(offer.priceCurrency, "USD");
  assert.equal(offer.price, "60.00");
  assert.equal((home.match(/data-value="60"[^>]*>Buy[^\n]+?\$60/g) || []).length, 2);
  assert.ok(home.includes("$60 per pot."));
  assert.ok(readFileSync(new URL("../policies/index.html", import.meta.url), "utf8").includes("$60 per pot"));
});
