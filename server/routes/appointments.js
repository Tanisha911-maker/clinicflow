const express = require('express');
const pool = require('../db');
const { verifyToken } = require('../middleware/auth');
const { broadcastQueueUpdate } = require('../realtime/queueHub');

const router = express.Router();

// Protect all patient appointment routes with JWT login
router.use(verifyToken);

function safeBroadcast(dateStr, meta) {
  try {
    if (typeof broadcastQueueUpdate === 'function' && dateStr) {
      Promise.resolve(broadcastQueueUpdate(dateStr, meta)).catch(() => {});
    }
  } catch {
    // Never turn a saved booking into a 500 error if SSE broadcast fails
  }
}

// GET /api/appointments/my — Logged-in patient's appointments
router.get('/my', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT a.id, a.doctor_id,
              TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
              LEFT(a.slot_time::text, 5) AS slot_time,
              a.token_number, a.status, a.symptoms, a.reminder_sent,
              d.name AS doctor_name, d.specialty
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       WHERE a.patient_id = $1
       ORDER BY a.appointment_date DESC, a.slot_time DESC, a.id DESC`,
      [req.user.id]
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/appointments — Book a new slot (ACID transaction + double-booking lock)
router.post('/', async (req, res) => {
  const doctorId = Number(req.body.doctor_id);
  const appointmentDate = String(req.body.appointment_date || '').trim();
  const slotTime = String(req.body.slot_time || '').trim().slice(0, 5);
  const symptoms = String(req.body.symptoms || '').trim() || 'Dental Consultation';

  if (
    !Number.isInteger(doctorId) ||
    doctorId <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(appointmentDate) ||
    !/^\d{2}:\d{2}$/.test(slotTime)
  ) {
    return res.status(400).json({ error: 'Valid doctor, date, and time slot are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    // Serialize token numbering per doctor + date
    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `appt_${doctorId}_${appointmentDate}`,
    ]);

    const tokenRes = await client.query(
      `SELECT COALESCE(MAX(token_number), 100) + 1 AS next_token
       FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2`,
      [doctorId, appointmentDate]
    );
    const nextToken = tokenRes.rows[0].next_token;

    const insertRes = await client.query(
      `INSERT INTO appointments (patient_id, doctor_id, appointment_date, slot_time, token_number, status, symptoms)
       VALUES ($1, $2, $3, $4, $5, 'scheduled', $6)
       RETURNING id, patient_id, doctor_id,
                 TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                 LEFT(slot_time::text, 5) AS slot_time,
                 token_number, status, symptoms, reminder_sent`,
      [req.user.id, doctorId, appointmentDate, slotTime, nextToken, symptoms]
    );

    const created = insertRes.rows[0];
    await client.query('COMMIT');

    safeBroadcast(created.appointment_date, { doctorId: created.doctor_id });
    res.status(201).json(created);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({
        error: 'That time slot was just booked by another patient. Please pick another slot.',
      });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PATCH /api/appointments/:id/reschedule — Move a scheduled visit to a new date/slot
router.patch('/:id/reschedule', async (req, res) => {
  const id = Number(req.params.id);
  const newDate = String(req.body.appointment_date || '').trim();
  const newTime = String(req.body.slot_time || '').trim().slice(0, 5);

  if (
    !Number.isInteger(id) ||
    id <= 0 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(newDate) ||
    !/^\d{2}:\d{2}$/.test(newTime)
  ) {
    return res
      .status(400)
      .json({ error: 'Valid appointment ID, new date, and new time slot are required.' });
  }

  const client = await pool.connect();
  try {
    await client.query('BEGIN');

    const existingRes = await client.query(
      `SELECT id, doctor_id, status,
              TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date,
              token_number
       FROM appointments
       WHERE id = $1 AND patient_id = $2
       FOR UPDATE`,
      [id, req.user.id]
    );

    if (existingRes.rows.length === 0) {
      await client.query('ROLLBACK');
      return res.status(404).json({ error: 'Appointment not found.' });
    }

    const existing = existingRes.rows[0];
    if (existing.status !== 'scheduled') {
      await client.query('ROLLBACK');
      return res.status(400).json({ error: 'Only scheduled appointments can be rescheduled.' });
    }

    const oldDate = existing.appointment_date;
    let nextToken = existing.token_number;

    await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [
      `appt_${existing.doctor_id}_${newDate}`,
    ]);

    if (newDate !== oldDate) {
      const tokenRes = await client.query(
        `SELECT COALESCE(MAX(token_number), 100) + 1 AS next_token
         FROM appointments
         WHERE doctor_id = $1 AND appointment_date = $2`,
        [existing.doctor_id, newDate]
      );
      nextToken = tokenRes.rows[0].next_token;
    }

    const updateRes = await client.query(
      `UPDATE appointments
       SET appointment_date = $1, slot_time = $2, token_number = $3
       WHERE id = $4 AND patient_id = $5
       RETURNING id, patient_id, doctor_id,
                 TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                 LEFT(slot_time::text, 5) AS slot_time,
                 token_number, status, symptoms, reminder_sent`,
      [newDate, newTime, nextToken, id, req.user.id]
    );

    const updated = updateRes.rows[0];
    await client.query('COMMIT');

    safeBroadcast(oldDate, { doctorId: updated.doctor_id });
    if (updated.appointment_date !== oldDate) {
      safeBroadcast(updated.appointment_date, { doctorId: updated.doctor_id });
    }

    res.json(updated);
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      return res.status(409).json({
        error: 'That new time slot is already booked. Please pick another slot.',
      });
    }
    res.status(500).json({ error: err.message });
  } finally {
    client.release();
  }
});

// PATCH /api/appointments/:id/cancel — Cancel a visit and release its slot
router.patch('/:id/cancel', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) {
    return res.status(400).json({ error: 'Invalid appointment ID.' });
  }

  try {
    const updateRes = await pool.query(
      `UPDATE appointments
       SET status = 'cancelled'
       WHERE id = $1
         AND patient_id = $2
         AND status IN ('scheduled', 'checked_in')
       RETURNING id, patient_id, doctor_id,
                 TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                 LEFT(slot_time::text, 5) AS slot_time,
                 token_number, status, symptoms, reminder_sent`,
      [id, req.user.id]
    );

    if (updateRes.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found or cannot be cancelled.' });
    }

    const cancelled = updateRes.rows[0];
    safeBroadcast(cancelled.appointment_date, { doctorId: cancelled.doctor_id });
    res.json(cancelled);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;