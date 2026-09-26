const client = require("./client");
const { convertMatches } = require("./converter");

/*
==================================================
RAZ — HIGHLIGHTLY MATCH PROVIDER
AUTHORITATIVE LIVE MATCH SOURCE
==================================================

Highlightly's /matches endpoint accepts a single
date parameter.

RAZ therefore retrieves a SMALL controlled window
for normal live/current fixture requests.

For season-based competitions, RAZ can request the
complete season directly from Highlightly.

Currently configured season competitions:

NPC
    Highlightly leagueId: 68864
    season: 2026

URC
    Highlightly leagueId: 65460
    season: 2026

Premiership Rugby
    Highlightly leagueId: 11847
    season: 2026

The season-based approach prevents completed fixtures
from disappearing from the RAZ competition view.

Multiple RAZ pages call getMatches().

The cache prevents repeated Highlightly requests for
the SAME request window.
==================================================
*/

/*
==================================================
DATE HELPERS
==================================================
*/

function formatDate(date) {
  return date.toISOString().split("T")[0];
}

function addDays(date, days) {
  const result = new Date(date);

  result.setUTCDate(
    result.getUTCDate() + days
  );

  return result;
}

/*
==================================================
CACHE
==================================================
*/

const cache = new Map();

const CACHE_TTL = 60 * 1000;

/*
==================================================
RAZ → HIGHLIGHTLY SEASON COMPETITIONS
==================================================

These competitions are requested using their complete
Highlightly season rather than the normal rolling
date window.
==================================================
*/

const SEASON_COMPETITIONS = {
  npc: {
    leagueId: 68864,
    season: 2026,
  },

  urc: {
    leagueId: 65460,
    season: 2026,
  },

  premiership: {
    leagueId: 11847,
    season: 2026,
  },
};

/*
==================================================
RAZ → HIGHLIGHTLY LEAGUE IDS
==================================================

Used for normal date-based requests where a specific
league filter is supplied.
==================================================
*/

const HIGHLIGHTLY_LEAGUE_IDS = {
  npc: 68864,
  urc: 65460,
  premiership: 11847,
};

/*
==================================================
ACTIVE REQUEST LOCKS
==================================================

If two pages request the SAME window at exactly
the same time, they share the same Highlightly
request.

Different requests remain separate.
==================================================
*/

const activeRequests = new Map();

/*
==================================================
CACHE KEY
==================================================
*/

function createCacheKey(options = {}) {
  const normalized = {
    fromDate:
      options.fromDate || null,

    toDate:
      options.toDate || null,

    daysBack:
      options.daysBack !== undefined
        ? Number(options.daysBack)
        : null,

    daysForward:
      options.daysForward !== undefined
        ? Number(options.daysForward)
        : null,

    ...options,
  };

  return JSON.stringify(
    normalized
  );
}

/*
==================================================
SINGLE-DAY FETCH
==================================================
*/

async function fetchMatchesForDate(
  date,
  filters = {}
) {
  const params = {
    timezone: "Africa/Johannesburg",
    limit: 100,
    date,
    ...filters,
  };

  console.log(
    "🏉 MATCH SEARCH:",
    params
  );

  const response =
    await client.get(
      "/matches",
      {
        params,
      }
    );

  const converted =
    convertMatches(
      response.data
    );

  console.log(
    `🏉 HIGHLIGHTLY FIXTURES ${date}: ${converted.length}`
  );

  return converted;
}

/*
==================================================
SEASON FETCH
==================================================

Used for:

NPC 2026
URC 2026
Premiership 2026

Highlightly is queried directly using:

leagueId
season

This allows RAZ to retrieve completed, current and
future fixtures belonging to the competition season.
==================================================
*/

async function fetchSeasonMatches(
  competition,
  config
) {
  const params = {
    timezone: "Africa/Johannesburg",
    limit: 100,
    leagueId: config.leagueId,
    season: config.season,
  };

  console.log(
    `🏉 ${competition.toUpperCase()} SEASON SEARCH:`,
    params
  );

  const response =
    await client.get(
      "/matches",
      {
        params,
      }
    );

  const converted =
    convertMatches(
      response.data
    );

  console.log(
    `🏉 HIGHLIGHTLY ${competition.toUpperCase()} ${config.season} MATCHES: ${converted.length}`
  );

  return converted;
}

/*
==================================================
WINDOW FETCH
==================================================
*/

async function fetchMatchesWindow(
  options = {}
) {
  /*
  --------------------------------------------------
  SEASON COMPETITION MODE
  --------------------------------------------------

  NPC
  URC
  Premiership

  These competitions use their complete configured
  Highlightly season rather than the rolling window.
  --------------------------------------------------
  */

  const requestedLeague =
    String(
      options.league || ""
    )
      .trim()
      .toLowerCase();

  const seasonCompetition =
    SEASON_COMPETITIONS[
      requestedLeague
    ];

  if (seasonCompetition) {
    return fetchSeasonMatches(
      requestedLeague,
      seasonCompetition
    );
  }

  /*
  --------------------------------------------------
  DEFAULT WINDOW
  --------------------------------------------------

  Yesterday
  Today
  Tomorrow
  Day after tomorrow

  Four requests maximum.
  --------------------------------------------------
  */

  const {
    fromDate,
    toDate,
    daysBack = 1,
    daysForward = 2,
    league,
    ...filters
  } = options;

  /*
  --------------------------------------------------
  LEAGUE FILTER
  --------------------------------------------------
  */

  if (league) {
    const key =
      String(league)
        .trim()
        .toLowerCase();

    const highlightlyLeagueId =
      HIGHLIGHTLY_LEAGUE_IDS[
        key
      ];

    if (
      highlightlyLeagueId
    ) {
      filters.leagueId =
        highlightlyLeagueId;
    }
  }

  const today =
    new Date();

  const startDate =
    fromDate
      ? new Date(
          `${fromDate}T00:00:00.000Z`
        )
      : addDays(
          today,
          Number(daysBack)
            ? -Number(daysBack)
            : -1
        );

  const endDate =
    toDate
      ? new Date(
          `${toDate}T00:00:00.000Z`
        )
      : addDays(
          today,
          Number(daysForward)
            ? Number(daysForward)
            : 2
        );

  const dates = [];

  let cursor =
    startDate;

  while (
    cursor <= endDate
  ) {
    dates.push(
      formatDate(cursor)
    );

    cursor =
      addDays(
        cursor,
        1
      );
  }

  console.log(
    `🏉 HIGHLIGHTLY MATCH WINDOW: ${dates[0]} → ${
      dates[dates.length - 1]
    }`
  );

  /*
  --------------------------------------------------
  FETCH DAYS
  --------------------------------------------------
  */

  const allMatches = [];

  for (
    const date of dates
  ) {
    try {
      const matches =
        await fetchMatchesForDate(
          date,
          filters
        );

      allMatches.push(
        ...matches
      );
    } catch (error) {
      /*
      ----------------------------------------------
      ONE DAY FAILING MUST NOT DESTROY THE WINDOW
      ----------------------------------------------
      */

      if (
        error.response
      ) {
        console.error(
          `❌ HIGHLIGHTLY ${date} FAILED:`,
          error.response.status
        );

        console.error(
          JSON.stringify(
            error.response.data,
            null,
            2
          )
        );
      } else {
        console.error(
          `❌ HIGHLIGHTLY ${date} FAILED:`,
          error.message
        );
      }

      /*
      Continue to the next date.
      */
    }
  }

  /*
  --------------------------------------------------
  DEDUPLICATE
  --------------------------------------------------
  */

  const uniqueMatches =
    new Map();

  allMatches.forEach(
    (match) => {
      if (
        !match ||
        !match.id
      ) {
        return;
      }

      uniqueMatches.set(
        String(match.id),
        match
      );
    }
  );

  const result =
    Array.from(
      uniqueMatches.values()
    ).sort(
      (a, b) =>
        new Date(
          a.date
        ).getTime() -
        new Date(
          b.date
        ).getTime()
    );

  console.log(
    `🏉 HIGHLIGHTLY WINDOW TOTAL: ${result.length}`
  );

  return result;
}

/*
==================================================
MAIN
==================================================
*/

async function getMatches(
  options = {}
) {
  const cacheKey =
    createCacheKey(
      options
    );

  const now =
    Date.now();

  /*
  --------------------------------------------------
  CACHE CHECK
  --------------------------------------------------
  */

  const cached =
    cache.get(
      cacheKey
    );

  if (
    cached &&
    now -
      cached.timestamp <
      CACHE_TTL
  ) {
    console.log(
      "⚡ HIGHLIGHTLY CACHE HIT:",
      cached.matches.length,
      cacheKey
    );

    return cached.matches;
  }

  /*
  --------------------------------------------------
  ACTIVE REQUEST CHECK
  --------------------------------------------------
  */

  if (
    activeRequests.has(
      cacheKey
    )
  ) {
    console.log(
      "⏳ HIGHLIGHTLY REQUEST ALREADY RUNNING — SHARING IT:",
      cacheKey
    );

    return activeRequests.get(
      cacheKey
    );
  }

  /*
  --------------------------------------------------
  START NEW REQUEST
  --------------------------------------------------
  */

  const request =
    fetchMatchesWindow(
      options
    );

  activeRequests.set(
    cacheKey,
    request
  );

  try {
    const result =
      await request;

    cache.set(
      cacheKey,
      {
        matches: result,
        timestamp:
          Date.now(),
      }
    );

    return result;
  } finally {
    activeRequests.delete(
      cacheKey
    );
  }
}

/*
==================================================
CLEAR CACHE
==================================================

Useful when we need to force an immediate refresh
after an important event.
==================================================
*/

function clearMatchesCache() {
  cache.clear();

  console.log(
    "🧹 HIGHLIGHTLY MATCH CACHE CLEARED"
  );
}

/*
==================================================
EXPORTS
==================================================
*/

module.exports = {
  getMatches,
  clearMatchesCache,
};