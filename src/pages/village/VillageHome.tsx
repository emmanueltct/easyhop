import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { ArrowRight, MapPin, Search, X } from "lucide-react";
import { useVillageSettings } from "@/hooks/useVillageSettings";
import VillageBuyerLayout from "@/components/village/VillageBuyerLayout";

type District = { id: string; name: string };
type Sector = { id: string; name: string; district_id: string };
type Area = { id: string; name: string; sector_id: string };

const VillageHome = () => {
  const navigate = useNavigate();
  const { settings, loading } = useVillageSettings();
  const [districts, setDistricts] = useState<District[]>([]);
  const [sectors, setSectors] = useState<Sector[]>([]);
  const [areas, setAreas] = useState<Area[]>([]);
  const [district, setDistrict] = useState<string>("");
  const [sector, setSector] = useState<string>("");
  const [search, setSearch] = useState("");

  useEffect(() => {
    (async () => {
      const [d, s, a] = await Promise.all([
        supabase.from("village_districts").select("id,name").order("name"),
        supabase.from("village_sectors").select("id,name,district_id").order("name"),
        supabase.from("village_business_areas").select("id,name,sector_id").order("name"),
      ]);
      setDistricts(d.data || []);
      setSectors(s.data || []);
      setAreas(a.data || []);
    })();
  }, []);

  const visibleSectors = useMemo(
    () => (district ? sectors.filter((s) => s.district_id === district) : sectors),
    [sectors, district]
  );

  const visibleAreas = useMemo(() => {
    let list = areas;
    if (sector) list = list.filter((a) => a.sector_id === sector);
    else if (district) {
      const sectorIds = new Set(visibleSectors.map((s) => s.id));
      list = list.filter((a) => sectorIds.has(a.sector_id));
    }
    if (search.trim()) {
      const q = search.toLowerCase();
      list = list.filter((a) => a.name.toLowerCase().includes(q));
    }
    return list;
  }, [areas, sector, district, visibleSectors, search]);

  const reset = () => {
    setDistrict("");
    setSector("");
    setSearch("");
  };

  if (!loading && !settings.feature_enabled) {
    return (
      <VillageBuyerLayout title="Village Shopping is currently unavailable">
        <p className="text-muted-foreground">Please check back later.</p>
      </VillageBuyerLayout>
    );
  }

  return (
    <VillageBuyerLayout
      title="Find a Business Area"
      rightHeader={
        <Button variant="outline" size="sm" onClick={() => navigate("/village/track")}>
          Track order
        </Button>
      }
    >
      <p className="text-muted-foreground -mt-2 mb-6">
        Pick your area to see local vendors. You can browse all areas or narrow down by district and sector.
      </p>

      {/* Step 1: District */}
      <div className="mb-5">
        <div className="flex items-center justify-between mb-2">
          <span className="text-sm font-semibold">1. District</span>
          {district && (
            <button onClick={reset} className="text-xs text-muted-foreground hover:text-foreground inline-flex items-center gap-1">
              <X className="h-3 w-3" /> Clear
            </button>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          {districts.map((d) => (
            <Button
              key={d.id}
              size="sm"
              variant={district === d.id ? "default" : "outline"}
              onClick={() => {
                setDistrict(d.id === district ? "" : d.id);
                setSector("");
              }}
            >
              {d.name}
            </Button>
          ))}
        </div>
      </div>

      {/* Step 2: Sector */}
      {district && (
        <div className="mb-5">
          <div className="text-sm font-semibold mb-2">2. Sector</div>
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              variant={sector === "" ? "default" : "outline"}
              onClick={() => setSector("")}
            >
              All sectors
            </Button>
            {visibleSectors.map((s) => (
              <Button
                key={s.id}
                size="sm"
                variant={sector === s.id ? "default" : "outline"}
                onClick={() => setSector(s.id === sector ? "" : s.id)}
              >
                {s.name}
              </Button>
            ))}
          </div>
        </div>
      )}

      {/* Step 3: Business areas */}
      <div className="flex items-center justify-between mb-2">
        <span className="text-sm font-semibold">
          {district || sector ? "3. " : ""}Business Areas
          <Badge variant="secondary" className="ml-2">{visibleAreas.length}</Badge>
        </span>
      </div>
      <div className="relative mb-3">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Search business area…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>

      <div className="grid sm:grid-cols-2 gap-2">
        {visibleAreas.map((a) => (
          <Card
            key={a.id}
            className="p-3 cursor-pointer hover:bg-accent/40 transition flex items-center justify-between gap-2"
            onClick={() => navigate(`/village/vendors?area=${a.id}`)}
          >
            <div className="flex items-center gap-2 min-w-0">
              <MapPin className="h-4 w-4 text-primary shrink-0" />
              <span className="font-medium truncate">{a.name}</span>
            </div>
            <ArrowRight className="h-4 w-4 text-muted-foreground shrink-0" />
          </Card>
        ))}
        {visibleAreas.length === 0 && (
          <p className="col-span-full text-center text-muted-foreground py-8 text-sm">
            No business areas match your filters.
          </p>
        )}
      </div>

      <div className="mt-6 text-center">
        <Button variant="link" size="sm" onClick={() => navigate("/village/vendor/login")}>
          Are you a vendor? Sign in →
        </Button>
      </div>
    </VillageBuyerLayout>
  );
};

export default VillageHome;
