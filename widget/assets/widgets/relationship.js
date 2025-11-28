/**
 * Love Companion - Relationship Widget
 * Displays REAL data only - no fake/dummy data
 */

(function () {
  const container = document.getElementById('relationship-widget');
  if (!container) return;

  function render() {
    // Get data from OpenAI structured content - NO FALLBACK TO DUMMY DATA
    const data = window.openai?.structuredContent;

    // If no data or hasData is false, show guidance
    if (!data || data.hasData === false) {
      container.innerHTML = `
        <div class="relationship-card">
          <div class="no-data-state">
            <div class="no-data-icon">💕</div>
            <h3>No Relationship Data Available</h3>
            <p>To see your relationship stats, you need to:</p>
            <ul class="guidance-list">
              <li>Tell the AI about your crush (name, age, job, birthday)</li>
              <li>Record some interactions and events</li>
            </ul>
            <p class="guidance-hint">Start by saying: "I have a crush on someone, can you help me?"</p>
          </div>
        </div>
      `;
      return;
    }

    renderWidget(data);
  }

  function renderWidget(data) {
    const moodEmoji = {
      happy: "😊",
      loving: "🥰",
      neutral: "😐",
      sad: "😢",
      excited: "🤩"
    };

    const activityIcon = {
      message: "💬",
      call: "📞",
      gift: "🎁",
      date: "💑",
      photo: "📸"
    };

    const trendIcon = {
      improving: "📈",
      stable: "➡️",
      declining: "📉"
    };

    const partner = data.partner || { name: "Unknown", mood: "neutral", lastInteraction: "Unknown" };
    const status = data.status || { level: "Unknown", score: 0, trend: "stable" };
    const recentActivities = data.recentActivities || [];
    const suggestions = data.suggestions || [];
    const stats = data.stats || {};

    container.innerHTML = `
      <div class="relationship-card">
        <div class="partner-header">
          <div class="partner-avatar">
            ${partner.avatar ? `<img src="${partner.avatar}" alt="${partner.name}">` : '<span class="avatar-placeholder">💕</span>'}
          </div>
          <div class="partner-info">
            <h3 class="partner-name">${partner.name}</h3>
            <p class="partner-mood">${moodEmoji[partner.mood] || "😊"} ${partner.mood}</p>
            <p class="last-interaction">Last interaction: ${partner.lastInteraction}</p>
          </div>
        </div>

        <div class="status-section">
          <div class="status-header">
            <span class="status-label">Relationship Status</span>
            <span class="status-trend">${trendIcon[status.trend] || "➡️"} ${status.trend}</span>
          </div>
          <div class="status-bar-container">
            <div class="status-bar" style="width: ${status.score}%"></div>
          </div>
          <div class="status-details">
            <span class="status-level">${status.level}</span>
            <span class="status-score">${status.score}%</span>
          </div>
        </div>

        ${stats.trust !== undefined ? `
          <div class="extra-stats">
            <div class="mini-stat">
              <span class="mini-stat-label">Trust</span>
              <span class="mini-stat-value">${stats.trust}%</span>
            </div>
            <div class="mini-stat">
              <span class="mini-stat-label">Interest</span>
              <span class="mini-stat-value">${stats.romanticInterest}%</span>
            </div>
            <div class="mini-stat">
              <span class="mini-stat-label">Stage</span>
              <span class="mini-stat-value">${stats.stage}/5</span>
            </div>
          </div>
        ` : ''}

        ${recentActivities.length > 0 ? `
          <div class="activities-section">
            <h4>Recent Activities</h4>
            <ul class="activities-list">
              ${recentActivities.map(activity => `
                <li class="activity-item">
                  <span class="activity-icon">${activityIcon[activity.type] || "📌"}</span>
                  <span class="activity-content">${activity.content}</span>
                  <span class="activity-time">${activity.time}</span>
                </li>
              `).join('')}
            </ul>
          </div>
        ` : `
          <div class="activities-section">
            <h4>Recent Activities</h4>
            <p class="no-activities">No activities recorded yet. Tell the AI about your interactions!</p>
          </div>
        `}

        ${suggestions.length > 0 ? `
          <div class="suggestions-section">
            <h4>Suggestions</h4>
            <ul class="suggestions-list">
              ${suggestions.map(suggestion => `
                <li class="suggestion-item">💡 ${suggestion}</li>
              `).join('')}
            </ul>
          </div>
        ` : ''}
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
