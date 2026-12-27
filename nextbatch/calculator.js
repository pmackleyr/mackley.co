(() => {
  "use strict";

  const get = (id) => document.getElementById(id);
  const cost = Number(get("cost").value);
  const retail = Number(get("retail").value);
  const slider = get("sold");
  const presets = document.querySelectorAll(".presets button");
  const bulk = get("bulk");
  const request = get("request");
  const address = bulk.href.split("?")[0];
  const money = (amount) => "$" + amount.toLocaleString("en-US");

  function render() {
    const n = Number(slider.value);
    const custom = n === Number(slider.max);
    const quantity = custom ? "25+" : String(n);
    const pots = quantity + (n === 1 ? " pot" : " pots");

    get("count").textContent = quantity;
    slider.setAttribute("aria-valuetext", custom ? "More than 24 pots" : pots);
    get("less").disabled = n === Number(slider.min);
    get("more").disabled = custom;
    for (const button of presets) {
      button.setAttribute("aria-pressed", String(Number(button.value) === n));
    }

    get("label").textContent = custom ? "Orders over 24" : "You earn";
    get("amount").textContent = custom ? "" : money(n * (retail - cost));
    get("math").textContent = custom
      ? "Let Mackley know how many pots you’d like for your studio."
      : money(n * retail) + " in sales − " + money(n * cost) + " in cost";
    get("note").hidden = custom;
    get("limit").hidden = custom;

    if (custom) {
      request.href = bulk.href;
      request.textContent = "Email Mackley directly";
      bulk.textContent = address.slice("mailto:".length);
    } else {
      const subject = "MACKLEY pre-order · " + pots;
      const body = "Hi Mackley,\r\n\r\nI’d like to pre-order " + n + " copper neti " +
        (n === 1 ? "pot" : "pots") + " at " + money(cost) + " each from the next batch. " +
        "Please send the shipping estimate, ship date and payment link.\r\n\r\nThank you!";
      request.href = address + "?subject=" + encodeURIComponent(subject) + "&body=" + encodeURIComponent(body);
      request.textContent = "Preorder " + pots + " by email";
      bulk.textContent = "Email Mackley directly";
    }
  }

  get("per-pot").textContent = money(retail - cost);
  slider.addEventListener("input", render);
  get("less").addEventListener("click", () => { slider.stepDown(); render(); });
  get("more").addEventListener("click", () => { slider.stepUp(); render(); });
  for (const button of presets) {
    button.addEventListener("click", () => { slider.value = button.value; render(); });
  }
  render();
  get("interactive").hidden = false;
})();
