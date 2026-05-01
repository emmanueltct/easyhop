import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Home, Store } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Standalone shell for buyer-facing village pages.
 * - No global Sokofresh Header/Footer
 * - Simple top bar with brand + Home button (returns to "/")
 */
const VillageBuyerLayout = ({
  children,
  title,
  back,
}: {
  children: ReactNode;
  title?: string;
  back?: { to: string; label?: string };
}) => {
  return (
    <div className="min-h-screen bg-background flex flex-col">
      <header className="sticky top-0 z-40 border-b bg-background/95 backdrop-blur">
        <div className="container max-w-3xl flex items-center justify-between h-14">
          <Link to="/village" className="flex items-center gap-2 font-semibold">
            <Store className="h-5 w-5 text-primary" />
            <span>Village Shopping</span>
          </Link>
          <Button asChild variant="outline" size="sm">
            <Link to="/" aria-label="Return to Sokofresh home">
              <Home className="h-4 w-4 mr-2" /> Sokofresh
            </Link>
          </Button>
        </div>
      </header>

      <main className="flex-1 container max-w-3xl py-6">
        {back && (
          <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
            <Link to={back.to}>← {back.label || "Back"}</Link>
          </Button>
        )}
        {title && <h1 className="text-2xl font-bold mb-4">{title}</h1>}
        {children}
      </main>

      <footer className="border-t py-4 text-center text-xs text-muted-foreground">
        Village Shopping · Powered by Sokofresh
      </footer>
    </div>
  );
};

export default VillageBuyerLayout;
