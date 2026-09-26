const client = require("./client");
const { convertTeams } = require("./converter");

/*
==================================================
RAZ — HIGHLIGHTLY TEAM PROVIDER
==================================================

Highlightly's /teams endpoint does NOT accept:

leagueId
season

Confirmed directly from Highlightly:

property leagueId should not exist
property season should not exist

Therefore RAZ retrieves the available teams using
the supported pagination parameters only.

Competition-specific filtering must NOT be sent
to the Highlightly /teams endpoint.
==================================================
*/

/*
==================================================
GET TEAMS
==================================================
*/

async function getTeams() {
  try {
    const params = {
      limit: 500,
      offset: 0,
    };

    console.log(
      "👥 TEAMS SEARCH:",
      params
    );

    const response =
      await client.get(
        "/teams",
        {
          params,
        }
      );

    console.log(
      "👥 TEAMS RESPONSE:",
      JSON.stringify(
        response.data,
        null,
        2
      )
    );

    const converted =
      convertTeams(
        response.data
      );

    console.log(
      `👥 CONVERTED TEAMS: ${converted.length}`
    );

    return converted;
  } catch (error) {
    if (
      error.response
    ) {
      console.error(
        "========== TEAMS ERROR =========="
      );

      console.error(
        "STATUS:",
        error.response.status
      );

      console.error(
        "REQUEST PARAMS:",
        error.config?.params
      );

      console.error(
        "RESPONSE:",
        JSON.stringify(
          error.response.data,
          null,
          2
        )
      );

      console.error(
        "================================="
      );
    } else {
      console.error(
        "❌ TEAMS NETWORK ERROR:",
        error.message
      );
    }

    throw error;
  }
}

module.exports = {
  getTeams,
};