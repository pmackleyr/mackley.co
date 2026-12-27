(function (win) {
  const netiPot = {
    key: "netiPot",
    slug: "neti",
    type: "retail",
    name: "Pure Copper Neti Pot",
    code: "Original",
    codeHtml: "Original",
    fullNameHtml: "Pure Copper Neti Pot",
    audience: "Best possible tool for the most important hygienic habit.",
    formula: "",
    purpose: "A simple daily practice. Breathe deeper.",
    ctaLabel: "Buy now",
    value: "60",
    currency: "USD",
    stripeProductId: "prod_TjrlBklHSKvSEf",
    intakeLink: "https://buy.stripe.com/14A9AT8eZ6EGdd26amdwc06",
    commerceAction: "neti-checkout",
    // Set only after confirming the US listing for the 400 mL pot and towel.
    amazonAsin: ""
  };

  win.MACKLEYCatalog = { netiPot };
  win.MACKLEYProduct = netiPot;
  win.document.documentElement.dataset.productConfig = netiPot.name;
})(window);
