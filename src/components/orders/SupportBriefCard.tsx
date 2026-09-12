import { ClipboardList } from "lucide-react";

interface Props {
  brief?: string | null;
  at?: string | null;
  className?: string;
}

/** Shows the order summary written by order support (visible to admins and agents). */
const SupportBriefCard = ({ brief, at, className = "" }: Props) => {
  if (!brief || !brief.trim()) return null;
  return (
    <div className={`rounded-xl border border-primary/30 bg-primary/5 p-3 ${className}`}>
      <div className="mb-1 flex items-center gap-2">
        <ClipboardList className="h-4 w-4 text-primary" />
        <p className="text-xs font-semibold text-foreground">Order summary from support</p>
        {at && (
          <span className="ml-auto text-[11px] text-muted-foreground">
            {new Date(at).toLocaleString()}
          </span>
        )}
      </div>
      <p className="whitespace-pre-wrap text-sm text-foreground">{brief}</p>
    </div>
  );
};

export default SupportBriefCard;
