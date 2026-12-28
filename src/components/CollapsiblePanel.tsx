"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";

interface CollapsiblePanelProps {
  open: boolean;
  children: React.ReactNode;
  className?: string;
}

/**
 * Measured-height collapsible panel (220ms --ease-out).
 * Animates height + opacity cleanly without animating to `auto`, then settles to
 * `auto` while open so dynamic children resize freely. Sets `visibility: hidden`
 * when closed so collapsed controls stay out of the tab order.
 */
export function CollapsiblePanel({
  open,
  children,
  className,
}: CollapsiblePanelProps) {
  const innerRef = useRef<HTMLDivElement | null>(null);
  const [height, setHeight] = useState<number | "auto">(open ? "auto" : 0);
  const [isVisible, setIsVisible] = useState(open);
  const firstRenderRef = useRef(true);

  useLayoutEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      setHeight(open ? "auto" : 0);
      setIsVisible(open);
      return;
    }

    const inner = innerRef.current;
    if (!inner) return;

    if (open) {
      setIsVisible(true);
      const targetHeight = inner.scrollHeight;
      setHeight(0);
      const raf = window.requestAnimationFrame(() => {
        setHeight(targetHeight);
      });
      const timer = window.setTimeout(() => {
        setHeight("auto");
      }, 235);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    } else {
      const currentHeight = inner.scrollHeight;
      setHeight(currentHeight);
      const raf = window.requestAnimationFrame(() => {
        setHeight(0);
      });
      const timer = window.setTimeout(() => {
        setIsVisible(false);
      }, 235);
      return () => {
        window.cancelAnimationFrame(raf);
        window.clearTimeout(timer);
      };
    }
  }, [open]);

  useEffect(() => {
    if (!open || height !== "auto") return;
    const inner = innerRef.current;
    if (!inner || typeof ResizeObserver === "undefined") return;
    // Already `height: auto`, so dynamic content expands naturally.
    return undefined;
  }, [open, height]);

  return (
    <div
      data-open={open ? "true" : "false"}
      aria-hidden={!open}
      className={`collapsible-wrap ${className ?? ""}`}
      style={{
        height: height === "auto" ? "auto" : `${height}px`,
        opacity: open ? 1 : 0,
        visibility: isVisible || open ? "visible" : "hidden",
      }}
    >
      <div ref={innerRef}>{children}</div>
    </div>
  );
}
