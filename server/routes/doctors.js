const express = require('express');
const pool = require('../db');
const { verifyToken, verifyAdmin } = require('../middleware/auth');

const router = express.Router();

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

function timeToMinutes(timeStr) {
  const [hours, mins] = timeStr.split(':').map(Number);
  return hours * 60 + mins;
}

function minutesToTime(totalMins) {
  const hours = String(Math.floor(totalMins / 60)).padStart(2, '0');
  const mins = String(totalMins % 60).padStart(2, '0');
  return `${hours}:${mins}`;
}

function buildWindowSlots(startStr, endStr, durationMins, sessionLabel, bookedSet) {
  const result = [];
  let current = timeToMinutes(startStr);
  const end = timeToMinutes(endStr);

  while (current + durationMins <= end) {
    const timeLabel = minutesToTime(current);
    result.push({
      time: timeLabel,
      session: sessionLabel,
      available: !bookedSet.has(timeLabel),
    });
    current += durationMins;
  }
  return result;
}

// GET /api/doctors — List all active clinic & visiting doctors
router.get('/', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT id, name, specialty, start_time, end_time, evening_start, evening_end,
              sunday_end, slot_duration_mins, visiting_day
       FROM doctors
       WHERE is_active = TRUE
       ORDER BY visiting_day NULLS FIRST, id ASC`
    );
    res.json(result.rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/doctors — Admin endpoint to add a weekly visiting doctor
router.post('/', verifyToken, verifyAdmin, async (req, res) => {
  const {
    name,
    specialty,
    start_time,
    end_time,
    evening_start,
    evening_end,
    sunday_end,
    slot_duration_mins,
    visiting_day,
  } = req.body;

  if (!name || !specialty) {
    return res.status(400).json({ error: 'Doctor name and specialty are required.' });
  }

  try {
    const result = await pool.query(
      `INSERT INTO doctors
         (name, specialty, start_time, end_time, evening_start, evening_end, sunday_end, slot_duration_mins, visiting_day)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING *`,
      [
        name,
        specialty,
        start_time || '11:00:00',
        end_time || '16:00:00',
        evening_start || null,
        evening_end || null,
        sunday_end || '15:00:00',
        slot_duration_mins || 20,
        visiting_day !== '' && visiting_day !== undefined && visiting_day !== null
          ? Number(visiting_day)
          : null,
      ]
    );
    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/doctors/:id/slots?date=YYYY-MM-DD — Mon-Sat Split Shifts & Sunday Half-Day (11 AM - 3 PM)
router.get('/:id/slots', async (req, res) => {
  const { id } = req.params;
  const date = req.query.date || new Date().toISOString().split('T')[0];

  try {
    const docRes = await pool.query('SELECT * FROM doctors WHERE id = $1 AND is_active = TRUE', [id]);
    if (docRes.rows.length === 0) {
      return res.status(404).json({ error: 'Doctor not found.' });
    }

    const doctor = docRes.rows[0];

    const [year, month, day] = date.split('-').map(Number);
    const dateObj = new Date(year, month - 1, day);
    const dayOfWeek = dateObj.getDay(); // 0 = Sunday ... 6 = Saturday

    // Weekly visiting doctor check
    if (doctor.visiting_day !== null && dayOfWeek !== Number(doctor.visiting_day)) {
      return res.json({
        doctor,
        date,
        scheduleNote: `${doctor.name} is a weekly visiting specialist available on ${DAY_NAMES[doctor.visiting_day]}s only.`,
        slots: [],
      });
    }

    // Fetch already-booked slots
    const bookedRes = await pool.query(
      `SELECT slot_time FROM appointments
       WHERE doctor_id = $1 AND appointment_date = $2 AND status != 'cancelled'`,
      [id, date]
    );
    const bookedSet = new Set(bookedRes.rows.map((row) => String(row.slot_time).slice(0, 5)));

    let slots = [];
    let scheduleNote = '';

    if (dayOfWeek === 0) {
      // SUNDAY HALF-DAY: Strictly 11:00 AM to 3:00 PM (15:00) only
      const sunEnd = doctor.sunday_end && doctor.sunday_end <= '15:00:00' ? doctor.sunday_end : '15:00:00';
      scheduleNote = 'Sunday Half-Day Timings (11:00 AM – 3:00 PM)';
      slots = buildWindowSlots(
        doctor.start_time,
        sunEnd,
        doctor.slot_duration_mins,
        'Sunday Half-Day (11:00 AM – 3:00 PM)',
        bookedSet
      );
    } else {
      // MON–SAT: Morning (11:00 AM – 4:00 PM) + Evening (5:30 PM – 8:00 PM)
      const morningSlots = buildWindowSlots(
        doctor.start_time,
        doctor.end_time,
        doctor.slot_duration_mins,
        'Morning Session (11:00 AM – 4:00 PM)',
        bookedSet
      );

      const eveningSlots =
        doctor.evening_start && doctor.evening_end
          ? buildWindowSlots(
              doctor.evening_start,
              doctor.evening_end,
              doctor.slot_duration_mins,
              'Evening Session (5:30 PM – 8:00 PM)',
              bookedSet
            )
          : [];

      slots = [...morningSlots, ...eveningSlots];
      scheduleNote = eveningSlots.length
        ? 'Morning (11:00 AM – 4:00 PM) & Evening (5:30 PM – 8:00 PM)'
        : `Timings (${doctor.start_time.slice(0, 5)} – ${doctor.end_time.slice(0, 5)})`;
    }

    res.json({ doctor, date, scheduleNote, slots });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;