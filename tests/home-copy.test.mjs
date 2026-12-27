import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const home = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("the film, product, Bihar story, guide and closing quotes stay in order", () => {
  const copy = [
    "MACKLEY means <strong>REVOLUTION</strong>.",
    "From <strong>WHO</strong> you are inside,",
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
    'id="breath"'
  ];
  let previous = -1;
  for (const text of copy) {
    const position = home.indexOf(text);
    assert.ok(position > previous, `Missing or out-of-order copy: ${text}`);
    previous = position;
  }
  assert.equal(home.match(/aria-label="Show the [a-z]+ scene"/g).length, 3);
  assert.doesNotMatch(home, /class="hook"|Start with your |<h[1-6][^>]*>Who<|<dialog/i);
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

test("Watch how goes to the inline demonstration without starting playback", () => {
  const script = readFileSync(new URL("../storefront.js", import.meta.url), "utf8");
  assert.match(home, /<a class="watch" href="#how">[^]*?Watch how\s*<\/a>/);
  assert.match(home, /id="how"[^]*?<video controls playsinline[^>]*>\s*<source src="[^"]+nasal-rinse-ritual.mp4"/);
  assert.doesNotMatch(home, /Watch the ritual|<video[^>]+autoplay/);
  assert.doesNotMatch(script, /ritual\.play\(/);
});

test("teacher preorders highlight earnings and public contact links reach Mackley", () => {
  const teacher = readFileSync(new URL("../batch03/index.html", import.meta.url), "utf8");
  const passage = home.match(/You enter this world on a breath\..+?every breath you take in between\./)[0];
  assert.ok(!teacher.includes(passage));
  assert.ok(teacher.includes("$20–$30"));
  assert.ok(teacher.includes('href="https://mackley.co/batch03/"'));
  assert.doesNotMatch(teacher, /Ask your students the first week back|Start checkout by/);
  const legacy = readFileSync(new URL("../nextbatch/index.html", import.meta.url), "utf8");
  assert.ok(legacy.includes('location.replace("/batch03/" + location.search + location.hash)'));
  assert.doesNotMatch(teacher, /mailto:|@icloud\.com/);
  assert.match(teacher, /id="sold" min="1" max="25" step="1" value="8"/);
  for (const page of [home, ...["404.html", "policies/index.html"].map(file =>
    readFileSync(new URL("../" + file, import.meta.url), "utf8"))]) {
    assert.ok(page.includes("mailto:whoismackley@icloud.com"));
    assert.doesNotMatch(page, /contact@mackley\.co/);
  }
});

test("the story and footer share twenty-eight unique passages", () => {
  const readers = [...home.matchAll(/<section id="([^"]+)" class="reader"[^>]*>([^]*?)<\/section>/g)];
  assert.deepEqual(readers.map(match => match[1]), ["story-breath", "breath"]);
  assert.match(home, /<p id="why">[^]*?<\/p>\s*<section id="story-breath"/);
  assert.doesNotMatch(home, /class="byline"|class="signoff"|>Our Story</);
  assert.match(home, /id="mackley" hidden[^]*?Breath is life. Hari Om Tat Sat./);
  assert.equal(home.match(/class="face mackley-face"/g).length, 1);
  assert.match(readFileSync(new URL("../styles.css", import.meta.url), "utf8"), /\.voice blockquote \{[^}]*color: var\(--berry\)/);
  for (const [, , group] of readers) {
    assert.match(group, /class="voice"/);
    assert.equal(group.match(/class="reader-tools"/g).length, 1);
  }
  assert.equal(new Set([...home.matchAll(/<blockquote>\s*(?:<p class="excerpt">)?(“.+?”)/g)].map(m => m[1])).size, 28);
  assert.equal(home.match(/<figure class="voice">/g).length, 28);
  const portraits = [...home.matchAll(/class="face ([^"]+)"/g)].map(m => m[1]);
  assert.equal(new Set(portraits).size, 28);
  const profiles = [...home.matchAll(/<figure class="voice">[^]*?<figcaption>\s*<(?:a|button) [^>]+>([^]*?)<\/(?:a|button)>/g)];
  assert.equal(new Set(profiles.map(m => m[1])).size, 28);
  assert.doesNotMatch(home, /The breath we share|data-preview-buy|Private draft|noindex/);
  for (const voice of home.matchAll(/<figure class="voice">([^]*?)<\/figure>/g)) {
    assert.match(voice[1], /class="face [^]*?<blockquote>[^]*?<figcaption>\s*<(?:a href=|button type=)/);
  }
});

test("storefront pages load the shared theme and keep the copper photo off its white canvas", () => {
  const read = file => readFileSync(new URL("../" + file, import.meta.url), "utf8");
  for (const page of [home, ...["404.html", "policies/index.html", "batch03/index.html"].map(read)]) {
    assert.match(page, /href="\/theme\.css\?v=[a-f0-9]+"/);
    assert.match(page, /name="color-scheme" content="only light"/);
  }
  assert.match(read("theme.css"), /--page: #ffffff;/);
  assert.match(read("styles.css"), /filter: url\("#pink-ink"\)/);
  assert.doesNotMatch(read("theme.css"), /@media screen and \(prefers-color-scheme: dark\)/);
  assert.match(read("styles.css"), /\.copper img, \.copper::after\s*\{\s*clip-path: polygon\(/);
  assert.doesNotMatch(read("batch03/calculator.js"), /@icloud\.com|@mackley\.co/);
});

test("each storefront page declares the same Mackley icons", () => {
  const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
  const tags = page => page.match(/<link rel="(?:apple-touch-)?icon"[^>]*>/g);
  for (const page of [home, ...["404.html", "batch03/index.html", "policies/index.html"].map(read)]) {
    assert.deepEqual(tags(page), tags(home));
    for (const file of ["favicon.svg", "favicon.ico", "apple-touch-icon.png"]) {
      assert.ok(tags(page).some(tag => tag.includes('href="/' + file + '?v=')));
    }
  }
  assert.match(read("favicon.svg"), /fill="#991747"/);
});
