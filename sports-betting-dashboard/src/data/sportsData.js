// Simulated daily sporting events with odds and AI analysis factors
// In production, this would pull from live APIs (ESPN, Odds API, etc.)

const SPORTS = ['NBA', 'NFL', 'MLB', 'NHL', 'Soccer', 'UFC'];

const TEAMS = {
  NBA: [
    'Lakers', 'Celtics', 'Warriors', 'Nuggets', 'Bucks', 'Heat',
    'Suns', '76ers', 'Mavericks', 'Clippers', 'Knicks', 'Kings',
    'Cavaliers', 'Timberwolves', 'Thunder', 'Pacers'
  ],
  NFL: [
    'Chiefs', 'Eagles', '49ers', 'Ravens', 'Lions', 'Cowboys',
    'Bills', 'Dolphins', 'Bengals', 'Texans', 'Packers', 'Jets'
  ],
  MLB: [
    'Dodgers', 'Yankees', 'Braves', 'Astros', 'Rangers', 'Orioles',
    'Phillies', 'Twins', 'Mariners', 'Rays', 'Padres', 'Diamondbacks'
  ],
  NHL: [
    'Bruins', 'Avalanche', 'Panthers', 'Stars', 'Rangers', 'Oilers',
    'Hurricanes', 'Devils', 'Lightning', 'Maple Leafs', 'Jets', 'Knights'
  ],
  Soccer: [
    'Man City', 'Arsenal', 'Real Madrid', 'Barcelona', 'Bayern Munich',
    'PSG', 'Inter Milan', 'Liverpool', 'Dortmund', 'Napoli'
  ],
  UFC: [
    'Fighter A', 'Fighter B', 'Fighter C', 'Fighter D',
    'Fighter E', 'Fighter F', 'Fighter G', 'Fighter H'
  ]
};

function seededRandom(seed) {
  let x = Math.sin(seed) * 10000;
  return x - Math.floor(x);
}

function getTodaySeed() {
  const today = new Date();
  return today.getFullYear() * 10000 + (today.getMonth() + 1) * 100 + today.getDate();
}

function generateOdds(seed) {
  const r = seededRandom(seed);
  if (r < 0.3) {
    const spread = Math.round((r * 20 - 3) * 10) / 10;
    return { type: 'spread', value: spread > 0 ? `+${spread}` : `${spread}`, decimal: 1.91 };
  } else if (r < 0.6) {
    const ml = Math.round((r - 0.3) * 1000 - 200);
    const decimal = ml > 0 ? (ml / 100) + 1 : (100 / Math.abs(ml)) + 1;
    return { type: 'moneyline', value: ml > 0 ? `+${ml}` : `${ml}`, decimal: Math.round(decimal * 100) / 100 };
  } else {
    const total = Math.round((200 + r * 50) * 10) / 10;
    return { type: 'total', value: `O/U ${total}`, decimal: 1.87 + seededRandom(seed + 1) * 0.3 };
  }
}

function generateConfidence(seed) {
  // AI confidence based on multiple "factors"
  const base = 55 + seededRandom(seed) * 35; // 55-90% range
  return Math.round(base * 10) / 10;
}

function generateFactors(seed) {
  const allFactors = [
    { name: 'Recent Form', icon: '📊' },
    { name: 'Head-to-Head', icon: '⚔️' },
    { name: 'Home Advantage', icon: '🏟️' },
    { name: 'Injury Report', icon: '🏥' },
    { name: 'Rest Days', icon: '😴' },
    { name: 'Weather', icon: '🌤️' },
    { name: 'Public Betting %', icon: '👥' },
    { name: 'Line Movement', icon: '📈' },
    { name: 'Motivation', icon: '🔥' },
    { name: 'Historical Trends', icon: '📅' },
  ];

  const count = 3 + Math.floor(seededRandom(seed) * 3);
  const factors = [];
  for (let i = 0; i < count; i++) {
    const idx = Math.floor(seededRandom(seed + i * 7) * allFactors.length);
    const factor = allFactors[idx];
    if (!factors.find(f => f.name === factor.name)) {
      factors.push({
        ...factor,
        score: Math.round((60 + seededRandom(seed + i * 13) * 35) * 10) / 10
      });
    }
  }
  return factors;
}

function generateGameTime(seed) {
  const hours = [12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
  const hour = hours[Math.floor(seededRandom(seed) * hours.length)];
  const minutes = ['00', '15', '30', '45'];
  const min = minutes[Math.floor(seededRandom(seed + 1) * minutes.length)];
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour > 12 ? hour - 12 : hour;
  return `${displayHour}:${min} ${period}`;
}

export function generateDailyEvents() {
  const baseSeed = getTodaySeed();
  const events = [];
  let id = 1;

  // Generate 8-14 events across sports
  const numEvents = 8 + Math.floor(seededRandom(baseSeed) * 7);
  const activeSports = SPORTS.filter((_, i) => seededRandom(baseSeed + i * 100) > 0.2);

  for (let i = 0; i < numEvents; i++) {
    const sportIdx = Math.floor(seededRandom(baseSeed + i * 17) * activeSports.length);
    const sport = activeSports[sportIdx];
    const teams = TEAMS[sport];

    const team1Idx = Math.floor(seededRandom(baseSeed + i * 23) * teams.length);
    let team2Idx = Math.floor(seededRandom(baseSeed + i * 31) * teams.length);
    if (team2Idx === team1Idx) team2Idx = (team2Idx + 1) % teams.length;

    const confidence = generateConfidence(baseSeed + i * 41);
    const odds = generateOdds(baseSeed + i * 53);
    const factors = generateFactors(baseSeed + i * 67);

    // AI pick: team with higher implied confidence
    const pickHome = seededRandom(baseSeed + i * 71) > 0.45;

    events.push({
      id: id++,
      sport,
      homeTeam: teams[team1Idx],
      awayTeam: teams[team2Idx],
      time: generateGameTime(baseSeed + i * 83),
      odds,
      confidence,
      aiPick: pickHome ? teams[team1Idx] : teams[team2Idx],
      pickType: odds.type === 'spread' ? 'Spread' : odds.type === 'moneyline' ? 'Moneyline' : 'Over/Under',
      factors,
      riskLevel: confidence >= 78 ? 'low' : confidence >= 65 ? 'medium' : 'high',
      expectedValue: Math.round((confidence / 100 * odds.decimal - 1) * 10000) / 100,
    });
  }

  // Sort by confidence (highest first)
  events.sort((a, b) => b.confidence - a.confidence);
  return events;
}

export function calculateAllocations(events, totalBudget, riskTolerance = 'low') {
  // Kelly Criterion inspired allocation with conservative fractional sizing
  const kellyFraction = riskTolerance === 'low' ? 0.15 : riskTolerance === 'medium' ? 0.25 : 0.35;

  // Filter to only positive EV bets for low risk
  let eligibleEvents = events;
  if (riskTolerance === 'low') {
    eligibleEvents = events.filter(e => e.confidence >= 68);
  } else if (riskTolerance === 'medium') {
    eligibleEvents = events.filter(e => e.confidence >= 60);
  }

  if (eligibleEvents.length === 0) {
    return { allocations: [], totalPotentialPayout: 0, expectedProfit: 0 };
  }

  // Calculate raw Kelly fractions
  const rawAllocations = eligibleEvents.map(event => {
    const p = event.confidence / 100; // estimated win probability
    const b = event.odds.decimal - 1;   // net decimal odds
    const q = 1 - p;
    const kelly = Math.max(0, (p * b - q) / b);
    const fractionalKelly = kelly * kellyFraction;
    return { event, kelly: fractionalKelly, rawWeight: fractionalKelly };
  }).filter(a => a.kelly > 0);

  if (rawAllocations.length === 0) {
    return { allocations: [], totalPotentialPayout: 0, expectedProfit: 0 };
  }

  // Normalize to total budget
  const totalWeight = rawAllocations.reduce((s, a) => s + a.rawWeight, 0);
  const allocations = rawAllocations.map(a => {
    const percentage = (a.rawWeight / totalWeight) * 100;
    const amount = Math.round((a.rawWeight / totalWeight) * totalBudget * 100) / 100;
    const potentialPayout = Math.round(amount * a.event.odds.decimal * 100) / 100;
    const expectedProfit = Math.round(amount * (a.event.confidence / 100) * (a.event.odds.decimal - 1) * 100) / 100;

    return {
      ...a.event,
      allocation: amount,
      percentage: Math.round(percentage * 10) / 10,
      potentialPayout,
      expectedProfit,
    };
  });

  const totalPotentialPayout = allocations.reduce((s, a) => s + a.potentialPayout, 0);
  const expectedProfit = allocations.reduce((s, a) => s + a.expectedProfit, 0);

  return {
    allocations: allocations.sort((a, b) => b.allocation - a.allocation),
    totalPotentialPayout: Math.round(totalPotentialPayout * 100) / 100,
    expectedProfit: Math.round(expectedProfit * 100) / 100,
  };
}

export const SPORT_ICONS = {
  NBA: '🏀',
  NFL: '🏈',
  MLB: '⚾',
  NHL: '🏒',
  Soccer: '⚽',
  UFC: '🥊',
};

export const RISK_COLORS = {
  low: '#00e676',
  medium: '#ffab40',
  high: '#ff5252',
};
