import { Link } from "react-router-dom";
import { MapPin, Phone, Mail, MessageCircle, ShieldCheck, Truck } from "lucide-react";
import BrandLogo from "@/components/shared/BrandLogo";

const Footer = () => (
  <footer className="mt-12 bg-gradient-to-br from-primary to-brand-ink text-primary-foreground">
    <div className="container py-12 sm:py-14">
      <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_.8fr_.8fr_1.1fr]">
        <div>
          <BrandLogo variant="light" className="mb-4" />
          <p className="max-w-sm text-sm leading-relaxed text-primary-foreground/75">
            Fresher, cheaper, closer to you. Connecting you to the freshest local produce from markets across Rwanda — picked with care by trusted sellers and delivered to your door.
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs font-medium text-primary-foreground/90">
              <Truck className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /> Convenient delivery
            </span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-foreground/10 px-3 py-1.5 text-xs font-medium text-primary-foreground/90">
              <ShieldCheck className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /> Trusted local sellers
            </span>
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-primary-foreground/90">Quick Links</h4>
          <div className="flex flex-col gap-2.5 text-sm text-primary-foreground/70">
            <Link to="/markets" className="transition-colors hover:text-primary-foreground">Browse Markets</Link>
            <Link to="/products" className="transition-colors hover:text-primary-foreground">All Products</Link>
            <Link to="/page/about-us" className="transition-colors hover:text-primary-foreground">About Us</Link>
            <Link to="/contact" className="transition-colors hover:text-primary-foreground">Contact Support</Link>
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-primary-foreground/90">Legal</h4>
          <div className="flex flex-col gap-2.5 text-sm text-primary-foreground/70">
            <Link to="/page/privacy-policy" className="transition-colors hover:text-primary-foreground">Privacy Policy</Link>
            <Link to="/page/terms-and-conditions" className="transition-colors hover:text-primary-foreground">Terms &amp; Conditions</Link>
            <Link to="/wishlist" className="transition-colors hover:text-primary-foreground">Wishlist</Link>
            <Link to="/my-orders" className="transition-colors hover:text-primary-foreground">My Orders</Link>
          </div>
        </div>

        <div>
          <h4 className="mb-3 text-sm font-bold uppercase tracking-[0.12em] text-primary-foreground/90">Contact</h4>
          <div className="flex flex-col gap-3 text-sm text-primary-foreground/75">
            <span className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-foreground/10"><Phone className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /></span>
              +250 787394116
            </span>
            <span className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-foreground/10"><Mail className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /></span>
              support@sokofresh.rw
            </span>
            <a href="https://wa.me/250787394116" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2.5 transition-colors hover:text-primary-foreground">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary-foreground/10"><MessageCircle className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /></span>
              WhatsApp Support
            </a>
          </div>
        </div>
      </div>

      <div className="mt-10 flex flex-col gap-2 border-t border-primary-foreground/15 pt-6 text-xs text-primary-foreground/65 sm:flex-row sm:items-center sm:justify-between">
        <span>© 2026 SokoFresh. All rights reserved.</span>
        <span className="inline-flex items-center gap-1.5">
          <MapPin className="h-3.5 w-3.5 text-secondary" aria-hidden="true" /> Kigali, Rwanda
        </span>
      </div>
    </div>
  </footer>
);

export default Footer;
