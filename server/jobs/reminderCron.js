const cron = require('node-cron');
const {
  isSmtpConfigured,
  runMorningReminders,
  runSoonTurnAlerts,
} = require('../services/reminderService');

let started = false;

function startReminderScheduler() {
  if (started) return;
  started = true;

  // Daily 8:00 AM IST — today's visits, tomorrow's visits, and prescription follow-ups
  cron.schedule(
    '0 8 * * *',
    async () => {
      try {
        const stats = await runMorningReminders();
        console.log('[Cron 8AM IST] Morning & follow-up reminders:', stats);
      } catch (err) {
        console.error('[Cron 8AM IST] Error:', err.message);
      }
    },
    { timezone: 'Asia/Kolkata' }
  );

  // Every 15 minutes IST — upcoming turn alerts (slots starting in 1–45 mins)
  cron.schedule(
    '*/15 * * * *',
    async () => {
      try {
        const stats = await runSoonTurnAlerts();
        if (stats.sent + stats.simulated + stats.failed > 0) {
          console.log('[Cron 15m IST] Upcoming turn alerts:', stats);
        }
      } catch (err) {
        console.error('[Cron 15m IST] Error:', err.message);
      }
    },
    { timezone: 'Asia/Kolkata' }
  );

  console.log(
    `[Reminders] Scheduler active (IST) | Mode: ${
      isSmtpConfigured() ? 'Live SMTP Email' : 'Simulation (set SMTP_USER/SMTP_PASS for live emails)'
    }`
  );
}

module.exports = { startReminderScheduler };