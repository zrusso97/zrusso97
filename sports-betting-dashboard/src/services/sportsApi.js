// Fetches real sporting events from ESPN's public API and odds from The Odds API

const ESPN_BASE = 'https://site.api.espn.com/apis/site/v2/sports'

const ESPN_ENDPOINTS = {
  NBA: `${ESPN_BASE}/basketball/nba/scoreboard`,
  NHL: `${ESPN_BASE}/hockey/nhl/scoreboard`,
  MLB: `${ESPN_BASE}/baseball/mlb/scoreboard`,
  NFL: `${ESPN_BASE}/football/nfl/scoreboard`,
  Soccer: `${ESPN_BASE}/soccer/usa.1/scoreboard`,
  'College Basketball': `${ESPN_BASE}/basketball/mens-college-basketball/scoreboard`,
}

const ODDS_API_BASE = 'https://api.the-odds-api.com/v4'

// Sport keys for The Odds API
const ODDS_SPORT_KEYS = {
  NBA: 'basketball_nba',
  NHL: 'icehockey_nhl',
  MLB: 'baseball_mlb',
  NFL: 'americanfootball_nfl',
  Soccer: 'soccer_usa_mls',
  'College Basketball': 'basketball_ncaab',
}

function formatGameTime(dateStr) {
  const date = new Date(dateStr)
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'America/New_York',
  })
}

function isToday(dateStr) {
  const gameDate = new Date(dateStr)
  const today = new Date()
  // Compare in ET timezone
  const gameDay = gameDate.toLocaleDateString('en-US', { timeZone: 'America/New_York' })
  const todayStr = today.toLocaleDateString('en-US', { timeZone: 'America/New_York' })
  return gameDay === todayStr
}

function parseESPNEvent(event, sport) {
  const competition = event.competitions?.[0]
  if (!competition) return null

  const competitors = competition.competitors || []
  const homeTeam = competitors.find(c => c.homeAway === 'home')
  const awayTeam = competitors.find(c => c.homeAway === 'away')

  if (!homeTeam || !awayTeam) return null

  // Get records if available
  const homeRecord = homeTeam.records?.[0]?.summary || ''
  const awayRecord = awayTeam.records?.[0]?.summary || ''

  // Get odds from ESPN if available
  const espnOdds = competition.odds?.[0] || {}

  // Game status
  const status = competition.status?.type?.name || 'STATUS_SCHEDULED'
  const statusDetail = competition.status?.type?.shortDetail || ''

  return {
    espnId: event.id,
    sport,
    homeTeam: homeTeam.team?.displayName || homeTeam.team?.name || 'TBD',
    awayTeam: awayTeam.team?.displayName || awayTeam.team?.name || 'TBD',
    homeAbbr: homeTeam.team?.abbreviation || '',
    awayAbbr: awayTeam.team?.abbreviation || '',
    homeLogo: homeTeam.team?.logo || '',
    awayLogo: awayTeam.team?.logo || '',
    homeRecord,
    awayRecord,
    time: formatGameTime(event.date),
    rawDate: event.date,
    status,
    statusDetail,
    espnSpread: espnOdds.details || '',
    espnOverUnder: espnOdds.overUnder || null,
    venue: competition.venue?.fullName || '',
    broadcast: competition.broadcasts?.[0]?.names?.[0] || '',
  }
}

export async function fetchESPNGames() {
  const allGames = []

  const fetches = Object.entries(ESPN_ENDPOINTS).map(async ([sport, url]) => {
    try {
      const response = await fetch(url)
      if (!response.ok) return []
      const data = await response.json()
      const events = data.events || []

      return events
        .filter(event => {
          // Include today's games and games in progress
          const status = event.competitions?.[0]?.status?.type?.name
          return isToday(event.date) || status === 'STATUS_IN_PROGRESS'
        })
        .map(event => parseESPNEvent(event, sport))
        .filter(Boolean)
    } catch (err) {
      console.warn(`Failed to fetch ${sport} games:`, err.message)
      return []
    }
  })

  const results = await Promise.all(fetches)
  results.forEach(games => allGames.push(...games))

  return allGames
}

export async function fetchOdds(apiKey) {
  if (!apiKey) return {}

  const oddsMap = {}

  const fetches = Object.entries(ODDS_SPORT_KEYS).map(async ([sport, sportKey]) => {
    try {
      const url = `${ODDS_API_BASE}/sports/${sportKey}/odds/?apiKey=${apiKey}&regions=us&markets=spreads,h2h,totals&oddsFormat=american`
      const response = await fetch(url)
      if (!response.ok) return

      const data = await response.json()

      for (const game of data) {
        // Create a key to match with ESPN data
        const key = `${game.home_team}|${game.away_team}`.toLowerCase()
        const bookmaker = game.bookmakers?.[0] // Use first bookmaker (usually top one)

        if (!bookmaker) continue

        const markets = {}
        for (const market of bookmaker.markets || []) {
          markets[market.key] = market.outcomes
        }

        oddsMap[key] = {
          bookmaker: bookmaker.title,
          markets,
          commence_time: game.commence_time,
          allBookmakers: game.bookmakers || [],
        }
      }
    } catch (err) {
      console.warn(`Failed to fetch odds for ${sport}:`, err.message)
    }
  })

  await Promise.all(fetches)
  return oddsMap
}

// Try to fuzzy match ESPN team names with Odds API team names
export function matchOdds(espnGame, oddsMap) {
  const homeNorm = espnGame.homeTeam.toLowerCase()
  const awayNorm = espnGame.awayTeam.toLowerCase()

  // Try exact match
  const exactKey = `${homeNorm}|${awayNorm}`
  if (oddsMap[exactKey]) return oddsMap[exactKey]

  // Try partial match (team name contained in key)
  for (const [key, odds] of Object.entries(oddsMap)) {
    const [home, away] = key.split('|')
    if (
      (home.includes(homeNorm) || homeNorm.includes(home)) &&
      (away.includes(awayNorm) || awayNorm.includes(away))
    ) {
      return odds
    }
    // Try last word match (e.g., "Celtics" matches "Boston Celtics")
    const homeLastWord = homeNorm.split(' ').pop()
    const awayLastWord = awayNorm.split(' ').pop()
    if (home.includes(homeLastWord) && away.includes(awayLastWord)) {
      return odds
    }
  }

  return null
}
