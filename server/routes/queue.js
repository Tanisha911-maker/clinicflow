const express = require('express');
const pool = require('../db');
const { subscribeQueueClient, getConnectedQueueClients } = require('../realtime/queueHub');

const router = express.Router();

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function parseDateParam(rawDate) {
  if (typeof rawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rawDate)) {
    return rawDate;
  }
  return getTodayIST();
}

function parseDoctorId(rawId) {
  const num = Number(rawId);
  return Number.isInteger(num) && num > 0 ? num : null;
}

async function getLiveQueueSnapshot(date, doctorId = null) {
  const params = [date];
  let doctorFilter = '';
  let avgSlotMins = 20;

  if (doctorId) {
    params.push(doctorId);
    doctorFilter = 'AND a.doctor_id = $2';
    const docRes = await pool.query('SELECT slot_duration_mins FROM doctors WHERE id = $1', [
      doctorId,
    ]);
    if (docRes.rows[0]?.slot_duration_mins) {
      avgSlotMins = docRes.rows[0].slot_duration_mins;
    }
  }

  const result = await pool.query(
    `SELECT a.token_number, a.status, LEFT(a.slot_time::text, 5) AS slot_time,
            a.doctor_id, d.name AS doctor_name
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.appointment_date = $1
       AND a.status != 'cancelled'
       ${doctorFilter}
     ORDER BY a.token_number ASC, a.slot_time ASC`,
    params
  );

  const rows = result.rows;
  const activeConsultations = rows.filter((r) => r.status === 'in_consultation');
  const inConsultation = activeConsultations[activeConsultations.length - 1] || null;
  const waiting = rows.filter((r) => ['scheduled', 'checked_in'].includes(r.status));
  const completedCount = rows.filter((r) => r.status === 'completed').length;

  return {
    date,
    doctor_id: doctorId,
    updated_at: new Date().toISOString(),
    now_serving_token: inConsultation ? inConsultation.token_number : null,
    now_serving_doctor: inConsultation ? inConsultation.doctor_name : null,
    active_sessions: activeConsultations.map((c) => ({
      token_number: c.token_number,
      doctor_id: c.doctor_id,
      doctor_name: c.doctor_name,
      slot_time: c.slot_time,
    })),
    waiting_count: waiting.length,
    completed_count: completedCount,
    estimated_wait_mins: waiting.length * avgSlotMins,
    upcoming_tokens: waiting.slice(0, 10).map((w) => ({
      token_number: w.token_number,
      slot_time: w.slot_time,
      status: w.status,
      doctor_id: w.doctor_id,
      doctor_name: w.doctor_name,
    })),
    connected_viewers: getConnectedQueueClients(),
  };
}

router.get('/live', async (req, res) => {
  try {
    const date = parseDateParam(req.query.date);
    const doctorId = parseDoctorId(req.query.doctor_id);
    const snapshot = await getLiveQueueSnapshot(date, doctorId);
    res.json(snapshot);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.get('/stream', async (req, res) => {
  const date = parseDateParam(req.query.date);
  const doctorId = parseDoctorId(req.query.doctor_id);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');
  if (typeof res.flushHeaders === 'function') res.flushHeaders();

  const writeEvent = (eventName, payload) => {
    if (res.writableEnded || res.destroyed) return;
    res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
  };

  const sendSnapshot = async (eventMeta = null) => {
    if (res.writableEnded || res.destroyed) return;
    const snapshot = await getLiveQueueSnapshot(date, doctorId);
    if (eventMeta && eventMeta.calledToken) {
      snapshot.announcement = {
        token_number: eventMeta.calledToken,
        doctor_id: eventMeta.doctorId || null,
        called_at: eventMeta.calledAt || Date.now(),
      };
    }
    writeEvent('queue_update', snapshot);
  };

  const unsubscribe = subscribeQueueClient({ date, doctorId, notify: sendSnapshot });

  try {
    await sendSnapshot();
  } catch (err) {
    writeEvent('queue_error', { error: err.message });
  }

  const heartbeat = setInterval(() => {
    if (res.writableEnded || res.destroyed) return;
    res.write(': heartbeat\n\n');
  }, 25000);

  req.on('close', () => {
    clearInterval(heartbeat);
    unsubscribe();
  });
});

module.exports = router;