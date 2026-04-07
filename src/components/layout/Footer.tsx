import { Link } from "react-router-dom";
import { MapPin, Phone, Mail, MessageCircle } from "lucide-react";

const Footer = () => (
  <footer className="border-t bg-foreground text-primary-foreground pb-20 md:pb-0">
    <div className="container py-12">
      <div className="grid gap-8 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <div className="mb-4 flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary">
              <MapPin className="h-4 w-4 text-primary-foreground" />
            </div>
            <span className="text-lg font-bold">SokoFresh</span>
          </div>
          <p className="text-sm opacity-70">
            Connecting you to the freshest local produce from markets across Rwanda.
          </p>
        </div>

        <div>
          <h4 className="mb-3 font-semibold">Quick Links</h4>
          <div className="flex flex-col gap-2 text-sm opacity-70">
            <Link to="/markets" className="hover:opacity-100 transition-opacity">Browse Markets</Link>
            <Link to="/products" className="hover:opacity-100 transition-opacity">All Products</Link>
            <Link to="/page/about-us" className="hover:opacity-100 transition-opacity">About Us</Link>
            <Link to="/contact" className="hover:opacity-100 transition-opacity">Contact Support</Link>
          </div>
        </div>

        <div>
          <h4 className="mb-3 font-semibold">Legal</h4>
          <div className="flex flex-col gap-2 text-sm opacity-70">
            <Link to="/page/privacy-policy" className="hover:opacity-100 transition-opacity">Privacy Policy</Link>
            <Link to="/page/terms-and-conditions" className="hover:opacity-100 transition-opacity">Terms & Conditions</Link>
          </div>
        </div>

        <div>
          <h4 className="mb-3 font-semibold">Contact</h4>
          <div className="flex flex-col gap-2 text-sm opacity-70">
            <span className="flex items-center gap-2"><Phone className="h-4 w-4" /> +250 788 000 000</span>
            <span className="flex items-center gap-2"><Mail className="h-4 w-4" /> hello@sokofresh.rw</span>
            <a href="https://wa.me/250788000000" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 hover:opacity-100 transition-opacity">
              <MessageCircle className="h-4 w-4" /> WhatsApp Support
            </a>
          </div>
        </div>
      </div>

      <div className="mt-8 border-t border-primary-foreground/20 pt-6 text-center text-sm opacity-60">
        © 2026 SokoFresh. All rights reserved.
      </div>
    </div>
  </footer>
);

export default Footer;
