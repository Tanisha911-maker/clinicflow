const crypto = require('crypto');
const express = require('express');
const pool = require('../db');
const { verifyToken, verifyStaff } = require('../middleware/auth');
const { broadcastQueueUpdate } = require('../realtime/queueHub');

const router = express.Router();

const CLINIC_NAME = 'Cure "N" Care Dental Clinic';

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function getDeskCode() {
  const custom = String(process.env.CHECKIN_CODE || '').trim();
  if (custom) return custom;
  const secret = process.env.JWT_SECRET || 'clinicflow-dev-secret';
  const digest = crypto
    .createHmac('sha256', secret)
    .update('curencare-desk-checkin-v1')
    .digest('hex')
    .slice(0, 12)
    .toUpperCase();
  return `CNC-${digest}`;
}

function isValidDeskCode(input) {
  const expected = Buffer.from(getDeskCode(), 'utf8');
  const provided = Buffer.from(String(input || '').trim(), 'utf8');
  if (expected.length !== provided.length) return false;
  return crypto.timingSafeEqual(expected, provided);
}

function safeBroadcast(dateStr, meta) {
  try {
    if (typeof broadcastQueueUpdate === 'function' && dateStr) {
      Promise.resolve(broadcastQueueUpdate(dateStr, meta)).catch(() => {});
    }
  } catch {
    // Keep check-in successful even if SSE broadcast fails
  }
}

// GET /api/checkin/poster-config — Staff-only desk QR configuration
router.get('/poster-config', verifyToken, verifyStaff, (req, res) => {
  res.json({
    clinicName: CLINIC_NAME,
    code: getDeskCode(),
    todayIST: getTodayIST(),
  });
});

// GET /api/checkin/verify?code=... — Public check that scanned QR code is valid (no PII)
router.get('/verify', (req, res) => {
  res.json({
    valid: isValidDeskCode(req.query.code),
    clinicName: CLINIC_NAME,
    todayIST: getTodayIST(),
  });
});

// GET /api/checkin/today?code=... — Logged-in patient's appointments for today (IST)
router.get('/today', verifyToken, async (req, res) => {
  if (!isValidDeskCode(req.query.code)) {
    return res.status(403).json({
      error: 'Invalid reception QR code. Please scan the latest poster at the front desk.',
    });
  }

  const todayIST = getTodayIST();
  try {
    const result = await pool.query(
      `SELECT a.id, a.doctor_id,
              TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
              LEFT(a.slot_time::text, 5) AS slot_time,
              a.token_number, a.status, a.symptoms,
              d.name AS doctor_name, d.specialty
       FROM appointments a
       JOIN doctors d ON a.doctor_id = d.id
       WHERE a.patient_id = $1
         AND a.appointment_date = $2
         AND a.status != 'cancelled'
       ORDER BY a.slot_time ASC, a.id ASC`,
      [req.user.id, todayIST]
    );
    res.json({ todayIST, appointments: result.rows });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/checkin/self — Patient 1-tap self check-in
router.post('/self', verifyToken, async (req, res) => {
  const appointmentId = Number(req.body?.appointment_id);
  const code = req.body?.code;

  if (!isValidDeskCode(code)) {
    return res.status(403).json({
      error: 'Invalid reception QR code. Please scan the poster at the front desk.',
    });
  }
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Valid appointment ID is required.' });
  }

  const todayIST = getTodayIST();

  try {
    const existingRes = await pool.query(
      `SELECT id, doctor_id, status, token_number,
              TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date
       FROM appointments
       WHERE id = $1 AND patient_id = $2`,
      [appointmentId, req.user.id]
    );

    if (existingRes.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found for your account.' });
    }

    const appt = existingRes.rows[0];
    if (appt.appointment_date !== todayIST) {
      return res.status(400).json({
        error: `This booking is for ${appt.appointment_date}. Self check-in is only open on the visit day.`,
      });
    }

    if (appt.status === 'checked_in') {
      return res.status(409).json({
        error: `Token #${appt.token_number} is already checked in! Please watch the waiting room screen.`,
      });
    }
    if (appt.status !== 'scheduled') {
      return res.status(400).json({
        error: `Cannot self check-in while visit status is "${appt.status}". Please ask reception.`,
      });
    }

    const updatedRes = await pool.query(
      `UPDATE appointments
       SET status = 'checked_in'
       WHERE id = $1 AND patient_id = $2 AND status = 'scheduled'
       RETURNING id, doctor_id,
                 TO_CHAR(appointment_date, 'YYYY-MM-DD') AS appointment_date,
                 LEFT(slot_time::text, 5) AS slot_time,
                 token_number, status, symptoms`,
      [appointmentId, req.user.id]
    );

    const updated = updatedRes.rows[0];
    safeBroadcast(updated.appointment_date, { doctorId: updated.doctor_id });

    res.json({
      message: `Checked in! Please take a seat — Token #${updated.token_number} is now in the live queue.`,
      appointment: updated,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;