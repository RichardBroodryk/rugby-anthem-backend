// =====================================================
// RAZ PRODUCTS — one backend, several RAZ apps
//
// Each product has its own Paddle price and checkout page.
// "raz-premium" is RAZ International (the original product key,
// kept so existing customers and the live site keep working).
// =====================================================

const PRODUCTS = {
  "raz-premium": {
    name: "RAZ International",
    priceEnv: "PADDLE_PRICE_RAZ",
    // Uses the Paddle account's default payment link (rugbyanthemzone.com/checkout).
    checkoutUrl: null,
    // Paid before multi-product: users.tier = 'premium' AND is_active.
    legacyFlag: true,
  },
  "raz-7evens": {
    name: "RAZ 7evens",
    priceEnv: "PADDLE_PRICE_RAZ_7EVENS",
    // Must be an approved domain in Paddle → Checkout settings.
    checkoutUrl:
      (process.env.CHECKOUT_URL_RAZ_7EVENS || "").trim() ||
      "https://www.raz7evens.co.za/checkout",
    legacyFlag: false,
  },
};

const DEFAULT_PRODUCT = "raz-premium";

function normalizeProduct(raw) {
  const key = String(raw || "").toLowerCase().trim();
  return PRODUCTS[key] ? key : null;
}

function productOrDefault(raw) {
  return normalizeProduct(raw) || DEFAULT_PRODUCT;
}

function priceIdFor(product) {
  const p = PRODUCTS[product];
  return p ? (process.env[p.priceEnv] || "").trim() : "";
}

module.exports = { PRODUCTS, DEFAULT_PRODUCT, normalizeProduct, productOrDefault, priceIdFor };
