import React, { useEffect, useState } from 'react';
import {
  X,
  FileText,
  Receipt,
  History,
  Plus,
  Trash2,
  Download,
  CheckCircle2,
  Loader2,
  Pill,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../api';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

const DENTAL_PRESETS = [
  { description: 'Dental Consultation & Checkup', qty: 1, rate: 300 },
  { description: 'Digital X-Ray (RVG)', qty: 1, rate: 250 },
  { description: 'Scaling & Polishing', qty: 1, rate: 1200 },
  { description: 'Composite Tooth Filling', qty: 1, rate: 1000 },
  { description: 'Tooth Extraction', qty: 1, rate: 1500 },
  { description: 'Root Canal Treatment (RCT)', qty: 1, rate: 4500 },
  { description: 'Zirconia / Ceramic Crown', qty: 1, rate: 3500 },
];

const EMPTY_MED = { name: '', dosage: '1-0-1 After Food', duration: '5 Days', instructions: '' };

async function downloadProtectedPdf(path, filename) {
  const token = localStorage.getItem('clinicflow_token');
  const res = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let message = 'Could not download PDF.';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {
      // keep default message
    }
    throw new Error(message);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function VisitRecordModal({ appointment, onClose, onSaved, showToast }) {
  const [tab, setTab] = useState('rx'); // 'rx' | 'bill' | 'history'
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [downloading, setDownloading] = useState('');
  const [patientId, setPatientId] = useState(null);
  const [history, setHistory] = useState([]);
  const [loadingHistory, setLoadingHistory] = useState(false);

  // Prescription state
  const [hasRx, setHasRx] = useState(false);
  const [chiefComplaint, setChiefComplaint] = useState(appointment?.symptoms || '');
  const [diagnosis, setDiagnosis] = useState('');
  const [medications, setMedications] = useState([{ ...EMPTY_MED }]);
  const [advice, setAdvice] = useState('Rinse gently with warm salt water twice daily.');
  const [followUpDate, setFollowUpDate] = useState('');

  // Invoice state
  const [invoiceMeta, setInvoiceMeta] = useState(null);
  const [items, setItems] = useState([{ description: 'Dental Consultation & Checkup', qty: 1, rate: 300 }]);
  const [discount, setDiscount] = useState(0);
  const [taxPercent, setTaxPercent] = useState(0);
  const [paymentStatus, setPaymentStatus] = useState('unpaid');
  const [paymentMethod, setPaymentMethod] = useState('cash');
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!appointment?.id) return;
    setLoading(true);
    apiRequest(`/records/appointment/${appointment.id}`)
      .then((bundle) => {
        setPatientId(bundle.appointment?.patient_id || null);
        if (bundle.prescription) {
          const rx = bundle.prescription;
          setHasRx(true);
          setChiefComplaint(rx.chief_complaint || appointment.symptoms || '');
          setDiagnosis(rx.diagnosis || '');
          setMedications(
            Array.isArray(rx.medications) && rx.medications.length > 0
              ? rx.medications
              : [{ ...EMPTY_MED }]
          );
          setAdvice(rx.advice || '');
          setFollowUpDate(rx.follow_up_date || '');
        }
        if (bundle.invoice) {
          const inv = bundle.invoice;
          setInvoiceMeta(inv);
          setItems(
            Array.isArray(inv.items) && inv.items.length > 0
              ? inv.items.map((it) => ({
                  description: it.description,
                  qty: it.qty,
                  rate: it.rate,
                }))
              : [{ description: '', qty: 1, rate: 0 }]
          );
          setDiscount(inv.discount || 0);
          setTaxPercent(inv.tax_percent || 0);
          setPaymentStatus(inv.payment_status || 'unpaid');
          setPaymentMethod(inv.payment_method || 'cash');
          setNotes(inv.notes || '');
        }
      })
      .catch((err) => showToast?.(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [appointment?.id, appointment?.symptoms, showToast]);

  useEffect(() => {
    if (tab !== 'history' || !patientId) return;
    setLoadingHistory(true);
    apiRequest(`/records/patient/${patientId}/history`)
      .then((rows) => setHistory(Array.isArray(rows) ? rows : []))
      .catch((err) => showToast?.(err.message, 'error'))
      .finally(() => setLoadingHistory(false));
  }, [tab, patientId, showToast]);

  const subtotal = items.reduce(
    (sum, it) => sum + Math.max(1, Number(it.qty) || 1) * Math.max(0, Number(it.rate) || 0),
    0
  );
  const clampedDiscount = Math.min(subtotal, Math.max(0, Number(discount) || 0));
  const numericTaxPercent = Math.max(0, Math.min(100, Number(taxPercent) || 0));
  const taxAmount = ((subtotal - clampedDiscount) * numericTaxPercent) / 100;
  const grandTotal = subtotal - clampedDiscount + taxAmount;

  const handleSaveRx = async (e) => {
    e.preventDefault();
    if (!diagnosis.trim()) {
      showToast?.('Please enter a diagnosis first.', 'error');
      return;
    }
    setSaving(true);
    try {
      await apiRequest('/records/prescriptions', {
        method: 'POST',
        body: JSON.stringify({
          appointment_id: appointment.id,
          chief_complaint: chiefComplaint,
          diagnosis,
          medications,
          advice,
          follow_up_date: followUpDate || null,
        }),
      });
      setHasRx(true);
      showToast?.('Prescription saved to PostgreSQL!');
      onSaved?.();
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveBill = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = await apiRequest('/records/invoices', {
        method: 'POST',
        body: JSON.stringify({
          appointment_id: appointment.id,
          items,
          discount: Number(discount) || 0,
          tax_percent: numericTaxPercent,
          payment_status: paymentStatus,
          payment_method: paymentMethod,
          notes,
        }),
      });
      setInvoiceMeta(saved);
      showToast?.(`Bill ${saved.invoice_number} saved!`);
      onSaved?.();
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDownloadPdf = async (type, targetApptId = appointment.id, label = appointment.token_number) => {
    const key = `${type}-${targetApptId}`;
    setDownloading(key);
    try {
      if (type === 'rx') {
        await downloadProtectedPdf(`/records/prescriptions/${targetApptId}/pdf`, `CureNCare-Rx-${label}.pdf`);
      } else {
        await downloadProtectedPdf(`/records/invoices/${targetApptId}/pdf`, `CureNCare-Bill-${label}.pdf`);
      }
      showToast?.('PDF downloaded!');
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setDownloading('');
    }
  };

  const addPreset = (preset) => {
    setItems((prev) => {
      const clean = prev.filter((it) => it.description.trim());
      return [...clean, { ...preset }];
    });
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-3xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        {/* Header */}
        <div className="px-6 py-4 bg-gradient-to-r from-teal-700 to-emerald-700 text-white flex items-center justify-between gap-4">
          <div>
            <h2 className="font-extrabold text-lg leading-tight">
              Token #{appointment.token_number} &bull; {appointment.patient_name}
            </h2>
            <p className="text-xs text-teal-100 mt-0.5">
              {appointment.doctor_name} &bull; {appointment.appointment_date} at {appointment.slot_time}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-6 pt-3 pb-2 border-b border-slate-200 bg-slate-50 flex flex-wrap gap-2">
          {[
            { id: 'rx', label: 'Prescription (Rx)', icon: FileText },
            { id: 'bill', label: 'Bill / Invoice', icon: Receipt },
            { id: 'history', label: 'Past History', icon: History },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5 transition cursor-pointer ${
                tab === t.id
                  ? 'bg-teal-700 text-white shadow-sm'
                  : 'bg-white text-slate-600 border border-slate-200 hover:bg-slate-100'
              }`}
            >
              <t.icon className="w-3.5 h-3.5" /> {t.label}
            </button>
          ))}
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-6">
          {loading ? (
            <div className="py-16 flex flex-col items-center text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-teal-600 mb-2" />
              <p className="text-sm font-medium">Loading clinical record...</p>
            </div>
          ) : tab === 'rx' ? (
            <form onSubmit={handleSaveRx} className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Chief Complaint</label>
                  <input
                    value={chiefComplaint}
                    onChange={(e) => setChiefComplaint(e.target.value)}
                    placeholder="e.g., Toothache in lower right molar"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Follow-Up Date</label>
                  <input
                    type="date"
                    value={followUpDate}
                    onChange={(e) => setFollowUpDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Diagnosis *</label>
                <input
                  required
                  value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)}
                  placeholder="e.g., Acute Pulpitis (Tooth #46)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                    <Pill className="w-3.5 h-3.5 text-teal-600" /> Medications
                  </label>
                  <button
                    type="button"
                    onClick={() => setMedications((prev) => [...prev, { ...EMPTY_MED }])}
                    className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Medicine
                  </button>
                </div>

                <div className="space-y-2.5">
                  {medications.map((med, idx) => (
                    <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                      <input
                        placeholder="Medicine (e.g., Tab. Amoxicillin 500mg)"
                        value={med.name}
                        onChange={(e) => {
                          const next = [...medications];
                          next[idx] = { ...next[idx], name: e.target.value };
                          setMedications(next);
                        }}
                        className="col-span-12 sm:col-span-4 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                      />
                      <input
                        placeholder="Dosage (1-0-1)"
                        value={med.dosage}
                        onChange={(e) => {
                          const next = [...medications];
                          next[idx] = { ...next[idx], dosage: e.target.value };
                          setMedications(next);
                        }}
                        className="col-span-5 sm:col-span-3 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                      />
                      <input
                        placeholder="5 Days"
                        value={med.duration}
                        onChange={(e) => {
                          const next = [...medications];
                          next[idx] = { ...next[idx], duration: e.target.value };
                          setMedications(next);
                        }}
                        className="col-span-5 sm:col-span-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                      />
                      <input
                        placeholder="Note"
                        value={med.instructions}
                        onChange={(e) => {
                          const next = [...medications];
                          next[idx] = { ...next[idx], instructions: e.target.value };
                          setMedications(next);
                        }}
                        className="col-span-10 sm:col-span-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setMedications((prev) =>
                            prev.length === 1 ? [{ ...EMPTY_MED }] : prev.filter((_, i) => i !== idx)
                          )
                        }
                        className="col-span-2 sm:col-span-1 flex justify-center text-rose-500 hover:text-rose-700 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Care Advice</label>
                <textarea
                  rows={2}
                  value={advice}
                  onChange={(e) => setAdvice(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                {hasRx ? (
                  <button
                    type="button"
                    disabled={downloading === `rx-${appointment.id}`}
                    onClick={() => handleDownloadPdf('rx')}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {downloading === `rx-${appointment.id}` ? 'Generating...' : 'Download Rx PDF'}
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Save once to unlock PDF download</span>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Prescription'}
                </button>
              </div>
            </form>
          ) : tab === 'bill' ? (
            <form onSubmit={handleSaveBill} className="space-y-4">
              {/* Quick procedure presets */}
              <div>
                <p className="text-xs font-bold text-slate-700 mb-2">Quick-Add Dental Procedures</p>
                <div className="flex flex-wrap gap-1.5">
                  {DENTAL_PRESETS.map((p) => (
                    <button
                      key={p.description}
                      type="button"
                      onClick={() => addPreset(p)}
                      className="px-2.5 py-1 rounded-full bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-[11px] font-semibold cursor-pointer"
                    >
                      + {p.description} (₹{p.rate})
                    </button>
                  ))}
                </div>
              </div>

              {/* Line items */}
              <div className="space-y-2">
                {items.map((item, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-2 items-center bg-slate-50 p-2.5 rounded-2xl border border-slate-200">
                    <input
                      required
                      placeholder="Procedure description"
                      value={item.description}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], description: e.target.value };
                        setItems(next);
                      }}
                      className="col-span-12 sm:col-span-6 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                    />
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={item.qty}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], qty: e.target.value };
                        setItems(next);
                      }}
                      className="col-span-4 sm:col-span-2 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Rate (₹)"
                      value={item.rate}
                      onChange={(e) => {
                        const next = [...items];
                        next[idx] = { ...next[idx], rate: e.target.value };
                        setItems(next);
                      }}
                      className="col-span-6 sm:col-span-3 px-2.5 py-2 rounded-lg bg-white border border-slate-200 text-xs"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        setItems((prev) =>
                          prev.length === 1 ? [{ description: '', qty: 1, rate: 0 }] : prev.filter((_, i) => i !== idx)
                        )
                      }
                      className="col-span-2 sm:col-span-1 flex justify-center text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setItems((prev) => [...prev, { description: '', qty: 1, rate: 0 }])}
                  className="text-xs font-bold text-teal-700 hover:underline flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Custom Row
                </button>
              </div>

              <div className="grid sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Discount (₹)</label>
                  <input
                    type="number"
                    min="0"
                    value={discount}
                    onChange={(e) => setDiscount(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Tax (%)</label>
                  <input
                    type="number"
                    min="0"
                    max="100"
                    value={taxPercent}
                    onChange={(e) => setTaxPercent(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Payment Status</label>
                  <select
                    value={paymentStatus}
                    onChange={(e) => setPaymentStatus(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="unpaid">Unpaid</option>
                    <option value="partial">Partial</option>
                    <option value="paid">Paid</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Method</label>
                  <select
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="bg-teal-50 border border-teal-200 rounded-2xl p-4 flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs text-teal-900 space-y-0.5">
                  <p>Subtotal: ₹{subtotal.toFixed(2)}</p>
                  {clampedDiscount > 0 && <p>Discount: -₹{clampedDiscount.toFixed(2)}</p>}
                  {numericTaxPercent > 0 && <p>Tax ({numericTaxPercent}%): ₹{taxAmount.toFixed(2)}</p>}
                  {invoiceMeta?.invoice_number && (
                    <p className="font-bold">Invoice #: {invoiceMeta.invoice_number}</p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-[11px] uppercase font-bold text-teal-700">Total Payable</p>
                  <p className="text-2xl font-black text-teal-900">₹{grandTotal.toFixed(2)}</p>
                </div>
              </div>

              <input
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Optional note (e.g., Balance due on next RCT sitting)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-200">
                {invoiceMeta ? (
                  <button
                    type="button"
                    disabled={downloading === `bill-${appointment.id}`}
                    onClick={() => handleDownloadPdf('bill', appointment.id, invoiceMeta.invoice_number)}
                    className="px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-2 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    {downloading === `bill-${appointment.id}` ? 'Generating...' : 'Download Bill PDF'}
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">Save once to generate invoice PDF</span>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {saving ? 'Saving...' : 'Save Bill'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-3">
              {loadingHistory ? (
                <div className="py-12 text-center text-slate-500 text-sm">Loading patient history...</div>
              ) : history.length === 0 ? (
                <div className="py-12 text-center text-slate-500 text-sm flex flex-col items-center gap-2">
                  <AlertCircle className="w-6 h-6 text-slate-400" />
                  No prior visits recorded yet.
                </div>
              ) : (
                history.map((v) => (
                  <div key={v.id} className="rounded-2xl border border-slate-200 p-4 bg-slate-50 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-bold text-slate-900 text-sm">
                          {v.appointment_date} &bull; Token #{v.token_number}
                        </span>
                        <p className="text-xs text-slate-500">{v.doctor_name}</p>
                      </div>
                      <span className="text-[11px] font-bold uppercase px-2.5 py-0.5 rounded-full bg-white border border-slate-200 text-slate-600">
                        {v.status}
                      </span>
                    </div>

                    {v.diagnosis && (
                      <p className="text-xs text-slate-800">
                        <strong>Diagnosis:</strong> {v.diagnosis}
                      </p>
                    )}

                    <div className="flex flex-wrap gap-2 pt-1">
                      {v.prescription_id && (
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf('rx', v.id, v.token_number)}
                          className="px-3 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Rx PDF
                        </button>
                      )}
                      {v.invoice_id && (
                        <button
                          type="button"
                          onClick={() => handleDownloadPdf('bill', v.id, v.invoice_number)}
                          className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" /> Bill ₹{Number(v.total_amount || 0).toFixed(0)} ({v.payment_status})
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}