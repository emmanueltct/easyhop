import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Home, Store, Leaf, ShoppingBasket } from "lucide-react";
import { Button } from "@/components/ui/button";

/**
 * Standalone Login-style shell for buyer-facing village pages.
 * - Left: brand panel (Login parity)
 * - Right: dynamic page content + Home button to "/"
 */
const VillageBuyerLayout = ({
  children,
  title,
  back,
  rightHeader,
  contentMaxWidth = "max-w-3xl",
  fullWidth = false,
}: {
  children: ReactNode;
  title?: string;
  back?: { to: string; label?: string };
  rightHeader?: ReactNode;
  contentMaxWidth?: string;
  fullWidth?: boolean;
}) => {
  return (
    <div className="flex min-h-screen">
      {/* Left brand panel (matches Login.tsx) */}
      <div className={`${fullWidth ? "hidden" : "hidden lg:flex lg:w-1/2"} relative overflow-hidden gradient-hero items-center justify-center p-12`}>
        <div className="absolute inset-0 opacity-10">
          {[...Array(6)].map((_, i) => (
            <motion.div
              key={i}
              className="absolute rounded-full border border-primary-foreground/20"
              style={{
                width: `${200 + i * 120}px`,
                height: `${200 + i * 120}px`,
                left: "50%",
                top: "50%",
                transform: "translate(-50%, -50%)",
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 30 + i * 10, repeat: Infinity, ease: "linear" }}
            />
          ))}
        </div>
        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8 }}
          className="relative z-10 text-center text-primary-foreground max-w-md"
        >
          <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-2xl bg-primary-foreground/20 backdrop-blur-sm">
            <ShoppingBasket className="h-10 w-10" />
          </div>
          <h2 className="text-4xl font-extrabold leading-tight">
            Village Shopping
            <span className="block text-xl font-medium mt-2 opacity-90">powered by Soko Fresh</span>
          </h2>
          <p className="mt-6 text-base text-primary-foreground/85 leading-relaxed">
            Shop easily from your local community vendors and get products delivered to your doorstep.
          </p>
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {["Local vendors", "Fast delivery", "WhatsApp orders", "No app needed"].map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-primary-foreground/15 px-4 py-1.5 text-sm font-medium backdrop-blur-sm"
              >
                {tag}
              </span>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Right dynamic panel */}
      <div className="flex flex-1 flex-col bg-background min-w-0">
        <header className="sticky top-0 z-30 border-b bg-background/95 backdrop-blur">
          <div className={`mx-auto w-full ${contentMaxWidth} flex items-center justify-between h-14 px-4 sm:px-6`}>
            <Link to="/village" className="flex items-center gap-2 font-semibold text-foreground">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary lg:hidden">
                <Leaf className="h-4 w-4 text-primary-foreground" />
              </div>
              <Store className="hidden lg:block h-5 w-5 text-primary" />
              <span className="text-base">Village Shopping</span>
            </Link>
            <div className="flex items-center gap-2">
              {rightHeader}
              <Button asChild variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
                <Link to="/" aria-label="Return to Sokofresh home">
                  <Home className="h-4 w-4" /> Sokofresh
                </Link>
              </Button>
            </div>
          </div>
        </header>

        <main className="flex-1 w-full">
          <div className={`mx-auto w-full ${contentMaxWidth} px-4 sm:px-6 py-6`}>
            {back && (
              <Button asChild variant="ghost" size="sm" className="mb-3 -ml-2">
                <Link to={back.to}>← {back.label || "Back"}</Link>
              </Button>
            )}
            {title && <h1 className="text-2xl sm:text-3xl font-bold mb-4 text-foreground">{title}</h1>}
            {children}
          </div>
        </main>

        <footer className="border-t py-4 text-center text-xs text-muted-foreground">
          Village Shopping · Powered by Soko Fresh
        </footer>
      </div>
    </div>
  );
};

export default VillageBuyerLayout;
