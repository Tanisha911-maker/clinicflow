import React, { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Clock,
  Calendar,
  AlertTriangle,
  QrCode,
  Loader2,
  LogIn,
  ArrowLeft,
  Tv,
  LogOut,
} from 'lucide-react';
import { apiRequest } from '../api';

function getDeskCodeFromUrl() {
  const searchCode = new URLSearchParams(window.location.search).get('code');
  if (searchCode) return searchCode;
  const hash = window.location.hash || '';
  const qIndex = hash.indexOf('?');
  if (qIndex !== -1) {
    return new URLSearchParams(hash.slice(qIndex + 1)).get('code') || '';
  }
  return '';
}

export default function SelfCheckIn({ user, onAuthSuccess, onLogout }) {
  const [code] = useState(() => getDeskCodeFromUrl());
  const [verifying, setVerifying] = useState(true);
  const [validQr, setValidQr] = useState(false);
  const [clinicName, setClinicName] = useState('Cure "N" Care Dental Clinic');
  const [todayIST, setTodayIST] = useState('');

  // Inline login state
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState('');

  // Appointments state
  const [appointments, setAppointments] = useState([]);
  const [loadingAppts, setLoadingAppts] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  const isStaff = user && ['admin', 'doctor'].includes(user.role);

  useEffect(() => {
    if (!code) {
      setValidQr(false);
      setVerifying(false);
      return;
    }
    apiRequest(`/checkin/verify?code=${encodeURIComponent(code)}`)
      .then((res) => {
        setValidQr(Boolean(res.valid));
        if (res.clinicName) setClinicName(res.clinicName);
        if (res.todayIST) setTodayIST(res.todayIST);
      })
      .catch(() => setValidQr(false))
      .finally(() => setVerifying(false));
  }, [code]);

  const loadTodayAppointments = useCallback(async () => {
    if (!validQr || !user || isStaff) return;
    setLoadingAppts(true);
    try {
      const res = await apiRequest(`/checkin/today?code=${encodeURIComponent(code)}`);
      setAppointments(res.appointments || []);
      if (res.todayIST) setTodayIST(res.todayIST);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setLoadingAppts(false);
    }
  }, [validQr, user, isStaff, code]);

  useEffect(() => {
    loadTodayAppointments();
  }, [loadTodayAppointments]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setAuthBusy(true);
    setAuthError('');
    try {
      const data = await apiRequest('/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      localStorage.setItem('clinicflow_token', data.token);
      localStorage.setItem('clinicflow_user', JSON.stringify(data.user));
      onAuthSuccess?.(data.user);
      setEmail('');
      setPassword('');
    } catch (err) {
      setAuthError(err.message || 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCheckIn = async (appointmentId) => {
    setBusyId(appointmentId);
    setFeedback(null);
    try {
      const res = await apiRequest('/checkin/self', {
        method: 'POST',
        body: JSON.stringify({ appointment_id: appointmentId, code }),
      });
      setFeedback({ type: 'success', text: res.message });
      await loadTodayAppointments();
    } catch (err) {
      setFeedback({ type: 'error', text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const goHome = () => {
    window.location.href = '/';
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-white to-sky-50 flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-3xl shadow-xl border border-slate-200 overflow-hidden">
        {/* Header */}
        <div className="px-6 py-5 bg-gradient-to-r from-teal-700 to-emerald-700 text-white text-center">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-white/15 flex items-center justify-center mb-2">
            <QrCode className="w-6 h-6" />
          </div>
          <h1 className="text-xl font-black tracking-tight">{clinicName}</h1>
          <p className="text-xs text-teal-100 mt-0.5">
            Express QR Self Check-In {todayIST ? `• ${todayIST}` : ''}
          </p>
        </div>

        <div className="p-6 space-y-4">
          {verifying ? (
            <div className="py-10 text-center text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-teal-600 mx-auto mb-2" />
              <p className="text-sm font-medium">Verifying reception QR code...</p>
            </div>
          ) : !validQr ? (
            <div className="py-6 text-center space-y-3">
              <AlertTriangle className="w-10 h-10 text-amber-500 mx-auto" />
              <h2 className="font-bold text-slate-900">Invalid or Missing QR Code</h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Please scan the official Check-In QR standee displayed at the clinic reception desk.
              </p>
              <button
                type="button"
                onClick={goHome}
                className="px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                Go to Clinic Home
              </button>
            </div>
          ) : !user ? (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <p className="text-sm text-slate-700 font-semibold text-center">
                Sign in with your patient account to check in
              </p>
              {authError && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                  {authError}
                </div>
              )}
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="Patient email address"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Password"
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
              <button
                type="submit"
                disabled={authBusy}
                className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <LogIn className="w-4 h-4" />
                {authBusy ? 'Signing In...' : 'Sign In & Check In'}
              </button>
            </form>
          ) : isStaff ? (
            <div className="py-5 text-center space-y-3">
              <p className="text-sm text-slate-700 font-semibold">
                Signed in as Staff ({user.full_name})
              </p>
              <p className="text-xs text-slate-500">
                To test self check-in, switch to a patient account.
              </p>
              <button
                type="button"
                onClick={() => onLogout?.()}
                className="px-4 py-2.5 rounded-xl bg-slate-900 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-4 h-4" /> Sign Out &amp; Sign In as Patient
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-600 bg-slate-50 px-3.5 py-2 rounded-xl border border-slate-200">
                <span>
                  Welcome, <strong className="text-slate-900">{user.full_name}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => onLogout?.()}
                  className="text-teal-700 font-bold hover:underline cursor-pointer"
                >
                  Switch
                </button>
              </div>

              {feedback && (
                <div
                  className={`p-3.5 rounded-2xl text-xs font-bold border ${
                    feedback.type === 'success'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                      : 'bg-rose-50 border-rose-200 text-rose-700'
                  }`}
                >
                  {feedback.text}
                </div>
              )}

              {loadingAppts ? (
                <div className="py-8 text-center text-slate-500 text-sm">
                  Finding your appointments for today...
                </div>
              ) : appointments.length === 0 ? (
                <div className="py-6 text-center space-y-2">
                  <Calendar className="w-8 h-8 text-slate-400 mx-auto" />
                  <p className="text-sm font-bold text-slate-800">No appointment scheduled for today</p>
                  <p className="text-xs text-slate-500">
                    Self check-in works on the day of your booked visit ({todayIST}).
                  </p>
                  <button
                    type="button"
                    onClick={goHome}
                    className="mt-2 px-4 py-2 rounded-xl bg-teal-700 text-white text-xs font-bold cursor-pointer"
                  >
                    Book Today&apos;s Slot
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {appointments.map((appt) => (
                    <div
                      key={appt.id}
                      className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-slate-50/70"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="font-extrabold text-slate-900 text-sm">{appt.doctor_name}</p>
                          <p className="text-xs text-slate-500 flex items-center gap-1 mt-0.5">
                            <Clock className="w-3.5 h-3.5" /> {appt.slot_time} • {appt.appointment_date}
                          </p>
                        </div>
                        <span className="px-2.5 py-1 rounded-xl bg-teal-100 text-teal-800 font-black text-xs">
                          #{appt.token_number}
                        </span>
                      </div>

                      {appt.status === 'scheduled' ? (
                        <button
                          type="button"
                          disabled={busyId === appt.id}
                          onClick={() => handleCheckIn(appt.id)}
                          className="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {busyId === appt.id ? 'Checking In...' : "I'm Here — Check Me In"}
                        </button>
                      ) : appt.status === 'checked_in' ? (
                        <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
                          <CheckCircle2 className="w-4 h-4 shrink-0" />
                          Checked in! Please take a seat and watch Token #{appt.token_number} on the TV screen.
                        </div>
                      ) : appt.status === 'in_consultation' ? (
                        <div className="p-3 rounded-xl bg-sky-50 border border-sky-200 text-sky-800 text-xs font-bold">
                          It&apos;s your turn! Please proceed inside the cabin.
                        </div>
                      ) : (
                        <div className="text-xs font-semibold text-slate-500">
                          Status: {appt.status}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <button
                type="button"
                onClick={() => {
                  window.location.href = '/tv';
                }}
                className="w-full py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Tv className="w-3.5 h-3.5" /> View Live Waiting Board
              </button>
            </div>
          )}

          <div className="pt-3 border-t border-slate-100 text-center">
            <button
              type="button"
              onClick={goHome}
              className="text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Cure &ldquo;N&rdquo; Care Home
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}