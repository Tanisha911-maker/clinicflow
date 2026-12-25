import React, { useEffect, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { X, Printer, ExternalLink, Copy, QrCode, Loader2, Check } from 'lucide-react';
import { apiRequest } from '../api';

export default function QrPosterModal({ onClose, showToast }) {
  const [config, setConfig] = useState(null);
  const [loading, setLoading] = useState(true);
  const [baseUrl, setBaseUrl] = useState(() => window.location.origin);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    apiRequest('/checkin/poster-config')
      .then((res) => setConfig(res))
      .catch((err) => showToast?.(err.message, 'error'))
      .finally(() => setLoading(false));
  }, [showToast]);

  const cleanBase = baseUrl.trim().replace(/\/+$/, '') || window.location.origin;
  const checkInUrl = config?.code
    ? `${cleanBase}/checkin?code=${encodeURIComponent(config.code)}`
    : '';

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(checkInUrl);
      setCopied(true);
      showToast?.('Check-in URL copied!');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast?.('Could not copy automatically — copy from the URL box.', 'error');
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          #qr-poster-print, #qr-poster-print * { visibility: visible !important; }
          #qr-poster-print {
            position: fixed !important;
            left: 50% !important;
            top: 50% !important;
            transform: translate(-50%, -50%) !important;
            width: 92% !important;
            max-width: 520px !important;
            box-shadow: none !important;
            border: 2px solid #0f766e !important;
          }
          .no-print { display: none !important; }
        }
      `}</style>

      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto border border-slate-200">
        {/* Modal Header */}
        <div className="no-print px-6 py-4 bg-gradient-to-r from-emerald-700 to-teal-700 text-white flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-10 w-10 rounded-2xl bg-white/15 flex items-center justify-center">
              <QrCode className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-extrabold text-lg leading-tight">Reception Self Check-In QR</h2>
              <p className="text-xs text-emerald-100">Print this standee for the Hanuman Chowk desk</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/15 hover:bg-white/25 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          {loading ? (
            <div className="py-12 flex flex-col items-center text-slate-500">
              <Loader2 className="w-7 h-7 animate-spin text-teal-600 mb-2" />
              <p className="text-sm">Generating signed desk QR code...</p>
            </div>
          ) : !config ? (
            <p className="text-sm text-rose-600 text-center py-8">Could not load QR configuration.</p>
          ) : (
            <>
              {/* Editable URL for testing on Wi-Fi or after Vercel deploy */}
              <div className="no-print">
                <label className="block text-xs font-bold text-slate-600 mb-1">
                  Website URL (auto-set — update only for Wi-Fi IP testing)
                </label>
                <input
                  value={baseUrl}
                  onChange={(e) => setBaseUrl(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-mono"
                />
              </div>

              {/* Printable Poster Card */}
              <div
                id="qr-poster-print"
                className="rounded-3xl border-2 border-teal-600 bg-gradient-to-b from-teal-50 via-white to-emerald-50/40 p-7 text-center space-y-4 shadow-sm"
              >
                <div>
                  <span className="inline-block px-3 py-1 rounded-full bg-teal-700 text-white text-[10px] font-extrabold uppercase tracking-wider">
                    Express Self Check-In
                  </span>
                  <h3 className="text-2xl font-black text-slate-900 mt-2">{config.clinicName}</h3>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Ward No. 18, Hanuman Chowk, Balaghat • 098268 58293
                  </p>
                </div>

                <div className="bg-white p-5 rounded-3xl border border-slate-200 inline-block shadow-md">
                  <QRCodeSVG value={checkInUrl} size={210} level="M" includeMargin={false} />
                </div>

                <div className="grid grid-cols-3 gap-2 text-[11px] font-semibold text-slate-700 pt-1">
                  <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                    <span className="block text-teal-700 font-black text-sm">1</span>
                    Open Phone Camera
                  </div>
                  <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                    <span className="block text-teal-700 font-black text-sm">2</span>
                    Scan This QR Code
                  </div>
                  <div className="bg-white rounded-xl p-2.5 border border-slate-200">
                    <span className="block text-teal-700 font-black text-sm">3</span>
                    Tap &ldquo;Check Me In&rdquo;
                  </div>
                </div>

                <p className="text-[10px] text-slate-400 font-mono">
                  Desk Code: {config.code}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="no-print flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleCopy}
                    className="px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
                    {copied ? 'Copied' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() => window.open(checkInUrl, '_blank')}
                    className="px-3.5 py-2.5 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-800 border border-sky-200 text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" /> Test Check-In Page
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => window.print()}
                  className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
                >
                  <Printer className="w-4 h-4" /> Print Poster
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}