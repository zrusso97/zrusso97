// Fetches real sporting events from ESPN's public API and odds from The Odds API
// Uses Vite dev proxy to avoid CORS issues

const ESPN_BASE = '/espn-api/apis/site/v2/sports'
const ODDS_API_BASE = '/odds-api/v4'

function getTodayDateParam() {
  const today = new Date()
  const year = today.getFullYear()
  const month = String(today.getMonth() + 1).padStart(2, '0')
  const day = String(today.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

const ESPN_SPORTS = [
  { key: 'NBA', path: 'basketball/nba' },
  { key: 'NHL', path: 'hockey/nhl' },
  { key: 'MLB', path: 'baseball/mlb' },
  { key: 'NFL', path: 'football/nfl' },
  { key: 'College Basketball', path: 'basketball/mens-college-basketball' },
  { key: 'Soccer', path: 'soccer/usa.1' },
]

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
  })
}

function parseESPNEvent(event, sport) {
  const competition = event.competitions?.[0]
  if (!competition) return null

  const competitors = competition.competitors || []
  const homeTeam = competitors.find(c => c.homeAway === 'home')
  const awayTeam = competitors.find(c => c.homeAway === 'away')

  if (!homeTeam || !awayTeam) return null

  const homeRecord = homeTeam.records?.[0]?.summary || ''
  const awayRecord = awayTeam.records?.[0]?.summary || ''
  const espnOdds = competition.odds?.[0] || {}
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
  const dateParam = getTodayDateParam()
  const errors = []

  const fetches = ESPN_SPORTS.map(async ({ key: sport, path }) => {
    try {
      const url = `${ESPN_BASE}/${path}/scoreboard?dates=${dateParam}`
      console.log(`Fetching ${sport}: ${url}`)
      const response = await fetch(url)

      if (!response.ok) {
        console.warn(`${sport} API returned ${response.status}`)
        return []
      }

      const data = await response.json()
      const events = data.events || []
      console.log(`${sport}: found ${events.length} events`)

      return events
        .map(event => parseESPNEvent(event, sport))
        .filter(Boolean)
    } catch (err) {
      const msg = `Failed to fetch ${sport}: ${err.message}`
      console.error(msg)
      errors.push(msg)
      return []
    }
  })

  const results = await Promise.all(fetches)
  results.forEach(games => allGames.push(...games))

  if (allGames.length === 0 && errors.length > 0) {
    throw new Error(`API errors: ${errors.join('; ')}`)
  }

  return allGames
}

export async function fetchOdds(apiKey) {
  if (!apiKey) return {}

  const oddsMap = {}

  const fetches = Object.entries(ODDS_SPORT_KEYS).map(async ([sport, sportKey]) => {
    try {
      const url = `${ODDS_API_BASE}/sports/${sportKey}/odds/?apiKey=${apiKey}&regions=us&markets=spreads,h2h,totals&oddsFormat=american`
      console.log(`Fetching odds for ${sport}`)
      const response = await fetch(url)

      if (!response.ok) {
        console.warn(`Odds API for ${sport} returned ${response.status}`)
        return
      }

      const data = await response.json()
      console.log(`${sport} odds: found ${data.length} events`)

      for (const game of data) {
        const key = `${game.home_team}|${game.away_team}`.toLowerCase()
        const bookmaker = game.bookmakers?.[0]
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

export function matchOdds(espnGame, oddsMap) {
  if (!oddsMap || Object.keys(oddsMap).length === 0) return null

  const homeNorm = espnGame.homeTeam.toLowerCase()
  const awayNorm = espnGame.awayTeam.toLowerCase()

  // Try exact match
  const exactKey = `${homeNorm}|${awayNorm}`
  if (oddsMap[exactKey]) return oddsMap[exactKey]

  // Try partial/fuzzy match
  for (const [key, odds] of Object.entries(oddsMap)) {
    const [home, away] = key.split('|')

    // Full name contains
    if (
      (home.includes(homeNorm) || homeNorm.includes(home)) &&
      (away.includes(awayNorm) || awayNorm.includes(away))
    ) {
      return odds
    }

    // Last word match (e.g., "Celtics" matches "Boston Celtics")
    const homeLastWord = homeNorm.split(' ').pop()
    const awayLastWord = awayNorm.split(' ').pop()
    if (
      homeLastWord.length > 3 && awayLastWord.length > 3 &&
      home.includes(homeLastWord) && away.includes(awayLastWord)
    ) {
      return odds
    }
  }

  return null
}
