import { useState, useEffect } from 'react';
import {
  Users,
  Bell,
  BarChart3,
  UserPlus,
  Play,
  CheckCircle2,
  UserCheck,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import { apiRequest } from '../api';

export default function AdminDashboard() {
  const today = new Date().toISOString().split('T')[0];

  const [activeTab, setActiveTab] = useState('queue'); // 'queue' | 'analytics'
  const [selectedDate, setSelectedDate] = useState(today);
  const [appointments, setAppointments] = useState([]);
  const [doctors, setDoctors] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [banner, setBanner] = useState(null);

  // Walk-in form state
  const [walkIn, setWalkIn] = useState({
    patient_name: '',
    phone: '',
    doctor_id: '',
    slot_time: '11:00',
    symptoms: 'Dental Checkup',
  });

  useEffect(() => {
    loadDoctors();
    loadAnalytics();
  }, []);

  useEffect(() => {
    loadAppointments(selectedDate);
  }, [selectedDate]);

  const loadDoctors = async () => {
    try {
      const data = await apiRequest('/doctors');
      setDoctors(data);
      if (data.length > 0) {
        setWalkIn((prev) => ({ ...prev, doctor_id: String(data[0].id) }));
      }
    } catch (err) {
      console.error(err);
    }
  };

  const loadAppointments = async (date) => {
    try {
      const data = await apiRequest(`/admin/appointments?date=${date}`);
      setAppointments(data);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const loadAnalytics = async () => {
    try {
      const data = await apiRequest('/admin/analytics');
      setAnalytics(data);
    } catch (err) {
      console.error('Analytics error:', err.message);
    }
  };

  const updateStatus = async (id, status) => {
    try {
      await apiRequest(`/admin/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      loadAppointments(selectedDate);
      loadAnalytics();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleSendReminders = async () => {
    try {
      const res = await apiRequest('/admin/send-reminders', { method: 'POST' });
      setBanner({ type: 'success', text: res.message });
      loadAppointments(selectedDate);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleAddWalkIn = async (e) => {
    e.preventDefault();
    try {
      const created = await apiRequest('/admin/walk-in', {
        method: 'POST',
        body: JSON.stringify({
          ...walkIn,
          doctor_id: Number(walkIn.doctor_id),
          appointment_date: selectedDate,
        }),
      });
      setBanner({
        type: 'success',
        text: `Walk-in patient ${walkIn.patient_name} checked in with Token #${created.token_number}!`,
      });
      setWalkIn((prev) => ({ ...prev, patient_name: '', phone: '', symptoms: 'Dental Checkup' }));
      loadAppointments(selectedDate);
      loadAnalytics();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  return (
    <div className="max-w-6xl mx-auto mt-6 space-y-6">
      {banner && (
        <div
          className={`p-4 rounded-2xl border flex items-center justify-between text-sm ${
            banner.type === 'success'
              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
              : 'bg-rose-500/10 border-rose-500/30 text-rose-300'
          }`}
        >
          <span>{banner.text}</span>
          <button onClick={() => setBanner(null)} className="text-xs underline ml-4 cursor-pointer">
            Dismiss
          </button>
        </div>
      )}

      {/* Top Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-slate-900/90 p-3 rounded-2xl border border-slate-800">
        <div className="flex gap-2">
          <button
            onClick={() => setActiveTab('queue')}
            className={`px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer ${
              activeTab === 'queue'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" /> Daily Queue &amp; Desk
          </button>

          <button
            onClick={() => {
              setActiveTab('analytics');
              loadAnalytics();
            }}
            className={`px-4 py-2 rounded-xl text-sm font-medium flex items-center gap-2 cursor-pointer ${
              activeTab === 'analytics'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> Clinic Analytics
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
         <input
            type="date"
            value={selectedDate}
            onClick={(e) => {
              if (e.currentTarget.showPicker) {
                try {
                  e.currentTarget.showPicker();
                } catch (_) {}
              }
            }}
            onChange={(e) => {
              if (e.target.value) setSelectedDate(e.target.value);
            }}
            className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-xs text-white [color-scheme:dark] cursor-pointer"
          />
          <button
            onClick={handleSendReminders}
            className="px-4 py-2 rounded-xl bg-purple-500/20 hover:bg-purple-500/30 border border-purple-500/40 text-purple-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" /> Send Reminders
          </button>
          <button
            onClick={() => loadAppointments(selectedDate)}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
            title="Refresh"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* TAB 1: DAILY QUEUE & RECEPTION WALK-IN DESK */}
      {activeTab === 'queue' && (
        <div className="grid lg:grid-cols-3 gap-6">
          {/* Quick Walk-In Token Issuer */}
          <form
            onSubmit={handleAddWalkIn}
            className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4 h-fit"
          >
            <h2 className="text-base font-semibold text-white flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-teal-400" /> Quick Walk-In Token
            </h2>
            <p className="text-xs text-slate-400">
              Register patients arriving directly at Chitragupt Nagar reception.
            </p>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Patient Name</label>
              <input
                type="text"
                required
                placeholder="e.g. Rajesh Verma"
                value={walkIn.patient_name}
                onChange={(e) => setWalkIn({ ...walkIn, patient_name: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1">Phone</label>
                <input
                  type="tel"
                  placeholder="98268XXXXX"
                  value={walkIn.phone}
                  onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
              <div>
                <label className="block text-xs text-slate-400 mb-1">Slot Time</label>
                <input
                  type="time"
                  required
                  value={walkIn.slot_time}
                  onChange={(e) => setWalkIn({ ...walkIn, slot_time: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Consulting Doctor</label>
              <select
                value={walkIn.doctor_id}
                onChange={(e) => setWalkIn({ ...walkIn, doctor_id: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Treatment / Procedure</label>
              <select
                value={walkIn.symptoms}
                onChange={(e) => setWalkIn({ ...walkIn, symptoms: e.target.value })}
                className="w-full px-3 py-2 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white"
              >
                <option value="Dental Checkup">Dental Checkup &amp; Scaling</option>
                <option value="Root Canal Treatment (RCT)">Root Canal Treatment (RCT)</option>
                <option value="Tooth Extraction">Tooth Extraction</option>
                <option value="Dental Implant">Dental Implant</option>
                <option value="Crown / Bridge Fixing">Crown / Bridge Fixing</option>
                <option value="Acute Tooth Pain">Acute Tooth Pain</option>
              </select>
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm cursor-pointer"
            >
              Issue Token &amp; Check In
            </button>
          </form>

          {/* Today's Patient Queue Management */}
          <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-white">
                Patient Queue for {selectedDate} ({appointments.length})
              </h2>
            </div>

            {appointments.length === 0 ? (
              <p className="text-sm text-slate-400 py-10 text-center bg-slate-950/60 rounded-xl border border-slate-800">
                No appointments scheduled for {selectedDate}. Use the Walk-In form on the left or book from the Patient Portal.
              </p>
            ) : (
              <div className="space-y-3">
                {appointments.map((appt) => (
                  <div
                    key={appt.id}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 flex flex-wrap items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3.5">
                      <span className="px-3 py-2 rounded-xl bg-teal-500/15 border border-teal-500/30 text-teal-300 font-bold text-sm">
                        #{appt.token_number}
                      </span>
                      <div>
                        <h3 className="font-semibold text-white text-sm">{appt.patient_name}</h3>
                        <p className="text-xs text-slate-400">
                          {appt.doctor_name} • {String(appt.slot_time).slice(0, 5)}
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          {appt.symptoms || 'General Dental Consultation'}
                          {appt.patient_phone ? ` • 📞 ${appt.patient_phone}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs px-2.5 py-1 rounded-full bg-slate-900 border border-slate-700 text-slate-300 capitalize">
                        {appt.status.replace('_', ' ')}
                      </span>

                      {appt.status === 'scheduled' && (
                        <button
                          onClick={() => updateStatus(appt.id, 'checked_in')}
                          className="px-3 py-1.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/40 text-amber-200 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <UserCheck className="w-3.5 h-3.5" /> Check In
                        </button>
                      )}

                      {(appt.status === 'scheduled' || appt.status === 'checked_in') && (
                        <button
                          onClick={() => updateStatus(appt.id, 'in_consultation')}
                          className="px-3 py-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/40 text-emerald-200 text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" /> Start Chair
                        </button>
                      )}

                      {appt.status === 'in_consultation' && (
                        <button
                          onClick={() => updateStatus(appt.id, 'completed')}
                          className="px-3 py-1.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-xs flex items-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Complete
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: ANALYTICS DASHBOARD */}
      {activeTab === 'analytics' && analytics && (
        <div className="space-y-6">
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
              <p className="text-xs text-slate-400 uppercase">Total Appointments</p>
              <p className="text-3xl font-bold text-white mt-1">
                {analytics.summary.total_appointments}
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
              <p className="text-xs text-emerald-400 uppercase">Completed</p>
              <p className="text-3xl font-bold text-white mt-1">{analytics.summary.completed}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
              <p className="text-xs text-cyan-400 uppercase">Active / Upcoming</p>
              <p className="text-3xl font-bold text-white mt-1">{analytics.summary.active}</p>
            </div>
            <div className="p-5 rounded-2xl bg-slate-900/90 border border-slate-800">
              <p className="text-xs text-rose-400 uppercase">Cancelled</p>
              <p className="text-3xl font-bold text-white mt-1">{analytics.summary.cancelled}</p>
            </div>
          </div>

          {/* Charts Grid */}
          <div className="grid lg:grid-cols-2 gap-6">
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-white mb-4">Daily Appointment Trends</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={analytics.dailyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="date" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="bookings"
                      stroke="#14b8a6"
                      fill="#14b8a6"
                      fillOpacity={0.25}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-6">
              <h3 className="text-sm font-semibold text-white mb-4">Doctor Consultation Load</h3>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={analytics.doctorWorkload}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="doctor_name" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} allowDecimals={false} />
                    <Tooltip
                      contentStyle={{ backgroundColor: '#0f172a', borderColor: '#334155' }}
                    />
                    <Bar dataKey="total_bookings" fill="#06b6d4" radius={[8, 8, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}