// =====================================================
// ACCESS — which RAZ products does an account own?
// =====================================================

const pool = require("../db");
const { PRODUCTS } = require("./products");

async function ensureAccessSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_products (
      id SERIAL PRIMARY KEY,
      user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      product VARCHAR(50) NOT NULL,
      source VARCHAR(50) DEFAULT 'paddle',
      paddle_transaction_id VARCHAR(255),
      granted_at TIMESTAMP DEFAULT NOW(),
      revoked_at TIMESTAMP,
      UNIQUE (user_id, product)
    )
  `);
  await pool.query(
    `CREATE INDEX IF NOT EXISTS idx_user_products_user ON user_products(user_id)`
  );
}

function legacyPaid(userRow) {
  return (
    String(userRow?.tier || "").toLowerCase() === "premium" &&
    userRow?.is_active === true
  );
}

async function hasProductAccess(userRow, product) {
  if (!userRow?.id || !PRODUCTS[product]) return false;
  if (PRODUCTS[product].legacyFlag && legacyPaid(userRow)) return true;

  const res = await pool.query(
    `SELECT 1 FROM user_products
     WHERE user_id = $1 AND product = $2 AND revoked_at IS NULL
     LIMIT 1`,
    [userRow.id, product]
  );
  return res.rowCount > 0;
}

async function grantProduct({ userId, product, transactionId = null }) {
  await pool.query(
    `INSERT INTO user_products (user_id, product, paddle_transaction_id)
     VALUES ($1, $2, $3)
     ON CONFLICT (user_id, product)
     DO UPDATE SET revoked_at = NULL,
                   paddle_transaction_id = COALESCE(EXCLUDED.paddle_transaction_id, user_products.paddle_transaction_id),
                   granted_at = NOW()`,
    [userId, product, transactionId]
  );
}

function accessPayload(userRow, hasAccess) {
  return {
    access: hasAccess ? "active" : "inactive",
    hasAccess,
    tier: String(userRow?.tier || "free").toLowerCase(), // legacy field
  };
}

module.exports = { ensureAccessSchema, hasProductAccess, grantProduct, accessPayload };
