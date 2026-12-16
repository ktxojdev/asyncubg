/**
 * 🌙 MIDNIGHT - Home View Module
 */
const homePage = {
  init() {
    this.updateLatency();
    setInterval(() => this.updateLatency(), 15000);
  },

  updateLatency() {
    const start = performance.now();
    fetch('/api/ai/models')
      .then(() => {
        const ping = Math.max(12, Math.round(performance.now() - start));
        const el = document.getElementById('ping-latency');
        if (el) el.textContent = `${ping} ms`;
      })
      .catch(() => {});
  }
};

window.homePage = homePage;
