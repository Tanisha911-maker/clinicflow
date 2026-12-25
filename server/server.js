const express = require('express');
const cors = require('cors');
require('dotenv').config();
const { startReminderScheduler } = require('./jobs/reminderCron');
const pool = require('./db');

const app = express();
app.use(cors());
app.use(express.json());

startReminderScheduler();

// Core ClinicFlow API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/doctors', require('./routes/doctors'));
app.use('/api/appointments', require('./routes/appointments'));
app.use('/api/queue', require('./routes/queue'));
app.use('/api/admin', require('./routes/admin'));
app.use('/api/records', require('./routes/records'));
app.use('/api/reminders', require('./routes/reminders'));
app.use('/api/checkin', require('./routes/checkin'));

// Health-check endpoint
app.get('/api/health', async (req, res) => {
  try {
    const result = await pool.query('SELECT NOW()');
    res.json({
      status: 'ok',
      message: 'ClinicFlow Backend & PostgreSQL Connected!',
      time: result.rows[0].now,
    });
  } catch (err) {
    res.status(500).json({ status: 'error', error: err.message });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`ClinicFlow server running on http://localhost:${PORT}`);
  startReminderScheduler();
});