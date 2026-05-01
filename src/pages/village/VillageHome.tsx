import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import Footer from "@/components/layout/Footer";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card } from "@/components/ui/card";
import { Home, ArrowRight } from "lucide-react";
import { useVillageSettings } from "@/hooks/useVillageSettings";

const VillageHome = () => {
  const navigate = useNavigate();
  const { settings, loading } = useVillageSettings();
  const [districts, setDistricts] = useState<any[]>([]);
  const [sectors, setSectors] = useState<any[]>([]);
  const [areas, setAreas] = useState<any[]>([]);
  const [district, setDistrict] = useState("");
  const [sector, setSector] = useState("");
  const [area, setArea] = useState("");

  useEffect(() => {
    supabase.from("village_districts").select("*").order("name").then(({ data }) => setDistricts(data || []));
  }, []);

  useEffect(() => {
    if (!district) return setSectors([]);
    supabase.from("village_sectors").select("*").eq("district_id", district).order("name").then(({ data }) => setSectors(data || []));
    setSector(""); setArea(""); setAreas([]);
  }, [district]);

  useEffect(() => {
    if (!sector) return setAreas([]);
    supabase.from("village_business_areas").select("*").eq("sector_id", sector).order("name").then(({ data }) => setAreas(data || []));
    setArea("");
  }, [sector]);

  if (!loading && !settings.feature_enabled) {
    return (
      <div className="min-h-screen bg-background">
        <Header />
        <main className="container py-20 text-center">
          <h1 className="text-2xl font-bold">Village Shopping is currently unavailable</h1>
          <Button asChild className="mt-6"><Link to="/">Back home</Link></Button>
        </main>
        <Footer />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main className="container py-10 max-w-2xl">
        <Button asChild variant="outline" size="sm" className="mb-4">
          <Link to="/"><Home className="mr-2 h-4 w-4" /> Home</Link>
        </Button>
        <h1 className="text-3xl font-bold mb-2">Shop in Your Village</h1>
        <p className="text-muted-foreground mb-8">Find local vendors and order directly via WhatsApp.</p>
        <Card className="p-6 space-y-4">
          <div>
            <label className="text-sm font-medium mb-1 block">District</label>
            <Select value={district} onValueChange={setDistrict}>
              <SelectTrigger><SelectValue placeholder="Select district" /></SelectTrigger>
              <SelectContent>{districts.map((d) => <SelectItem key={d.id} value={d.id}>{d.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Sector</label>
            <Select value={sector} onValueChange={setSector} disabled={!district}>
              <SelectTrigger><SelectValue placeholder="Select sector" /></SelectTrigger>
              <SelectContent>{sectors.map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <div>
            <label className="text-sm font-medium mb-1 block">Business Area</label>
            <Select value={area} onValueChange={setArea} disabled={!sector}>
              <SelectTrigger><SelectValue placeholder="Select business area" /></SelectTrigger>
              <SelectContent>{areas.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>
          <Button className="w-full" disabled={!area} onClick={() => navigate(`/village/vendors?area=${area}`)}>
            Find Vendors <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </Card>
        <div className="mt-4 flex flex-wrap gap-2 justify-center text-sm">
          <Button variant="outline" size="sm" onClick={() => navigate("/village/track")}>Track an order</Button>
          <Button variant="outline" size="sm" onClick={() => navigate("/village/vendor/login")}>Vendor sign in</Button>
        </div>
      </main>
      <Footer />
    </div>
  );
};

export default VillageHome;
