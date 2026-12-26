import { ArrowRight, Clock, MapPin, Search, ShieldCheck, Truck } from "lucide-react";
import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import heroImage from "@/assets/hero-market.jpg";
import { useShopStatus } from "@/hooks/useShopStatus";

const HeroSection = () => {
  const { status } = useShopStatus();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const submitSearch = (event: FormEvent) => {
    event.preventDefault();
    navigate(`/products${query.trim() ? `?q=${encodeURIComponent(query.trim())}` : ""}`);
  };

  return (
    <section className="soko-hero-wrap">
      <div className="container soko-hero">
        <div className="soko-hero-copy">
          <div className="soko-eyebrow"><span className="soko-live-dot" /> Fresh picks from Rwanda</div>
          <h1>Good food.<br /><span>Good mood.</span></h1>
          <p>Fresh groceries, delivered to you. Shop local, save time, and bring home the best of the market.</p>
          <form className="soko-hero-search" onSubmit={submitSearch}>
            <Search size={19} aria-hidden="true" />
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="What are you looking for?" aria-label="Search products" />
            <button type="submit" aria-label="Search"><ArrowRight size={18} /></button>
          </form>
          <div className="soko-hero-perks">
            <span><Truck size={15} /> Convenient delivery</span>
            <span><ShieldCheck size={15} /> Trusted local sellers</span>
          </div>
          {status.settings && <div className="soko-shop-hours"><Clock size={14} /> {status.open ? "Taking orders now" : "Ordering currently unavailable"}</div>}
        </div>
        <div className="soko-hero-art" aria-label="Fresh produce from local markets">
          <img src={heroImage} alt="A colorful selection of fresh produce at a local market" fetchPriority="high" />
          <div className="soko-hero-note"><span className="soko-note-icon"><MapPin size={16} /></span><span><b>From our markets</b><small>Freshness you can taste</small></span></div>
          <div className="soko-hero-stamp"><b>FRESH</b><span>every day</span></div>
        </div>
        <div className="soko-delivery-pill"><MapPin size={14} /> Delivering across Kigali <span>•</span> <Link to="/markets">Explore markets</Link></div>
      </div>
    </section>
  );
};

export default HeroSection;
