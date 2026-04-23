import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { usePWAInstall } from "@/hooks/usePWAInstall";
import { toast } from "sonner";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export default function InstallAppButton() {
  const { installed, canInstall, promptInstall } = usePWAInstall();

  if (installed || !canInstall) return null;

  const handleClick = async () => {
    const res = await promptInstall();
    if (res.ok) {
      toast.success("App installed", {
        description: "You'll now receive notifications even when the browser is closed.",
      });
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
            className="hidden sm:inline-flex h-9 gap-1.5 border-primary/30 text-primary hover:bg-primary/10 hover:text-primary"
          >
            <Download className="h-4 w-4" />
            <span className="text-xs font-medium">Install App</span>
          </Button>
        </TooltipTrigger>
        <TooltipContent side="bottom" className="max-w-[220px]">
          <p className="text-xs">Install for faster access and reliable notifications, even when your browser is closed.</p>
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}
