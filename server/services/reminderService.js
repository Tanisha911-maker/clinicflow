const nodemailer = require('nodemailer');
const pool = require('../db');

const CLINIC = {
  name: 'Cure "N" Care Dental Clinic',
  address: 'Ward No. 18, Chitragupt Nagar, Near Shri Ram Mandir, Hanuman Chowk, Balaghat, MP 481001',
  phone: '098268 58293',
};

let isRunning = false;

function getISTNow() {
  const now = new Date();
  const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(now);
  const [y, m, d] = dateStr.split('-').map(Number);
  const tomorrowStr = new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);

  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(now);

  const hour = Number(parts.find((p) => p.type === 'hour')?.value || 0) % 24;
  const minute = Number(parts.find((p) => p.type === 'minute')?.value || 0);

  return { dateStr, tomorrowStr, minutesNow: hour * 60 + minute };
}

function slotToMinutes(timeStr) {
  const [h, m] = String(timeStr || '00:00').slice(0, 5).split(':').map(Number);
  return h * 60 + m;
}

function format12Hour(time24) {
  const [hStr, mStr] = String(time24 || '00:00').slice(0, 5).split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isPlaceholderEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  return !normalized || !normalized.includes('@') || normalized.endsWith('.local');
}

function isSmtpConfigured() {
  return Boolean(process.env.SMTP_USER && process.env.SMTP_PASS);
}

function createTransporter() {
  if (!isSmtpConfigured()) return null;
  const port = Number(process.env.SMTP_PORT || 465);
  const secure = process.env.SMTP_SECURE ? process.env.SMTP_SECURE === 'true' : port === 465;

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST || 'smtp.gmail.com',
    port,
    secure,
    auth: {
      user: process.env.SMTP_USER.trim(),
      pass: process.env.SMTP_PASS.replace(/\s+/g, ''),
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
}

function buildEmail({ title, badge, greeting, intro, details, footerNote }) {
  const safeRows = details
    .map(
      ([label, value]) => `
        <tr>
          <td style="padding:8px 12px;color:#64748b;font-size:13px;border-bottom:1px solid #e2e8f0;">${escapeHtml(label)}</td>
          <td style="padding:8px 12px;color:#0f172a;font-size:13px;font-weight:700;border-bottom:1px solid #e2e8f0;text-align:right;">${escapeHtml(value)}</td>
        </tr>`
    )
    .join('');

  const html = `
    <div style="font-family:Segoe UI,Arial,sans-serif;max-width:560px;margin:0 auto;background:#f8fafc;padding:24px;border-radius:16px;">
      <div style="background:#0f766e;color:#ffffff;padding:20px 24px;border-radius:14px 14px 0 0;">
        <div style="font-size:11px;font-weight:700;letter-spacing:1px;text-transform:uppercase;color:#99f6e4;">${escapeHtml(badge)}</div>
        <h1 style="margin:6px 0 0;font-size:20px;">${escapeHtml(CLINIC.name)}</h1>
      </div>
      <div style="background:#ffffff;padding:24px;border:1px solid #e2e8f0;border-top:none;border-radius:0 0 14px 14px;">
        <h2 style="margin:0 0 8px;color:#0f172a;font-size:17px;">${escapeHtml(title)}</h2>
        <p style="margin:0 0 8px;color:#334155;font-size:14px;">${escapeHtml(greeting)}</p>
        <p style="margin:0 0 16px;color:#475569;font-size:14px;line-height:1.5;">${escapeHtml(intro)}</p>
        <table style="width:100%;border-collapse:collapse;background:#f8fafc;border-radius:10px;overflow:hidden;margin-bottom:18px;">
          ${safeRows}
        </table>
        <p style="margin:0 0 14px;color:#475569;font-size:13px;line-height:1.5;">${escapeHtml(footerNote)}</p>
        <div style="padding-top:14px;border-top:1px solid #e2e8f0;color:#64748b;font-size:12px;">
          <strong>${escapeHtml(CLINIC.name)}</strong><br/>
          ${escapeHtml(CLINIC.address)}<br/>
          Phone: ${escapeHtml(CLINIC.phone)}
        </div>
      </div>
    </div>`;

  const text = [
    CLINIC.name,
    title,
    '',
    greeting,
    intro,
    '',
    ...details.map(([label, value]) => `${label}: ${value}`),
    '',
    footerNote,
    `Phone: ${CLINIC.phone}`,
  ].join('\n');

  return { html, text };
}

async function alreadyLogged(appointmentId, reminderType) {
  const res = await pool.query(
    `SELECT 1 FROM reminder_logs
     WHERE appointment_id = $1
       AND reminder_type = $2
       AND status IN ('sent', 'simulated', 'skipped')
     LIMIT 1`,
    [appointmentId, reminderType]
  );
  return res.rows.length > 0;
}

async function insertLog({ appointmentId, patientId, reminderType, email, subject, status, errorMessage = null }) {
  try {
    await pool.query(
      `INSERT INTO reminder_logs (
         appointment_id, patient_id, reminder_type, recipient_email, subject, status, error_message
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [appointmentId, patientId, reminderType, email, subject, status, errorMessage]
    );
    return true;
  } catch (err) {
    if (err.code === '23505') return false; // Duplicate prevented by partial unique index
    throw err;
  }
}

async function deliverReminder({ row, reminderType, subject, emailContent, transporter, stats }) {
  if (await alreadyLogged(row.id, reminderType)) {
    stats.alreadySent += 1;
    return;
  }

  const recipient = String(row.patient_email || '').trim();

  if (isPlaceholderEmail(recipient)) {
    const logged = await insertLog({
      appointmentId: row.id,
      patientId: row.patient_id,
      reminderType,
      email: recipient || 'none',
      subject,
      status: 'skipped',
      errorMessage: 'Walk-in or placeholder email skipped',
    });
    if (logged) stats.skipped += 1;
    return;
  }

  let status = 'simulated';
  let errorMessage = null;

  if (transporter) {
    try {
      await transporter.sendMail({
        from: process.env.EMAIL_FROM || `"${CLINIC.name}" <${process.env.SMTP_USER.trim()}>`,
        to: recipient,
        subject,
        text: emailContent.text,
        html: emailContent.html,
      });
      status = 'sent';
    } catch (err) {
      status = 'failed';
      errorMessage = err.message || 'SMTP send failed';
      console.error(`[Reminder FAILED] ${reminderType} -> ${recipient}: ${errorMessage}`);
    }
  } else {
    console.log(`[Reminder SIMULATED] [${reminderType}] To: ${recipient} | Subject: ${subject}`);
  }

  const logged = await insertLog({
    appointmentId: row.id,
    patientId: row.patient_id,
    reminderType,
    email: recipient,
    subject,
    status,
    errorMessage,
  });

  if (logged) {
    stats[status] += 1;
    if (['sent', 'simulated'].includes(status) && reminderType !== 'follow_up') {
      await pool.query('UPDATE appointments SET reminder_sent = TRUE WHERE id = $1', [row.id]);
    }
  }
}

function emptyStats() {
  return { sent: 0, simulated: 0, failed: 0, skipped: 0, alreadySent: 0 };
}

function mergeStats(target, extra) {
  target.sent += extra.sent;
  target.simulated += extra.simulated;
  target.failed += extra.failed;
  target.skipped += extra.skipped;
  target.alreadySent += extra.alreadySent;
}

async function runMorningReminders() {
  const { dateStr: todayIST, tomorrowStr: tomorrowIST } = getISTNow();
  const transporter = createTransporter();
  const stats = emptyStats();

  // 1. Same-day morning & tomorrow visit reminders
  const apptRes = await pool.query(
    `SELECT a.id, a.patient_id,
            TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
            LEFT(a.slot_time::text, 5) AS slot_time,
            a.token_number, a.status, a.symptoms,
            u.full_name AS patient_name, u.email AS patient_email,
            d.name AS doctor_name
     FROM appointments a
     JOIN users u ON a.patient_id = u.id
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.status IN ('scheduled', 'checked_in')
       AND a.appointment_date IN ($1, $2)
     ORDER BY a.appointment_date ASC, a.slot_time ASC`,
    [todayIST, tomorrowIST]
  );

  for (const row of apptRes.rows) {
    const isToday = row.appointment_date === todayIST;
    const reminderType = isToday ? 'same_day_morning' : 'tomorrow_visit';
    const subject = isToday
      ? `Today's Dental Visit Reminder — Token #${row.token_number} at ${format12Hour(row.slot_time)}`
      : `Tomorrow's Appointment Reminder — Token #${row.token_number} (${row.appointment_date})`;

    const emailContent = buildEmail({
      badge: isToday ? 'Today’s Visit' : 'Upcoming Visit',
      title: isToday ? 'See you at the clinic today!' : 'Your dental visit is tomorrow',
      greeting: `Hi ${row.patient_name},`,
      intro: isToday
        ? 'This is a friendly reminder for your dental appointment today at Cure "N" Care.'
        : 'This is a reminder for your upcoming dental appointment tomorrow.',
      details: [
        ['Token Number', `#${row.token_number}`],
        ['Doctor', row.doctor_name],
        ['Date', row.appointment_date],
        ['Time', format12Hour(row.slot_time)],
        ['Reason', row.symptoms || 'Dental Consultation'],
      ],
      footerNote: 'Please arrive 10 minutes before your slot. Call us if you need to reschedule.',
    });

    await deliverReminder({ row, reminderType, subject, emailContent, transporter, stats });
  }

  // 2. Follow-up reminders based on Step 3 prescriptions.follow_up_date
  const followUpRes = await pool.query(
    `SELECT a.id, a.patient_id,
            TO_CHAR(p.follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
            p.diagnosis,
            a.token_number,
            u.full_name AS patient_name, u.email AS patient_email,
            d.name AS doctor_name
     FROM prescriptions p
     JOIN appointments a ON p.appointment_id = a.id
     JOIN users u ON a.patient_id = u.id
     JOIN doctors d ON a.doctor_id = d.id
     WHERE p.follow_up_date IN ($1, $2)`,
    [todayIST, tomorrowIST]
  );

  for (const row of followUpRes.rows) {
    const isToday = row.follow_up_date === todayIST;
    const subject = `Follow-Up Checkup Reminder (${row.follow_up_date}) — ${CLINIC.name}`;

    const emailContent = buildEmail({
      badge: 'Follow-Up Care',
      title: isToday ? 'Your follow-up checkup is due today' : 'Your follow-up checkup is tomorrow',
      greeting: `Hi ${row.patient_name},`,
      intro: 'Based on your recent prescription, your dentist recommended a follow-up visit.',
      details: [
        ['Recommended Date', row.follow_up_date],
        ['Doctor', row.doctor_name],
        ['Previous Diagnosis', row.diagnosis],
        ['Previous Token', `#${row.token_number}`],
      ],
      footerNote: 'Book your preferred slot online or call the clinic desk to confirm your follow-up.',
    });

    await deliverReminder({
      row,
      reminderType: 'follow_up',
      subject,
      emailContent,
      transporter,
      stats,
    });
  }

  return stats;
}

async function runSoonTurnAlerts() {
  const { dateStr: todayIST, minutesNow } = getISTNow();
  const transporter = createTransporter();
  const stats = emptyStats();

  const res = await pool.query(
    `SELECT a.id, a.patient_id,
            TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
            LEFT(a.slot_time::text, 5) AS slot_time,
            a.token_number, a.symptoms,
            u.full_name AS patient_name, u.email AS patient_email,
            d.name AS doctor_name
     FROM appointments a
     JOIN users u ON a.patient_id = u.id
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.appointment_date = $1
       AND a.status = 'scheduled'
     ORDER BY a.slot_time ASC`,
    [todayIST]
  );

  for (const row of res.rows) {
    const diffMins = slotToMinutes(row.slot_time) - minutesNow;
    if (diffMins < 1 || diffMins > 45) continue;

    const subject = `Starting Soon: Token #${row.token_number} at ${format12Hour(row.slot_time)}`;
    const emailContent = buildEmail({
      badge: 'Turn Alert',
      title: `Your slot starts in about ${diffMins} minute${diffMins === 1 ? '' : 's'}`,
      greeting: `Hi ${row.patient_name},`,
      intro: 'Your scheduled slot at Cure "N" Care is coming up shortly. Please head to the clinic reception.',
      details: [
        ['Token Number', `#${row.token_number}`],
        ['Doctor', row.doctor_name],
        ['Slot Time', format12Hour(row.slot_time)],
      ],
      footerNote: 'Check live waiting room progress online before stepping in.',
    });

    await deliverReminder({
      row,
      reminderType: 'soon_turn',
      subject,
      emailContent,
      transporter,
      stats,
    });
  }

  return stats;
}

async function runAllReminderJobs() {
  if (isRunning) {
    return { skippedRun: true, message: 'A reminder job is already running.' };
  }
  isRunning = true;
  try {
    const total = emptyStats();
    mergeStats(total, await runMorningReminders());
    mergeStats(total, await runSoonTurnAlerts());

    const mode = isSmtpConfigured() ? 'email' : 'simulation';
    const message =
      total.sent + total.simulated > 0
        ? `Processed reminders (${mode}): ${total.sent} sent, ${total.simulated} simulated, ${total.failed} failed, ${total.skipped} skipped.`
        : `No new reminders due (${total.alreadySent} already sent, ${total.skipped} skipped, ${total.failed} failed).`;

    return { skippedRun: false, mode, ...total, message };
  } finally {
    isRunning = false;
  }
}

async function sendTestEmail(recipient) {
  const email = String(recipient || '').trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('Please enter a valid email address.');
  }

  const content = buildEmail({
    badge: 'Test Email',
    title: 'ClinicFlow Email Alerts Connected!',
    greeting: 'Hello,',
    intro: 'Your Cure "N" Care automated reminder engine is working properly.',
    details: [
      ['Scheduler', 'node-cron (Asia/Kolkata)'],
      ['Morning Digest', 'Daily at 8:00 AM IST'],
      ['Upcoming Turn Alerts', 'Every 15 minutes'],
    ],
    footerNote: 'This is a verification email triggered from the Staff Desk.',
  });

  const transporter = createTransporter();
  if (!transporter) {
    console.log(`[Reminder TEST SIMULATED] To: ${email}`);
    return {
      mode: 'simulation',
      message: `Simulation mode active (add SMTP_USER & SMTP_PASS in server/.env for real inbox delivery). Logged preview for ${email}.`,
    };
  }

  await transporter.sendMail({
    from: process.env.EMAIL_FROM || `"${CLINIC.name}" <${process.env.SMTP_USER.trim()}>`,
    to: email,
    subject: `Test Alert — ${CLINIC.name} Reminder Engine`,
    text: content.text,
    html: content.html,
  });

  return { mode: 'email', message: `Test email sent to ${email}! Check your inbox/spam folder.` };
}

module.exports = {
  isSmtpConfigured,
  runMorningReminders,
  runSoonTurnAlerts,
  runAllReminderJobs,
  sendTestEmail,
};