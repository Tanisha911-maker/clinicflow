import React from 'react';

export function Doctor3DCharacter({ className = 'w-full max-w-[340px]' }) {
  return (
    <div className={`relative select-none ${className}`}>
      {/* Soft 3D Ambient Floor Shadow */}
      <div className="mx-auto mt-2 h-6 w-48 rounded-full bg-sky-900/15 blur-md" />

      <svg
        viewBox="0 0 360 360"
        className="animate-float-3d -mt-8 h-auto w-full drop-shadow-[0_24px_28px_rgba(14,116,144,0.18)]"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          {/* 3D Clay / Pixar-style Lighting Gradients */}
          <radialGradient id="skin3d" cx="38%" cy="30%" r="68%">
            <stop offset="0%" stopColor="#FFE6D5" />
            <stop offset="60%" stopColor="#F8C29F" />
            <stop offset="100%" stopColor="#DF9A73" />
          </radialGradient>

          <radialGradient id="coat3d" cx="30%" cy="20%" r="75%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#EBF5FF" />
            <stop offset="100%" stopColor="#CBE1F7" />
          </radialGradient>

          <linearGradient id="scrubs3d" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#38BDF8" />
            <stop offset="55%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0369A1" />
          </linearGradient>

          <radialGradient id="hair3d" cx="35%" cy="25%" r="70%">
            <stop offset="0%" stopColor="#475569" />
            <stop offset="55%" stopColor="#1E293B" />
            <stop offset="100%" stopColor="#0F172A" />
          </radialGradient>

          <radialGradient id="heartOrb3d" cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="50%" stopColor="#F43F5E" />
            <stop offset="100%" stopColor="#9F1239" />
          </radialGradient>

          <radialGradient id="mintOrb3d" cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="50%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#065F46" />
          </radialGradient>

          <linearGradient id="metal3d" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#F8FAFC" />
            <stop offset="50%" stopColor="#94A3B8" />
            <stop offset="100%" stopColor="#475569" />
          </linearGradient>
        </defs>

        {/* Floating 3D Soft Backdrop Sphere */}
        <circle cx="180" cy="185" r="132" fill="#E0F2FE" opacity="0.65" />
        <circle cx="180" cy="185" r="106" fill="#FFFFFF" opacity="0.7" />

        {/* Floating 3D Medical Cross Orb (Top Left) */}
        <g className="animate-float-badge">
          <circle cx="66" cy="95" r="28" fill="url(#mintOrb3d)" />
          <ellipse cx="57" cy="84" rx="9" ry="5" transform="rotate(-25 57 84)" fill="#FFFFFF" opacity="0.55" />
          <rect x="62" y="83" width="8" height="24" rx="4" fill="#FFFFFF" />
          <rect x="54" y="91" width="24" height="8" rx="4" fill="#FFFFFF" />
        </g>

        {/* Floating 3D Heart Pulse Orb (Top Right) */}
        <g className="animate-float-badge">
          <circle cx="294" cy="88" r="26" fill="url(#heartOrb3d)" />
          <ellipse cx="285" cy="78" rx="8" ry="4.5" transform="rotate(-25 285 78)" fill="#FFFFFF" opacity="0.55" />
          <path
            d="M294 99C294 99 281 90.5 281 82.8C281 79.2 283.8 76.5 287.2 76.5C289.5 76.5 291.7 77.7 294 80.1C296.3 77.7 298.5 76.5 300.8 76.5C304.2 76.5 307 79.2 307 82.8C307 90.5 294 99 294 99Z"
            fill="#FFFFFF"
          />
        </g>

        {/* 3D Doctor Torso & Scrubs */}
        <path
          d="M95 318C95 256 128 224 180 224C232 224 265 256 265 318H95Z"
          fill="url(#scrubs3d)"
        />

        {/* 3D White Lab Coat with Soft Volume Folds */}
        <path
          d="M84 322C84 252 118 218 156 218L180 278L204 218C242 218 276 252 276 322H214L180 286L146 322H84Z"
          fill="url(#coat3d)"
        />
        {/* Coat Lapels */}
        <path d="M152 218L180 278L138 266L152 218Z" fill="#DBEAFE" />
        <path d="M208 218L180 278L222 266L208 218Z" fill="#DBEAFE" />

        {/* 3D Neck */}
        <rect x="163" y="186" width="34" height="44" rx="17" fill="url(#skin3d)" />

        {/* 3D Cartoon-Realistic Head */}
        <rect x="128" y="92" width="104" height="114" rx="50" fill="url(#skin3d)" />
        {/* Warm 3D Cheeks */}
        <ellipse cx="148" cy="162" rx="11" ry="7" fill="#FB7185" opacity="0.28" />
        <ellipse cx="212" cy="162" rx="11" ry="7" fill="#FB7185" opacity="0.28" />

        {/* 3D Ears */}
        <circle cx="126" cy="148" r="12" fill="url(#skin3d)" />
        <circle cx="234" cy="148" r="12" fill="url(#skin3d)" />

        {/* 3D Sculpted Hair */}
        <path
          d="M124 138C122 96 146 72 182 72C218 72 238 96 236 138C232 114 214 102 192 104C168 106 144 108 124 138Z"
          fill="url(#hair3d)"
        />
        {/* Hair Specular Sheen */}
        <path
          d="M152 84C168 78 192 78 208 86"
          stroke="#94A3B8"
          strokeWidth="4"
          strokeLinecap="round"
          opacity="0.5"
        />

        {/* Expressive 3D Eyes with Glossy Catchlights */}
        <circle cx="158" cy="144" r="7.5" fill="#0F172A" />
        <circle cx="155.5" cy="141.5" r="2.6" fill="#FFFFFF" />
        <circle cx="202" cy="144" r="7.5" fill="#0F172A" />
        <circle cx="199.5" cy="141.5" r="2.6" fill="#FFFFFF" />

        {/* Eyebrows */}
        <path d="M146 130C152 126 162 126 168 130" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />
        <path d="M192 130C198 126 208 126 214 130" stroke="#1E293B" strokeWidth="4" strokeLinecap="round" />

        {/* Friendly Smile */}
        <path
          d="M165 170C173 179 187 179 195 170"
          stroke="#9A3412"
          strokeWidth="4.5"
          strokeLinecap="round"
        />

        {/* 3D Glossy Stethoscope */}
        <path
          d="M144 222C140 256 154 276 180 276C206 276 220 256 216 222"
          stroke="#0F172A"
          strokeWidth="7"
          strokeLinecap="round"
        />
        <path
          d="M212 254C226 258 234 272 230 288"
          stroke="#0F172A"
          strokeWidth="6"
          strokeLinecap="round"
        />
        {/* 3D Metallic Chestpiece */}
        <circle cx="229" cy="292" r="14" fill="url(#metal3d)" />
        <circle cx="229" cy="292" r="8" fill="#38BDF8" />
        <circle cx="226" cy="289" r="2.5" fill="#FFFFFF" opacity="0.8" />

        {/* Coat Pocket & ID Badge */}
        <rect x="206" y="274" width="38" height="24" rx="6" fill="#E0F2FE" stroke="#BAE6FD" strokeWidth="2" />
        <rect x="213" y="281" width="16" height="4" rx="2" fill="#0284C7" />
        <rect x="213" y="288" width="24" height="3" rx="1.5" fill="#7DD3FC" />
      </svg>
    </div>
  );
}

export function ClayBadge3D({ variant = 'calendar', className = 'h-12 w-12' }) {
  const palettes = {
    calendar: ['#38BDF8', '#0284C7', '#E0F2FE'],
    queue: ['#34D399', '#059669', '#D1FAE5'],
    rx: ['#A78BFA', '#6D28D9', '#EDE9FE'],
    analytics: ['#FBBF24', '#D97706', '#FEF3C7'],
  };
  const [light, dark, soft] = palettes[variant] || palettes.calendar;

  return (
    <svg viewBox="0 0 64 64" className={className} fill="none">
      <defs>
        <radialGradient id={`clay-${variant}`} cx="30%" cy="25%" r="75%">
          <stop offset="0%" stopColor={soft} />
          <stop offset="45%" stopColor={light} />
          <stop offset="100%" stopColor={dark} />
        </radialGradient>
      </defs>
      <rect x="4" y="4" width="56" height="56" rx="18" fill={`url(#clay-${variant})`} />
      <ellipse cx="22" cy="15" rx="11" ry="5" transform="rotate(-20 22 15)" fill="#FFFFFF" opacity="0.55" />
      {variant === 'calendar' && (
        <g fill="#FFFFFF">
          <rect x="19" y="21" width="26" height="23" rx="5" opacity="0.95" />
          <rect x="23" y="17" width="4" height="7" rx="2" />
          <rect x="37" y="17" width="4" height="7" rx="2" />
          <circle cx="27" cy="31" r="2.2" fill={dark} />
          <circle cx="37" cy="31" r="2.2" fill={dark} />
          <circle cx="27" cy="38" r="2.2" fill={dark} />
        </g>
      )}
      {variant === 'queue' && (
        <g stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="32" r="13" />
          <path d="M32 25V32L37 35" />
        </g>
      )}
      {variant === 'rx' && (
        <text x="19" y="40" fill="#FFFFFF" fontSize="22" fontWeight="800" fontFamily="sans-serif">
          Rx
        </text>
      )}
      {variant === 'analytics' && (
        <g fill="#FFFFFF">
          <rect x="19" y="32" width="6" height="13" rx="3" />
          <rect x="29" y="24" width="6" height="21" rx="3" />
          <rect x="39" y="18" width="6" height="27" rx="3" />
        </g>
      )}
    </svg>
  );
}