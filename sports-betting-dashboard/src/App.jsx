import { useState, useEffect, useMemo } from 'react'
import './App.css'
import { fetchTodaysEvents, calculateAllocations, SPORT_ICONS, RISK_COLORS } from './data/sportsData'

function App() {
  const [budget, setBudget] = useState('')
  const [riskLevel, setRiskLevel] = useState('low')
  const [sportFilter, setSportFilter] = useState('All')
  const [events, setEvents] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)
  const [showAllocations, setShowAllocations] = useState(false)
  const [dataSource, setDataSource] = useState('')
  const [loadingStatus, setLoadingStatus] = useState('')

  // Load today's real events on mount
  useEffect(() => {
    loadEvents()
  }, [])

  async function loadEvents() {
    setLoading(true)
    setError(null)
    setLoadingStatus('Connecting to sports APIs...')
    try {
      const oddsApiKey = import.meta.env.VITE_ODDS_API_KEY || ''
      const dailyEvents = await fetchTodaysEvents(oddsApiKey, (status) => {
        setLoadingStatus(status)
      })
      setEvents(dailyEvents)
      setDataSource(oddsApiKey ? 'ESPN + The Odds API' : 'ESPN')

      if (dailyEvents.length === 0) {
        setError('No games scheduled for today across any sport. This can happen on light schedule days. Try refreshing later.')
      }
    } catch (err) {
      console.error('Failed to fetch events:', err)
      setError(`Failed to load events: ${err.message}`)
    } finally {
      setLoading(false)
      setLoadingStatus('')
    }
  }

  // Calculate allocations when budget changes
  const allocationData = useMemo(() => {
    const numBudget = parseFloat(budget)
    if (!numBudget || numBudget <= 0 || !showAllocations) {
      return { allocations: [], totalPotentialPayout: 0, expectedProfit: 0 }
    }
    return calculateAllocations(events, numBudget, riskLevel)
  }, [events, budget, riskLevel, showAllocations])

  // Get unique sports for filter
  const availableSports = useMemo(() => {
    const sports = [...new Set(events.map(e => e.sport))]
    return ['All', ...sports]
  }, [events])

  // Filter events
  const filteredEvents = useMemo(() => {
    if (sportFilter === 'All') return events
    return events.filter(e => e.sport === sportFilter)
  }, [events, sportFilter])

  // Get allocation for a specific event
  const getAllocation = (eventId) => {
    return allocationData.allocations.find(a => a.id === eventId)
  }

  const today = new Date()
  const dateStr = today.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric'
  })

  const handleGenerate = () => {
    if (!budget || parseFloat(budget) <= 0) return
    setShowAllocations(true)
  }

  const handleBudgetChange = (e) => {
    const val = e.target.value.replace(/[^0-9.]/g, '')
    setBudget(val)
    setShowAllocations(false)
  }

  const handleQuickAmount = (amount) => {
    setBudget(amount.toString())
    setShowAllocations(false)
  }

  const totalGames = events.length
  const highConfGames = events.filter(e => e.confidence >= 75).length
  const avgConfidence = events.length > 0
    ? Math.round(events.reduce((s, e) => s + e.confidence, 0) / events.length * 10) / 10
    : 0
  const lowRiskGames = events.filter(e => e.riskLevel === 'low').length

  return (
    <div className="app">
      {/* Header */}
      <header className="header">
        <div className="header-left">
          <div className="logo-icon">B</div>
          <div className="logo-text">
            <h1>BetGenius AI</h1>
            <span>Live Sports Intelligence</span>
          </div>
        </div>
        <div className="header-right">
          <div className="ai-status">
            <div className="ai-status-dot" />
            {dataSource ? `Live Data: ${dataSource}` : 'Connecting...'}
          </div>
          <div className="date-display">{dateStr}</div>
        </div>
      </header>

      {/* Stats Row */}
      <div className="stats-row">
        <div className="stat-card">
          <div className="stat-label">Today's Events</div>
          <div className="stat-value gradient">{totalGames}</div>
          <div className="stat-sub">Across {availableSports.length - 1} sports</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">High Confidence Picks</div>
          <div className="stat-value green">{highConfGames}</div>
          <div className="stat-sub">{'>'}75% AI confidence</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Avg AI Confidence</div>
          <div className="stat-value amber">{avgConfidence}%</div>
          <div className="stat-sub">Across all analyzed games</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Low Risk Picks</div>
          <div className="stat-value green">{lowRiskGames}</div>
          <div className="stat-sub">Optimal for safe returns</div>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-grid">
        {/* Budget Panel */}
        <aside className="budget-panel">
          <div className="panel-title">
            <div className="panel-title-icon">$</div>
            Budget Allocator
          </div>

          <div className="budget-input-group">
            <label>Total Budget</label>
            <div className="budget-input-wrapper">
              <span className="dollar-sign">$</span>
              <input
                type="text"
                className="budget-input"
                placeholder="0.00"
                value={budget}
                onChange={handleBudgetChange}
              />
            </div>
          </div>

          <div className="quick-amounts">
            {[50, 100, 250, 500, 1000, 5000].map(amount => (
              <button
                key={amount}
                className={`quick-amount-btn ${budget === amount.toString() ? 'active' : ''}`}
                onClick={() => handleQuickAmount(amount)}
              >
                ${amount >= 1000 ? `${amount / 1000}k` : amount}
              </button>
            ))}
          </div>

          <div className="risk-selector">
            <label>Risk Tolerance</label>
            <div className="risk-options">
              {['low', 'medium', 'high'].map(level => (
                <button
                  key={level}
                  className={`risk-option ${riskLevel === level ? `active ${level}` : ''}`}
                  onClick={() => { setRiskLevel(level); setShowAllocations(false); }}
                >
                  {level === 'low' ? 'Conservative' : level === 'medium' ? 'Balanced' : 'Aggressive'}
                </button>
              ))}
            </div>
          </div>

          <button className="generate-btn" onClick={handleGenerate} disabled={loading}>
            Generate AI Recommendations
          </button>

          {showAllocations && allocationData.allocations.length > 0 && (
            <>
              <div className="payout-summary">
                <div className="payout-row">
                  <span className="payout-label">Total Wagered</span>
                  <span className="payout-value">${parseFloat(budget).toLocaleString()}</span>
                </div>
                <div className="payout-row">
                  <span className="payout-label">Bets Placed</span>
                  <span className="payout-value">{allocationData.allocations.length}</span>
                </div>
                <div className="payout-divider" />
                <div className="payout-row">
                  <span className="payout-label">Potential Payout</span>
                  <span className="payout-value big">
                    ${allocationData.totalPotentialPayout.toLocaleString()}
                  </span>
                </div>
                <div className="payout-row">
                  <span className="payout-label">Expected Profit</span>
                  <span className="payout-value green">
                    +${allocationData.expectedProfit.toLocaleString()}
                  </span>
                </div>
              </div>

              <div className="ai-insight">
                <div className="ai-insight-header">
                  <span>🧠</span> AI Strategy Note
                </div>
                <p>
                  {riskLevel === 'low'
                    ? "Using conservative fractional Kelly Criterion. Only selecting bets with >68% confidence and positive expected value. Your bankroll is protected with diversified, high-probability picks."
                    : riskLevel === 'medium'
                    ? "Balanced approach with moderate Kelly sizing. Including bets above 60% confidence for broader coverage. Good risk/reward ratio across the portfolio."
                    : "Aggressive Kelly sizing for maximum returns. Including wider range of events. Higher variance but maximum upside potential. Ensure proper bankroll management."}
                </p>
              </div>
            </>
          )}

          {showAllocations && allocationData.allocations.length === 0 && (
            <div className="ai-insight">
              <div className="ai-insight-header">
                <span>🧠</span> AI Strategy Note
              </div>
              <p>
                No positive expected value bets found at this risk level.
                Consider adjusting your risk tolerance for more options.
              </p>
            </div>
          )}
        </aside>

        {/* Events Column */}
        <main className="events-panel">
          <div className="events-header">
            <div className="events-title">
              <span>Today's AI Picks</span>
              <span style={{ fontSize: 13, color: 'var(--text-muted)', fontWeight: 500 }}>
                ({filteredEvents.length} events)
              </span>
            </div>
            <div className="events-actions">
              <button className="refresh-btn" onClick={loadEvents} disabled={loading}>
                {loading ? 'Refreshing...' : 'Refresh'}
              </button>
              <div className="sport-filters">
                {availableSports.map(sport => (
                  <button
                    key={sport}
                    className={`sport-filter ${sportFilter === sport ? 'active' : ''}`}
                    onClick={() => setSportFilter(sport)}
                  >
                    {sport !== 'All' && <span>{SPORT_ICONS[sport]}</span>}
                    {sport}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {loading ? (
            <div className="loading-container">
              <div className="loading-spinner" />
              <div className="loading-text">Fetching today's live sporting events...</div>
              {loadingStatus && <div className="loading-sub">{loadingStatus}</div>}
            </div>
          ) : error && events.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">📡</div>
              <h3>No Events Available</h3>
              <p>{error}</p>
              <button className="retry-btn" onClick={loadEvents}>
                Try Again
              </button>
            </div>
          ) : filteredEvents.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-icon">🔍</div>
              <h3>No Events Found</h3>
              <p>No events match your current filter. Try selecting a different sport.</p>
            </div>
          ) : (
            filteredEvents.map((event, index) => {
              const allocation = getAllocation(event.id)
              return (
                <div
                  key={event.id}
                  className={`event-card ${allocation ? 'highlighted' : ''}`}
                  style={{ animationDelay: `${0.1 + index * 0.08}s` }}
                >
                  {/* Top row */}
                  <div className="event-top">
                    <div className="event-sport-badge">
                      <span>{SPORT_ICONS[event.sport]}</span>
                      {event.sport}
                    </div>
                    <div className="event-meta">
                      <div className="event-time">{event.time} ET</div>
                      {event.broadcast && (
                        <div className="event-broadcast">{event.broadcast}</div>
                      )}
                    </div>
                  </div>

                  {/* Matchup */}
                  <div className="event-matchup">
                    <div className={`team-name ${event.aiPick === event.awayTeam ? 'picked' : ''}`}>
                      <span className="team-label">{event.awayTeam}</span>
                      {event.awayRecord && (
                        <span className="team-record">{event.awayRecord}</span>
                      )}
                    </div>
                    <div className="vs">VS</div>
                    <div className={`team-name ${event.aiPick === event.homeTeam ? 'picked' : ''}`}>
                      <span className="team-label">{event.homeTeam}</span>
                      {event.homeRecord && (
                        <span className="team-record">{event.homeRecord}</span>
                      )}
                    </div>
                  </div>

                  {/* Venue */}
                  {event.venue && (
                    <div className="event-venue">{event.venue}</div>
                  )}

                  {/* Details */}
                  <div className="event-details">
                    <div className="event-detail">
                      <div className="event-detail-label">AI Pick</div>
                      <div className="event-detail-value" style={{ color: '#00D4AA' }}>
                        {event.aiPick}
                      </div>
                    </div>
                    <div className="event-detail">
                      <div className="event-detail-label">Odds ({event.pickType})</div>
                      <div className="event-detail-value">{event.odds.value}</div>
                    </div>
                    <div className="event-detail">
                      <div className="event-detail-label">Risk Level</div>
                      <div className="event-detail-value" style={{ color: RISK_COLORS[event.riskLevel] }}>
                        {event.riskLevel.charAt(0).toUpperCase() + event.riskLevel.slice(1)}
                      </div>
                    </div>
                  </div>

                  {/* Confidence Bar */}
                  <div className="confidence-bar-wrapper">
                    <div className="confidence-bar-label">
                      <span>AI Confidence</span>
                      <span style={{ color: event.confidence >= 75 ? '#00E676' : event.confidence >= 65 ? '#FFB347' : '#FF6B6B' }}>
                        {event.confidence}%
                      </span>
                    </div>
                    <div className="confidence-bar">
                      <div
                        className="confidence-bar-fill"
                        style={{ width: `${event.confidence}%` }}
                      />
                    </div>
                  </div>

                  {/* AI Factors */}
                  <div className="event-factors">
                    {event.factors.map((factor, i) => (
                      <div key={i} className="factor-tag">
                        <span>{factor.icon}</span>
                        {factor.name}
                        <span className="factor-score">{factor.score}%</span>
                      </div>
                    ))}
                  </div>

                  {/* Allocation (if budget is set) */}
                  {allocation && (
                    <div className="allocation-section">
                      <div className="allocation-header">
                        <span className="allocation-amount">${allocation.allocation.toLocaleString()}</span>
                        <span className="allocation-pct">{allocation.percentage}% of budget</span>
                      </div>
                      <div className="allocation-bar">
                        <div
                          className="allocation-bar-fill"
                          style={{ width: `${allocation.percentage}%` }}
                        />
                      </div>
                      <div className="allocation-payout">
                        <span>Potential return: ${allocation.potentialPayout.toLocaleString()}</span>
                        <span>+${allocation.expectedProfit.toLocaleString()} expected</span>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </main>
      </div>

      {/* Footer */}
      <footer style={{
        textAlign: 'center',
        padding: '40px 0 20px',
        color: 'var(--text-muted)',
        fontSize: '12px',
        lineHeight: '1.8'
      }}>
        <div style={{ marginBottom: 8, fontWeight: 600 }}>
          BetGenius AI - Powered by Live Sports Data & Advanced Analytics
        </div>
        <div>
          For entertainment and educational purposes only. AI predictions are based on real-time odds,
          statistical models, and market analysis. Always gamble responsibly. Past performance does not guarantee future results.
        </div>
      </footer>
    </div>
  )
}

export default App
