export const SOCIAL_LINKS = [
  {
    id: 'instagram',
    name: 'Instagram',
    handle: '@pennyshop.ng',
    href: 'https://www.instagram.com/pennyshop.ng/',
  },
  {
    id: 'tiktok',
    name: 'TikTok',
    handle: '@penny_essentials',
    href: 'https://www.tiktok.com/@penny_essentials',
  },
  {
    id: 'pinterest',
    name: 'Pinterest',
    handle: '@penny_essentials',
    href: 'https://www.pinterest.com/penny_essentials/',
  },
];

export const WHATSAPP_CONTACT = {
  displayNumber: '+234 8023494355',
  href: 'https://wa.me/2348023494355',
};

export function InstagramIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <rect x="2" y="2" width="20" height="20" rx="5" ry="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <line x1="17.5" y1="6.5" x2="17.51" y2="6.5" />
    </svg>
  );
}

export function TikTokIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M9 12a4 4 0 1 0 4 4V4a5 5 0 0 0 5 5" />
    </svg>
  );
}

export function PinterestIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <path d="M8.5 21.3c.6-2.4 1.6-6.2 2-7.8-.4-.8-.6-1.8-.6-2.8 0-2.6 1.5-4.5 3.4-4.5 1.6 0 2.4 1.2 2.4 2.6 0 1.6-1 4-1.6 6.2-.4 1.8.9 3.2 2.6 3.2 3.1 0 5.3-3.9 5.3-8.6 0-3.5-2.4-6.2-6.7-6.2-4.8 0-7.8 3.6-7.8 7.6 0 1.4.4 2.4 1.1 3.2.3.3.3.4.2.8-.1.3-.3 1.1-.4 1.4-.1.4-.4.6-.8.4-2.3-.9-3.4-3.4-3.4-6.2" />
    </svg>
  );
}

export function WhatsAppIcon({ className = 'w-4 h-4' }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
      <path d="M21 11.5a8.5 8.5 0 0 1-12.5 7.5L3 20.5l1.5-5.3A8.5 8.5 0 1 1 21 11.5z" />
      <path d="M9.6 8.8c-.2-.4-.4-.4-.6-.4h-.5c-.2 0-.5.1-.7.3-.2.2-.9.8-.9 2s.9 2.4 1 2.5c.1.2 1.8 2.8 4.4 3.8 2.2.8 2.6.7 3.1.6.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.1-1.2-.1-.1-.2-.2-.5-.3l-1.5-.7c-.2-.1-.4-.1-.6.1-.2.2-.7.8-.8 1-.1.2-.3.2-.5.1-.3-.1-1.1-.4-2.1-1.3-.8-.7-1.3-1.5-1.4-1.8-.1-.2 0-.4.1-.5.1-.1.2-.3.4-.4.1-.1.2-.2.2-.4.1-.1 0-.3 0-.4l-.6-1.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function SocialIcon({ id, className = 'w-4 h-4' }) {
  switch (id) {
    case 'instagram':
      return <InstagramIcon className={className} />;
    case 'tiktok':
      return <TikTokIcon className={className} />;
    case 'pinterest':
      return <PinterestIcon className={className} />;
    default:
      return null;
  }
}
