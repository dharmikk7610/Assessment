export interface EventArtwork {
  src: string;
  alt: string;
  badgeClass: string;
}

const CATEGORY_ARTWORK: Record<string, { file: string; badgeClass: string }> = {
  music: {
    file: '/images/events/music.svg',
    badgeClass: 'bg-[#635BFF]/10 text-[#635BFF]',
  },
  concert: {
    file: '/images/events/music.svg',
    badgeClass: 'bg-[#635BFF]/10 text-[#635BFF]',
  },
  conference: {
    file: '/images/events/conference.svg',
    badgeClass: 'bg-sky-50 text-sky-700',
  },
  tech: {
    file: '/images/events/conference.svg',
    badgeClass: 'bg-sky-50 text-sky-700',
  },
  sports: {
    file: '/images/events/sports.svg',
    badgeClass: 'bg-emerald-50 text-emerald-700',
  },
  theater: {
    file: '/images/events/theater.svg',
    badgeClass: 'bg-rose-50 text-rose-700',
  },
  comedy: {
    file: '/images/events/theater.svg',
    badgeClass: 'bg-rose-50 text-rose-700',
  },
  workshop: {
    file: '/images/events/workshop.svg',
    badgeClass: 'bg-amber-50 text-amber-800',
  },
};

export function getEventArtwork(category: string): EventArtwork {
  const key = category.trim().toLowerCase();
  const match = CATEGORY_ARTWORK[key];
  return {
    src: match?.file ?? '/images/events/default.svg',
    alt: `${category || 'Event'} event cover artwork`,
    badgeClass: match?.badgeClass ?? 'bg-slate-100 text-[#1D2939]',
  };
}
