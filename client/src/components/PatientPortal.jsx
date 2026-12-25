import { useState, useEffect } from 'react';
import {
  Calendar,
  Clock,
  Stethoscope,
  CheckCircle2,
  XCircle,
  RefreshCw,
  Users,
  Bell,
  Sparkles,
  CalendarClock,
  Camera,
  Star,
  ExternalLink,
  MapPin,
  X,
  Info,
} from 'lucide-react';
import { apiRequest } from '../api';
import {
  CLINIC_INFO,
  CLINIC_PHOTOS,
  DOCTOR_AVATARS,
  FEATURED_REVIEWS,
} from '../clinicConfig';

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const SHORT_DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHORT_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

// Timezone-safe local YYYY-MM-DD helper
function getLocalDate(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export default function PatientPortal() {
  const today = getLocalDate(0);

  // Build next 7 days for 1-click date selection
  const quickDates = Array.from({ length: 7 }, (_, i) => {
    const d = new Date();
    d.setDate(d.getDate() + i);
    return {
      iso: getLocalDate(i),
      label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : SHORT_DAYS[d.getDay()],
      sub: `${d.getDate()} ${SHORT_MONTHS[d.getMonth()]}`,
      isSunday: d.getDay() === 0,
    };
  });

  const [activeTab, setActiveTab] = useState('book');
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctor, setSelectedDoctor] = useState(null);
  const [selectedDate, setSelectedDate] = useState(today);
  const [slots, setSlots] = useState([]);
  const [scheduleNote, setScheduleNote] = useState('');
  const [selectedSlot, setSelectedSlot] = useState('');
  const [symptoms, setSymptoms] = useState('');

  const [myAppointments, setMyAppointments] = useState([]);
  const [queueData, setQueueData] = useState(null);

  const [loadingSlots, setLoadingSlots] = useState(false);
  const [bookingLoading, setBookingLoading] = useState(false);
  const [banner, setBanner] = useState(null);
  const [lightboxPhoto, setLightboxPhoto] = useState(null);

  // Reschedule state
  const [reschedulingId, setReschedulingId] = useState(null);
  const [rescheduleDate, setRescheduleDate] = useState(today);
  const [rescheduleSlots, setRescheduleSlots] = useState([]);
  const [rescheduleTime, setRescheduleTime] = useState('');

  useEffect(() => {
    loadDoctors();
    loadMyAppointments();
  }, []);

  useEffect(() => {
    if (selectedDoctor && selectedDate) {
      loadSlots(selectedDoctor.id, selectedDate);
      loadQueue(selectedDoctor.id, selectedDate);
    }
  }, [selectedDoctor, selectedDate]);

  const loadDoctors = async () => {
    try {
      const data = await apiRequest('/doctors');
      setDoctors(data);
      if (data.length > 0) {
        setSelectedDoctor(data[0]);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const loadSlots = async (doctorId, date) => {
    setLoadingSlots(true);
    setSelectedSlot('');
    try {
      const data = await apiRequest(`/doctors/${doctorId}/slots?date=${date}`);
      setSlots(data.slots || []);
      setScheduleNote(data.scheduleNote || '');
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setLoadingSlots(false);
    }
  };

  const loadQueue = async (doctorId, date) => {
    try {
      const data = await apiRequest(`/queue/${doctorId}?date=${date}`);
      setQueueData(data);
    } catch (err) {
      console.error('Queue load error:', err.message);
    }
  };

  const loadMyAppointments = async () => {
    try {
      const data = await apiRequest('/appointments/my');
      setMyAppointments(data);
    } catch (err) {
      console.error('Appointments load error:', err.message);
    }
  };

  const handleBook = async (e) => {
    e.preventDefault();
    if (!selectedDoctor || !selectedSlot) return;

    setBookingLoading(true);
    setBanner(null);
    try {
      const booked = await apiRequest('/appointments', {
        method: 'POST',
        body: JSON.stringify({
          doctor_id: selectedDoctor.id,
          appointment_date: selectedDate,
          slot_time: selectedSlot,
          symptoms,
        }),
      });

      setBanner({
        type: 'success',
        text: `Appointment confirmed with ${selectedDoctor.name} on ${selectedDate} at ${selectedSlot}! Your Queue Token is #${booked.token_number}.`,
      });
      setSymptoms('');
      setSelectedSlot('');
      loadSlots(selectedDoctor.id, selectedDate);
      loadQueue(selectedDoctor.id, selectedDate);
      loadMyAppointments();
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    } finally {
      setBookingLoading(false);
    }
  };

  const handleCancel = async (id) => {
    try {
      await apiRequest(`/appointments/${id}/cancel`, { method: 'PATCH' });
      setBanner({ type: 'success', text: 'Appointment cancelled and slot released.' });
      loadMyAppointments();
      if (selectedDoctor) {
        loadSlots(selectedDoctor.id, selectedDate);
        loadQueue(selectedDoctor.id, selectedDate);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const startReschedule = async (appt) => {
    const cleanDate = String(appt.appointment_date).slice(0, 10);
    setReschedulingId(appt.id);
    setRescheduleDate(cleanDate);
    setRescheduleTime('');
    try {
      const data = await apiRequest(`/doctors/${appt.doctor_id}/slots?date=${cleanDate}`);
      setRescheduleSlots(data.slots || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const handleRescheduleDateChange = async (doctorId, newDate) => {
    if (!newDate) return;
    setRescheduleDate(newDate);
    setRescheduleTime('');
    try {
      const data = await apiRequest(`/doctors/${doctorId}/slots?date=${newDate}`);
      setRescheduleSlots(data.slots || []);
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const confirmReschedule = async (id) => {
    if (!rescheduleTime) return;
    try {
      await apiRequest(`/appointments/${id}/reschedule`, {
        method: 'PATCH',
        body: JSON.stringify({
          appointment_date: rescheduleDate,
          slot_time: rescheduleTime,
        }),
      });
      setBanner({
        type: 'success',
        text: `Appointment rescheduled to ${rescheduleDate} at ${rescheduleTime}.`,
      });
      setReschedulingId(null);
      loadMyAppointments();
      if (selectedDoctor) {
        loadSlots(selectedDoctor.id, selectedDate);
        loadQueue(selectedDoctor.id, selectedDate);
      }
    } catch (err) {
      setBanner({ type: 'error', text: err.message });
    }
  };

  const statusBadge = (status) => {
    const styles = {
      scheduled: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
      checked_in: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
      in_consultation: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
      completed: 'bg-slate-700/60 text-slate-300 border-slate-600',
      cancelled: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
    };
    return styles[status] || styles.scheduled;
  };

  const groupedSessions = slots.reduce((acc, slot) => {
    const key = slot.session || 'Available Slots';
    if (!acc[key]) acc[key] = [];
    acc[key].push(slot);
    return acc;
  }, {});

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

      {/* Navigation Tabs + Google Review Button */}
      <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-900/90 p-2 rounded-2xl border border-slate-800">
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => setActiveTab('book')}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'book'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Calendar className="w-4 h-4" /> Book Appointment
          </button>

          <button
            onClick={() => {
              setActiveTab('queue');
              if (selectedDoctor) loadQueue(selectedDoctor.id, selectedDate);
            }}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'queue'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Users className="w-4 h-4" /> Live Queue &amp; Wait Time
          </button>

          <button
            onClick={() => {
              setActiveTab('appointments');
              loadMyAppointments();
            }}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'appointments'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <CalendarClock className="w-4 h-4" /> My Appointments ({myAppointments.length})
          </button>

          <button
            onClick={() => setActiveTab('gallery')}
            className={`px-4 py-2.5 rounded-xl text-sm font-medium flex items-center gap-2 transition cursor-pointer ${
              activeTab === 'gallery'
                ? 'bg-teal-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            <Camera className="w-4 h-4" /> Clinic Photos &amp; Reviews
          </button>
        </div>

        <a
          href={CLINIC_INFO.googleReviewUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="px-3.5 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
        >
          <Star className="w-3.5 h-3.5 fill-slate-950" /> Rate Us on Google ({CLINIC_INFO.googleRating}★)
          <ExternalLink className="w-3 h-3" />
        </a>
      </div>

      {/* TAB 1: BOOK APPOINTMENT & LIVE SLOTS */}
      {activeTab === 'book' && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="space-y-4">
            <h2 className="text-lg font-semibold text-white flex items-center gap-2">
              <Stethoscope className="w-5 h-5 text-teal-400" /> 1. Choose Doctor
            </h2>
            {doctors.map((doc) => {
              const isSelected = selectedDoctor?.id === doc.id;
              const avatar = DOCTOR_AVATARS[doc.id] || DOCTOR_AVATARS[1];
              const isVisiting = doc.visiting_day !== null && doc.visiting_day !== undefined;

              return (
                <div
                  key={doc.id}
                  onClick={() => setSelectedDoctor(doc)}
                  className={`p-4 rounded-2xl border transition cursor-pointer ${
                    isSelected
                      ? 'bg-teal-950/40 border-teal-500 shadow-lg shadow-teal-500/10'
                      : 'bg-slate-900/80 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={avatar.src}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = avatar.fallback;
                      }}
                      alt={doc.name}
                      className="w-14 h-14 rounded-2xl object-cover border border-slate-700 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-white text-sm truncate">{doc.name}</h3>
                      <p className="text-xs text-teal-400 mt-0.5">{doc.specialty}</p>
                      <div className="flex flex-wrap gap-1.5 mt-1.5">
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                          {doc.slot_duration_mins} min slot
                        </span>
                        {isVisiting && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30">
                            Every {DAY_NAMES[doc.visiting_day]}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-800/80 space-y-1 text-[11px] text-slate-400">
                    {isVisiting ? (
                      <p className="flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5 text-purple-400 shrink-0" />
                        Visits {DAY_NAMES[doc.visiting_day]}s ({doc.start_time.slice(0, 5)} –{' '}
                        {doc.end_time.slice(0, 5)})
                      </p>
                    ) : (
                      <>
                        <p className="flex items-center gap-1.5">
                          <Clock className="w-3.5 h-3.5 text-teal-400 shrink-0" />
                          Mon–Sat: 11:00 AM – 4:00 PM &amp; 5:30 PM – 8:00 PM
                        </p>
                        <p className="pl-5 text-slate-500">Sunday Half-Day: 11:00 AM – 3:00 PM</p>
                      </>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          <div className="lg:col-span-2 bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-semibold text-white">2. Select Date &amp; Available Slot</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  {scheduleNote ||
                    (selectedDoctor ? `Showing live availability for ${selectedDoctor.name}` : '')}
                </p>
              </div>

              {/* Visible Dark-Mode Calendar Input */}
              <input
                type="date"
                min={today}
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
                className="px-4 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white [color-scheme:dark] cursor-pointer focus:outline-none focus:border-teal-500"
              />
            </div>

            {/* 1-Click Quick Day Strip */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {quickDates.map((d) => {
                const active = selectedDate === d.iso;
                return (
                  <button
                    key={d.iso}
                    type="button"
                    onClick={() => setSelectedDate(d.iso)}
                    className={`py-2 px-2 rounded-xl border text-center transition cursor-pointer ${
                      active
                        ? 'bg-teal-500 border-teal-400 text-slate-950 font-bold shadow-md shadow-teal-500/20'
                        : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-teal-500/60'
                    }`}
                  >
                    <span className="block text-xs">{d.label}</span>
                    <span
                      className={`block text-[10px] mt-0.5 ${
                        active ? 'text-slate-900 font-medium' : 'text-slate-500'
                      }`}
                    >
                      {d.sub}
                    </span>
                  </button>
                );
              })}
            </div>

            {loadingSlots ? (
              <p className="text-sm text-slate-400">Loading live slots from PostgreSQL...</p>
            ) : slots.length === 0 ? (
              <div className="p-5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200 text-sm flex items-center gap-3">
                <Info className="w-5 h-5 text-amber-400 shrink-0" />
                <span>
                  {scheduleNote ||
                    'No slots available on this date. Please choose another date above.'}
                </span>
              </div>
            ) : (
              <div className="space-y-5">
                {Object.entries(groupedSessions).map(([sessionTitle, sessionSlots]) => (
                  <div key={sessionTitle} className="space-y-2.5">
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-teal-300">
                      {sessionTitle}
                    </h3>
                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5">
                      {sessionSlots.map((slot) => {
                        const isChosen = selectedSlot === slot.time;
                        return (
                          <button
                            key={slot.time}
                            type="button"
                            disabled={!slot.available}
                            onClick={() => setSelectedSlot(slot.time)}
                            className={`py-2.5 px-3 rounded-xl text-xs font-medium border transition ${
                              !slot.available
                                ? 'bg-slate-950/50 border-slate-800/60 text-slate-600 line-through cursor-not-allowed'
                                : isChosen
                                ? 'bg-teal-500 border-teal-400 text-slate-950 font-bold shadow-md shadow-teal-500/20 cursor-pointer'
                                : 'bg-slate-950 border-slate-800 text-slate-200 hover:border-teal-500/60 cursor-pointer'
                            }`}
                          >
                            {slot.time}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleBook} className="pt-4 border-t border-slate-800 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-400 mb-1.5">
                  Dental Concern / Procedure (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Tooth pain, Root Canal (RCT), Scaling, Dental Implant..."
                  value={symptoms}
                  onChange={(e) => setSymptoms(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-teal-500"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="text-xs text-slate-400">
                  {selectedSlot ? (
                    <span className="text-teal-300 font-medium">
                      Ready to book: {selectedDoctor?.name} on {selectedDate} at {selectedSlot}
                    </span>
                  ) : (
                    'Click an available time slot above to continue'
                  )}
                </div>

                <button
                  type="submit"
                  disabled={!selectedSlot || bookingLoading}
                  className="px-6 py-2.5 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold text-sm flex items-center gap-2 transition cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {bookingLoading ? 'Booking...' : 'Confirm Appointment'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* TAB 2: LIVE QUEUE STATUS & ESTIMATED WAIT TIME */}
      {activeTab === 'queue' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-cyan-400" /> Live Clinic Queue &amp; Wait Time
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                Real-time dental chair tracking for {selectedDoctor?.name} ({selectedDate})
              </p>
            </div>

            <div className="flex items-center gap-3">
              <select
                value={selectedDoctor?.id || ''}
                onChange={(e) => {
                  const doc = doctors.find((d) => d.id === Number(e.target.value));
                  if (doc) setSelectedDoctor(doc);
                }}
                className="px-3 py-2 rounded-xl bg-slate-950 border border-slate-700 text-sm text-white"
              >
                {doctors.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
              </select>

              <button
                onClick={() => selectedDoctor && loadQueue(selectedDoctor.id, selectedDate)}
                className="p-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                title="Refresh Queue"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
            </div>
          </div>

          {queueData && (
            <>
              <div className="grid sm:grid-cols-3 gap-4">
                <div className="p-4 rounded-2xl bg-emerald-950/30 border border-emerald-500/30">
                  <p className="text-xs text-emerald-400 uppercase font-medium">Currently In Chair</p>
                  <p className="text-2xl font-bold text-white mt-1">
                    {queueData.currently_serving
                      ? `Token #${queueData.currently_serving.token_number}`
                      : 'Chair Open'}
                  </p>
                  <p className="text-xs text-slate-400 mt-1">
                    {queueData.currently_serving
                      ? queueData.currently_serving.patient_name
                      : 'No active consultation right now'}
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-slate-950 border border-slate-800">
                  <p className="text-xs text-slate-400 uppercase font-medium">Patients Waiting</p>
                  <p className="text-2xl font-bold text-white mt-1">{queueData.total_waiting}</p>
                  <p className="text-xs text-slate-500 mt-1">
                    Avg. {queueData.doctor.slot_duration_mins} mins per patient
                  </p>
                </div>

                <div className="p-4 rounded-2xl bg-cyan-950/30 border border-cyan-500/30">
                  <p className="text-xs text-cyan-400 uppercase font-medium">Est. Wait (New Walk-In)</p>
                  <p className="text-2xl font-bold text-white mt-1">
                    ~{queueData.next_estimated_wait_mins} mins
                  </p>
                  <p className="text-xs text-slate-400 mt-1">Updated dynamically from queue</p>
                </div>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-sm font-medium text-slate-300">Upcoming Queue Tokens</h3>
                {queueData.queue.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center bg-slate-950/60 rounded-xl border border-slate-800/60">
                    No patients waiting in queue for this date.
                  </p>
                ) : (
                  queueData.queue.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-4 p-4 rounded-xl bg-slate-950 border border-slate-800"
                    >
                      <div className="flex items-center gap-4">
                        <span className="px-3 py-1.5 rounded-lg bg-teal-500/15 border border-teal-500/30 text-teal-300 font-bold text-sm">
                          #{item.token_number}
                        </span>
                        <div>
                          <p className="text-sm font-medium text-white">{item.patient_name}</p>
                          <p className="text-xs text-slate-400">
                            Slot: {String(item.slot_time).slice(0, 5)} • Queue Position #{item.position}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-3">
                        <span className="text-xs font-medium text-cyan-300 bg-cyan-500/10 px-3 py-1 rounded-full border border-cyan-500/20">
                          Est. Wait: {item.estimated_wait_mins} mins
                        </span>
                        <span
                          className={`text-xs px-2.5 py-1 rounded-full border capitalize ${statusBadge(
                            item.status
                          )}`}
                        >
                          {item.status.replace('_', ' ')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}
        </div>
      )}

      {/* TAB 3: MY APPOINTMENTS */}
      {activeTab === 'appointments' && (
        <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
          <h2 className="text-lg font-semibold text-white">My Scheduled &amp; Past Appointments</h2>

          {myAppointments.length === 0 ? (
            <p className="text-sm text-slate-400 py-8 text-center">
              You have no appointments yet. Switch to &ldquo;Book Appointment&rdquo; to schedule your first visit!
            </p>
          ) : (
            <div className="space-y-3">
              {myAppointments.map((appt) => {
                const cleanDate = String(appt.appointment_date).slice(0, 10);
                const canModify = appt.status === 'scheduled';

                return (
                  <div
                    key={appt.id}
                    className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-center gap-4">
                        <div className="px-3 py-2 rounded-xl bg-slate-900 border border-slate-800 text-center">
                          <span className="block text-[10px] text-slate-500 uppercase">Token</span>
                          <span className="text-sm font-bold text-teal-400">#{appt.token_number}</span>
                        </div>
                        <div>
                          <h3 className="font-semibold text-white">{appt.doctor_name}</h3>
                          <p className="text-xs text-slate-400">
                            {appt.specialty} • {cleanDate} at {String(appt.slot_time).slice(0, 5)}
                          </p>
                          {appt.symptoms && (
                            <p className="text-xs text-slate-500 mt-0.5">Note: {appt.symptoms}</p>
                          )}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        {appt.reminder_sent && (
                          <span className="text-xs px-2.5 py-1 rounded-full bg-purple-500/15 text-purple-300 border border-purple-500/30 flex items-center gap-1">
                            <Bell className="w-3 h-3" /> Reminder Sent
                          </span>
                        )}

                        <span
                          className={`text-xs px-2.5 py-1 rounded-full border capitalize ${statusBadge(
                            appt.status
                          )}`}
                        >
                          {appt.status.replace('_', ' ')}
                        </span>

                        {appt.status === 'completed' && (
                          <a
                            href={CLINIC_INFO.googleReviewUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs flex items-center gap-1"
                          >
                            <Star className="w-3.5 h-3.5 fill-slate-950" /> Leave Google Review
                          </a>
                        )}

                        {canModify && (
                          <>
                            <button
                              onClick={() => startReschedule(appt)}
                              className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 cursor-pointer"
                            >
                              Reschedule
                            </button>
                            <button
                              onClick={() => handleCancel(appt.id)}
                              className="px-3 py-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-xs text-rose-300 border border-rose-500/30 flex items-center gap-1 cursor-pointer"
                            >
                              <XCircle className="w-3.5 h-3.5" /> Cancel
                            </button>
                          </>
                        )}
                      </div>
                    </div>

                    {reschedulingId === appt.id && (
                      <div className="pt-3 border-t border-slate-800 bg-slate-900/70 p-4 rounded-xl space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                          <span className="text-xs font-medium text-teal-300">
                            Pick a new date &amp; available time slot:
                          </span>
                          <input
                            type="date"
                            min={today}
                            value={rescheduleDate}
                            onClick={(e) => {
                              if (e.currentTarget.showPicker) {
                                try {
                                  e.currentTarget.showPicker();
                                } catch (_) {}
                              }
                            }}
                            onChange={(e) =>
                              handleRescheduleDateChange(appt.doctor_id, e.target.value)
                            }
                            className="px-3 py-1.5 rounded-lg bg-slate-950 border border-slate-700 text-xs text-white [color-scheme:dark] cursor-pointer"
                          />
                        </div>

                        <div className="flex flex-wrap gap-2">
                          {rescheduleSlots.map((s) => (
                            <button
                              key={s.time}
                              type="button"
                              disabled={!s.available}
                              onClick={() => setRescheduleTime(s.time)}
                              className={`px-3 py-1.5 rounded-lg text-xs border ${
                                !s.available
                                  ? 'border-slate-800 text-slate-600 line-through cursor-not-allowed'
                                  : rescheduleTime === s.time
                                  ? 'bg-teal-500 border-teal-400 text-slate-950 font-bold cursor-pointer'
                                  : 'bg-slate-950 border-slate-700 text-slate-200 hover:border-teal-500 cursor-pointer'
                              }`}
                            >
                              {s.time}
                            </button>
                          ))}
                        </div>

                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => setReschedulingId(null)}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 text-xs text-slate-300 cursor-pointer"
                          >
                            Close
                          </button>
                          <button
                            disabled={!rescheduleTime}
                            onClick={() => confirmReschedule(appt.id)}
                            className="px-4 py-1.5 rounded-lg bg-teal-500 text-slate-950 font-semibold text-xs disabled:opacity-40 cursor-pointer"
                          >
                            Save New Slot
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: CLINIC PHOTO GALLERY & GOOGLE REVIEWS */}
      {activeTab === 'gallery' && (
        <div className="space-y-6">
          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                  <Camera className="w-5 h-5 text-teal-400" /> Inside {CLINIC_INFO.name}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Click any photo to view full size • {CLINIC_INFO.address}
                </p>
              </div>
              <a
                href={CLINIC_INFO.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs text-slate-200 flex items-center gap-1.5"
              >
                <MapPin className="w-3.5 h-3.5 text-teal-400" /> Get Directions on Maps
              </a>
            </div>

            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {CLINIC_PHOTOS.map((photo) => (
                <div
                  key={photo.id}
                  onClick={() => setLightboxPhoto(photo)}
                  className="rounded-2xl overflow-hidden bg-slate-950 border border-slate-800 hover:border-teal-500/60 transition cursor-pointer group"
                >
                  <div className="h-44 overflow-hidden">
                    <img
                      src={photo.src}
                      onError={(e) => {
                        e.currentTarget.onerror = null;
                        e.currentTarget.src = photo.fallback;
                      }}
                      alt={photo.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                    />
                  </div>
                  <div className="p-3.5">
                    <h3 className="font-semibold text-sm text-white">{photo.title}</h3>
                    <p className="text-xs text-slate-400 mt-0.5">{photo.caption}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-slate-900/80 border border-slate-800 rounded-2xl p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-2xl font-bold text-white">{CLINIC_INFO.googleRating} / 5.0</span>
                  <div className="flex text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-4 h-4 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-slate-400 mt-1">
                  Verified Patient Ratings for {CLINIC_INFO.name}, Balaghat
                </p>
              </div>

              <a
                href={CLINIC_INFO.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-5 py-2.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-sm flex items-center gap-2 transition shadow-lg shadow-amber-400/10"
              >
                <Star className="w-4 h-4 fill-slate-950" /> Write a Google Review
                <ExternalLink className="w-4 h-4" />
              </a>
            </div>

            <div className="grid md:grid-cols-3 gap-4">
              {FEATURED_REVIEWS.map((rev, idx) => (
                <div
                  key={idx}
                  className="p-4 rounded-2xl bg-slate-950 border border-slate-800 space-y-2"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-sm text-white">{rev.author}</span>
                    <div className="flex text-amber-400">
                      {[...Array(rev.rating)].map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      ))}
                    </div>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">&ldquo;{rev.text}&rdquo;</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Photo Lightbox */}
      {lightboxPhoto && (
        <div
          onClick={() => setLightboxPhoto(null)}
          className="fixed inset-0 z-50 bg-slate-950/90 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-3xl w-full bg-slate-900 border border-slate-700 rounded-3xl overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-slate-800">
              <div>
                <h3 className="font-semibold text-white text-sm">{lightboxPhoto.title}</h3>
                <p className="text-xs text-slate-400">{lightboxPhoto.caption}</p>
              </div>
              <button
                onClick={() => setLightboxPhoto(null)}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={lightboxPhoto.src}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = lightboxPhoto.fallback;
              }}
              alt={lightboxPhoto.title}
              className="w-full max-h-[75vh] object-contain bg-black"
            />
          </div>
        </div>
      )}
    </div>
  );
}