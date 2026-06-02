import { useState } from "react";

const TRUNCATE_AT = 120;

const CartNoteDisplay = ({ note }: { note?: string | null }) => {
  const [open, setOpen] = useState(false);
  if (!note) return null;
  const trimmed = note.trim();
  if (!trimmed) return null;
  const long = trimmed.length > TRUNCATE_AT;
  const shown = !long || open ? trimmed : trimmed.slice(0, TRUNCATE_AT) + "…";
  return (
    <p
      className="italic text-muted-foreground leading-snug mt-0.5"
      style={{ fontSize: 10 }}
    >
      <span className="font-semibold not-italic">Note:</span> {shown}
      {long && (
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            setOpen((o) => !o);
          }}
          className="ml-1 not-italic font-semibold text-primary hover:underline"
        >
          {open ? "Show less" : "Show more"}
        </button>
      )}
    </p>
  );
};

export default CartNoteDisplay;
