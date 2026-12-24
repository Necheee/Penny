import { Link } from 'react-router-dom';
import { SOCIAL_LINKS, WHATSAPP_CONTACT, SocialIcon, WhatsAppIcon } from '../../utils/socialLinks';

export default function Footer() {
  return (
    <footer className="bg-brand-charcoal text-brand-offwhite pt-16 pb-8 px-6 md:px-12 mt-auto border-t border-brand-charcoal">
      <div className="max-w-7xl mx-auto grid grid-cols-1 md:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr_1fr] gap-12 lg:gap-8">
        
        {/* Brand Column */}
        <div className="flex flex-col space-y-4">
          <img src="/logo.png" alt="PENNY" className="h-8 w-auto object-contain object-left mb-2 brightness-0 invert" />
          <p className="text-sm font-serif italic text-brand-beige">Effortless dressing by design.</p>
          <p className="text-xs text-brand-border leading-relaxed max-w-xs mt-4">
            Modern men's essentials built around the capsule wardrobe. 
            Fewer unnecessary choices. Cohesive pieces. Intentional design.
          </p>
        </div>

        {/* Info Links */}
        <div className="flex flex-col space-y-3 text-sm">
          <h4 className="font-bold text-white mb-4 uppercase tracking-widest text-xs">Information</h4>
          <Link to="/about" className="text-brand-border hover:text-white transition-colors">About Us</Link>
          <Link to="/contact" className="text-brand-border hover:text-white transition-colors">Contact</Link>
          <Link to="/care-guide" className="text-brand-border hover:text-white transition-colors">Care Guide</Link>
          <Link to="/shipping" className="text-brand-border hover:text-white transition-colors">Shipping & Returns</Link>
        </div>

        {/* Account Links */}
        <div className="flex flex-col space-y-3 text-sm">
          <h4 className="font-bold text-white mb-4 uppercase tracking-widest text-xs">Account</h4>
          <Link to="/account/login" className="text-brand-border hover:text-white transition-colors">Sign In</Link>
          <Link to="/account/register" className="text-brand-border hover:text-white transition-colors">Create Account</Link>
        </div>

        {/* Contact Us */}
        <div className="flex flex-col space-y-3 text-sm">
          <h4 className="font-bold text-white mb-4 uppercase tracking-widest text-xs">Contact Us</h4>
          <a
            href={WHATSAPP_CONTACT.href}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Chat on WhatsApp at ${WHATSAPP_CONTACT.displayNumber}`}
            className="inline-flex items-center gap-2 text-brand-border hover:text-white transition-colors"
          >
            <WhatsAppIcon className="w-4 h-4 shrink-0 text-emerald-400" />
            <span>{WHATSAPP_CONTACT.displayNumber}</span>
          </a>
        </div>

        {/* Follow Us */}
        <div className="flex flex-col space-y-3 text-sm">
          <h4 className="font-bold text-white mb-4 uppercase tracking-widest text-xs">Follow Us</h4>
          <div className="flex items-center gap-4">
            {SOCIAL_LINKS.map((social) => (
              <a
                key={social.id}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={`${social.name} (${social.handle})`}
                title={`${social.name} (${social.handle})`}
                className="text-brand-border hover:text-white transition-colors"
              >
                <SocialIcon id={social.id} className="w-5 h-5" />
              </a>
            ))}
          </div>
        </div>

      </div>

      {/* Copyright */}
      <div className="max-w-7xl mx-auto mt-16 pt-8 border-t border-brand-taupe/30 text-xs text-brand-border flex flex-col md:flex-row justify-between items-center">
        <p>&copy; {new Date().getFullYear()} PENNY. All rights reserved.</p>
        <div className="flex space-x-6 mt-4 md:mt-0">
          <Link to="/privacy" className="hover:text-white transition-colors">Privacy Policy</Link>
          <Link to="/terms" className="hover:text-white transition-colors">Terms of Service</Link>
        </div>
      </div>
    </footer>
  );
}
