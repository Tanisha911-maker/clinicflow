export const CLINIC_INFO = {
  name: 'Cure "N" Care Dental Clinic',
  leadDoctors: 'Dr. Amit Bisen & Dr. Jharna Bisen',
  rating: '4.7',
  reviewCount: 14,
  phoneDisplay: '098268 58293',
  secondaryPhone: '94794 77953',
  phoneRaw: '919826858293',
  address:
    'Ward No. 18, Chitragupt Nagar / Prem Nagar, Near Naye Shri Ram Mandir, Hanuman Chowk, Balaghat, Madhya Pradesh 481001',
  shortLocation: 'Hanuman Chowk, Balaghat, MP',
  timingsWeekday: 'Mon – Sat: 11:00 AM – 4:00 PM & 5:30 PM – 8:00 PM',
  timingsSunday: 'Sunday: 11:00 AM – 3:00 PM (Half-Day)',
  mapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Cure+N+Care+Dental+Clinic+Hanuman+Chowk+Balaghat',
  reviewUrl:
    'https://www.google.com/maps/search/?api=1&query=Cure+N+Care+Dental+Clinic+Chitragupt+Nagar+Balaghat',
};

export const CLINIC_SERVICES = [
  {
    id: 'rct',
    title: 'Painless Root Canal',
    shortDesc: 'Saves infected or aching teeth with gentle, comfortable treatment.',
    price: 'Consultation',
  },
  {
    id: 'implants',
    title: 'Dental Implants',
    shortDesc: 'Strong, natural-looking replacement for missing teeth.',
    price: 'Consultation',
  },
  {
    id: 'extraction',
    title: 'Wisdom Tooth Removal',
    shortDesc: 'Safe and gentle removal of painful or damaged teeth.',
    price: 'Consultation',
  },
  {
    id: 'crowns',
    title: 'Caps, Crowns & Bridges',
    shortDesc: 'Tooth-colored ceramic caps to protect weak or broken teeth.',
    price: 'Consultation',
  },
  {
    id: 'cleaning',
    title: 'Teeth Cleaning & Polishing',
    shortDesc: 'Removes yellow stains, plaque, and keeps gums healthy.',
    price: 'Consultation',
  },
  {
    id: 'xray',
    title: 'Digital Tooth X-Ray',
    shortDesc: 'Quick, clear digital scan to explain your tooth problem simply.',
    price: 'In-Clinic',
  },
];

export const CLINIC_PHOTOS = [
  {
    id: 'chair',
    title: 'Clean & Modern Treatment Room',
    subtitle: 'Comfortable dental chair with clean, sterilized tools for every patient.',
    tag: 'Hanuman Chowk, Balaghat',
    url: '/images/dental-chair.jpg',
    fallback:
      'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=1200&q=85',
  },
  {
    id: 'waiting',
    title: 'Clinic Front & Waiting Area',
    subtitle: 'Calm seating with a live waiting number screen so you always know your turn.',
    tag: 'Ward No. 18 • Chitragupt Nagar',
    url: '/images/clinic-front.jpg',
    fallback:
      'https://images.unsplash.com/photo-1519494026892-80bbd2d6fd0d?auto=format&fit=crop&w=1200&q=85',
  },
  {
    id: 'xray',
    title: 'Digital Dental X-Ray & Checkup',
    subtitle: 'Fast tooth scans and clear, plain-language treatment advice.',
    tag: 'Digital X-Ray Care',
    url: '/images/dental-care.jpg',
    fallback:
      'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=1200&q=85',
  },
];

const DOCTOR_PORTRAITS = [
  {
    src: '/images/dr-amit.jpg',
    fallback:
      'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=800&q=85',
  },
  {
    src: '/images/dr-jharna.jpg',
    fallback:
      'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=800&q=85',
  },
];

export const DEFAULT_DOCTORS = [
  {
    id: 1,
    name: 'Dr. Amit Bisen (B.D.S., MIDA)',
    specialty: 'Lead Dentist • Dental Implants & Surgery',
    category: 'Implants & Surgery',
    rating: '4.7',
    room: 'Cabin 1',
    shift_note: 'Mon–Sat: 11:00 AM–4:00 PM & 5:30 PM–8:00 PM | Sun: 11:00 AM–3:00 PM',
  },
  {
    id: 2,
    name: 'Dr. Jharna Bisen (B.D.S., MIDA)',
    specialty: 'Dental Surgeon • Family & Smile Care',
    category: 'General & Family Dental',
    rating: '4.7',
    room: 'Cabin 2',
    shift_note: 'Mon–Sat: 11:00 AM–4:00 PM & 5:30 PM–8:00 PM | Sun: 11:00 AM–3:00 PM',
  },
];

export function getDoctorPhoto(doctor, index = 0) {
  if (doctor?.photo_url) return doctor.photo_url;
  const name = (doctor?.name || '').toLowerCase();
  if (name.includes('amit') || name.includes('bisen') && !name.includes('jharna')) {
    return DOCTOR_PORTRAITS[0].fallback;
  }
  if (name.includes('jharna')) {
    return DOCTOR_PORTRAITS[1].fallback;
  }
  return DOCTOR_PORTRAITS[index % DOCTOR_PORTRAITS.length].fallback;
}

export const FALLBACK_DOCTOR_PHOTO =
  'https://images.unsplash.com/photo-1537368910025-700350fe46c7?auto=format&fit=crop&w=800&q=85';

export const WEEKLY_TRENDS = [
  { day: 'Mon', online: 14, walkins: 5 },
  { day: 'Tue', online: 18, walkins: 6 },
  { day: 'Wed', online: 16, walkins: 4 },
  { day: 'Thu', online: 21, walkins: 7 },
  { day: 'Fri', online: 24, walkins: 8 },
  { day: 'Sat', online: 28, walkins: 10 },
  { day: 'Sun', online: 12, walkins: 4 },
];