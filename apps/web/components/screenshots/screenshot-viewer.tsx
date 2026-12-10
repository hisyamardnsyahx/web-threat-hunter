"use client";

import { useState } from "react";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";

export function ScreenshotViewer({ src, alt }: { src: string; alt: string }) {
  const [open, setOpen] = useState(false);
  const canRenderImage = src.startsWith("http://") || src.startsWith("https://") || src.startsWith("/") || src.startsWith("data:");

  if (!src) {
    return <p>No screenshot.</p>;
  }

  if (!canRenderImage) {
    return (
      <div className="screenshot-frame screenshot-placeholder">
        <span className="mono">Screenshot stored</span>
        <small>{src}</small>
      </div>
    );
  }

  return (
    <>
      <button className="screenshot-frame" onClick={() => setOpen(true)}>
        <img src={src} alt={alt} />
      </button>
      {open ? (
        <div className="lightbox" role="dialog" aria-modal="true">
          <Button className="lightbox-close" variant="secondary" onClick={() => setOpen(false)}>
            <X size={16} />
            Close
          </Button>
          <img src={src} alt={alt} />
        </div>
      ) : null}
    </>
  );
}
