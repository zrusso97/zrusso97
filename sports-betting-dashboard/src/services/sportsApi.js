// Fetches real sporting events from ESPN's public API and odds from The Odds API

const ESPN_DIRECT = 'https://site.api.espn.com/apis/site/v2/sports'
const ESPN_PROXY = '/espn-api/apis/site/v2/sports'
const ODDS_DIRECT = 'https://api.the-odds-api.com/v4'
const ODDS_PROXY = '/odds-api/v4'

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

const ODDS_SPORT_KEYS = {
  NBA: 'basketball_nba',
  NHL: 'icehockey_nhl',
  MLB: 'baseball_mlb',
  NFL: 'americanfootball_nfl',
  Soccer: 'soccer_usa_mls',
  'College Basketball': 'basketball_ncaab',
}

// Try fetching with direct URL first, then proxy fallback
async function fetchWithFallback(directUrl, proxyUrl) {
  // Try direct first
  try {
    const res = await fetch(directUrl)
    if (res.ok) return res
  } catch (e) {
    console.log(`Direct fetch failed (${directUrl}), trying proxy...`)
  }
  // Try proxy
  const res = await fetch(proxyUrl)
  if (!res.ok) throw new Error(`HTTP ${res.status}`)
  return res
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

export async function fetchESPNGames(onStatus) {
  const allGames = []
  const dateParam = getTodayDateParam()
  const errors = []
  const sportResults = []

  for (const { key: sport, path } of ESPN_SPORTS) {
    try {
      onStatus?.(`Checking ${sport}...`)
      const directUrl = `${ESPN_DIRECT}/${path}/scoreboard?dates=${dateParam}`
      const proxyUrl = `${ESPN_PROXY}/${path}/scoreboard?dates=${dateParam}`

      const response = await fetchWithFallback(directUrl, proxyUrl)
      const data = await response.json()
      const events = data.events || []

      const parsed = events
        .map(event => parseESPNEvent(event, sport))
        .filter(Boolean)

      sportResults.push(`${sport}: ${parsed.length} games`)
      allGames.push(...parsed)
    } catch (err) {
      const msg = `${sport}: ${err.message}`
      console.error(msg)
      errors.push(msg)
      sportResults.push(`${sport}: FAILED - ${err.message}`)
    }
  }

  console.log('ESPN Results:', sportResults.join(', '))
  onStatus?.(`Found ${allGames.length} total games`)

  if (allGames.length === 0 && errors.length === ESPN_SPORTS.length) {
    throw new Error(`All API calls failed. Errors: ${errors.join('; ')}`)
  }

  return allGames
}

export async function fetchOdds(apiKey) {
  if (!apiKey) return {}

  const oddsMap = {}

  const fetches = Object.entries(ODDS_SPORT_KEYS).map(async ([sport, sportKey]) => {
    try {
      const directUrl = `${ODDS_DIRECT}/sports/${sportKey}/odds/?apiKey=${apiKey}&regions=us&markets=spreads,h2h,totals&oddsFormat=american`
      const proxyUrl = `${ODDS_PROXY}/sports/${sportKey}/odds/?apiKey=${apiKey}&regions=us&markets=spreads,h2h,totals&oddsFormat=american`

      const response = await fetchWithFallback(directUrl, proxyUrl)
      const data = await response.json()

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
      console.warn(`Odds API ${sport}: ${err.message}`)
    }
  })

  await Promise.all(fetches)
  return oddsMap
}

export function matchOdds(espnGame, oddsMap) {
  if (!oddsMap || Object.keys(oddsMap).length === 0) return null

  const homeNorm = espnGame.homeTeam.toLowerCase()
  const awayNorm = espnGame.awayTeam.toLowerCase()

  const exactKey = `${homeNorm}|${awayNorm}`
  if (oddsMap[exactKey]) return oddsMap[exactKey]

  for (const [key, odds] of Object.entries(oddsMap)) {
    const [home, away] = key.split('|')

    if (
      (home.includes(homeNorm) || homeNorm.includes(home)) &&
      (away.includes(awayNorm) || awayNorm.includes(away))
    ) {
      return odds
    }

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
