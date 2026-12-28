"use client";

interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * GPU-friendly CSS Grid collapsible panel (0fr -> 1fr + opacity, 220ms --ease-out).
 * Sets visibility: hidden when closed so collapsed controls stay out of tab order.
 */
export function CollapsiblePanel({
  open,
  children,
  className,
}: CollapsiblePanelProps) {
  return (
    <div
      data-open={open ? "true" : "false"}
      aria-hidden={!open}
      className={`collapsible-wrap ${className ?? ""}`}
    >
      <div className="collapsible-inner">{children}</div>
    </div>
  );
}
