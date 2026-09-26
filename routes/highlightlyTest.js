const express = require("express");
const router = express.Router();

const client = require("../providers/highlightly/client");
const { getMatches } = require("../providers/highlightly/matches");

/*
==================================================
HIGHLIGHTLY TEST / INSPECTION ROUTES
==================================================
*/

/*
==================================================
MATCH TEST
==================================================
*/

router.get("/test", async (req, res) => {
  try {
    const data = await getMatches({
      homeTeamName: "South Africa",
    });

    res.json({
      success: true,
      provider: "Highlightly",
      count: Array.isArray(data?.data)
        ? data.data.length
        : Array.isArray(data)
        ? data.length
        : 0,
      data,
    });
  } catch (error) {
    console.error(
      "❌ Highlightly test failed:",
      error.message
    );

    res.status(500).json({
      success: false,
      provider: "Highlightly",
      error: error.message,
    });
  }
});

/*
==================================================
LEAGUE INSPECTION
==================================================

Temporary diagnostic endpoint.

This uses the existing authenticated Highlightly
client directly.

Examples:

/api/highlightly/leagues?leagueName=United%20Rugby%20Championship

/api/highlightly/leagues?leagueName=Premiership%20Rugby

The raw Highlightly response is returned so we can
inspect:

- numeric league ID
- league name
- country
- available seasons
==================================================
*/

router.get("/leagues", async (req, res) => {
  try {
    const leagueName =
      String(
        req.query.leagueName || ""
      ).trim();

    if (!leagueName) {
      return res.status(400).json({
        success: false,
        error:
          "leagueName query parameter is required",
      });
    }

    console.log(
      "🔎 HIGHLIGHTLY LEAGUE LOOKUP:",
      leagueName
    );

    const response =
      await client.get(
        "/leagues",
        {
          params: {
            leagueName,
          },
        }
      );

    console.log(
      "🔎 HIGHLIGHTLY LEAGUE RESPONSE:",
      JSON.stringify(
        response.data,
        null,
        2
      )
    );

    res.json({
      success: true,
      provider: "Highlightly",
      leagueName,
      data: response.data,
    });
  } catch (error) {
    console.error(
      "❌ Highlightly league lookup failed:",
      error.message
    );

    if (error.response) {
      console.error(
        "STATUS:",
        error.response.status
      );

      console.error(
        "BODY:",
        JSON.stringify(
          error.response.data,
          null,
          2
        )
      );
    }

    res.status(500).json({
      success: false,
      provider: "Highlightly",
      error: error.message,
      response:
        error.response?.data || null,
    });
  }
});

module.exports = router;