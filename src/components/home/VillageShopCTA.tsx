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
      className="rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-base font-semibold px-8"
    >
      <Link to="/village">
        <Home className="mr-2 h-5 w-5" /> Shop in Your Village
      </Link>
    </Button>
  );
};

export default VillageShopCTA;
