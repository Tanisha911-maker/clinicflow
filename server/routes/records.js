const express = require('express');
const PDFDocument = require('pdfkit');
const pool = require('../db');
const { verifyToken, verifyStaff } = require('../middleware/auth');

const router = express.Router();

const CLINIC = {
  name: 'Cure "N" Care Dental Clinic',
  tagline: 'Painless Dental, Oral Surgery & Implant Centre',
  address: 'Ward No. 18, Chitragupt Nagar, Near Shri Ram Mandir, Hanuman Chowk, Balaghat, MP 481001',
  phone: '098268 58293',
  hours: 'Mon–Sat: 11:00 AM–4:00 PM & 5:30 PM–8:00 PM | Sun: 11:00 AM–3:00 PM',
};

const isStaffRole = (user) => user && ['admin', 'doctor'].includes(user.role);
const round2 = (n) => Math.round((Number(n) + Number.EPSILON) * 100) / 100;
const formatMoney = (n) => `Rs. ${round2(n || 0).toFixed(2)}`; // PDFKit built-in font doesn't include ₹ glyph

function format12Hour(time24) {
  if (!time24) return '';
  const [hStr, mStr] = String(time24).slice(0, 5).split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

function drawClinicHeader(doc, title) {
  doc.rect(0, 0, doc.page.width, 96).fill('#0f766e');
  doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(20).text(CLINIC.name, 48, 22);
  doc.font('Helvetica').fontSize(9.5).fillColor('#ccfbf1').text(CLINIC.tagline, 48, 46);
  doc.fontSize(8.2).fillColor('#e6fffa').text(CLINIC.address, 48, 61, { width: 350 });
  doc.text(`Phone: ${CLINIC.phone}`, 48, 74);

  doc
    .font('Helvetica-Bold')
    .fontSize(12)
    .fillColor('#ffffff')
    .text(title, 380, 32, { width: 165, align: 'right' });

  doc.y = 114;
  doc.fillColor('#0f172a');
}

function drawFooter(doc) {
  const y = doc.page.height - 58;
  doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor('#cbd5e1').lineWidth(0.7).stroke();
  doc
    .font('Helvetica')
    .fontSize(8)
    .fillColor('#64748b')
    .text(CLINIC.hours, 48, y + 10, { align: 'center', width: doc.page.width - 96 })
    .text('Computer-generated clinic record • Cure "N" Care Dental Clinic, Balaghat', 48, y + 23, {
      align: 'center',
      width: doc.page.width - 96,
    });
}

async function fetchVisitHistoryByPatient(patientId) {
  const result = await pool.query(
    `SELECT
       a.id, a.doctor_id, a.patient_id,
       TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
       LEFT(a.slot_time::text, 5) AS slot_time,
       a.token_number, a.status, a.symptoms,
       d.name AS doctor_name, d.specialty,
       p.id AS prescription_id,
       p.chief_complaint,
       p.diagnosis,
       p.medications,
       p.advice,
       TO_CHAR(p.follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
       p.updated_at AS prescription_updated_at,
       i.id AS invoice_id,
       i.invoice_number,
       i.items AS invoice_items,
       i.subtotal,
       i.discount,
       i.tax_percent,
       i.total_amount,
       i.payment_status,
       i.payment_method,
       i.notes AS invoice_notes,
       i.paid_at
     FROM appointments a
     JOIN doctors d ON a.doctor_id = d.id
     LEFT JOIN prescriptions p ON p.appointment_id = a.id
     LEFT JOIN invoices i ON i.appointment_id = a.id
     WHERE a.patient_id = $1
     ORDER BY a.appointment_date DESC, a.slot_time DESC, a.id DESC`,
    [patientId]
  );

  return result.rows.map((row) => ({
    ...row,
    subtotal: row.subtotal != null ? Number(row.subtotal) : null,
    discount: row.discount != null ? Number(row.discount) : null,
    tax_percent: row.tax_percent != null ? Number(row.tax_percent) : null,
    total_amount: row.total_amount != null ? Number(row.total_amount) : null,
  }));
}

async function fetchAppointmentBundle(appointmentId) {
  const apptRes = await pool.query(
    `SELECT
       a.id, a.patient_id, a.doctor_id,
       TO_CHAR(a.appointment_date, 'YYYY-MM-DD') AS appointment_date,
       LEFT(a.slot_time::text, 5) AS slot_time,
       a.token_number, a.status, a.symptoms,
       u.full_name AS patient_name, u.phone AS patient_phone, u.email AS patient_email,
       d.name AS doctor_name, d.specialty
     FROM appointments a
     JOIN users u ON a.patient_id = u.id
     JOIN doctors d ON a.doctor_id = d.id
     WHERE a.id = $1`,
    [appointmentId]
  );
  if (apptRes.rows.length === 0) return null;

  const [rxRes, invRes] = await Promise.all([
    pool.query(
      `SELECT id, appointment_id, chief_complaint, diagnosis, medications, advice,
              TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
              created_at, updated_at
       FROM prescriptions WHERE appointment_id = $1`,
      [appointmentId]
    ),
    pool.query(
      `SELECT id, invoice_number, appointment_id, items, subtotal, discount,
              tax_percent, total_amount, payment_status, payment_method,
              notes, paid_at, created_at, updated_at
       FROM invoices WHERE appointment_id = $1`,
      [appointmentId]
    ),
  ]);

  const invoice = invRes.rows[0]
    ? {
        ...invRes.rows[0],
        subtotal: Number(invRes.rows[0].subtotal),
        discount: Number(invRes.rows[0].discount),
        tax_percent: Number(invRes.rows[0].tax_percent),
        total_amount: Number(invRes.rows[0].total_amount),
      }
    : null;

  return {
    appointment: apptRes.rows[0],
    prescription: rxRes.rows[0] || null,
    invoice,
  };
}

// 1. GET /api/records/visit-history/my — Logged-in patient's complete visit history
router.get('/visit-history/my', verifyToken, async (req, res) => {
  try {
    const rows = await fetchVisitHistoryByPatient(req.user.id);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 2. GET /api/records/patient/:patientId/history — Staff view of a patient's full history
router.get('/patient/:patientId/history', verifyToken, verifyStaff, async (req, res) => {
  const patientId = Number(req.params.patientId);
  if (!Number.isInteger(patientId) || patientId <= 0) {
    return res.status(400).json({ error: 'Invalid patient ID.' });
  }
  try {
    const rows = await fetchVisitHistoryByPatient(patientId);
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 3. GET /api/records/revenue-summary — Staff billing & prescription metrics
router.get('/revenue-summary', verifyToken, verifyStaff, async (req, res) => {
  try {
    const [invRes, rxRes] = await Promise.all([
      pool.query(`
        SELECT
          COUNT(*)::int AS invoice_count,
          COUNT(*) FILTER (WHERE payment_status = 'paid')::int AS paid_count,
          COALESCE(SUM(total_amount), 0)::float AS total_billed,
          COALESCE(SUM(total_amount) FILTER (WHERE payment_status = 'paid'), 0)::float AS total_collected,
          COALESCE(SUM(total_amount) FILTER (WHERE payment_status != 'paid'), 0)::float AS total_pending
        FROM invoices
      `),
      pool.query(`SELECT COUNT(*)::int AS prescription_count FROM prescriptions`),
    ]);

    res.json({
      ...invRes.rows[0],
      prescription_count: rxRes.rows[0].prescription_count,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 4. GET /api/records/appointment/:appointmentId — Prescription + Invoice bundle (RBAC + Ownership)
router.get('/appointment/:appointmentId', verifyToken, async (req, res) => {
  const appointmentId = Number(req.params.appointmentId);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Invalid appointment ID.' });
  }

  try {
    const bundle = await fetchAppointmentBundle(appointmentId);
    if (!bundle) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }
    if (!isStaffRole(req.user) && bundle.appointment.patient_id !== req.user.id) {
      return res.status(403).json({ error: 'You are not allowed to view this record.' });
    }
    res.json(bundle);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 5. POST /api/records/prescriptions — Create or update prescription (Staff/Doctor only)
router.post('/prescriptions', verifyToken, verifyStaff, async (req, res) => {
  const appointmentId = Number(req.body.appointment_id);
  const diagnosis = String(req.body.diagnosis || '').trim();
  const chiefComplaint = String(req.body.chief_complaint || '').trim();
  const advice = String(req.body.advice || '').trim();
  const rawFollowUp = req.body.follow_up_date ? String(req.body.follow_up_date).trim() : null;
  const followUpDate = rawFollowUp && /^\d{4}-\d{2}-\d{2}$/.test(rawFollowUp) ? rawFollowUp : null;

  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Valid appointment_id is required.' });
  }
  if (!diagnosis) {
    return res.status(400).json({ error: 'Diagnosis is required.' });
  }

  const rawMeds = Array.isArray(req.body.medications) ? req.body.medications : [];
  const medications = rawMeds
    .filter((m) => m && String(m.name || '').trim())
    .map((m) => ({
      name: String(m.name).trim(),
      dosage: String(m.dosage || '').trim(),
      duration: String(m.duration || '').trim(),
      instructions: String(m.instructions || '').trim(),
    }));

  try {
    const apptRes = await pool.query(
      'SELECT patient_id, doctor_id FROM appointments WHERE id = $1',
      [appointmentId]
    );
    if (apptRes.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }
    const { patient_id, doctor_id } = apptRes.rows[0];

    const result = await pool.query(
      `INSERT INTO prescriptions (
         appointment_id, patient_id, doctor_id,
         chief_complaint, diagnosis, medications, advice, follow_up_date
       )
       VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8)
       ON CONFLICT (appointment_id) DO UPDATE SET
         chief_complaint = EXCLUDED.chief_complaint,
         diagnosis = EXCLUDED.diagnosis,
         medications = EXCLUDED.medications,
         advice = EXCLUDED.advice,
         follow_up_date = EXCLUDED.follow_up_date,
         updated_at = NOW()
       RETURNING id, appointment_id, chief_complaint, diagnosis, medications, advice,
                 TO_CHAR(follow_up_date, 'YYYY-MM-DD') AS follow_up_date,
                 created_at, updated_at`,
      [
        appointmentId,
        patient_id,
        doctor_id,
        chiefComplaint || null,
        diagnosis,
        JSON.stringify(medications),
        advice || null,
        followUpDate,
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 6. POST /api/records/invoices — Create or update itemized bill (server-side calculation!)
router.post('/invoices', verifyToken, verifyStaff, async (req, res) => {
  const appointmentId = Number(req.body.appointment_id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Valid appointment_id is required.' });
  }

  const rawItems = Array.isArray(req.body.items) ? req.body.items : [];
  const items = rawItems
    .filter((item) => item && String(item.description || '').trim())
    .map((item) => {
      const qty = Math.max(1, Math.min(999, Math.round(Number(item.qty) || 1)));
      const rate = Math.max(0, round2(Number(item.rate) || 0));
      return {
        description: String(item.description).trim(),
        qty,
        rate,
        amount: round2(qty * rate),
      };
    });

  if (items.length === 0) {
    return res.status(400).json({ error: 'Add at least one billing item.' });
  }

  // Recompute totals strictly on the server so client tampering is impossible
  const subtotal = round2(items.reduce((sum, item) => sum + item.amount, 0));
  const rawDiscount = Math.max(0, round2(Number(req.body.discount) || 0));
  const discount = Math.min(subtotal, rawDiscount);
  const taxPercent = Math.max(0, Math.min(100, round2(Number(req.body.tax_percent) || 0)));
  const taxAmount = round2(((subtotal - discount) * taxPercent) / 100);
  const totalAmount = round2(subtotal - discount + taxAmount);

  const allowedStatuses = ['unpaid', 'partial', 'paid'];
  const allowedMethods = ['cash', 'upi', 'card', 'other'];
  const paymentStatus = allowedStatuses.includes(req.body.payment_status)
    ? req.body.payment_status
    : 'unpaid';
  const paymentMethod = allowedMethods.includes(req.body.payment_method)
    ? req.body.payment_method
    : 'cash';
  const notes = String(req.body.notes || '').trim();
  const paidAtValue = paymentStatus === 'paid' ? new Date() : null;

  try {
    const apptRes = await pool.query(
      'SELECT patient_id, doctor_id FROM appointments WHERE id = $1',
      [appointmentId]
    );
    if (apptRes.rows.length === 0) {
      return res.status(404).json({ error: 'Appointment not found.' });
    }
    const { patient_id, doctor_id } = apptRes.rows[0];

    const result = await pool.query(
      `INSERT INTO invoices (
         invoice_number, appointment_id, patient_id, doctor_id,
         items, subtotal, discount, tax_percent, total_amount,
         payment_status, payment_method, notes, paid_at
       )
       VALUES (
         'CNC-' || TO_CHAR(CURRENT_DATE, 'YYYY') || '-' || LPAD(nextval('invoice_seq')::text, 4, '0'),
         $1, $2, $3, $4::jsonb, $5, $6, $7, $8, $9, $10, $11, $12
       )
       ON CONFLICT (appointment_id) DO UPDATE SET
         items = EXCLUDED.items,
         subtotal = EXCLUDED.subtotal,
         discount = EXCLUDED.discount,
         tax_percent = EXCLUDED.tax_percent,
         total_amount = EXCLUDED.total_amount,
         payment_status = EXCLUDED.payment_status,
         payment_method = EXCLUDED.payment_method,
         notes = EXCLUDED.notes,
         paid_at = CASE
           WHEN EXCLUDED.payment_status = 'paid' THEN COALESCE(invoices.paid_at, NOW())
           ELSE NULL
         END,
         updated_at = NOW()
       RETURNING *`,
      [
        appointmentId,
        patient_id,
        doctor_id,
        JSON.stringify(items),
        subtotal,
        discount,
        taxPercent,
        totalAmount,
        paymentStatus,
        paymentMethod,
        notes || null,
        paidAtValue,
      ]
    );

    const row = result.rows[0];
    res.status(201).json({
      ...row,
      subtotal: Number(row.subtotal),
      discount: Number(row.discount),
      tax_percent: Number(row.tax_percent),
      total_amount: Number(row.total_amount),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 7. PATCH /api/records/invoices/:appointmentId/mark-paid — Quick mark paid
router.patch('/invoices/:appointmentId/mark-paid', verifyToken, verifyStaff, async (req, res) => {
  const appointmentId = Number(req.params.appointmentId);
  const allowedMethods = ['cash', 'upi', 'card', 'other'];
  const paymentMethod = allowedMethods.includes(req.body?.payment_method)
    ? req.body.payment_method
    : 'cash';

  try {
    const result = await pool.query(
      `UPDATE invoices
       SET payment_status = 'paid', payment_method = $2, paid_at = COALESCE(paid_at, NOW()), updated_at = NOW()
       WHERE appointment_id = $1
       RETURNING *`,
      [appointmentId, paymentMethod]
    );
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Invoice not found.' });
    }
    const row = result.rows[0];
    res.json({ ...row, total_amount: Number(row.total_amount) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 8. GET /api/records/prescriptions/:appointmentId/pdf — Stream branded Rx PDF
router.get('/prescriptions/:appointmentId/pdf', verifyToken, async (req, res) => {
  const appointmentId = Number(req.params.appointmentId);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Invalid appointment ID.' });
  }

  try {
    const bundle = await fetchAppointmentBundle(appointmentId);
    if (!bundle || !bundle.prescription) {
      return res.status(404).json({ error: 'Prescription not found for this appointment.' });
    }
    if (!isStaffRole(req.user) && bundle.appointment.patient_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this prescription.' });
    }

    const { appointment: appt, prescription: rx } = bundle;
    const safeToken = String(appt.token_number).replace(/[^a-zA-Z0-9_-]/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CureNCare-Rx-${safeToken}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    doc.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    doc.pipe(res);

    drawClinicHeader(doc, 'PRESCRIPTION (Rx)');

    // Patient & Visit Info Box
    const boxTop = doc.y;
    doc.roundedRect(48, boxTop, doc.page.width - 96, 74, 8).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
    doc.text(`Patient: ${appt.patient_name}`, 62, boxTop + 14);
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(`Phone: ${appt.patient_phone || 'Not provided'}`, 62, boxTop + 31);
    doc.text(`Doctor: ${appt.doctor_name}`, 62, boxTop + 48);

    doc.font('Helvetica-Bold').fillColor('#0f766e').fontSize(10);
    doc.text(`Token #${appt.token_number}`, 360, boxTop + 14, { width: 170, align: 'right' });
    doc.font('Helvetica').fillColor('#334155').fontSize(9.5);
    doc.text(`Date: ${appt.appointment_date}`, 360, boxTop + 31, { width: 170, align: 'right' });
    doc.text(`Time: ${format12Hour(appt.slot_time)}`, 360, boxTop + 48, { width: 170, align: 'right' });

    doc.y = boxTop + 92;

    if (rx.chief_complaint || appt.symptoms) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f766e').text('CHIEF COMPLAINT', 48);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#1e293b')
        .text(rx.chief_complaint || appt.symptoms, 48, doc.y + 3, { width: doc.page.width - 96 });
      doc.moveDown(0.9);
    }

    doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f766e').text('DIAGNOSIS', 48);
    doc
      .font('Helvetica')
      .fontSize(10.5)
      .fillColor('#0f172a')
      .text(rx.diagnosis, 48, doc.y + 3, { width: doc.page.width - 96 });
    doc.moveDown(1.1);

    // Medications Table
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f766e').text('Rx  Medications', 48);
    doc.moveDown(0.4);

    const meds = Array.isArray(rx.medications) ? rx.medications : [];
    if (meds.length === 0) {
      doc.font('Helvetica-Oblique').fontSize(10).fillColor('#64748b').text('No medications prescribed.');
      doc.moveDown(1);
    } else {
      let y = doc.y;
      doc.rect(48, y, doc.page.width - 96, 24).fill('#e6fffa');
      doc.fillColor('#0f766e').font('Helvetica-Bold').fontSize(9);
      doc.text('Medicine', 56, y + 7, { width: 175 });
      doc.text('Dosage', 238, y + 7, { width: 95 });
      doc.text('Duration', 338, y + 7, { width: 65 });
      doc.text('Instructions', 408, y + 7, { width: 130 });
      y += 26;

      meds.forEach((m, idx) => {
        if (y > 685) {
          doc.addPage();
          y = 50;
        }
        if (idx % 2 === 1) {
          doc.rect(48, y, doc.page.width - 96, 26).fill('#f8fafc');
        }
        doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(9.5);
        doc.text(`${idx + 1}. ${m.name}`, 56, y + 7, { width: 175 });
        doc.font('Helvetica').fontSize(9).fillColor('#334155');
        doc.text(m.dosage || '-', 238, y + 7, { width: 95 });
        doc.text(m.duration || '-', 338, y + 7, { width: 65 });
        doc.text(m.instructions || '-', 408, y + 7, { width: 130 });
        y += 28;
        doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
      });
      doc.y = y + 16;
    }

    if (rx.advice) {
      doc.font('Helvetica-Bold').fontSize(10).fillColor('#0f766e').text('CARE ADVICE', 48);
      doc
        .font('Helvetica')
        .fontSize(10)
        .fillColor('#1e293b')
        .text(rx.advice, 48, doc.y + 3, { width: doc.page.width - 96 });
      doc.moveDown(1);
    }

    if (rx.follow_up_date) {
      doc
        .roundedRect(48, doc.y, 230, 30, 6)
        .fillAndStroke('#fef3c7', '#f59e0b')
        .fillColor('#92400e')
        .font('Helvetica-Bold')
        .fontSize(10)
        .text(`Follow-Up Date: ${rx.follow_up_date}`, 60, doc.y + 10);
      doc.y += 42;
    }

    // Signature block
    const sigY = Math.max(doc.y + 30, 680);
    doc.moveTo(360, sigY).lineTo(540, sigY).strokeColor('#334155').lineWidth(0.8).stroke();
    doc
      .font('Helvetica-Bold')
      .fontSize(10)
      .fillColor('#0f172a')
      .text(appt.doctor_name, 340, sigY + 6, { width: 210, align: 'center' });
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#64748b')
      .text(appt.specialty || 'Dental Surgeon', 340, sigY + 20, { width: 210, align: 'center' });

    drawFooter(doc);
    doc.end();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

// 9. GET /api/records/invoices/:appointmentId/pdf — Stream itemized Bill / Receipt PDF
router.get('/invoices/:appointmentId/pdf', verifyToken, async (req, res) => {
  const appointmentId = Number(req.params.appointmentId);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    return res.status(400).json({ error: 'Invalid appointment ID.' });
  }

  try {
    const bundle = await fetchAppointmentBundle(appointmentId);
    if (!bundle || !bundle.invoice) {
      return res.status(404).json({ error: 'Invoice not found for this appointment.' });
    }
    if (!isStaffRole(req.user) && bundle.appointment.patient_id !== req.user.id) {
      return res.status(403).json({ error: 'Access denied to this invoice.' });
    }

    const { appointment: appt, invoice: inv } = bundle;
    const safeInv = String(inv.invoice_number).replace(/[^a-zA-Z0-9_-]/g, '');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CureNCare-Bill-${safeInv}.pdf"`);

    const doc = new PDFDocument({ size: 'A4', margin: 48 });
    doc.on('error', () => {
      if (!res.headersSent) res.status(500).end();
    });
    doc.pipe(res);

    drawClinicHeader(doc, 'BILL / RECEIPT');

    const boxTop = doc.y;
    doc.roundedRect(48, boxTop, doc.page.width - 96, 74, 8).fillAndStroke('#f8fafc', '#cbd5e1');
    doc.fillColor('#0f172a').font('Helvetica-Bold').fontSize(10);
    doc.text(`Billed To: ${appt.patient_name}`, 62, boxTop + 14);
    doc.font('Helvetica').fontSize(9.5).fillColor('#334155');
    doc.text(`Phone: ${appt.patient_phone || 'Not provided'}`, 62, boxTop + 31);
    doc.text(`Doctor: ${appt.doctor_name}`, 62, boxTop + 48);

    doc.font('Helvetica-Bold').fillColor('#0f766e').fontSize(10);
    doc.text(`Invoice: ${inv.invoice_number}`, 350, boxTop + 14, { width: 180, align: 'right' });
    doc.font('Helvetica').fillColor('#334155').fontSize(9.5);
    doc.text(`Visit Date: ${appt.appointment_date} (Token #${appt.token_number})`, 350, boxTop + 31, {
      width: 180,
      align: 'right',
    });
    doc.font('Helvetica-Bold').fillColor(inv.payment_status === 'paid' ? '#047857' : '#b45309');
    doc.text(
      `Status: ${inv.payment_status.toUpperCase()} (${inv.payment_method.toUpperCase()})`,
      350,
      boxTop + 48,
      { width: 180, align: 'right' }
    );

    // Line items table
    let y = boxTop + 98;
    doc.rect(48, y, doc.page.width - 96, 26).fill('#0f766e');
    doc.fillColor('#ffffff').font('Helvetica-Bold').fontSize(9.5);
    doc.text('#', 58, y + 8, { width: 25 });
    doc.text('Procedure / Description', 86, y + 8, { width: 245 });
    doc.text('Qty', 338, y + 8, { width: 40, align: 'right' });
    doc.text('Rate', 385, y + 8, { width: 72, align: 'right' });
    doc.text('Amount', 462, y + 8, { width: 76, align: 'right' });
    y += 28;

    const items = Array.isArray(inv.items) ? inv.items : [];
    items.forEach((item, idx) => {
      if (y > 660) {
        doc.addPage();
        y = 50;
      }
      if (idx % 2 === 1) {
        doc.rect(48, y, doc.page.width - 96, 26).fill('#f8fafc');
      }
      const lineAmount = round2((Number(item.qty) || 1) * (Number(item.rate) || 0));
      doc.fillColor('#0f172a').font('Helvetica').fontSize(9.5);
      doc.text(String(idx + 1), 58, y + 7, { width: 25 });
      doc.text(item.description || 'Dental Service', 86, y + 7, { width: 245 });
      doc.text(String(item.qty || 1), 338, y + 7, { width: 40, align: 'right' });
      doc.text(formatMoney(item.rate), 385, y + 7, { width: 72, align: 'right' });
      doc.font('Helvetica-Bold').text(formatMoney(lineAmount), 462, y + 7, {
        width: 76,
        align: 'right',
      });
      y += 28;
      doc.moveTo(48, y).lineTo(doc.page.width - 48, y).strokeColor('#e2e8f0').lineWidth(0.5).stroke();
    });

    // Totals box
    const taxAmount = round2(((inv.subtotal - inv.discount) * inv.tax_percent) / 100);
    y += 18;
    const summaryX = 330;
    doc.font('Helvetica').fontSize(10).fillColor('#334155');
    doc.text('Subtotal:', summaryX, y, { width: 110, align: 'right' });
    doc.text(formatMoney(inv.subtotal), 445, y, { width: 93, align: 'right' });
    y += 18;

    if (inv.discount > 0) {
      doc.text('Discount:', summaryX, y, { width: 110, align: 'right' });
      doc.text(`- ${formatMoney(inv.discount)}`, 445, y, { width: 93, align: 'right' });
      y += 18;
    }

    if (inv.tax_percent > 0) {
      doc.text(`Tax (${inv.tax_percent}%):`, summaryX, y, { width: 110, align: 'right' });
      doc.text(formatMoney(taxAmount), 445, y, { width: 93, align: 'right' });
      y += 18;
    }

    doc.rect(summaryX + 10, y + 2, 208, 30).fill('#e6fffa');
    doc.font('Helvetica-Bold').fontSize(12).fillColor('#0f766e');
    doc.text('Total Payable:', summaryX, y + 10, { width: 110, align: 'right' });
    doc.text(formatMoney(inv.total_amount), 445, y + 10, { width: 93, align: 'right' });
    y += 48;

    if (inv.notes) {
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0f766e').text('Notes:', 48, y);
      doc
        .font('Helvetica')
        .fontSize(9.5)
        .fillColor('#334155')
        .text(inv.notes, 48, y + 14, { width: doc.page.width - 96 });
    }

    drawFooter(doc);
    doc.end();
  } catch (err) {
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

module.exports = router;