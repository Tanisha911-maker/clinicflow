import React, { useEffect, useState, useCallback } from 'react';
import TvDisplay from './components/TvDisplay';
import VisitRecordModal from './components/VisitRecordModal';
import PatientVisitHistory from './components/PatientVisitHistory';
import ReminderLogsModal from './components/ReminderLogsModal';
import QrPosterModal from './components/QrPosterModal';
import SelfCheckIn from './components/SelfCheckIn';
import {
  Calendar,
  Clock,
  CheckCircle2,
  Phone,
  MapPin,
  Shield,
  LogOut,
  LogIn,
  RefreshCw,
  X,
  Plus,
  Bell,
  BarChart3,
  Stethoscope,
  FileText,
  MessageCircle,
  Lock,
  AlertCircle,
  Star,
  User,
  Users,
} from 'lucide-react';
import TiltCard3D from './components/TiltCard3D';
import { Doctor3DCharacter, ClayBadge3D } from './components/Clinic3DArt';
import {
  CLINIC_PHOTOS,
  DEFAULT_DOCTORS,
  getDoctorPhoto,
  FALLBACK_DOCTOR_PHOTO,
} from './data/clinicMedia';
import { apiRequest } from './api';

const CLINIC = {
  name: 'Cure "N" Care Dental Clinic',
  subtitle: 'Balaghat • Painless Dental & Implant Care',
  phone: '098268 58293',
  whatsappPhone: '919826858293',
  address: 'Ward No. 18, Chitragupt Nagar, Near Shri Ram Mandir, Hanuman Chowk, Balaghat, MP 481001',
  hours: 'Mon–Sat: 11:00 AM–4:00 PM & 5:30 PM–8:00 PM • Sun: 11:00 AM–3:00 PM',
  rating: '4.7',
  reviews: 14,
  googleReviewUrl:
    'https://www.google.com/maps/search/?api=1&query=Cure+N+Care+Dental+Clinic+Hanuman+Chowk+Balaghat',
};

const getTodayStr = () => new Date().toISOString().split('T')[0];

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

export default function App() {
  // Auth state
  const [user, setUser] = useState(() => {
    try {
      const saved = localStorage.getItem('clinicflow_user');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const isStaffUser = user && ['admin', 'doctor'].includes(user.role);

  // Separate portal routing: public patient site vs private staff entrance (#staff or /staff)
  const [portalMode, setPortalMode] = useState(() => {
    const hashStaff = window.location.hash === '#staff' || window.location.pathname === '/staff';
    return hashStaff ? 'staff' : 'patient';
  });

  const [patientTab, setPatientTab] = useState('home'); // 'home' | 'book' | 'visits'
  const [staffTab, setStaffTab] = useState('queue'); // 'queue' | 'walkin' | 'analytics'

  // Modals & notifications
  const [authModal, setAuthModal] = useState(null); // null | 'patient' | 'staff'
  const [toast, setToast] = useState(null);

  // Live PostgreSQL Data
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [selectedDate, setSelectedDate] = useState(getTodayStr());
  const [slotsData, setSlotsData] = useState({ slots: [], scheduleNote: '' });
  const [selectedSlot, setSelectedSlot] = useState('');
  const [symptoms, setSymptoms] = useState('');
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingBusy, setBookingBusy] = useState(false);

  // Privacy-safe public queue
  const [liveQueue, setLiveQueue] = useState({
    now_serving_token: null,
    waiting_count: 0,
    estimated_wait_mins: 0,
    upcoming_tokens: [],
  });

  // Patient's personal visits
  const [myVisits, setMyVisits] = useState([]);
  const [loadingVisits, setLoadingVisits] = useState(false);
  const [rescheduleTarget, setRescheduleTarget] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(getTodayStr());
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleTime, setRescheduleTime] = useState('');

  // Staff Desk state
  const [staffDate, setStaffDate] = useState(getTodayStr());
  const [staffAppointments, setStaffAppointments] = useState([]);
  const [loadingStaff, setLoadingStaff] = useState(false);
  const [recordTarget, setRecordTarget] = useState(null);
  const [showReminderLogs, setShowReminderLogs] = useState(false);
  const [showQrPoster, setShowQrPoster] = useState(false);
  const [analytics, setAnalytics] = useState(null);
  const [walkIn, setWalkIn] = useState({
    patient_name: '',
    phone: '',
    doctor_id: '',
    appointment_date: getTodayStr(),
    slot_time: '',
    symptoms: '',
  });
  const [walkInSlots, setWalkInSlots] = useState([]);

  // Clinic photo switcher
  const [activePhotoIdx, setActivePhotoIdx] = useState(0);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4200);
  }, []);

  // Automatically open Staff Portal if a verified doctor/admin is logged in
  useEffect(() => {
    if (isStaffUser) {
      setPortalMode('staff');
    }
  }, [isStaffUser]);

// Listen for /#staff URL changes
  useEffect(() => {
    const onHashChange = () => {
      if (window.location.hash === '#staff') {
        setPortalMode('staff');
      } else if (!isStaffUser) {
        setPortalMode('patient');
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, [isStaffUser]);

  // Listen for /tv or #tv waiting-room display route
  const [isTvMode, setIsTvMode] = useState(
    () =>
      window.location.pathname === '/tv' ||
      window.location.hash === '#tv' ||
      window.location.hash.startsWith('#/tv')
  );

  useEffect(() => {
    const syncRoute = () =>
      setIsTvMode(
        window.location.pathname === '/tv' ||
          window.location.hash === '#tv' ||
          window.location.hash.startsWith('#/tv')
      );
    window.addEventListener('hashchange', syncRoute);
    window.addEventListener('popstate', syncRoute);
    return () => {
      window.removeEventListener('hashchange', syncRoute);
      window.removeEventListener('popstate', syncRoute);
    };
  }, []);

  const [isCheckInMode, setIsCheckInMode] = useState(
    () =>
      window.location.pathname === '/checkin' ||
      window.location.hash.startsWith('#checkin') ||
      window.location.hash.startsWith('#/checkin')
  );

  useEffect(() => {
    const syncCheckIn = () =>
      setIsCheckInMode(
        window.location.pathname === '/checkin' ||
          window.location.hash.startsWith('#checkin') ||
          window.location.hash.startsWith('#/checkin')
      );
    window.addEventListener('hashchange', syncCheckIn);
    window.addEventListener('popstate', syncCheckIn);
    return () => {
      window.removeEventListener('hashchange', syncCheckIn);
      window.removeEventListener('popstate', syncCheckIn);
    };
  }, []);
  // Verify saved session on mount
  useEffect(() => {
    const token = localStorage.getItem('clinicflow_token');
    if (!token) return;
    apiRequest('/auth/me')
      .then((freshUser) => {
        setUser(freshUser);
        localStorage.setItem('clinicflow_user', JSON.stringify(freshUser));
      })
      .catch(() => {
        localStorage.removeItem('clinicflow_token');
        localStorage.removeItem('clinicflow_user');
        setUser(null);
      });
  }, []);

  // 1. Fetch doctors from PostgreSQL
  const fetchDoctors = useCallback(async () => {
    try {
      const data = await apiRequest('/doctors');
      if (Array.isArray(data) && data.length > 0) {
        setDoctors(data);
        setSelectedDoctorId((prev) => prev || String(data[0].id));
        setWalkIn((prev) => ({ ...prev, doctor_id: prev.doctor_id || String(data[0].id) }));
      } else {
        setDoctors(DEFAULT_DOCTORS);
        setSelectedDoctorId((prev) => prev || String(DEFAULT_DOCTORS[0].id));
      }
    } catch {
      setDoctors(DEFAULT_DOCTORS);
      setSelectedDoctorId((prev) => prev || String(DEFAULT_DOCTORS[0].id));
    }
  }, []);

  useEffect(() => {
    fetchDoctors();
  }, [fetchDoctors]);

  // 2. Fetch live available slots whenever doctor or date changes
  const fetchSlots = useCallback(async () => {
    if (!selectedDoctorId || !selectedDate) return;
    setLoadingSlots(true);
    setSelectedSlot('');
    try {
      const data = await apiRequest(`/doctors/${selectedDoctorId}/slots?date=${selectedDate}`);
      setSlotsData({
        slots: data.slots || [],
        scheduleNote: data.scheduleNote || '',
      });
    } catch (err) {
      setSlotsData({ slots: [], scheduleNote: '' });
      showToast(err.message || 'Could not load slots from server.', 'error');
    } finally {
      setLoadingSlots(false);
    }
  }, [selectedDoctorId, selectedDate, showToast]);

  useEffect(() => {
    fetchSlots();
  }, [fetchSlots]);

  // 3. Fetch privacy-safe live queue
  const fetchLiveQueue = useCallback(async () => {
    try {
      const query = selectedDoctorId
        ? `/queue/live?doctor_id=${selectedDoctorId}&date=${getTodayStr()}`
        : `/queue/live?date=${getTodayStr()}`;
      const data = await apiRequest(query);
      setLiveQueue(data);
    } catch {
      // keep previous queue state silently
    }
  }, [selectedDoctorId]);

  useEffect(() => {
    fetchLiveQueue();
    const timer = setInterval(fetchLiveQueue, 15000);
    return () => clearInterval(timer);
  }, [fetchLiveQueue]);

  // 4. Fetch logged-in patient's own visits
  const fetchMyVisits = useCallback(async () => {
    if (!user || isStaffUser) return;
    setLoadingVisits(true);
    try {
      const data = await apiRequest('/appointments/my');
      setMyVisits(data || []);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoadingVisits(false);
    }
  }, [user, isStaffUser, showToast]);

  useEffect(() => {
    if (user && !isStaffUser) {
      fetchMyVisits();
    }
  }, [user, isStaffUser, fetchMyVisits]);

  // 5. Fetch Staff Desk queue & analytics
  const fetchStaffData = useCallback(async () => {
    if (!isStaffUser) return;
    setLoadingStaff(true);
    try {
      const [appts, stats] = await Promise.all([
        apiRequest(`/admin/appointments?date=${staffDate}`),
        apiRequest('/admin/analytics'),
      ]);
      setStaffAppointments(appts || []);
      setAnalytics(stats);
    } catch (err) {
      showToast(err.message, 'error');
    } finally {
      setLoadingStaff(false);
    }
  }, [isStaffUser, staffDate, showToast]);

  useEffect(() => {
    if (isStaffUser && portalMode === 'staff') {
      fetchStaffData();
    }
  }, [isStaffUser, portalMode, fetchStaffData]);

  // Fetch available slots for walk-in form
  useEffect(() => {
    if (!isStaffUser || !walkIn.doctor_id || !walkIn.appointment_date) return;
    apiRequest(`/doctors/${walkIn.doctor_id}/slots?date=${walkIn.appointment_date}`)
      .then((data) => {
        const free = (data.slots || []).filter((s) => s.available);
        setWalkInSlots(free);
        setWalkIn((prev) => ({ ...prev, slot_time: free[0]?.time || '' }));
      })
      .catch(() => setWalkInSlots([]));
  }, [isStaffUser, walkIn.doctor_id, walkIn.appointment_date]);

  // Fetch slots when rescheduling a visit
  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDate) return;
    apiRequest(`/doctors/${rescheduleTarget.doctor_id}/slots?date=${rescheduleDate}`)
      .then((data) => {
        setRescheduleSlots((data.slots || []).filter((s) => s.available));
        setRescheduleTime('');
      })
      .catch(() => setRescheduleSlots([]));
  }, [rescheduleTarget, rescheduleDate]);

  // Handlers
  const handleLogout = () => {
    localStorage.removeItem('clinicflow_token');
    localStorage.removeItem('clinicflow_user');
    setUser(null);
    setMyVisits([]);
    setStaffAppointments([]);
    setPortalMode('patient');
    setPatientTab('home');
    window.history.replaceState(null, '', '/');
    showToast('Signed out safely.');
  };

  const handleBookAppointment = async (e) => {
    e.preventDefault();
    if (!selectedSlot) {
      showToast('Please pick an available time slot first.', 'error');
      return;
    }
    if (!user) {
      setAuthModal('patient');
      showToast('Please sign in or create a patient account to confirm your booking.', 'error');
      return;
    }
    if (isStaffUser) {
      showToast('Use the Staff Desk Walk-In form to book for a patient.', 'error');
      return;
    }

    setBookingBusy(true);
    try {
      const created = await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctor_id: Number(selectedDoctorId),
          appointment_date: selectedDate,
          slot_time: selectedSlot,
          symptoms: symptoms || 'Dental Consultation',
        }),
      });
      showToast(`Visit booked! Your waiting token is #${created.token_number}.`);
      setSymptoms('');
      setSelectedSlot('');
      await Promise.all([fetchSlots(), fetchMyVisits(), fetchLiveQueue()]);
      setPatientTab('visits');
    } catch (err) {
      // Catches PostgreSQL 409 double-booking lock cleanly
      showToast(err.message, 'error');
      fetchSlots();
    } finally {
      setBookingBusy(false);
    }
  };

  const handleCancelVisit = async (id) => {
    try {
      await apiRequest(`/appointments/${id}/cancel`, { method: 'PATCH' });
      showToast('Appointment cancelled. Your time slot is now open for others.');
      await Promise.all([fetchMyVisits(), fetchSlots(), fetchLiveQueue()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleConfirmReschedule = async () => {
    if (!rescheduleTarget || !rescheduleTime) {
      showToast('Pick a new available time slot.', 'error');
      return;
    }
    try {
      await apiRequest(`/appointments/${rescheduleTarget.id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          appointment_date: rescheduleDate,
          slot_time: rescheduleTime,
        }),
      });
      showToast('Visit rescheduled successfully!');
      setRescheduleTarget(null);
      await Promise.all([fetchMyVisits(), fetchSlots(), fetchLiveQueue()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleStaffStatus = async (id, status) => {
    try {
      await apiRequest(`/admin/appointments/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      showToast(`Updated status to ${STATUS_LABEL[status]}.`);
      await Promise.all([fetchStaffData(), fetchLiveQueue()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCallNext = async () => {
    try {
      const res = await apiRequest('/admin/call-next', {
        method: 'POST',
        body: JSON.stringify({ date: staffDate }),
      });
      showToast(res.message);
      await Promise.all([fetchStaffData(), fetchLiveQueue()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleCreateWalkIn = async (e) => {
    e.preventDefault();
    try {
      const created = await apiRequest('/admin/walk-in', {
        method: 'POST',
        body: JSON.stringify({
          ...walkIn,
          doctor_id: Number(walkIn.doctor_id),
        }),
      });
      showToast(`Walk-in Token #${created.token_number} issued!`);
      setWalkIn((prev) => ({ ...prev, patient_name: '', phone: '', symptoms: '' }));
      setStaffTab('queue');
      await Promise.all([fetchStaffData(), fetchLiveQueue()]);
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSendReminders = async () => {
    try {
      const res = await apiRequest('/admin/send-reminders', { method: 'POST' });
      showToast(res.message);
      fetchStaffData();
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const downloadVisitSlip = (visit) => {
    const content = [
      CLINIC.name,
      CLINIC.address,
      `Phone: ${CLINIC.phone}`,
      '----------------------------------------',
      `Token Number : #${visit.token_number}`,
      `Patient      : ${user?.full_name || 'Patient'}`,
      `Doctor       : ${visit.doctor_name}`,
      `Date & Time  : ${visit.appointment_date} at ${visit.slot_time}`,
      `Reason       : ${visit.symptoms || 'Dental Checkup'}`,
      `Status       : ${STATUS_LABEL[visit.status] || visit.status}`,
      '----------------------------------------',
      'Please arrive 10 minutes before your slot.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `CureNCare-Token-${visit.token_number}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const openWhatsAppPass = (visit) => {
    const text = encodeURIComponent(
      `Hello ${CLINIC.name}, my visit is confirmed!\nToken: #${visit.token_number}\nDoctor: ${visit.doctor_name}\nDate: ${visit.appointment_date} at ${visit.slot_time}`
    );
    window.open(`https://wa.me/${CLINIC.whatsappPhone}?text=${text}`, '_blank');
  };

  const selectedDoctor =

    doctors.find((d) => String(d.id) === String(selectedDoctorId)) || doctors[0];

  if (isTvMode) {
    return <TvDisplay />;
  }
if (isCheckInMode) {
  return (
    <SelfCheckIn
      user={user}
      onAuthSuccess={setUser}
      onLogout={() => {
        localStorage.removeItem('clinicflow_token');
        localStorage.removeItem('clinicflow_user');
        setUser(null);
      }}
    />
  );
}
  // =====================================================================
  // RENDER 1: PRIVATE DOCTOR / STAFF PORTAL (Completely Separated View)
  // =====================================================================

  if (portalMode === 'staff') {
    if (!isStaffUser) {
      return (
        <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/40 to-sky-50 flex flex-col items-center justify-center p-4">
          {toast && <ToastBanner toast={toast} onClose={() => setToast(null)} />}
          <div className="w-full max-w-md clay-card rounded-3xl p-8">
            <div className="flex items-center justify-between mb-6">
              <div className="flex items-center gap-3">
                <div className="h-11 w-11 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-lg shadow-emerald-600/25">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="font-bold text-slate-900 text-lg leading-tight">
                    Doctor & Staff Portal
                  </h1>
                  <p className="text-xs text-slate-500">{CLINIC.name}</p>
                </div>
              </div>
              <button
                onClick={() => {
                  setPortalMode('patient');
                  window.history.replaceState(null, '', '/');
                }}
                className="text-xs font-semibold text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-xl bg-white border border-slate-200 cursor-pointer"
              >
                Patient Site
              </button>
            </div>

            <AuthForm
              mode="staff"
              onSuccess={(loggedInUser) => {
                setUser(loggedInUser);
                if (['admin', 'doctor'].includes(loggedInUser.role)) {
                  setPortalMode('staff');
                  showToast(`Welcome, ${loggedInUser.full_name}!`);
                } else {
                  setPortalMode('patient');
                  showToast('That is a patient account. Redirected to Patient Portal.', 'error');
                }
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>
        </div>
      );
    }

    // Verified Doctor / Receptionist Dashboard
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 via-emerald-50/30 to-sky-50 text-slate-900">
        {toast && <ToastBanner toast={toast} onClose={() => setToast(null)} />}

        {/* Staff-Only Top Bar */}
        <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-emerald-100">
          <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-600/25">
                <Shield className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-bold text-slate-900">{CLINIC.name}</span>
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                    {user.role === 'doctor' ? 'Doctor Desk' : 'Staff Desk'}
                  </span>
                </div>
                <span className="text-xs text-slate-500">
                  Signed in as {user.full_name} • Connected to PostgreSQL
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {[
                { id: 'queue', label: "Today's Queue", icon: Users },
                { id: 'walkin', label: 'Add Walk-In', icon: Plus },
                { id: 'analytics', label: 'Clinic Charts', icon: BarChart3 },
                
              ].map((t) => (
                <button
                  key={t.id}
                  onClick={() => setStaffTab(t.id)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    staffTab === t.id
                      ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/25'
                      : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                  }`}
                >
                  <t.icon className="w-3.5 h-3.5" /> {t.label}
                </button>
              ))}
              <button
  type="button"
  onClick={() => setShowQrPoster(true)}
  className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-emerald-800 text-xs font-bold cursor-pointer"
>
  Reception QR
</button>
              <button
                onClick={handleLogout}
                className="px-3 py-2 rounded-xl text-xs font-semibold bg-rose-50 text-rose-700 hover:bg-rose-100 flex items-center gap-1.5 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" /> Sign Out
              </button>
            </div>
          </div>
        </header>

        <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
          {/* Quick Action Strip */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="clay-card rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">Now Serving</p>
              <p className="text-3xl font-extrabold text-emerald-700 mt-1">
                {liveQueue.now_serving_token ? `#${liveQueue.now_serving_token}` : 'Idle'}
              </p>
            </div>
            <div className="clay-card rounded-2xl p-4">
              <p className="text-xs font-semibold text-slate-500">Waiting Today</p>
              <p className="text-3xl font-extrabold text-sky-700 mt-1">
                {liveQueue.waiting_count || 0}
              </p>
            </div>
            <div className="clay-card rounded-2xl p-4 flex items-center">
              <button
                onClick={handleCallNext}
                className="w-full py-3 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 cursor-pointer"
              >
                Call Next Patient
              </button>
            </div>
            <div className="clay-card rounded-2xl p-4 flex items-center">
              <button
                onClick={handleSendReminders}
                className="w-full py-3 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-sky-600/25 cursor-pointer"
              >
                <Bell className="w-4 h-4" /> Send Reminders
              </button>
              <button
  type="button"
  onClick={() => setShowReminderLogs(true)}
  className="px-4 py-2 rounded-xl bg-white border border-sky-200 hover:bg-sky-50 text-sky-700 text-xs font-bold cursor-pointer"
>
  Email Logs
</button>
            </div>
          </div>

          {/* STAFF TAB 1: LIVE QUEUE TABLE */}
          {staffTab === 'queue' && (
            <div className="clay-card rounded-3xl p-6">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                <div>
                  <h2 className="text-lg font-bold text-slate-900">Patient Queue Management</h2>
                  <p className="text-xs text-slate-500">
                    Every status click updates Neon PostgreSQL and the patient waiting screen.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="date"
                    value={staffDate}
                    onChange={(e) => setStaffDate(e.target.value)}
                    className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm font-medium"
                  />
                  <button
                    onClick={fetchStaffData}
                    className="p-2.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 cursor-pointer"
                    title="Refresh Queue"
                  >
                    <RefreshCw className={`w-4 h-4 ${loadingStaff ? 'animate-spin' : ''}`} />
                  </button>
                </div>
              </div>

              {staffAppointments.length === 0 ? (
                <div className="text-center py-12 bg-white/70 rounded-2xl border border-dashed border-slate-200">
                  <p className="text-sm font-semibold text-slate-600">
                    No appointments booked for {staffDate}.
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  {staffAppointments.map((appt) => (
                    <div
                      key={appt.id}
                      className="bg-white rounded-2xl border border-slate-100 p-4 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                    >
                      <div className="flex items-center gap-4">
                        <div className="h-12 w-12 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold flex items-center justify-center">
                          #{appt.token_number}
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-slate-900">{appt.patient_name}</span>
                            <span
                              className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                                STATUS_BADGE[appt.status] || STATUS_BADGE.scheduled
                              }`}
                            >
                              {STATUS_LABEL[appt.status] || appt.status}
                            </span>
                            {appt.reminder_sent && (
                              <span className="text-[11px] font-medium text-emerald-600">
                                • Reminder sent
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {appt.slot_time} • {appt.doctor_name} • {appt.symptoms || 'Checkup'}
                            {appt.patient_phone ? ` • 📞 ${appt.patient_phone}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {appt.status === 'scheduled' && (
                          <button
                            onClick={() => handleStaffStatus(appt.id, 'checked_in')}
                            className="px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-bold cursor-pointer"
                          >
                            Mark Arrived
                          </button>
                        )}
                        {['scheduled', 'checked_in'].includes(appt.status) && (
                          <button
                            onClick={() => handleStaffStatus(appt.id, 'in_consultation')}
                            className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Call Inside
                          </button>
                        )}
                        {appt.status === 'in_consultation' && (
                          <button
                            onClick={() => handleStaffStatus(appt.id, 'completed')}
                            className="px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-bold cursor-pointer"
                          >
                            Mark Done
                          </button>
                        )}
                        <button
  onClick={() => setRecordTarget(appt)}
  className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
>
  <FileText className="w-3.5 h-3.5" /> Rx &amp; Bill
</button>
                        {!['completed', 'cancelled'].includes(appt.status) && (
                          <button
                            onClick={() => handleStaffStatus(appt.id, 'cancelled')}
                            className="px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            Cancel
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* STAFF TAB 2: QUICK WALK-IN FORM */}
          {staffTab === 'walkin' && (
            <form onSubmit={handleCreateWalkIn} className="clay-card rounded-3xl p-6 max-w-xl">
              <h2 className="text-lg font-bold text-slate-900 mb-1">Issue Walk-In Queue Token</h2>
              <p className="text-xs text-slate-500 mb-5">
                For patients arriving directly at Hanuman Chowk reception without an online account.
              </p>
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">Patient Name</label>
                  <input
                    required
                    value={walkIn.patient_name}
                    onChange={(e) => setWalkIn({ ...walkIn, patient_name: e.target.value })}
                    placeholder="e.g., Rajesh Verma"
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Phone</label>
                    <input
                      value={walkIn.phone}
                      onChange={(e) => setWalkIn({ ...walkIn, phone: e.target.value })}
                      placeholder="98XXXXXXXX"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Doctor</label>
                    <select
                      value={walkIn.doctor_id}
                      onChange={(e) => setWalkIn({ ...walkIn, doctor_id: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                    >
                      {doctors.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                    <input
                      type="date"
                      value={walkIn.appointment_date}
                      onChange={(e) => setWalkIn({ ...walkIn, appointment_date: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Open Time Slot
                    </label>
                    <select
                      required
                      value={walkIn.slot_time}
                      onChange={(e) => setWalkIn({ ...walkIn, slot_time: e.target.value })}
                      className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                    >
                      {walkInSlots.length === 0 ? (
                        <option value="">No open slots</option>
                      ) : (
                        walkInSlots.map((s) => (
                          <option key={s.time} value={s.time}>
                            {s.time}
                          </option>
                        ))
                      )}
                    </select>
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Dental Concern / Note
                  </label>
                  <input
                    value={walkIn.symptoms}
                    onChange={(e) => setWalkIn({ ...walkIn, symptoms: e.target.value })}
                    placeholder="Toothache, Cleaning, RCT follow-up..."
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 cursor-pointer"
                >
                  Issue Walk-In Token Now
                </button>
              </div>
            </form>
          )}

          {/* STAFF TAB 3: LIVE POSTGRESQL ANALYTICS */}
          {staffTab === 'analytics' && analytics && (
            <div className="space-y-6">
              <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                {[
                  { label: 'Total Visits', val: analytics.summary?.total_appointments ?? 0, tone: 'text-slate-900' },
                  { label: 'Completed', val: analytics.summary?.completed ?? 0, tone: 'text-emerald-700' },
                  { label: 'Active Queue', val: analytics.summary?.active ?? 0, tone: 'text-sky-700' },
                  { label: 'Cancelled', val: analytics.summary?.cancelled ?? 0, tone: 'text-rose-600' },
                ].map((stat) => (
                  <div key={stat.label} className="clay-card rounded-2xl p-5">
                    <p className="text-xs font-semibold text-slate-500">{stat.label}</p>
                    <p className={`text-3xl font-extrabold mt-1 ${stat.tone}`}>{stat.val}</p>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="clay-card rounded-3xl p-6">
                  <h3 className="font-bold text-slate-900 mb-4">Recent Daily Visits</h3>
                  {analytics.dailyTrends?.length ? (
                    <div className="space-y-3">
                      {analytics.dailyTrends.map((d) => (
                        <div key={d.day} className="space-y-1">
                          <div className="flex justify-between text-xs font-semibold">
                            <span>{d.day}</span>
                            <span className="text-emerald-700">
                              {d.bookings} booked ({d.completed} done)
                            </span>
                          </div>
                          <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-sky-500"
                              style={{ width: `${Math.min(100, d.bookings * 12)}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-slate-500">Book visits to populate live trends.</p>
                  )}
                </div>

                <div className="clay-card rounded-3xl p-6">
                  <h3 className="font-bold text-slate-900 mb-4">Doctor Workload</h3>
                  <div className="space-y-3">
                    {(analytics.doctorWorkload || []).map((doc) => (
                      <div
                        key={doc.doctor_name}
                        className="p-3.5 rounded-2xl bg-white border border-slate-100 flex items-center justify-between"
                      >
                        <div>
                          <p className="font-bold text-sm text-slate-900">{doc.doctor_name}</p>
                          <p className="text-xs text-slate-500">{doc.specialty}</p>
                        </div>
                        <span className="px-3 py-1 rounded-full bg-emerald-50 text-emerald-700 font-bold text-xs">
                          {doc.total_bookings} visits
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}
          {recordTarget && (
  <VisitRecordModal
    appointment={recordTarget}
    onClose={() => setRecordTarget(null)}
    onSaved={() => fetchStaffData()}
    showToast={showToast}
  />
)}
{showReminderLogs && (
  <ReminderLogsModal
    onClose={() => setShowReminderLogs(false)}
    showToast={showToast}
    onRan={() => fetchStaffData()}
  />
)}
{showQrPoster && (
  <QrPosterModal
    onClose={() => setShowQrPoster(false)}
    showToast={showToast}
  />
)}
        </main>
      </div>
    );
  }

  // =====================================================================
  // RENDER 2: PUBLIC PATIENT WEBSITE (Clean — No Staff Desk Buttons)
  // =====================================================================
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 text-slate-900 flex flex-col">
      {toast && <ToastBanner toast={toast} onClose={() => setToast(null)} />}

      {/* Patient-Only Navigation Bar */}
      <header className="sticky top-0 z-40 bg-white/85 backdrop-blur-md border-b border-slate-100">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <button
            onClick={() => setPatientTab('home')}
            className="flex items-center gap-3 text-left cursor-pointer"
          >
            <div className="h-10 w-10 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 text-white flex items-center justify-center shadow-lg shadow-emerald-500/25">
              <Stethoscope className="w-5 h-5" />
            </div>
            <div>
              <span className="font-extrabold text-slate-900 block leading-tight">
                {CLINIC.name}
              </span>
              <span className="text-[11px] font-medium text-slate-500">{CLINIC.subtitle}</span>
            </div>
          </button>

          {/* ONLY 3 Patient Tabs — Zero Staff Buttons Here */}
          <nav className="flex items-center gap-1.5 bg-slate-100/80 p-1 rounded-2xl">
            {[
              { id: 'home', label: 'Home' },
              { id: 'book', label: 'Book Visit' },
              { id: 'visits', label: 'My Visits' },
            ].map((tab) => (
              <button
                key={tab.id}
                onClick={() => setPatientTab(tab.id)}
                className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                  patientTab === tab.id
                    ? 'bg-white text-emerald-700 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>

          {/* Patient Auth Area */}
          <div className="flex items-center gap-2">
            {user ? (
              <>
                <span className="hidden sm:inline-flex items-center gap-1.5 text-xs font-bold text-slate-700 bg-emerald-50 border border-emerald-100 px-3 py-2 rounded-xl">
                  <User className="w-3.5 h-3.5 text-emerald-600" /> {user.full_name}
                </span>
                <button
                  onClick={handleLogout}
                  className="px-3 py-2 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 text-slate-700 flex items-center gap-1 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" /> Out
                </button>
              </>
            ) : (
              <button
                onClick={() => setAuthModal('patient')}
                className="px-4 py-2 rounded-xl text-xs sm:text-sm font-bold bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 flex items-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-4 h-4" /> Patient Sign In
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-6xl w-full mx-auto px-4 py-8 space-y-10">
        {/* ================= PATIENT TAB 1: HOME ================= */}
        {patientTab === 'home' && (
          <>
            {/* Light 3D Hero Section */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 clay-pill px-4 py-2 rounded-full text-xs font-bold text-emerald-700">
                  <Star className="w-4 h-4 fill-amber-400 text-amber-400" />
                  {CLINIC.rating} ★ Google Rated • Hanuman Chowk, Balaghat
                </div>

                <h1 className="text-3xl sm:text-5xl font-extrabold text-slate-900 tracking-tight leading-[1.12]">
                  Gentle, Painless Dental Care for{' '}
                  <span className="text-transparent bg-clip-text bg-gradient-to-r from-emerald-600 to-teal-500">
                    Healthy, Confident Smiles
                  </span>
                </h1>

                <p className="text-slate-600 text-sm sm:text-base leading-relaxed max-w-xl">
                  Book your 20-minute dental slot online, check today&apos;s live waiting number from
                  home, and skip long waiting room lines at Cure &ldquo;N&rdquo; Care Dental Clinic.
                </p>

                <div className="flex flex-wrap gap-3 pt-1">
                  <button
                    onClick={() => setPatientTab('book')}
                    className="px-6 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-xl shadow-emerald-600/25 flex items-center gap-2 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" /> Book a Visit Now
                  </button>
                  <a
                    href={CLINIC.googleReviewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="px-5 py-3.5 rounded-2xl bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 font-bold text-sm flex items-center gap-2"
                  >
                    <Star className="w-4 h-4 text-amber-500 fill-amber-400" /> Read Google Reviews
                  </a>
                </div>

                {/* Live Anonymized Waiting Strip */}
                <div className="clay-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-4 max-w-xl">
                  <div className="flex items-center gap-3">
                    <ClayBadge3D variant="queue" className="w-11 h-11" />
                    <div>
                      <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">
                        Live Waiting Screen
                      </p>
                      <p className="text-sm font-extrabold text-slate-900">
                        {liveQueue.now_serving_token
                          ? `Now Serving Token #${liveQueue.now_serving_token}`
                          : 'Clinic Ready • Minimal Wait'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-bold text-slate-700">
                      {liveQueue.waiting_count || 0} waiting
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Est. ~{liveQueue.estimated_wait_mins || 0} mins
                    </p>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-5 flex justify-center">
                <TiltCard3D className="clay-card rounded-[2rem] p-6 w-full max-w-sm flex flex-col items-center">
                  <Doctor3DCharacter className="w-64" />
                  <div className="w-full mt-2 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-700 flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-emerald-600" /> {CLINIC.phone}
                    </span>
                    <span className="text-emerald-700 font-bold">Open Today</span>
                  </div>
                </TiltCard3D>
              </div>
            </section>

            {/* Our Doctors — 3D Tilt Cards */}
            <section className="space-y-4">
              <div>
                <h2 className="text-2xl font-extrabold text-slate-900">Meet Our Dentists</h2>
                <p className="text-sm text-slate-500">
                  Choose a doctor to view their live available 20-minute time slots.
                </p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {doctors.map((doc, idx) => (
                  <TiltCard3D
                    key={doc.id}
                    className="clay-card rounded-3xl p-5 flex flex-col sm:flex-row gap-5 items-center"
                  >
                    <img
                      src={getDoctorPhoto(doc, idx)}
                      onError={(e) => {
                        e.currentTarget.src = FALLBACK_DOCTOR_PHOTO;
                      }}
                      alt={doc.name}
                      className="w-28 h-28 rounded-2xl object-cover shadow-md border-2 border-white shrink-0"
                    />
                    <div className="flex-1 text-center sm:text-left space-y-1.5">
                      <h3 className="font-extrabold text-lg text-slate-900">{doc.name}</h3>
                      <p className="text-xs font-semibold text-emerald-700">{doc.specialty}</p>
                      <p className="text-xs text-slate-500">{CLINIC.hours}</p>
                      <button
                        onClick={() => {
                          setSelectedDoctorId(String(doc.id));
                          setPatientTab('book');
                        }}
                        className="mt-2 inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                      >
                        <Calendar className="w-3.5 h-3.5" /> Check Live Slots
                      </button>
                    </div>
                  </TiltCard3D>
                ))}
              </div>
            </section>

            {/* Clinic Photos Switcher */}
            <section className="clay-card rounded-3xl p-6 grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
              <div className="md:col-span-7">
                <img
                  src={CLINIC_PHOTOS[activePhotoIdx]?.url}
                  alt={CLINIC_PHOTOS[activePhotoIdx]?.title}
                  className="w-full h-64 object-cover rounded-2xl shadow-md"
                />
              </div>
              <div className="md:col-span-5 space-y-4">
                <h2 className="text-xl font-extrabold text-slate-900">Inside Our Clinic</h2>
                <p className="text-xs text-slate-500 flex items-start gap-1.5">
                  <MapPin className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  {CLINIC.address}
                </p>
                <div className="space-y-2">
                  {CLINIC_PHOTOS.map((photo, idx) => (
                    <button
                      key={photo.id}
                      onClick={() => setActivePhotoIdx(idx)}
                      className={`w-full text-left p-3 rounded-xl border text-xs font-bold transition cursor-pointer ${
                        activePhotoIdx === idx
                          ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                          : 'bg-white border-slate-100 text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {photo.title}
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* ================= PATIENT TAB 2: BOOK VISIT & PRIVACY-SAFE QUEUE ================= */}
        {patientTab === 'book' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <form onSubmit={handleBookAppointment} className="lg:col-span-8 clay-card rounded-3xl p-6 space-y-5">
              <div className="flex items-center gap-3">
                <ClayBadge3D variant="calendar" className="w-11 h-11" />
                <div>
                  <h2 className="text-xl font-extrabold text-slate-900">Book Your Dental Visit</h2>
                  <p className="text-xs text-slate-500">
                    Real-time slots synced with PostgreSQL — double-booking protected.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Dentist
                  </label>
                  <select
                    value={selectedDoctorId}
                    onChange={(e) => setSelectedDoctorId(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold"
                  >
                    {doctors.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Select Date
                  </label>
                  <input
                    type="date"
                    min={getTodayStr()}
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm font-semibold"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-2">
                  <label className="text-xs font-bold text-slate-700">
                    Available Time Slots {slotsData.scheduleNote ? `• ${slotsData.scheduleNote}` : ''}
                  </label>
                  <button
                    type="button"
                    onClick={fetchSlots}
                    className="text-xs font-bold text-emerald-700 flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loadingSlots ? 'animate-spin' : ''}`} /> Refresh
                  </button>
                </div>

                {loadingSlots ? (
                  <p className="text-xs text-slate-500 py-6 text-center">Loading live slots...</p>
                ) : slotsData.slots.length === 0 ? (
                  <p className="text-xs text-slate-500 py-6 text-center bg-white rounded-2xl border border-slate-100">
                    No slots open for this doctor on {selectedDate}. Try another date.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5">
                    {slotsData.slots.map((slot) => (
                      <button
                        key={slot.time}
                        type="button"
                        disabled={!slot.available}
                        onClick={() => setSelectedSlot(slot.time)}
                        className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                          !slot.available
                            ? 'bg-slate-100 text-slate-400 border-slate-100 line-through cursor-not-allowed'
                            : selectedSlot === slot.time
                            ? 'bg-emerald-600 text-white border-emerald-600 shadow-md cursor-pointer'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-400 cursor-pointer'
                        }`}
                      >
                        {slot.time}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  What brings you in? (Optional)
                </label>
                <input
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  placeholder="e.g., Toothache, Teeth Cleaning, Root Canal checkup..."
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white border border-slate-200 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={bookingBusy}
                className="w-full py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-emerald-600/25 cursor-pointer"
              >
                {bookingBusy
                  ? 'Confirming with PostgreSQL...'
                  : user
                  ? `Confirm Booking${selectedSlot ? ` for ${selectedSlot}` : ''}`
                  : 'Sign In & Confirm Booking'}
              </button>
            </form>

            {/* Privacy-Safe Live Queue Sidebar */}
            <aside className="lg:col-span-4 space-y-4">
              <div className="clay-card rounded-3xl p-6 space-y-4">
                <div className="flex items-center justify-between">
                  <h3 className="font-extrabold text-slate-900">Live Waiting Status</h3>
                  <span className="text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700">
                    Privacy Safe
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  For patient privacy, only waiting numbers are shown publicly.
                </p>

                <div className="p-4 rounded-2xl bg-emerald-600 text-white text-center">
                  <p className="text-[11px] uppercase tracking-wider opacity-85 font-bold">
                    Now Serving
                  </p>
                  <p className="text-4xl font-extrabold mt-1">
                    {liveQueue.now_serving_token ? `#${liveQueue.now_serving_token}` : '--'}
                  </p>
                  <p className="text-xs opacity-90 mt-1">
                    {selectedDoctor?.name || 'Cure "N" Care Dental Clinic'}
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-center">
                  <div className="bg-white rounded-2xl p-3 border border-slate-100">
                    <p className="text-xs text-slate-500">Waiting</p>
                    <p className="text-xl font-extrabold text-slate-900">
                      {liveQueue.waiting_count || 0}
                    </p>
                  </div>
                  <div className="bg-white rounded-2xl p-3 border border-slate-100">
                    <p className="text-xs text-slate-500">Est. Wait</p>
                    <p className="text-xl font-extrabold text-emerald-700">
                      ~{liveQueue.estimated_wait_mins || 0}m
                    </p>
                  </div>
                </div>

                {liveQueue.upcoming_tokens?.length > 0 && (
                  <div className="space-y-2 pt-2">
                    <p className="text-xs font-bold text-slate-600">Next Tokens in Line</p>
                    <div className="flex flex-wrap gap-2">
                      {liveQueue.upcoming_tokens.map((t) => (
                        <span
                          key={t.token_number}
                          className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-bold text-slate-700"
                        >
                          #{t.token_number} ({t.slot_time})
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </aside>
          </div>
        )}

        {/* ================= PATIENT TAB 3: MY VISITS (Personal Only) ================= */}
        {patientTab === 'visits' && (
          <div className="clay-card rounded-3xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-extrabold text-slate-900">My Visits & Token Passes</h2>
                <p className="text-xs text-slate-500">
                  Private to your account — reschedule, cancel, or download your visit slip anytime.
                </p>
              </div>
              {user && (
                <button
                  onClick={fetchMyVisits}
                  className="px-3.5 py-2 rounded-xl bg-white border border-slate-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loadingVisits ? 'animate-spin' : ''}`} /> Refresh
                </button>
              )}
            </div>

            {!user ? (
              <div className="text-center py-12 bg-white/80 rounded-2xl border border-slate-100 space-y-3">
                <p className="text-sm font-bold text-slate-700">
                  Sign in to view your booked appointments and token numbers.
                </p>
                <button
                  onClick={() => setAuthModal('patient')}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Patient Sign In / Register
                </button>
              </div>
            ) : myVisits.length === 0 ? (
              <div className="text-center py-12 bg-white/80 rounded-2xl border border-slate-100 space-y-3">
                <p className="text-sm font-bold text-slate-700">You have no visits booked yet.</p>
                <button
                  onClick={() => setPatientTab('book')}
                  className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Book Your First Visit
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                {myVisits.map((visit) => (
                  <div
                    key={visit.id}
                    className="bg-white rounded-2xl border border-slate-100 p-5 flex flex-wrap items-center justify-between gap-4 shadow-sm"
                  >
                    <div className="flex items-center gap-4">
                      <div className="h-14 w-14 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 font-extrabold flex flex-col items-center justify-center">
                        <span className="text-[10px] uppercase">Token</span>
                        <span className="text-base leading-none">#{visit.token_number}</span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-extrabold text-slate-900">{visit.doctor_name}</h3>
                          <span
                            className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full border ${
                              STATUS_BADGE[visit.status] || STATUS_BADGE.scheduled
                            }`}
                          >
                            {STATUS_LABEL[visit.status] || visit.status}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 mt-1 flex items-center gap-3 flex-wrap">
                          <span className="flex items-center gap-1">
                            <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                            {visit.appointment_date}
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 text-emerald-600" />
                            {visit.slot_time}
                          </span>
                          <span>• {visit.symptoms || 'Dental Checkup'}</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        onClick={() => openWhatsAppPass(visit)}
                        className="px-3 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> WhatsApp Pass
                      </button>
                      <button
                        onClick={() => downloadVisitSlip(visit)}
                        className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" /> Slip
                      </button>
                      {['scheduled', 'checked_in'].includes(visit.status) && (
                        <>
                          <button
                            onClick={() => {
                              setRescheduleTarget(visit);
                              setRescheduleDate(visit.appointment_date);
                            }}
                            className="px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold cursor-pointer"
                          >
                            Reschedule
                          </button>
                          <button
                            onClick={() => handleCancelVisit(visit.id)}
                            className="px-3 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold cursor-pointer"
                          >
                            <button
  onClick={() => setRecordTarget(visit)}
  className="px-3 py-1.5 rounded-xl bg-teal-50 hover:bg-teal-100 text-teal-800 border border-teal-200 text-xs font-bold flex items-center gap-1 cursor-pointer"
>
  <FileText className="w-3.5 h-3.5" /> Rx &amp; Bill
</button>
                            Cancel
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </main>

      {/* Quiet Footer with Separate Doctor / Staff Entrance */}
      <footer className="border-t border-slate-200/80 bg-white/80 mt-12">
        <div className="max-w-6xl mx-auto px-4 py-6 flex flex-wrap items-center justify-between gap-4 text-xs text-slate-500">
          <div>
            <p className="font-bold text-slate-700">{CLINIC.name}</p>
            <p>{CLINIC.address} • 📞 {CLINIC.phone}</p>
          </div>
          <button
            onClick={() => {
              window.location.hash = '#staff';
              setPortalMode('staff');
            }}
            className="inline-flex items-center gap-1.5 text-slate-500 hover:text-emerald-700 font-semibold px-3 py-1.5 rounded-xl hover:bg-emerald-50 transition cursor-pointer"
          >
            <Lock className="w-3.5 h-3.5" /> Doctor / Staff Login
          </button>
        </div>
      </footer>

      {/* Patient Sign In / Register Modal */}
      {authModal === 'patient' && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-7 shadow-2xl relative">
            <button
              onClick={() => setAuthModal(null)}
              className="absolute top-4 right-4 p-2 rounded-xl bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
            <h2 className="text-xl font-extrabold text-slate-900 mb-1">Patient Account</h2>
            <p className="text-xs text-slate-500 mb-5">
              Sign in or register in 15 seconds to book visits and track your waiting token.
            </p>
            <AuthForm
              mode="patient"
              onSuccess={(loggedInUser) => {
                setUser(loggedInUser);
                setAuthModal(null);
                showToast(`Welcome, ${loggedInUser.full_name}!`);
              }}
              onError={(msg) => showToast(msg, 'error')}
            />
          </div>
        </div>
      )}

      {/* Reschedule Modal */}
      {rescheduleTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-white rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-extrabold text-slate-900">
                Reschedule Token #{rescheduleTarget.token_number}
              </h3>
              <button
                onClick={() => setRescheduleTarget(null)}
                className="p-1.5 rounded-lg bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">New Date</label>
              <input
                type="date"
                min={getTodayStr()}
                value={rescheduleDate}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1.5">
                Pick Open Time Slot
              </label>
              <div className="grid grid-cols-4 gap-2 max-h-44 overflow-y-auto">
                {rescheduleSlots.map((s) => (
                  <button
                    key={s.time}
                    type="button"
                    onClick={() => setRescheduleTime(s.time)}
                    className={`py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                      rescheduleTime === s.time
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'bg-white text-slate-700 border-slate-200'
                    }`}
                  >
                    {s.time}
                  </button>
                ))}
              </div>
            </div>
            <button
              onClick={handleConfirmReschedule}
              className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm cursor-pointer"
            >
              Save New Time
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// =====================================================================
// Reusable Auth Form (Patient vs Protected Staff Passcode Registration)
// =====================================================================
function AuthForm({ mode, onSuccess, onError }) {
  const [isRegister, setIsRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: 'doctor',
    staff_passcode: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    try {
      const endpoint = isRegister
        ? mode === 'staff'
          ? '/auth/staff-register'
          : '/auth/register'
        : '/auth/login';

      const payload = isRegister
        ? mode === 'staff'
          ? form
          : {
              full_name: form.full_name,
              email: form.email,
              phone: form.phone,
              password: form.password,
            }
        : { email: form.email, password: form.password };

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      localStorage.setItem('clinicflow_token', data.token);
      localStorage.setItem('clinicflow_user', JSON.stringify(data.user));
      onSuccess(data.user);
    } catch (err) {
      onError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-3.5">
      {isRegister && (
        <>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Full Name</label>
            <input
              required
              value={form.full_name}
              onChange={(e) => setForm({ ...form, full_name: e.target.value })}
              placeholder={mode === 'staff' ? 'Dr. Amit Bisen' : 'Your Full Name'}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
            <input
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              placeholder="98XXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>
        </>
      )}

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Email</label>
        <input
          type="email"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
          placeholder="you@example.com"
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
        />
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-700 mb-1">Password</label>
        <input
          type="password"
          required
          minLength={6}
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          placeholder="Minimum 6 characters"
          className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
        />
      </div>

      {isRegister && mode === 'staff' && (
        <>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Staff Role</label>
            <select
              value={form.role}
              onChange={(e) => setForm({ ...form, role: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            >
              <option value="doctor">Doctor</option>
              <option value="admin">Clinic Reception / Admin</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Clinic Staff Passcode
            </label>
            <input
              type="password"
              required
              value={form.staff_passcode}
              onChange={(e) => setForm({ ...form, staff_passcode: e.target.value })}
              placeholder="Enter secret clinic passcode"
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-200 text-sm"
            />
          </div>
        </>
      )}

      <button
        type="submit"
        disabled={busy}
        className="w-full py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md shadow-emerald-600/20 cursor-pointer"
      >
        {busy
          ? 'Please wait...'
          : isRegister
          ? mode === 'staff'
            ? 'Create Staff Account'
            : 'Create Patient Account'
          : 'Sign In'}
      </button>

      <button
        type="button"
        onClick={() => setIsRegister((prev) => !prev)}
        className="w-full text-center text-xs font-semibold text-emerald-700 hover:underline pt-1 cursor-pointer"
      >
        {isRegister ? 'Already have an account? Sign In' : 'New here? Create an account'}
      </button>
    </form>
  );
}

function ToastBanner({ toast, onClose }) {
  const isError = toast.type === 'error';
  return (
    <div
      className={`fixed bottom-5 right-5 z-50 max-w-sm px-4 py-3 rounded-2xl shadow-xl border flex items-center gap-2.5 text-xs font-bold ${
        isError
          ? 'bg-rose-50 text-rose-800 border-rose-200'
          : 'bg-emerald-600 text-white border-emerald-500'
      }`}
    >
      {isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <CheckCircle2 className="w-4 h-4 shrink-0" />}
      <span className="flex-1">{toast.message}</span>
      <button onClick={onClose} className="opacity-75 hover:opacity-100 cursor-pointer">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
}