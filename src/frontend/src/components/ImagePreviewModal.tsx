import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { RotateCw, X, ZoomIn, ZoomOut } from "lucide-react";
import { useState } from "react";

interface ImagePreviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  src: string;
  alt?: string;
  title?: string;
}

export function ImagePreviewModal({
  open,
  onOpenChange,
  src,
  alt = "Image preview",
  title,
}: ImagePreviewModalProps) {
  const [zoom, setZoom] = useState(1.1);
  const [rotation, setRotation] = useState(0);

  function handleClose() {
    setZoom(1.1);
    setRotation(0);
    onOpenChange(false);
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent
        className="w-[min(92vw,1080px)] max-w-none overflow-hidden border border-border bg-card p-0 [&>button]:hidden"
        data-ocid="image_preview.dialog"
      >
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/40 px-3 py-3 sm:px-4">
          {title && (
            <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
              {title}
            </span>
          )}
          <div className="ml-auto flex items-center gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setZoom((z) => Math.min(z + 0.25, 3))}
              aria-label="Zoom in"
              data-ocid="image_preview.zoom_in_button"
            >
              <ZoomIn className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setZoom((z) => Math.max(z - 0.25, 0.5))}
              aria-label="Zoom out"
              data-ocid="image_preview.zoom_out_button"
            >
              <ZoomOut className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              aria-label="Rotate image"
              data-ocid="image_preview.rotate_button"
            >
              <RotateCw className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={handleClose}
              aria-label="Close preview"
              data-ocid="image_preview.close_button"
            >
              <X className="w-4 h-4" />
            </Button>
          </div>
        </div>

        {/* Image */}
        <div className="flex min-h-[20rem] items-center justify-center overflow-auto bg-muted/20 px-3 py-4 sm:min-h-[28rem] sm:px-6 sm:py-5">
          <img
            src={src}
            alt={alt}
            style={{
              transform: `scale(${zoom}) rotate(${rotation}deg)`,
              transformOrigin: "center center",
              transition: "transform 0.2s ease",
              maxWidth: "100%",
              maxHeight: "58vh",
              objectFit: "contain",
            }}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
