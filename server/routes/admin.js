
const { runAllReminderJobs } = require('../services/reminderService');
const express = require('express');
const pool = require('../db');
const { verifyToken, verifyStaff } = require('../middleware/auth');
const { broadcastQueueUpdate } = require('../realtime/queueHub');
const router = express.Router();

// Protect every route in this file strictly for logged-in Doctors & Staff
router.use(verifyToken, verifyStaff);

// GET /api/admin/appointments?date=YYYY-MM-DD — Full patient queue for Staff Desk
router.get('/appointments', async (req, res) => {
  const date = req.query.date || new Date().toISOString().split('T')[0];

  try {
    const result = await pool.query(
      `SELECT a.id, a.doctor_id, TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
              LEFT(a.slot_time::text, 5) AS slot_time, a.token_number, a.status,
              a.symptoms, a.reminder_sent,
              u.full_name AS patient_name, u.phone AS patient_phone, u.email AS patient_email,
              d.name AS doctor_name, d.specialty
       FROM appointments a
       JOIN users u ON a.patient_id = u.id
       JOIN doctors d ON a.doctor_id = d.id
       WHERE a.appointment_date = $1
       ORDER BY a.token_number ASC, a.slot_time ASC`,
      [date]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /api/admin/appointments/:id/status — Update patient visit status
router.patch('/appointments/:id/status', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;
  const allowed = ['scheduled', 'checked_in', 'in_consultation', 'completed', 'cancelled'];

  if (!allowed.includes(status)) {
    return res.status(400).json({ error: 'Invalid appointment status.' });
  }

  try {
    const result = await pool.query(
      'UPDATE appointments SET status = $1 WHERE id = $2 RETURNING *',
      [status, id]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }
    const updatedRow = result.rows[0];
broadcastQueueUpdate(updatedRow.appointment_date, {
  doctorId: updatedRow.doctor_id,
  ...(updatedRow.status === 'in_consultation'
    ? { calledToken: updatedRow.token_number, calledAt: Date.now() }
    : {}),
});
    res.json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/admin/call-next — Atomically finishes current patient & calls the next token
router.post('/call-next', async (req, res) => {
  const { doctor_id } = req.body;
  const date = req.body.date || new Date().toISOString().split('T')[0];
  const client = await pool.connect();

  try {
    await client.query('BEGIN');

    const filterClause = doctor_id ? 'AND doctor_id = $2' : '';
    const params = doctor_id ? [date, doctor_id] : [date];

    const completedRes = await client.query(
      `UPDATE appointments
       SET status = 'completed'
       WHERE appointment_date = $1 AND status = 'in_consultation' ${filterClause}
       RETURNING id, token_number`,
      params
    );

    const nextRes = await client.query(
      `SELECT id FROM appointments
       WHERE appointment_date = $1
         AND status IN ('checked_in', 'scheduled')
         ${filterClause}
       ORDER BY CASE WHEN status = 'checked_in' THEN 0 ELSE 1 END,
                token_number ASC, slot_time ASC
       LIMIT 1`,
      params
    );

    let nowServing = null;
    if (nextRes.rows.length > 0) {
      const updated = await client.query(
        `UPDATE appointments SET status = 'in_consultation' WHERE id = $1 RETURNING *`,
        [nextRes.rows[0].id]
      );
      nowServing = updated.rows[0];
    }

    await client.query('COMMIT');
    broadcastQueueUpdate(date, {
  doctorId: nowServing?.doctor_id || doctor_id || null,
  calledToken: nowServing?.token_number || null,
  calledAt: nowServing ? Date.now() : null,
});
    res.json({
      completedCount: completedRes.rows.length,
      nowServing,
      message: nowServing
        ? `Now calling Token #${nowServing.token_number}`
        : 'All waiting patients for today have been seen!',
    });
  } catch (err) {
    await client.query('ROLLBACK');
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/admin/walk-in — Concurrency-safe walk-in token generator
router.post('/walk-in', async (req, res) => {
  const { patient_name, phone, doctor_id, appointment_date, slot_time, symptoms } = req.body;

  if (!patient_name || !doctor_id || !appointment_date || !slot_time) {
    return res.status(400).json({ error: 'Patient name, doctor, date, and slot time are required.' });
  }

  const normalizedTime = slot_time.slice(0, 5);
  const client = await pool.connect();

  try {
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `appt_${doctor_id}_${appointment_date}`,
    ]);

    const guestEmail = `walkin_${Date.now()}_${Math.floor(Math.random() * 1000)}@curencare.local`;
    const userRes = await client.query(
      `INSERT INTO users (full_name, email, phone, password_hash, role)
       VALUES ($1, $2, $3, 'walkin_account', 'patient')
       RETURNING id`,
      [patient_name.trim(), guestEmail, phone?.trim() || null]
    );

    const tokenRes = await client.query(
      `SELECT COALESCE(MAX(token_number), 100) + 1 AS next_token
       FROM appointments WHERE doctor_id = $1 AND appointment_date = $2`,
      [doctor_id, appointment_date]
    );

    const apptRes = await client.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, token_number, status, symptoms)
       VALUES ($1, $2, $3, $4, $5, 'checked_in', $6)
       RETURNING *`,
      [
        userRes.rows[0].id,
        doctor_id,
        appointment_date,
        normalizedTime,
        tokenRes.rows[0].next_token,
        symptoms?.trim() || 'Walk-in Consultation',
      ]
    );

    await client.query('COMMIT');
    broadcastQueueUpdate(appointment_date, { doctorId: doctor_id });
    res.status(201).json(apptRes.rows[0]);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({ error: 'That time slot is already booked. Pick another slot.' });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// POST /api/admin/send-reminders — Mark reminders sent for upcoming appointments
router.post('/send-reminders', async (req, res) => {
  try {
    const result = await runAllReminderJobs();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/admin/analytics — Real PostgreSQL trends & doctor workload
router.get('/analytics', async (req, res) => {
  try {
    const [totalsRes, dailyRes, doctorRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS total_appointments,
          COUNT(*) FILTER (WHERE status = 'completed')::int AS completed,
          COUNT(*) FILTER (WHERE status = 'cancelled')::int AS cancelled,
          COUNT(*) FILTER (WHERE status IN ('scheduled', 'checked_in', 'in_consultation'))::int AS active
        FROM appointments
      `),
      pool.query(`
        SELECT TO_CHAR(appointment_date, 'Mon DD') AS day,
               COUNT(*)::int AS bookings,
               COUNT(*) FILTER (WHERE status = 'completed')::int AS completed
        FROM appointments
        GROUP BY appointment_date
        ORDER BY appointment_date DESC
        LIMIT 7
      `),
      pool.query(`
        SELECT d.name AS doctor_name, d.specialty, COUNT(a.id)::int AS total_bookings
        FROM doctors d
        LEFT JOIN appointments a ON d.id = a.doctor_id AND a.status != 'cancelled'
        GROUP BY d.id, d.name, d.specialty
        ORDER BY total_bookings DESC
      `),
    ]);

    res.json({
      summary: totalsRes.rows[0],
      dailyTrends: dailyRes.rows.reverse(),
      doctorWorkload: doctorRes.rows,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;