const express = require('express');
const pool = require('../db');
const { verifyToken, verifyStaff } = require('../middleware/auth');
const {
  isSmtpConfigured,
  runAllReminderJobs,
  sendTestEmail,
} = require('../services/reminderService');

const router = express.Router();
router.use(verifyToken, verifyStaff);

// GET /api/reminders/logs — Summary stats + recent reminder delivery logs
router.get('/logs', async (req, res) => {
  const limit = Math.min(100, Math.max(10, Number(req.query.limit) || 50));

  try {
    const [summaryRes, logsRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total,
          COUNT(*) FILTER (WHERE status = 'sent')::int AS sent,
          COUNT(*) FILTER (WHERE status = 'simulated')::int AS simulated,
          COUNT(*) FILTER (WHERE status = 'failed')::int AS failed,
          COUNT(*) FILTER (WHERE status = 'skipped')::int AS skipped
        FROM reminder_logs
      `),
      pool.query(
        `SELECT r.id, r.appointment_id, r.reminder_type, r.recipient_email,
                r.subject, r.status, r.error_message, r.sent_at,
                a.token_number,
                TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
                u.full_name AS patient_name
         FROM reminder_logs r
         JOIN appointments a ON r.appointment_id = a.id
         JOIN users u ON r.patient_id = u.id
         ORDER BY r.sent_at DESC
         LIMIT $1`,
        [limit]
      ),
    ]);

    res.json({
      smtpConfigured: isSmtpConfigured(),
      schedules: [
        'Daily 8:00 AM IST (Today, Tomorrow & Follow-Ups)',
        'Every 15 mins IST (Slots starting in ≤ 45 mins)',
      ],
      summary: summaryRes.rows[0],
      logs: logsRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reminders/run-now — Trigger the cron engine immediately
router.post('/run-now', async (req, res) => {
  try {
    const result = await runAllReminderJobs();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/reminders/test-email — Send a 1-click verification email
router.post('/test-email', async (req, res) => {
  try {
    const result = await sendTestEmail(req.body?.email);
    res.json(result);
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;