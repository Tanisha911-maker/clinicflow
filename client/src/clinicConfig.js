export const CLINIC_INFO = {
  name: 'Cure "N" Care Dental Clinic',
  tagline: 'Dr. Amit Bisen & Dr. Jharna Bisen • Balaghat',
  address: 'Ward No. 18, Chitragupt Nagar, Near Shri Ram Mandir, Hanuman Chowk, Balaghat, MP 481001',
  phone: '+91 98268 58293',
  secondaryPhone: '+91 94794 77953',
  hours: 'Mon–Sat: 11:00 AM – 4:00 PM & 5:30 PM – 8:00 PM | Sun: 11:00 AM – 3:00 PM',
  googleRating: '4.7',
  googleReviewCount: 14,
  // Opens Cure "N" Care Dental Clinic directly on Google Maps / Reviews
  googleReviewUrl:
    'https://www.google.com/maps/search/?api=1&query=Cure+N+Care+Dental+Clinic+Hanuman+Chowk+Balaghat',
  googleMapsUrl:
    'https://www.google.com/maps/search/?api=1&query=Cure+N+Care+Dental+Clinic+Chitragupt+Nagar+Balaghat',
};

// Local paths inside client/public/images/ with automatic high-res dental fallbacks
export const CLINIC_PHOTOS = [
  {
    id: 'front',
    title: 'Clinic Front & Reception',
    caption: 'Hanuman Chowk, Chitragupt Nagar, Balaghat',
    src: '/images/clinic-front.jpg',
    fallback:
      'https://images.unsplash.com/photo-1629909613654-28e377c37b09?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'operatory',
    title: 'Modern Dental Operatory',
    caption: 'Sterilized painless dental chair & RVG Digital X-Ray',
    src: '/images/dental-chair.jpg',
    fallback:
      'https://images.unsplash.com/photo-1588776814546-1ffcf47267a5?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'implants',
    title: 'Implantology & RCT Care',
    caption: 'Precision root canal & ceramic crown procedures',
    src: '/images/dental-care.jpg',
    fallback:
      'https://images.unsplash.com/photo-1606811841689-23dfddce3e95?auto=format&fit=crop&w=900&q=80',
  },
  {
    id: 'team',
    title: 'Consultation & Smile Design',
    caption: 'Dedicated care for patients of all ages',
    src: '/images/smile-care.jpg',
    fallback:
      'https://images.unsplash.com/photo-1598256989800-fe5f95da9787?auto=format&fit=crop&w=900&q=80',
  },
];

export const DOCTOR_AVATARS = {
  1: {
    src: '/images/dr-amit.jpg',
    fallback:
      'https://images.unsplash.com/photo-1612349317150-e413f6a5b16d?auto=format&fit=crop&w=400&q=80',
  },
  2: {
    src: '/images/dr-jharna.jpg',
    fallback:
      'https://images.unsplash.com/photo-1594824476967-48c8b964273f?auto=format&fit=crop&w=400&q=80',
  },
};

export const FEATURED_REVIEWS = [
  {
    author: 'Umesh Baheshwar',
    rating: 5,
    text: 'Excellent treatment and accurate diagnosis by Dr. Amit Bisen. Clean, sterilized equipment and gentle care.',
  },
  {
    author: 'Dipti Vishwakarma',
    rating: 5,
    text: 'Impressively clean and hygienic clinic. Everything was explained clearly before starting treatment.',
  },
  {
    author: 'Deepak K.',
    rating: 5,
    text: 'Very gentle dental care near Hanuman Chowk. Smooth appointment experience with minimal waiting.',
  },
];