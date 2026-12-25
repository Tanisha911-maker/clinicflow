import React, { useEffect, useState, useCallback } from 'react';
import {
  Calendar,
  Clock,
  FileText,
  Receipt,
  Download,
  MessageCircle,
  RefreshCw,
  ChevronDown,
  ChevronUp,
  Pill,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { apiRequest } from '../api';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

const STATUS_BADGE = {
  scheduled: 'bg-sky-50 text-sky-700 border-sky-200',
  checked_in: 'bg-amber-50 text-amber-700 border-amber-200',
  in_consultation: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  completed: 'bg-slate-100 text-slate-600 border-slate-200',
  cancelled: 'bg-rose-50 text-rose-600 border-rose-200',
};

const STATUS_LABEL = {
  scheduled: 'Booked',
  checked_in: 'At Clinic',
  in_consultation: 'With Doctor',
  completed: 'Done',
  cancelled: 'Cancelled',
};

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
      // keep default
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

export default function PatientVisitHistory({
  onReschedule,
  onCancel,
  onWhatsApp,
  onDownloadSlip,
  onBookNow,
  showToast,
}) {
  const [visits, setVisits] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // 'all' | 'upcoming' | 'completed' | 'cancelled'
  const [expandedId, setExpandedId] = useState(null);
  const [busyKey, setBusyKey] = useState('');

  const loadHistory = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await apiRequest('/records/visit-history/my');
      setVisits(Array.isArray(rows) ? rows : []);
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadHistory();
  }, [loadHistory]);

  const handlePdf = async (type, visit) => {
    const key = `${type}-${visit.id}`;
    setBusyKey(key);
    try {
      if (type === 'rx') {
        await downloadProtectedPdf(`/records/prescriptions/${visit.id}/pdf`, `CureNCare-Rx-${visit.token_number}.pdf`);
      } else {
        await downloadProtectedPdf(`/records/invoices/${visit.id}/pdf`, `CureNCare-Bill-${visit.invoice_number}.pdf`);
      }
      showToast?.('PDF downloaded!');
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setBusyKey('');
    }
  };

  const rxCount = visits.filter((v) => v.prescription_id).length;
  const totalPaid = visits
    .filter((v) => v.payment_status === 'paid')
    .reduce((s, v) => s + Number(v.total_amount || 0), 0);

  const filtered = visits.filter((v) => {
    if (filter === 'upcoming') return ['scheduled', 'checked_in', 'in_consultation'].includes(v.status);
    if (filter === 'completed') return v.status === 'completed';
    if (filter === 'cancelled') return v.status === 'cancelled';
    return true;
  });

  return (
    <div className="space-y-5">
      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="clay-card rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">Total Visits</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{visits.length}</p>
        </div>
        <div className="clay-card rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">Prescriptions Ready</p>
          <p className="text-2xl font-extrabold text-teal-700 mt-1">{rxCount}</p>
        </div>
        <div className="clay-card rounded-2xl p-4">
          <p className="text-xs font-semibold text-slate-500">Total Paid Bills</p>
          <p className="text-2xl font-extrabold text-emerald-700 mt-1">₹{totalPaid.toFixed(0)}</p>
        </div>
      </div>

      {/* Filters + Refresh */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {[
            { id: 'all', label: 'All' },
            { id: 'upcoming', label: 'Upcoming' },
            { id: 'completed', label: 'Completed' },
            { id: 'cancelled', label: 'Cancelled' },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold border transition cursor-pointer ${
                filter === f.id
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={loadHistory}
          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Visit List */}
      {loading ? (
        <div className="clay-card rounded-3xl p-10 text-center text-sm text-slate-500">
          Loading your visit history...
        </div>
      ) : filtered.length === 0 ? (
        <div className="clay-card rounded-3xl p-10 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-teal-500 mx-auto" />
          <p className="text-sm font-semibold text-slate-700">No visits found in this view.</p>
          {onBookNow && (
            <button
              type="button"
              onClick={onBookNow}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
            >
              Book a Visit
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((v) => {
            const isExpanded = expandedId === v.id;
            const meds = Array.isArray(v.medications) ? v.medications : [];
            const canModify = ['scheduled'].includes(v.status);

            return (
              <div key={v.id} className="clay-card rounded-3xl p-5 space-y-3">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="flex items-start gap-3.5">
                    <div className="h-12 w-12 rounded-2xl bg-teal-50 border border-teal-200 text-teal-700 font-extrabold flex items-center justify-center shrink-0">
                      #{v.token_number}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="font-bold text-slate-900">{v.doctor_name}</h3>
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                            STATUS_BADGE[v.status] || STATUS_BADGE.scheduled
                          }`}
                        >
                          {STATUS_LABEL[v.status] || v.status}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-3">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" /> {v.appointment_date}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="w-3.5 h-3.5" /> {v.slot_time}
                        </span>
                      </p>
                      {v.symptoms && (
                        <p className="text-xs text-slate-600 mt-1">Reason: {v.symptoms}</p>
                      )}
                    </div>
                  </div>

                  {/* Invoice summary pill */}
                  {v.invoice_id && (
                    <div className="text-right bg-slate-50 border border-slate-200 rounded-2xl px-3.5 py-2">
                      <p className="text-[10px] font-bold text-slate-500 uppercase">{v.invoice_number}</p>
                      <p className="text-base font-extrabold text-slate-900">
                        ₹{Number(v.total_amount || 0).toFixed(2)}
                      </p>
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          v.payment_status === 'paid' ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {v.payment_status}
                      </span>
                    </div>
                  )}
                </div>

                {/* Diagnosis highlight */}
                {v.prescription_id && (
                  <div className="bg-teal-50/70 border border-teal-200 rounded-2xl p-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-xs font-bold text-teal-900 flex items-center gap-1.5">
                        <CheckCircle2 className="w-4 h-4 text-teal-600" />
                        Diagnosis: {v.diagnosis}
                      </p>
                      <button
                        type="button"
                        onClick={() => setExpandedId(isExpanded ? null : v.id)}
                        className="text-xs font-bold text-teal-700 flex items-center gap-1 cursor-pointer"
                      >
                        {isExpanded ? 'Hide Details' : 'View Rx Details'}
                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    {v.follow_up_date && (
                      <p className="text-[11px] font-semibold text-amber-800 mt-1">
                        Recommended Follow-Up: {v.follow_up_date}
                      </p>
                    )}

                    {isExpanded && (
                      <div className="mt-3 pt-3 border-t border-teal-200/70 space-y-2 text-xs text-slate-700">
                        {meds.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-bold text-slate-900 flex items-center gap-1">
                              <Pill className="w-3.5 h-3.5 text-teal-600" /> Prescribed Medicines:
                            </p>
                            {meds.map((m, idx) => (
                              <p key={idx} className="pl-5">
                                &bull; <strong>{m.name}</strong> — {m.dosage} ({m.duration})
                                {m.instructions ? ` • ${m.instructions}` : ''}
                              </p>
                            ))}
                          </div>
                        )}
                        {v.advice && (
                          <p>
                            <strong>Advice:</strong> {v.advice}
                          </p>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* Action buttons */}
                <div className="flex flex-wrap gap-2 pt-1">
                  {v.prescription_id && (
                    <button
                      type="button"
                      disabled={busyKey === `rx-${v.id}`}
                      onClick={() => handlePdf('rx', v)}
                      className="px-3.5 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5" />
                      {busyKey === `rx-${v.id}` ? 'Downloading...' : 'Download Rx PDF'}
                    </button>
                  )}

                  {v.invoice_id && (
                    <button
                      type="button"
                      disabled={busyKey === `bill-${v.id}`}
                      onClick={() => handlePdf('bill', v)}
                      className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Receipt className="w-3.5 h-3.5" />
                      {busyKey === `bill-${v.id}` ? 'Downloading...' : 'Download Bill PDF'}
                    </button>
                  )}

                  {onDownloadSlip && (
                    <button
                      type="button"
                      onClick={() => onDownloadSlip(v)}
                      className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" /> Token Slip
                    </button>
                  )}

                  {onWhatsApp && (
                    <button
                      type="button"
                      onClick={() => onWhatsApp(v)}
                      className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> WhatsApp
                    </button>
                  )}

                  {canModify && onReschedule && (
                    <button
                      type="button"
                      onClick={() => onReschedule(v)}
                      className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold cursor-pointer"
                    >
                      Reschedule
                    </button>
                  )}

                  {canModify && onCancel && (
                    <button
                      type="button"
                      onClick={() => onCancel(v.id)}
                      className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}