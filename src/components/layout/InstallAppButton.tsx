import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isIOSSafari, usePWAInstall } from "@/hooks/usePWAInstall";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function InstallAppButton() {
  const { installed, canInstall, promptInstall } = usePWAInstall();
  const showIOSSafariInstructions = !canInstall && isIOSSafari();

  if (installed || (!canInstall && !showIOSSafariInstructions)) return null;

  const handleClick = async () => {
    if (showIOSSafariInstructions) {
      toast.info("Add SokoFresh to your Home Screen", {
        description: "In Safari, tap Share, then choose Add to Home Screen.",
      });
      return;
    }

    const res = await promptInstall();
    if (res.ok) {
      toast.success("SokoFresh installed");
    } else if (res.reason === "unavailable") {
      toast.info("Install not available", {
        description: "Use your browser's menu to add this app to your device.",
      });
    }
  };

  return (
    <TooltipProvider delayDuration={300}>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            onClick={handleClick}
            className="inline-flex h-9 gap-1.5 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
          >
            <Download className="h-4 w-4" />
            <span className="hidden text-xs font-medium sm:inline">Install App</span>
            <span className="sr-only sm:hidden">Install App</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[220px]">
          <p className="text-xs">Install SokoFresh for quick access from your device.</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
