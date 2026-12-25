import { useState } from 'react';
import {
  Activity,
  ShieldCheck,
  Clock,
  Calendar,
  ArrowRight,
  MapPin,
  Phone,
  Star,
  ExternalLink,
} from 'lucide-react';
import { apiRequest } from '../api';
import { CLINIC_INFO, CLINIC_PHOTOS } from '../clinicConfig';

export default function AuthScreen({ onAuthSuccess }) {
  const [isRegister, setIsRegister] = useState(false);
  const [form, setForm] = useState({
    full_name: '',
    email: '',
    phone: '',
    password: '',
    role: 'patient',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const endpoint = isRegister ? '/auth/register' : '/auth/login';
      const payload = isRegister
        ? form
        : { email: form.email, password: form.password };

      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      localStorage.setItem('clinicflow_token', data.token);
      localStorage.setItem('clinicflow_user', JSON.stringify(data.user));
      onAuthSuccess(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 md:p-8">
      <div className="max-w-5xl w-full grid md:grid-cols-2 bg-slate-900/90 border border-slate-800 rounded-3xl overflow-hidden shadow-2xl">
        {/* Left Brand, Photos & Google Review Showcase */}
        <div className="p-7 md:p-9 bg-gradient-to-br from-teal-950/90 via-slate-900 to-slate-950 border-b md:border-b-0 md:border-r border-slate-800 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 mb-5">
              <div className="flex items-center gap-3">
                <div className="p-2.5 rounded-2xl bg-teal-500/15 border border-teal-400/30 text-teal-400">
                  <Activity className="w-6 h-6" />
                </div>
                <div>
                  <h1 className="text-lg font-bold tracking-tight text-white">
                    {CLINIC_INFO.name}
                  </h1>
                  <p className="text-xs text-teal-400 font-medium">{CLINIC_INFO.tagline}</p>
                </div>
              </div>
            </div>

            {/* Clinic Photo Preview Grid */}
            <div className="grid grid-cols-3 gap-2 mb-5">
              {CLINIC_PHOTOS.slice(0, 3).map((photo) => (
                <div
                  key={photo.id}
                  className="relative h-24 rounded-xl overflow-hidden border border-slate-700/80 group"
                >
                  <img
                    src={photo.src}
                    onError={(e) => {
                      e.currentTarget.onerror = null;
                      e.currentTarget.src = photo.fallback;
                    }}
                    alt={photo.title}
                    className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
                  />
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-slate-950/90 to-transparent p-1.5">
                    <p className="text-[10px] font-medium text-slate-200 truncate">{photo.title}</p>
                  </div>
                </div>
              ))}
            </div>

            {/* Google Rating + Review Button Card */}
            <div className="mb-5 p-3.5 rounded-2xl bg-slate-900/90 border border-amber-500/30 flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-1.5">
                  <span className="text-base font-bold text-white">{CLINIC_INFO.googleRating}</span>
                  <div className="flex text-amber-400">
                    {[...Array(5)].map((_, i) => (
                      <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    ))}
                  </div>
                  <span className="text-xs text-slate-400">
                    ({CLINIC_INFO.googleReviewCount}+ Google Reviews)
                  </span>
                </div>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  Trusted Dental Clinic near Hanuman Chowk
                </p>
              </div>

              <a
                href={CLINIC_INFO.googleReviewUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="px-3 py-1.5 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-semibold text-xs flex items-center gap-1.5 transition"
              >
                <Star className="w-3.5 h-3.5 fill-slate-950" /> Review on Google
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            <div className="space-y-2.5 text-xs text-slate-200">
              <div className="flex items-center gap-3 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
                <Calendar className="w-4 h-4 text-teal-400 shrink-0" />
                <span>20-min online slots ({CLINIC_INFO.hours})</span>
              </div>
              <div className="flex items-center gap-3 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
                <Clock className="w-4 h-4 text-cyan-400 shrink-0" />
                <span>Live dental chair queue &amp; dynamic wait estimates</span>
              </div>
              <div className="flex items-center gap-3 bg-slate-900/70 p-3 rounded-xl border border-slate-800">
                <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Dedicated portals for Patients &amp; Clinic Staff</span>
              </div>
            </div>
          </div>

          <div className="mt-6 pt-4 border-t border-slate-800/80 space-y-1.5 text-xs text-slate-400">
            <a
              href={CLINIC_INFO.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-2 hover:text-teal-300 transition"
            >
              <MapPin className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              <span>{CLINIC_INFO.address}</span>
            </a>
            <p className="flex items-center gap-2">
              <Phone className="w-3.5 h-3.5 text-teal-400 shrink-0" />
              Reception: {CLINIC_INFO.phone} / {CLINIC_INFO.secondaryPhone}
            </p>
          </div>
        </div>

        {/* Right Login / Register Form */}
        <div className="p-8 md:p-10 flex flex-col justify-center">
          <div className="mb-6">
            <h3 className="text-2xl font-bold text-white">
              {isRegister ? 'Create your account' : 'Welcome back'}
            </h3>
            <p className="text-sm text-slate-400 mt-1">
              {isRegister
                ? 'Register as a patient or clinic staff member'
                : 'Sign in to book appointments or manage clinic operations'}
            </p>
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-400 mb-1.5">Full Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Tanisha Pardhi"
                    value={form.full_name}
                    onChange={(e) => setForm({ ...form, full_name: e.target.value })}
                    className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-teal-500"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Phone Number</label>
                    <input
                      type="tel"
                      placeholder="+91 98268 XXXXX"
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-teal-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-400 mb-1.5">Account Role</label>
                    <select
                      value={form.role}
                      onChange={(e) => setForm({ ...form, role: e.target.value })}
                      className="w-full px-3 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-teal-500"
                    >
                      <option value="patient">Patient</option>
                      <option value="admin">Clinic Staff / Doctor</option>
                    </select>
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Email Address</label>
              <input
                type="email"
                required
                placeholder="you@example.com"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-teal-500"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">Password</label>
              <input
                type="password"
                required
                placeholder="••••••••"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-white focus:outline-none focus:border-teal-500"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 px-4 rounded-xl bg-teal-500 hover:bg-teal-400 text-slate-950 font-semibold flex items-center justify-center gap-2 transition cursor-pointer disabled:opacity-50"
            >
              {loading ? 'Please wait...' : isRegister ? 'Create Account' : 'Sign In'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-6 text-center text-sm text-slate-400">
            {isRegister ? 'Already have an account?' : "Don't have an account yet?"}{' '}
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
              }}
              className="text-teal-400 hover:text-teal-300 font-medium cursor-pointer"
            >
              {isRegister ? 'Sign In' : 'Register Now'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}