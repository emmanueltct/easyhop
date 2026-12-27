import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isIOSSafari, usePWAInstall } from "@/hooks/usePWAInstall";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface InstallAppButtonProps {
  compact?: boolean;
  fullWidth?: boolean;
  className?: string;
}

export default function InstallAppButton({ compact = false, fullWidth = false, className }: InstallAppButtonProps) {
  const { installed, canInstall, promptInstall } = usePWAInstall();

  // Show the install action whenever the app is not installed, even if the browser
  // has not offered its native install prompt yet (we then show manual instructions).
  if (installed) return null;

  const showIOSSafariInstructions = !canInstall && isIOSSafari();

  const handleClick = async () => {
    if (canInstall) {
      const res = await promptInstall();
      if (res.ok) {
        toast.success("SokoFresh installed");
      } else if (res.reason === "unavailable") {
        toast.info("Install not available", {
          description: "Use your browser's menu to add this app to your device.",
        });
      } else if (res.reason === "error") {
        toast.error("Could not start the install", {
          description: "Use your browser's menu and choose Install app or Add to Home Screen.",
        });
      }
      return;
    }

    if (showIOSSafariInstructions) {
      toast.info("Add SokoFresh to your Home Screen", {
        description: "In Safari, tap Share, then choose Add to Home Screen.",
      });
      return;
    }

    toast.info("Install SokoFresh", {
      description: "Open your browser menu and choose “Install app” or “Add to Home Screen”.",
      duration: 6000,
    });
  };

  const label = (
    <>
      <Download className="h-4 w-4" aria-hidden="true" />
      {!compact && (
        <span className={cn("text-xs font-semibold", !fullWidth && "hidden lg:inline")}>Install App</span>
      )}
      {!compact && !fullWidth && <span className="sr-only lg:hidden">Install App</span>}
    </>
  );

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleClick}
            aria-label="Install SokoFresh app"
            title="Install SokoFresh app"
            className={cn(
              "shrink-0 text-primary",
              compact
                ? "relative flex h-10 w-10 items-center justify-center rounded-full border-border/70 bg-card p-0 shadow-soft hover:bg-accent hover:text-primary"
                : fullWidth
                  ? "inline-flex h-11 w-full gap-2 rounded-xl border-primary/25 hover:bg-primary/10 hover:text-primary"
                  : "inline-flex h-9 w-9 items-center justify-center gap-1.5 border-primary/30 px-0 hover:bg-primary/10 hover:text-primary lg:w-auto lg:justify-start lg:px-3",
              className,
            )}
          >
            {label}
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[220px]">
          <p className="text-xs">Install SokoFresh for quick access from your device.</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
