/**
 * Love Companion - Journey Timeline Widget
 * Displays REAL data only - no fake/dummy data
 */

(function () {
  const container = document.getElementById('timeline-widget');
  if (!container) return;

  function render() {
    // Get data from OpenAI structured content - NO FALLBACK TO DUMMY DATA
    const data = window.openai?.structuredContent;

    // If no data or hasData is false, show guidance
    if (!data || data.hasData === false) {
      container.innerHTML = `
        <div class="timeline-card">
          <div class="no-data-state">
            <div class="no-data-icon">📊</div>
            <h3>No Timeline Data Available</h3>
            <p>To see your relationship timeline, you need to:</p>
            <ul class="guidance-list">
              <li>Tell the AI about your crush (name, age, job)</li>
              <li>Record some interactions and events</li>
            </ul>
            <p class="guidance-hint">Start by saying: "I have a crush on someone, can you help me?"</p>
          </div>
        </div>
      `;
      return;
    }

    renderTimeline(data);
  }

  function renderTimeline(data) {

  const stageNames = ["Pre-Contact", "Initial Contact", "Building Rapport", "Emotional Connection", "Defining", "Committed"];
  const stageEmoji = ["👀", "👋", "💬", "💕", "💑", "❤️"];
  const momentumIcon = { rising: "📈", stable: "➡️", falling: "📉" };
  const sentimentColor = { positive: "#10b981", negative: "#ef4444", neutral: "#6b7280" };
  const categoryIcon = {
    milestone: "🏆",
    date: "💑",
    conversation: "💬",
    interaction: "👋",
    gift: "🎁",
    conflict: "⚡",
    feeling: "💭",
    other: "📌"
  };

  // Sort months in reverse chronological order
  const months = Object.keys(data.eventsByMonth || {}).sort().reverse();

  // Generate timeline HTML
  let timelineHTML = '';
  for (const month of months) {
    const events = data.eventsByMonth[month];
    const positive = events.filter(e => e.sentiment === "positive").length;
    const negative = events.filter(e => e.sentiment === "negative").length;
    const monthName = new Date(month + "-01").toLocaleDateString('en-US', { year: 'numeric', month: 'long' });

    timelineHTML += `
      <div class="timeline-month">
        <div class="month-header">
          <span class="month-name">${monthName}</span>
          <span class="month-stats">
            <span class="stat-positive">+${positive}</span>
            <span class="stat-negative">-${negative}</span>
          </span>
        </div>
        <div class="month-events">
          ${events.map(event => `
            <div class="timeline-event" style="border-left-color: ${sentimentColor[event.sentiment] || sentimentColor.neutral}">
              <span class="event-icon">${categoryIcon[event.category] || "📌"}</span>
              <div class="event-content">
                <span class="event-date">${event.date.substring(5)}</span>
                <span class="event-desc">${event.description}</span>
              </div>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  const stats = data.stats || { stage: 0, closeness: 0, trust: 0, romanticInterest: 0, momentum: "stable" };
  const milestones = data.milestones || [];

  container.innerHTML = `
    <div class="timeline-card">
      <div class="timeline-header">
        <div class="crush-info">
          <span class="crush-emoji">💕</span>
          <div class="crush-details">
            <h3 class="crush-name">Journey with ${data.crushName}</h3>
            <p class="journey-stats">${data.totalEvents} events recorded</p>
          </div>
        </div>
        <div class="stage-badge">
          <span class="stage-emoji">${stageEmoji[stats.stage] || "👀"}</span>
          <span class="stage-name">${stageNames[stats.stage] || "Unknown"}</span>
        </div>
      </div>

      <div class="stats-grid">
        <div class="stat-item">
          <div class="stat-label">Closeness</div>
          <div class="stat-bar-container">
            <div class="stat-bar closeness-bar" style="width: ${stats.closeness}%"></div>
          </div>
          <div class="stat-value">${stats.closeness}%</div>
        </div>
        <div class="stat-item">
          <div class="stat-label">Trust</div>
          <div class="stat-bar-container">
            <div class="stat-bar trust-bar" style="width: ${stats.trust}%"></div>
          </div>
          <div class="stat-value">${stats.trust}%</div>
        </div>
        <div class="stat-item">
          <div class="stat-label">Interest</div>
          <div class="stat-bar-container">
            <div class="stat-bar interest-bar" style="width: ${stats.romanticInterest}%"></div>
          </div>
          <div class="stat-value">${stats.romanticInterest}%</div>
        </div>
        <div class="stat-item momentum-item">
          <div class="stat-label">Momentum</div>
          <div class="momentum-value">${momentumIcon[stats.momentum] || "➡️"} ${stats.momentum}</div>
        </div>
      </div>

      ${milestones.length > 0 ? `
        <div class="milestones-section">
          <h4>Key Milestones</h4>
          <div class="milestones-list">
            ${milestones.slice(0, 5).map(m => `
              <div class="milestone-item">
                <span class="milestone-icon">🏆</span>
                <span class="milestone-date">${m.date}</span>
                <span class="milestone-desc">${m.description}</span>
              </div>
            `).join('')}
          </div>
        </div>
      ` : ''}

      <div class="timeline-section">
        <h4>Timeline</h4>
        <div class="timeline-container">
          ${timelineHTML || '<p class="no-events">No events recorded yet. Start tracking your interactions!</p>'}
        </div>
      </div>
    </div>
  `;
  }

  // Try to render immediately, then poll if data not ready
  if (window.openai?.structuredContent) {
    render();
  } else {
    // Poll for data (ChatGPT may populate it after script loads)
    let attempts = 0;
    const maxAttempts = 20;
    const interval = setInterval(() => {
      attempts++;
      if (window.openai?.structuredContent || attempts >= maxAttempts) {
        clearInterval(interval);
        render();
      }
    }, 100);
  }
})();
