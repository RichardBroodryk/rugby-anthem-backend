// =====================================================
// Subscription Status Endpoint — Rugby Anthem Zone
// One-tier paid access status
//
// Backend contract moving forward:
// - access: "active" | "inactive"
// - hasAccess: boolean
//
// Transitional compatibility:
// - tier is still returned temporarily because parts of the
//   frontend auth layer still normalize from it
// =====================================================

const express = require("express");
const router = express.Router();
const pool = require("../db");
const { authMiddleware } = require("../middleware/authMiddleware");
const { productOrDefault } = require("../lib/products");
const { hasProductAccess } = require("../lib/access");

function buildAccessPayload(userRow, hasAccess, product, subscriptionRow = null) {
  const tier = String(userRow?.tier || "free").toLowerCase();

  return {
    access: hasAccess ? "active" : "inactive",
    hasAccess,
    tier, // temporary compatibility field; remove after frontend cleanup
    product,
    source: subscriptionRow ? "users+subscriptions" : "users",
    subscription: subscriptionRow
      ? {
          status: subscriptionRow.status || null,
          nextBillingDate: subscriptionRow.next_billing_date || null,
          cancelledAt: subscriptionRow.cancelled_at || null,
        }
      : null,
  };
}

// =====================================================
// GET /api/subscription
// =====================================================
router.get("/", authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const userRes = await pool.query(
      `
      SELECT id, email, tier, is_active
      FROM users
      WHERE id = $1
      `,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = userRes.rows[0];

    // =====================================================
    // Get the most relevant subscription record if present.
    //
    // Prefer active-ish records first so the frontend does not
    // accidentally read an older cancelled record as the current
    // subscription state.
    // =====================================================
    const subscriptionRes = await pool.query(
      `
      SELECT
        paddle_subscription_id,
        status,
        next_billing_date,
        cancelled_at,
        updated_at,
        created_at
      FROM subscriptions
      WHERE user_id = $1
      ORDER BY
        CASE
          WHEN LOWER(COALESCE(status, '')) IN ('active', 'trialing', 'canceling', 'cancelling', 'past_due', 'paused') THEN 0
          ELSE 1
        END,
        updated_at DESC,
        created_at DESC
      LIMIT 1
      `,
      [userId]
    );

    const subscription = subscriptionRes.rows[0] || null;

    const product = productOrDefault(req.query?.product);
    const hasAccess = await hasProductAccess(user, product);
    return res.json(buildAccessPayload(user, hasAccess, product, subscription));
  } catch (err) {
    console.error("Subscription status error:", err);
    return res.status(500).json({
      error: "Failed to fetch subscription status",
    });
  }
});

// =====================================================
// Backward-compatible alias
// GET /api/subscription/status
// =====================================================
router.get("/status", authMiddleware, async (req, res) => {
  try {
    const userId = req.userId;

    if (!userId) {
      return res.status(401).json({ error: "Unauthorized" });
    }

    const userRes = await pool.query(
      `
      SELECT id, email, tier, is_active
      FROM users
      WHERE id = $1
      `,
      [userId]
    );

    if (userRes.rows.length === 0) {
      return res.status(404).json({ error: "User not found" });
    }

    const user = userRes.rows[0];

    const subscriptionRes = await pool.query(
      `
      SELECT
        paddle_subscription_id,
        status,
        next_billing_date,
        cancelled_at,
        updated_at,
        created_at
      FROM subscriptions
      WHERE user_id = $1
      ORDER BY
        CASE
          WHEN LOWER(COALESCE(status, '')) IN ('active', 'trialing', 'canceling', 'cancelling', 'past_due', 'paused') THEN 0
          ELSE 1
        END,
        updated_at DESC,
        created_at DESC
      LIMIT 1
      `,
      [userId]
    );

    const subscription = subscriptionRes.rows[0] || null;

    const product = productOrDefault(req.query?.product);
    const hasAccess = await hasProductAccess(user, product);
    return res.json(buildAccessPayload(user, hasAccess, product, subscription));
  } catch (err) {
    console.error("Subscription status error:", err);
    return res.status(500).json({
      error: "Failed to fetch subscription status",
    });
  }
});

module.exports = router;