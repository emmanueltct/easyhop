import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useVillageSettings } from "@/hooks/useVillageSettings";

const VillageShopCTA = () => {
  const { settings, loading } = useVillageSettings();
  if (loading || !settings.feature_enabled) return null;
  return (
    <Button
      asChild
      size="lg"
      className="rounded-2xl text-base font-semibold"
    >
      <Link to="/village">
        <Home className="h-5 w-5" aria-hidden="true" /> Shop in Your Village
      </Link>
    </Button>
  );
};

export default VillageShopCTA;
