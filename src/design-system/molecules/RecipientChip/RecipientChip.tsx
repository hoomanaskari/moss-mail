import { useRef, useState } from "react";
import { Copy, X } from "lucide-react";
import { cx } from "../../../lib/cx";
import { Avatar, Icon } from "../../atoms";
import styles from "./RecipientChip.module.css";

export interface RecipientChipProps {
  name: string;
  email: string;
  initials: string;
  external?: boolean;
  onRemove?: () => void;
}

/** Expand in the row so a long address stays selectable even in a small composer. */
export function RecipientChip({ name, email, initials, external, onRemove }: RecipientChipProps) {
  const [open, setOpen] = useState(false);
  const [status, setStatus] = useState("Copy");
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <span
      className={cx(styles.chip, external && styles.external)}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}
      onKeyDown={(e) => {
        if (open && e.key === "Escape") {
          e.stopPropagation();
          setOpen(false);
          trigger.current!.focus();
        }
      }}
    >
      <button type="button" ref={trigger} className={styles.trigger} aria-expanded={open}
        onClick={() => {
          trigger.current!.focus();
          setStatus("Copy");
          setOpen(!open);
        }}>
        <Avatar initials={initials} size={24} tone={external ? "external" : "default"} />
        <span className={styles.name}>{name}</span>
        {external && <span className={styles.ext}>· outside</span>}
      </button>
      {open && (
        <>
          <span className={styles.address} dir="ltr" tabIndex={0}>{email}</span>
          <button type="button" className={styles.copy} aria-label="Copy address"
            onMouseDown={(e) => e.preventDefault()}
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(email);
                setStatus("Copied");
              } catch {
                setStatus("Select and copy manually");
              }
            }}>
            <Icon icon={Copy} size={13} tone="ink-2" />
            <span aria-live="polite">{status}</span>
          </button>
        </>
      )}
      <button type="button" className={styles.remove} onClick={onRemove} aria-label={`Remove ${name}`}>
        <Icon icon={X} size={13} tone={external ? "due" : "ink-3"} />
      </button>
    </span>
  );
}
