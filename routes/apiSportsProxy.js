// =====================================================
// API-Sports Rugby Proxy — Rugby Anthem Zone
//
// The frontend used to call v1.rugby.api-sports.io directly
// with the API key built into the public website bundle.
// It now calls this route instead, and the key stays on
// the server (API_SPORTS_KEY in the Render environment).
//
// Only a small whitelist of read-only endpoints and query
// parameters is forwarded, and responses are cached so the
// API-Sports daily quota is protected.
// =====================================================

const express = require("express");
const axios = require("axios");

const router = express.Router();

const BASE_URL = "https://v1.rugby.api-sports.io";
const CACHE_TTL_MS = 10 * 60 * 1000;
const MAX_CACHE_ENTRIES = 500;

const ALLOWED_ENDPOINTS = new Set(["leagues", "games", "fixtures"]);
const ALLOWED_PARAMS = new Set(["league", "season", "id", "date", "team"]);

const cache = new Map();

function buildQuery(query) {
  const params = new URLSearchParams();

  for (const key of Object.keys(query).sort()) {
    if (!ALLOWED_PARAMS.has(key)) continue;

    const value = String(query[key]).trim();

    if (!/^[A-Za-z0-9_-]{1,20}$/.test(value)) continue;

    params.set(key, value);
  }

  return params.toString();
}

router.get("/:endpoint", async (req, res) => {
  const { endpoint } = req.params;

  if (!ALLOWED_ENDPOINTS.has(endpoint)) {
    return res.status(404).json({ error: "Unknown endpoint" });
  }

  const apiKey = (process.env.API_SPORTS_KEY || "").trim();

  if (!apiKey) {
    console.error("❌ API_SPORTS_KEY missing");
    return res.status(503).json({ response: [] });
  }

  const query = buildQuery(req.query || {});
  const cacheKey = `${endpoint}?${query}`;
  const cached = cache.get(cacheKey);

  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return res.json(cached.data);
  }

  try {
    const response = await axios.get(
      `${BASE_URL}/${endpoint}${query ? `?${query}` : ""}`,
      {
        headers: { "x-apisports-key": apiKey },
        timeout: 15000,
      }
    );

    const data = { response: response.data?.response ?? [] };

    if (cache.size >= MAX_CACHE_ENTRIES) {
      cache.delete(cache.keys().next().value);
    }
    cache.set(cacheKey, { ts: Date.now(), data });

    return res.json(data);
  } catch (err) {
    console.error(
      "❌ API-Sports proxy error:",
      endpoint,
      err.response?.status || err.message
    );

    if (cached) {
      return res.json(cached.data);
    }

    return res.status(502).json({ response: [] });
  }
});

module.exports = router;
