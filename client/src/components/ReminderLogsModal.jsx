import React, { useCallback, useEffect, useState } from 'react';
import { X, Bell, RefreshCw, Send, CheckCircle2, AlertTriangle, Mail } from 'lucide-react';
import { apiRequest } from '../api';

const TYPE_LABEL = {
  same_day_morning: 'Today Morning',
  tomorrow_visit: 'Tomorrow Visit',
  soon_turn: 'Turn Alert',
  follow_up: 'Follow-Up',
  manual: 'Manual',
};

const STATUS_STYLE = {
  sent: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  simulated: 'bg-sky-50 text-sky-700 border-sky-200',
  failed: 'bg-rose-50 text-rose-700 border-rose-200',
  skipped: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function ReminderLogsModal({ onClose, showToast, onRan }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [running, setRunning] = useState(false);
  const [testEmail, setTestEmail] = useState('');
  const [testing, setTesting] = useState(false);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest('/reminders/logs');
      setData(res);
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  const handleRunNow = async () => {
    setRunning(true);
    try {
      const res = await apiRequest('/reminders/run-now', { method: 'POST' });
      showToast?.(res.message);
      await loadLogs();
      onRan?.();
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setRunning(false);
    }
  };

  const handleTestEmail = async (e) => {
    e.preventDefault();
    setTesting(true);
    try {
      const res = await apiRequest('/reminders/test-email', {
        method: 'POST',
        body: JSON.stringify({ email: testEmail }),
      });
      showToast?.(res.message);
      setTestEmail('');
    } catch (err) {
      showToast?.(err.message, 'error');
    } finally {
      setTesting(false);
    }
  };

  const summary = data?.summary || { total: 0, sent: 0, simulated: 0, failed: 0, skipped: 0 };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden border border-slate-200">
        <div className="px-6 py-4 bg-gradient-to-r from-sky-700 to-teal-700 text-white flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <Bell className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-lg leading-tight">Automated Reminders &amp; Email Logs</h2>
              <p className="text-xs text-sky-100 mt-0.5">
                {data?.smtpConfigured
                  ? 'Live SMTP connected • Real emails active'
                  : 'Simulation mode • Add SMTP_USER & SMTP_PASS in server/.env for real inbox delivery'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 transition cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Summary counts */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-2xl bg-emerald-50 border border-emerald-200 p-3.5">
              <p className="text-[11px] font-bold text-emerald-700">Sent (Live)</p>
              <p className="text-2xl font-black text-emerald-900">{summary.sent}</p>
            </div>
            <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3.5">
              <p className="text-[11px] font-bold text-sky-700">Simulated</p>
              <p className="text-2xl font-black text-sky-900">{summary.simulated}</p>
            </div>
            <div className="rounded-2xl bg-rose-50 border border-rose-200 p-3.5">
              <p className="text-[11px] font-bold text-rose-700">Failed</p>
              <p className="text-2xl font-black text-rose-900">{summary.failed}</p>
            </div>
            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5">
              <p className="text-[11px] font-bold text-slate-600">Skipped (Walk-In)</p>
              <p className="text-2xl font-black text-slate-900">{summary.skipped}</p>
            </div>
          </div>

          {/* Controls */}
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-2xl p-4">
            <form onSubmit={handleTestEmail} className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
              <Mail className="w-4 h-4 text-slate-400" />
              <input
                type="email"
                required
                value={testEmail}
                onChange={(e) => setTestEmail(e.target.value)}
                placeholder="Send test email to..."
                className="flex-1 min-w-[180px] px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs"
              />
              <button
                type="submit"
                disabled={testing}
                className="px-3.5 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                {testing ? 'Sending...' : 'Test Email'}
              </button>
            </form>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={loadLogs}
                className="px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-100 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} /> Refresh
              </button>
              <button
                type="button"
                disabled={running}
                onClick={handleRunNow}
                className="px-4 py-2 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                {running ? 'Running...' : 'Run Reminders Now'}
              </button>
            </div>
          </div>

          {/* Schedule note */}
          <div className="text-xs text-slate-500 flex flex-wrap items-center gap-4">
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-600" /> Daily 8:00 AM IST (Today, Tomorrow &amp; Follow-Ups)
            </span>
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" /> Every 15 mins IST (Upcoming turn ≤ 45 mins)
            </span>
          </div>

          {/* Log table */}
          <div className="rounded-2xl border border-slate-200 overflow-x-auto">
            {loading ? (
              <div className="p-8 text-center text-sm text-slate-500">Loading delivery logs...</div>
            ) : !data?.logs?.length ? (
              <div className="p-8 text-center text-sm text-slate-500">
                No reminder logs yet. Click <strong>Run Reminders Now</strong> to test!
              </div>
            ) : (
              <table className="w-full text-left border-collapse text-xs">
                <thead className="bg-slate-50 text-slate-500 uppercase text-[10px]">
                  <tr>
                    <th className="px-4 py-3">Patient / Token</th>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Email</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Time</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {data.logs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="px-4 py-3 font-semibold text-slate-900">
                        {log.patient_name}{' '}
                        <span className="text-slate-400 font-normal">#{log.token_number}</span>
                        <div className="text-[11px] font-normal text-slate-500">{log.appointment_date}</div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {TYPE_LABEL[log.reminder_type] || log.reminder_type}
                      </td>
                      <td className="px-4 py-3 text-slate-600">
                        {log.recipient_email}
                        {log.error_message && (
                          <div className="text-[10px] text-rose-600 flex items-center gap-1 mt-0.5">
                            <AlertTriangle className="w-3 h-3" /> {log.error_message}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full border font-bold uppercase text-[10px] ${
                            STATUS_STYLE[log.status] || STATUS_STYLE.skipped
                          }`}
                        >
                          {log.status}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                        {new Date(log.sent_at).toLocaleString()}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}