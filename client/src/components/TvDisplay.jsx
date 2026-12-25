import { useEffect, useRef, useState } from 'react';
import {
  Activity,
  Volume2,
  VolumeX,
  Maximize2,
  Minimize2,
  Clock,
  Users,
  CheckCircle2,
  ArrowLeft,
  Radio,
} from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api').replace(/\/$/, '');

function getTodayIST() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
}

function format12Hour(time24) {
  if (!time24) return '';
  const [hStr, mStr] = String(time24).slice(0, 5).split(':');
  let h = Number(hStr);
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${mStr} ${ampm}`;
}

function playGentleChime() {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 880]; // D5 -> A5 soft clinic bell
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, ctx.currentTime + idx * 0.22);
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.22);
      gain.gain.exponentialRampToValueAtTime(0.22, ctx.currentTime + idx * 0.22 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.22 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.22);
      osc.stop(ctx.currentTime + idx * 0.22 + 0.6);
    });
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {
    // Ignore audio errors if browser restricts autoplay
  }
}

export default function TvDisplay() {
  const [doctors, setDoctors] = useState([]);
  const [selectedDoctorId, setSelectedDoctorId] = useState('');
  const [queue, setQueue] = useState(null);
  const [connStatus, setConnStatus] = useState('connecting'); // connecting | live | reconnecting
  const [soundEnabled, setSoundEnabled] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [nowTime, setNowTime] = useState(() => new Date());
  const [flashActive, setFlashActive] = useState(false);
  const [lastAnnouncedAt, setLastAnnouncedAt] = useState(null);
  const [currentDate, setCurrentDate] = useState(() => getTodayIST());
  const soundRef = useRef(false);
  const lastCalledRef = useRef(null);

  useEffect(() => {
    soundRef.current = soundEnabled;
  }, [soundEnabled]);

  // Live IST clock + automatic midnight date rollover
  useEffect(() => {
    const timer = setInterval(() => {
      setNowTime(new Date());
      const today = getTodayIST();
      setCurrentDate((prev) => (prev !== today ? today : prev));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  // Load clinic doctors once for optional single-cabin TV filtering
  useEffect(() => {
    fetch(`${API_BASE}/doctors`)
      .then((r) => (r.ok ? r.json() : []))
      .then((data) => (Array.isArray(data) ? setDoctors(data) : []))
      .catch(() => {});
  }, []);

  // Subscribe to live Server-Sent Events (SSE) stream
  useEffect(() => {
    setConnStatus('connecting');
    const query = new URLSearchParams({ date: currentDate });
    if (selectedDoctorId) query.set('doctor_id', selectedDoctorId);

    const stream = new EventSource(`${API_BASE}/queue/stream?${query.toString()}`);

    stream.onopen = () => setConnStatus('live');

    stream.addEventListener('queue_update', (event) => {
      try {
        const data = JSON.parse(event.data);
        setQueue(data);
        setConnStatus('live');

        // Flash & announce when a doctor calls a fresh token
        const ann = data.announcement;
        if (ann && ann.token_number && ann.called_at && ann.called_at !== lastCalledRef.current) {
          lastCalledRef.current = ann.called_at;
          setLastAnnouncedAt(Date.now());
          setFlashActive(true);
          setTimeout(() => setFlashActive(false), 3200);

          if (soundRef.current) {
            playGentleChime();
            if ('speechSynthesis' in window) {
              window.speechSynthesis.cancel();
              const docName =
                data.active_sessions?.find((s) => s.token_number === ann.token_number)?.doctor_name ||
                data.now_serving_doctor ||
                'the doctor';
              const utter = new SpeechSynthesisUtterance(
                `Token number ${ann.token_number}, please proceed to ${docName}.`
              );
              utter.rate = 0.92;
              window.speechSynthesis.speak(utter);
            }
          }
        }
      } catch (err) {
        console.error('Failed to parse SSE payload:', err);
      }
    });

    stream.onerror = () => {
      setConnStatus('reconnecting');
    };

    return () => {
      stream.close();
    };
  }, [currentDate, selectedDoctorId]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch {
      // Ignore if blocked by browser
    }
  };

  const toggleSound = () => {
    const next = !soundEnabled;
    setSoundEnabled(next);
    if (next) playGentleChime(); // Unlocks browser audio on user click
  };

  const exitTv = () => {
    window.history.pushState({}, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    window.location.hash = '';
  };

  const clockLabel = nowTime.toLocaleTimeString('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  const dateLabel = nowTime.toLocaleDateString('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  const upcoming = queue?.upcoming_tokens || [];
  const activeSessions = queue?.active_sessions || [];

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-teal-950 to-slate-950 text-white flex flex-col">
      {/* Top Waiting Room Bar */}
      <header className="px-6 py-4 border-b border-white/10 bg-slate-950/60 backdrop-blur-md flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-teal-400 to-cyan-500 text-slate-950 font-black flex items-center justify-center text-sm shadow-lg shadow-teal-500/25">
            C&amp;C
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-extrabold tracking-tight">
              Cure &ldquo;N&rdquo; Care Dental Clinic
            </h1>
            <p className="text-xs md:text-sm text-teal-300 font-medium">
              Hanuman Chowk, Balaghat &bull; Waiting Room Live Queue Display
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Live SSE Connection Indicator */}
          <div
            className={`px-3 py-1.5 rounded-full text-xs font-bold uppercase tracking-wider flex items-center gap-2 border ${
              connStatus === 'live'
                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-300'
                : 'bg-amber-500/15 border-amber-400/40 text-amber-300'
            }`}
          >
            <Radio className={`w-3.5 h-3.5 ${connStatus === 'live' ? 'animate-pulse' : ''}`} />
            {connStatus === 'live' ? 'Live Stream' : 'Reconnecting'}
          </div>

          {/* Optional Single-Doctor Cabin Filter */}
          {doctors.length > 0 && (
            <select
              value={selectedDoctorId}
              onChange={(e) => setSelectedDoctorId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 text-xs md:text-sm text-white focus:outline-none focus:border-teal-400"
            >
              <option value="" className="text-slate-900">All Doctors</option>
              {doctors.map((d) => (
                <option key={d.id} value={d.id} className="text-slate-900">
                  {d.name}
                </option>
              ))}
            </select>
          )}

          <button
            type="button"
            onClick={toggleSound}
            className={`px-3 py-1.5 rounded-xl border text-xs md:text-sm font-semibold flex items-center gap-1.5 transition cursor-pointer ${
              soundEnabled
                ? 'bg-teal-500 text-slate-950 border-teal-400'
                : 'bg-white/10 border-white/15 text-slate-200 hover:bg-white/20'
            }`}
            title="Enable chime & voice token announcement"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
            {soundEnabled ? 'Audio On' : 'Audio Off'}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-xl bg-white/10 border border-white/15 hover:bg-white/20 transition cursor-pointer"
            title="Toggle fullscreen"
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={exitTv}
            className="px-3 py-1.5 rounded-xl bg-white/10 border border-white/15 hover:bg-white/20 text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Portal
          </button>
        </div>
      </header>

      {/* Main High-Contrast Board */}
      <main className="flex-1 p-6 md:p-10 grid lg:grid-cols-12 gap-6 max-w-[1600px] w-full mx-auto">
        {/* Left: Giant NOW SERVING Panel */}
        <section
          className={`lg:col-span-6 rounded-3xl border p-8 md:p-12 flex flex-col justify-between transition-all duration-500 ${
            flashActive
              ? 'bg-teal-500/25 border-teal-300 shadow-[0_0_80px_rgba(45,212,191,0.45)] scale-[1.01]'
              : 'bg-white/5 border-white/10 shadow-2xl'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-teal-400/20 text-teal-300 border border-teal-400/30 text-sm font-bold uppercase tracking-widest">
              <Activity className="w-4 h-4" /> Now Serving
            </span>
            {lastAnnouncedAt && (
              <span className="text-xs text-teal-200/80 font-medium">
                Updated live
              </span>
            )}
          </div>

          <div className="my-8 text-center">
            {queue?.now_serving_token ? (
              <>
                <div className="text-8xl sm:text-9xl md:text-[11rem] font-black leading-none tracking-tight text-white drop-shadow-[0_6px_30px_rgba(45,212,191,0.35)]">
                  #{queue.now_serving_token}
                </div>
                <p className="mt-5 text-2xl md:text-3xl font-bold text-teal-300">
                  {queue.now_serving_doctor || 'With Doctor Now'}
                </p>
                <p className="mt-2 text-sm md:text-base text-slate-300">
                  Please proceed to the consultation room
                </p>
              </>
            ) : (
              <>
                <div className="text-6xl md:text-7xl font-black text-slate-400">—</div>
                <p className="mt-4 text-xl text-slate-300 font-semibold">
                  No token currently in consultation
                </p>
                <p className="mt-1 text-sm text-slate-400">
                  The next number will appear automatically as soon as the doctor calls
                </p>
              </>
            )}

            {/* If both doctors are seeing patients at the same time */}
            {activeSessions.length > 1 && (
              <div className="mt-6 pt-6 border-t border-white/10 grid grid-cols-2 gap-3 text-left">
                {activeSessions.map((s) => (
                  <div
                    key={`${s.doctor_id}-${s.token_number}`}
                    className="p-3.5 rounded-2xl bg-white/10 border border-white/15"
                  >
                    <p className="text-xs text-teal-300 font-semibold truncate">{s.doctor_name}</p>
                    <p className="text-3xl font-black text-white mt-0.5">#{s.token_number}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Summary Metrics */}
          <div className="grid grid-cols-3 gap-3 pt-4 border-t border-white/10">
            <div className="p-3.5 rounded-2xl bg-slate-950/50 text-center">
              <Users className="w-5 h-5 text-cyan-300 mx-auto mb-1" />
              <div className="text-2xl md:text-3xl font-extrabold">{queue?.waiting_count ?? 0}</div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Waiting
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-950/50 text-center">
              <Clock className="w-5 h-5 text-amber-300 mx-auto mb-1" />
              <div className="text-2xl md:text-3xl font-extrabold">
                {queue?.estimated_wait_mins ?? 0}m
              </div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Est. Wait
              </div>
            </div>
            <div className="p-3.5 rounded-2xl bg-slate-950/50 text-center">
              <CheckCircle2 className="w-5 h-5 text-emerald-300 mx-auto mb-1" />
              <div className="text-2xl md:text-3xl font-extrabold">
                {queue?.completed_count ?? 0}
              </div>
              <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                Completed
              </div>
            </div>
          </div>
        </section>

        {/* Right: UP NEXT Queue Grid + Live Clock */}
        <section className="lg:col-span-6 flex flex-col gap-6">
          <div className="rounded-3xl bg-white/5 border border-white/10 p-6 flex items-center justify-between gap-4">
            <div>
              <p className="text-xs uppercase tracking-widest text-teal-300 font-bold">{dateLabel}</p>
              <p className="text-3xl md:text-5xl font-black tabular-nums mt-1">{clockLabel}</p>
            </div>
            <div className="text-right text-xs md:text-sm text-slate-300 leading-relaxed hidden sm:block">
              <p className="font-bold text-white">Clinic Timings</p>
              <p>Mon–Sat: 11 AM–4 PM &amp; 5:30–8 PM</p>
              <p>Sun: 11 AM–3 PM (Half-Day)</p>
            </div>
          </div>

          <div className="flex-1 rounded-3xl bg-white/5 border border-white/10 p-6 md:p-8 flex flex-col">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-xl md:text-2xl font-extrabold">Up Next in Queue</h2>
              <span className="text-xs text-slate-400 font-medium">
                Privacy mode &bull; Token numbers only
              </span>
            </div>

            {upcoming.length === 0 ? (
              <div className="flex-1 flex flex-col items-center justify-center text-center py-12 text-slate-400">
                <CheckCircle2 className="w-12 h-12 text-teal-400/50 mb-3" />
                <p className="text-lg font-semibold text-slate-200">No tokens waiting right now</p>
                <p className="text-sm mt-1">New online bookings and walk-ins will appear instantly.</p>
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 gap-3.5">
                {upcoming.map((item, idx) => (
                  <div
                    key={`${item.doctor_id}-${item.token_number}`}
                    className={`rounded-2xl p-4 border flex items-center justify-between transition ${
                      idx === 0
                        ? 'bg-cyan-500/15 border-cyan-400/40'
                        : 'bg-slate-950/45 border-white/10'
                    }`}
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-3xl font-black tracking-tight">
                          #{item.token_number}
                        </span>
                        {idx === 0 && (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase bg-cyan-400 text-slate-950">
                            Next
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-slate-300 font-medium mt-1 truncate max-w-[180px]">
                        {item.doctor_name}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold text-teal-300">
                        {format12Hour(item.slot_time)}
                      </p>
                      <span
                        className={`inline-block mt-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                          item.status === 'checked_in'
                            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/30'
                            : 'bg-white/10 text-slate-300 border border-white/15'
                        }`}
                      >
                        {item.status === 'checked_in' ? 'Checked In' : 'Booked'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>
    </div>
  );
}