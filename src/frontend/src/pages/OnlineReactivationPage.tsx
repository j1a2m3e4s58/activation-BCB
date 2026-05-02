import { ExternalBlob } from "@/backend";
import { ImagePreviewModal } from "@/components/ImagePreviewModal";
import { PublicLayout } from "@/components/PublicLayout";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  useActivatedAccounts,
  usePendingReactivations,
  useSubmitOnlineReactivation,
} from "@/lib/backend";
import { Link, useSearch } from "@tanstack/react-router";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Crop,
  Eye,
  FileImage,
  FileText,
  Info,
  Loader2,
  Upload,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import type { FieldErrors } from "react-hook-form";
import { useForm } from "react-hook-form";
import { toast } from "sonner";

const ACCEPTED_TYPES = "image/png,image/jpeg,image/webp,.jpg,.jpeg,.png,.webp";
const ACCEPTED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
]);
const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
const MIN_IMAGE_WIDTH = 500;
const MIN_IMAGE_HEIGHT = 300;

interface FormValues {
  fullName: string;
  phoneNumber: string;
  accountNumber: string;
  extraInfo: string;
}

interface ImageField {
  file: File | null;
  previewUrl: string;
  existingLabel?: string;
}

interface SuccessData {
  fullName: string;
  phoneNumber: string;
  accountNumber: string;
  reference: string;
}

const EMPTY_IMAGE: ImageField = { file: null, previewUrl: "", existingLabel: "" };
type ImageKey = "front" | "back" | "selfie";

interface CropState {
  key: ImageKey;
  label: string;
  file: File;
  sourceUrl: string;
}

interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

type CropDragMode =
  | "create"
  | "move"
  | "resize-nw"
  | "resize-ne"
  | "resize-sw"
  | "resize-se";

interface CropDragState {
  mode: CropDragMode;
  startX: number;
  startY: number;
  originRect: CropRect;
}

function normalizePrefillValue(value?: string) {
  if (!value) return "";
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function FieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      className="mt-1 flex items-center gap-1.5 text-sm text-destructive"
      role="alert"
      data-ocid="form.field_error"
    >
      <AlertCircle className="h-3.5 w-3.5 flex-shrink-0" />
      {message}
    </p>
  );
}

function loadImage(sourceUrl: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () =>
      reject(new Error("We could not open this image for cropping."));
    image.src = sourceUrl;
  });
}

async function readImageDimensions(file: File) {
  const sourceUrl = URL.createObjectURL(file);
  try {
    const image = await loadImage(sourceUrl);
    return {
      width: image.naturalWidth,
      height: image.naturalHeight,
    };
  } finally {
    URL.revokeObjectURL(sourceUrl);
  }
}

async function validateSelectedImage(file: File) {
  if (!ACCEPTED_IMAGE_MIME_TYPES.has(file.type)) {
    throw new Error("Use JPG, PNG, or WEBP image files only.");
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    throw new Error("Each image must be 5MB or less.");
  }

  const dimensions = await readImageDimensions(file);
  if (
    dimensions.width < MIN_IMAGE_WIDTH ||
    dimensions.height < MIN_IMAGE_HEIGHT
  ) {
    throw new Error(
      `Image is too small. Use a clearer photo at least ${MIN_IMAGE_WIDTH}x${MIN_IMAGE_HEIGHT}px.`,
    );
  }
}

async function cropImageFile(
  file: File,
  sourceUrl: string,
  selection: CropRect,
  imageSize: { naturalWidth: number; naturalHeight: number; displayWidth: number; displayHeight: number },
) {
  const image = await loadImage(sourceUrl);
  const scaleX = imageSize.naturalWidth / imageSize.displayWidth;
  const scaleY = imageSize.naturalHeight / imageSize.displayHeight;
  const sourceX = Math.max(0, Math.round(selection.x * scaleX));
  const sourceY = Math.max(0, Math.round(selection.y * scaleY));
  const sourceWidth = Math.max(1, Math.round(selection.width * scaleX));
  const sourceHeight = Math.max(1, Math.round(selection.height * scaleY));

  const outputWidth = sourceWidth;
  const outputHeight = sourceHeight;
  const canvas = document.createElement("canvas");
  canvas.width = outputWidth;
  canvas.height = outputHeight;

  const context = canvas.getContext("2d");
  if (!context) {
    throw new Error("Your browser could not prepare the image crop.");
  }

  context.fillStyle = "#fff";
  context.fillRect(0, 0, outputWidth, outputHeight);
  context.drawImage(
    image,
    sourceX,
    sourceY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (result) =>
        result
          ? resolve(result)
          : reject(new Error("Image crop failed. Please try another photo.")),
      "image/jpeg",
      0.88,
    );
  });
  const croppedFileName = file.name.replace(/\.[^.]+$/, "") || "ghana-card";
  const croppedFile = new File([blob], `${croppedFileName}-cropped.jpg`, {
    type: "image/jpeg",
  });

  return {
    file: croppedFile,
    previewUrl: URL.createObjectURL(blob),
  };
}

function ImageUploadCard({
  label,
  required,
  field,
  onSelect,
  onClear,
  onPreview,
  ocidPrefix,
  disabled,
  guidance,
}: {
  label: string;
  required?: boolean;
  field: ImageField;
  onSelect: (file: File) => void;
  onClear: () => void;
  onPreview: () => void;
  ocidPrefix: string;
  disabled?: boolean;
  guidance: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);

  function handleChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) onSelect(file);
    e.target.value = "";
  }

  return (
    <div className="flex h-full flex-col rounded-lg border border-border bg-muted/30 p-4">
      <p className="mb-3 text-sm font-medium text-foreground">
        {label} {required && <span className="text-destructive">*</span>}
      </p>
      <p className="mb-3 min-h-[2.5rem] text-xs leading-relaxed text-muted-foreground">
        {guidance}
      </p>

      {field.previewUrl ? (
        <div className="flex min-h-[220px] flex-1 flex-col items-center justify-center gap-3 text-center">
          <button
            type="button"
            className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-xl border border-border bg-muted p-0 transition-smooth hover:opacity-80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary sm:h-28 sm:w-28"
            onClick={onPreview}
            aria-label={`Preview ${label}`}
            data-ocid={`${ocidPrefix}.preview_button`}
          >
            <img
              src={field.previewUrl}
              alt={label}
              className="h-full w-full object-contain bg-background p-1.5"
            />
          </button>
          <div className="min-w-0 w-full max-w-full space-y-1">
            <p
              className="mx-auto max-w-full overflow-hidden text-xs font-medium leading-relaxed text-foreground sm:text-sm"
              style={{
                display: "-webkit-box",
                WebkitLineClamp: 2,
                WebkitBoxOrient: "vertical",
                wordBreak: "break-word",
              }}
            >
              {field.file?.name ?? field.existingLabel ?? `${label} uploaded`}
            </p>
            <p className="text-xs text-muted-foreground">
              {field.file
                ? `${(field.file.size / 1024).toFixed(0)} KB`
                : "Saved document"}
            </p>
          </div>
          <div className="flex items-center justify-center gap-1.5">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onPreview}
              disabled={disabled}
              aria-label={`Preview ${label}`}
              data-ocid={`${ocidPrefix}.view_button`}
            >
              <Eye className="h-4 w-4" />
            </Button>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              onClick={onClear}
              disabled={disabled}
              aria-label={`Remove ${label}`}
              data-ocid={`${ocidPrefix}.clear_button`}
              className="text-destructive hover:text-destructive"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="flex min-h-[220px] w-full flex-1 flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-border py-5 transition-smooth hover:border-primary/50 hover:bg-primary/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          onClick={() => inputRef.current?.click()}
          disabled={disabled}
          data-ocid={`${ocidPrefix}.upload_button`}
          aria-label={`Upload ${label}`}
        >
          <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10">
            <FileImage className="h-4 w-4 text-primary" aria-hidden="true" />
          </div>
          <span className="text-sm text-muted-foreground">
            Click to upload{" "}
            <span className="font-medium text-primary">image</span>
          </span>
          <span className="text-xs text-muted-foreground/70">
            PNG, JPG, WEBP, GIF, BMP, HEIC
          </span>
        </button>
      )}

      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES}
        onChange={handleChange}
        className="sr-only"
        aria-label={`File input for ${label}`}
        disabled={disabled}
      />
    </div>
  );
}

function SuccessOverlay({
  data,
  onReset,
}: { data: SuccessData; onReset: () => void }) {
  return (
    <div
      className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center"
      data-ocid="reactivation_form.success_state"
    >
      <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-full bg-success/15">
        <CheckCircle2 className="h-9 w-9 text-success" aria-hidden="true" />
      </div>
      <h2 className="font-display text-2xl font-bold text-foreground">
        Reactivation Request Submitted!
      </h2>
      <p className="mt-3 max-w-sm text-sm leading-relaxed text-muted-foreground">
        Your online reactivation request has been received successfully. Our
        team will review your documents and contact you shortly.
      </p>

      <div className="mt-6 w-full max-w-sm rounded-xl border border-border bg-card p-5 text-left shadow-sm">
        <p className="mb-3 text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Submission Summary
        </p>
        <dl className="space-y-2 text-sm">
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Full Name</dt>
            <dd className="text-right font-medium text-foreground">
              {data.fullName}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Phone</dt>
            <dd className="font-medium text-foreground">{data.phoneNumber}</dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Account Number</dt>
            <dd className="font-mono text-xs font-medium text-foreground">
              {data.accountNumber}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Reference</dt>
            <dd className="text-right font-mono text-xs font-medium text-foreground">
              {data.reference}
            </dd>
          </div>
          <div className="flex justify-between gap-3">
            <dt className="text-muted-foreground">Documents</dt>
            <dd className="font-medium text-success">3 images uploaded</dd>
          </div>
        </dl>
      </div>

      <div className="mt-6 flex flex-col gap-3 sm:flex-row">
        <Link to="/">
          <Button variant="outline" className="w-full gap-2 sm:w-auto">
            <ArrowLeft className="h-4 w-4" />
            Return to Home
          </Button>
        </Link>
        <Button
          onClick={onReset}
          className="w-full sm:w-auto"
          data-ocid="reactivation_form.submit_another_button"
        >
          Submit Another Request
        </Button>
      </div>
    </div>
  );
}

export default function OnlineReactivationPage() {
  const searchParams = useSearch({ strict: false }) as Record<
    string,
    string | undefined
  >;
  const prefillAccount = normalizePrefillValue(searchParams.account);
  const prefillName = normalizePrefillValue(searchParams.name);
  const formMode = normalizePrefillValue(searchParams.mode) || "new";

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({
    defaultValues: {
      fullName: prefillName,
      phoneNumber: "",
      accountNumber: prefillAccount,
      extraInfo: "",
    },
  });

  const submitMutation = useSubmitOnlineReactivation();
  const { data: pendingReactivations = [] } = usePendingReactivations();
  const { data: activatedAccounts = [] } = useActivatedAccounts(null);

  const [frontImage, setFrontImage] = useState<ImageField>(EMPTY_IMAGE);
  const [backImage, setBackImage] = useState<ImageField>(EMPTY_IMAGE);
  const [selfieImage, setSelfieImage] = useState<ImageField>(EMPTY_IMAGE);
  const [imageErrors, setImageErrors] = useState({
    front: "",
    back: "",
    selfie: "",
  });
  const [previewModal, setPreviewModal] = useState<{
    open: boolean;
    src: string;
    title: string;
  }>({
    open: false,
    src: "",
    title: "",
  });
  const [successData, setSuccessData] = useState<SuccessData | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cropState, setCropState] = useState<CropState | null>(null);
  const [cropRect, setCropRect] = useState<CropRect | null>(null);
  const [cropDragState, setCropDragState] = useState<CropDragState | null>(null);
  const [cropImageSize, setCropImageSize] = useState({
    naturalWidth: 0,
    naturalHeight: 0,
    displayWidth: 0,
    displayHeight: 0,
  });
  const cropImageRef = useRef<HTMLImageElement | null>(null);
  const cropCanvasRef = useRef<HTMLDivElement | null>(null);

  const existingSubmission =
    pendingReactivations.find(
      (record) => record.accountNumber.trim() === prefillAccount.trim(),
    ) ??
    activatedAccounts.find(
      (record) => record.accountNumber.trim() === prefillAccount.trim(),
    );

  useEffect(() => {
    if (!existingSubmission || !prefillAccount) {
      reset({
        fullName: prefillName,
        phoneNumber: "",
        accountNumber: prefillAccount,
        extraInfo: "",
      });
      return;
    }

    const extraInfo =
      existingSubmission.extraInfo?.replace(/\s*\|\s*Edited on .*$/, "") ?? "";

    reset({
      fullName: existingSubmission.fullName,
      phoneNumber: existingSubmission.phoneNumber,
      accountNumber: existingSubmission.accountNumber,
      extraInfo,
    });

    setFrontImage({
      file: null,
      previewUrl: existingSubmission.ghanaCardFrontKey.getDirectURL(),
      existingLabel: "Saved Ghana Card front",
    });
    setBackImage({
      file: null,
      previewUrl: existingSubmission.ghanaCardBackKey.getDirectURL(),
      existingLabel: "Saved Ghana Card back",
    });
    setSelfieImage({
      file: null,
      previewUrl: existingSubmission.ghanaCardSelfieKey.getDirectURL(),
      existingLabel: "Saved selfie with Ghana Card",
    });
    setImageErrors({ front: "", back: "", selfie: "" });
  }, [existingSubmission, prefillAccount, prefillName, reset]);

  function openCropper(key: ImageKey, label: string) {
    return async (file: File) => {
      try {
        await validateSelectedImage(file);
        setCropState({
          key,
          label,
          file,
          sourceUrl: URL.createObjectURL(file),
        });
        setCropRect(null);
        setCropDragState(null);
        setCropImageSize({
          naturalWidth: 0,
          naturalHeight: 0,
          displayWidth: 0,
          displayHeight: 0,
        });
      } catch (error) {
        toast.error(
          error instanceof Error
            ? error.message
            : "This image could not be used.",
        );
      }
    };
  }

  function setCroppedImage(key: ImageKey, image: ImageField) {
    if (key === "front") {
      if (frontImage.previewUrl) URL.revokeObjectURL(frontImage.previewUrl);
      setFrontImage(image);
    }
    if (key === "back") {
      if (backImage.previewUrl) URL.revokeObjectURL(backImage.previewUrl);
      setBackImage(image);
    }
    if (key === "selfie") {
      if (selfieImage.previewUrl) URL.revokeObjectURL(selfieImage.previewUrl);
      setSelfieImage(image);
    }
    setImageErrors((prev) => ({ ...prev, [key]: "" }));
  }

  function closeCropper() {
    if (cropState?.sourceUrl) {
      URL.revokeObjectURL(cropState.sourceUrl);
    }
    setCropRect(null);
    setCropDragState(null);
    setCropState(null);
  }

  async function applyCrop() {
    if (!cropState || !cropRect) {
      toast.error("Draw a crop area on the image before continuing.");
      return;
    }

    try {
      const cropped = await cropImageFile(
        cropState.file,
        cropState.sourceUrl,
        cropRect,
        cropImageSize,
      );
      setCroppedImage(cropState.key, cropped);
      URL.revokeObjectURL(cropState.sourceUrl);
      setCropRect(null);
      setCropDragState(null);
      setCropState(null);
      toast.success(`${cropState.label} cropped and attached.`);
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Image crop failed. Please try again.",
      );
    }
  }

  function clearImage(
    setter: React.Dispatch<React.SetStateAction<ImageField>>,
    current: ImageField,
  ) {
    return () => {
      if (current.previewUrl) {
        URL.revokeObjectURL(current.previewUrl);
      }
      setter(EMPTY_IMAGE);
    };
  }

  function openPreview(src: string, title: string) {
    setPreviewModal({ open: true, src, title });
  }

  function clampCropRect(rect: CropRect): CropRect {
    const maxWidth = cropImageSize.displayWidth;
    const maxHeight = cropImageSize.displayHeight;
    const width = Math.min(Math.max(rect.width, 1), maxWidth);
    const height = Math.min(Math.max(rect.height, 1), maxHeight);
    const x = Math.min(Math.max(rect.x, 0), Math.max(0, maxWidth - width));
    const y = Math.min(Math.max(rect.y, 0), Math.max(0, maxHeight - height));
    return { x, y, width, height };
  }

  function normalizeCropRect(rect: CropRect): CropRect {
    const width = Math.abs(rect.width);
    const height = Math.abs(rect.height);
    return {
      x: rect.width < 0 ? rect.x + rect.width : rect.x,
      y: rect.height < 0 ? rect.y + rect.height : rect.y,
      width,
      height,
    };
  }

  function pointerToCropPoint(event: React.PointerEvent<HTMLDivElement>) {
    const bounds = event.currentTarget.getBoundingClientRect();
    return {
      x: Math.min(Math.max(event.clientX - bounds.left, 0), bounds.width),
      y: Math.min(Math.max(event.clientY - bounds.top, 0), bounds.height),
    };
  }

  function handleCropCanvasPointerDown(event: React.PointerEvent<HTMLDivElement>) {
    const point = pointerToCropPoint(event);
    const nextRect = { x: point.x, y: point.y, width: 1, height: 1 };
    setCropRect(nextRect);
    setCropDragState({
      mode: "create",
      startX: point.x,
      startY: point.y,
      originRect: nextRect,
    });
  }

  function beginCropMove(event: React.PointerEvent<HTMLElement>, mode: CropDragMode) {
    event.stopPropagation();
    if (!cropRect) return;
    setCropDragState({
      mode,
      startX: event.clientX,
      startY: event.clientY,
      originRect: cropRect,
    });
  }

  useEffect(() => {
    if (!cropDragState) return;
    const drag = cropDragState;

    function pointFromWindow(clientX: number, clientY: number) {
      const bounds = cropCanvasRef.current?.getBoundingClientRect();
      if (!bounds) {
        return { x: 0, y: 0 };
      }
      return {
        x: Math.min(Math.max(clientX - bounds.left, 0), bounds.width),
        y: Math.min(Math.max(clientY - bounds.top, 0), bounds.height),
      };
    }

    function onPointerMove(event: PointerEvent) {
      setCropRect((current) => {
        if (drag.mode === "create") {
          const point = pointFromWindow(event.clientX, event.clientY);
          return clampCropRect(
            normalizeCropRect({
              x: drag.startX,
              y: drag.startY,
              width: point.x - drag.startX,
              height: point.y - drag.startY,
            }),
          );
        }

        const dx = event.clientX - drag.startX;
        const dy = event.clientY - drag.startY;
        const origin = drag.originRect;

        if (drag.mode === "move") {
          return clampCropRect({
            x: origin.x + dx,
            y: origin.y + dy,
            width: origin.width,
            height: origin.height,
          });
        }

        let nextRect = { ...origin };
        if (drag.mode === "resize-nw") {
          nextRect = {
            x: origin.x + dx,
            y: origin.y + dy,
            width: origin.width - dx,
            height: origin.height - dy,
          };
        }
        if (drag.mode === "resize-ne") {
          nextRect = {
            x: origin.x,
            y: origin.y + dy,
            width: origin.width + dx,
            height: origin.height - dy,
          };
        }
        if (drag.mode === "resize-sw") {
          nextRect = {
            x: origin.x + dx,
            y: origin.y,
            width: origin.width - dx,
            height: origin.height + dy,
          };
        }
        if (drag.mode === "resize-se") {
          nextRect = {
            x: origin.x,
            y: origin.y,
            width: origin.width + dx,
            height: origin.height + dy,
          };
        }

        return clampCropRect(normalizeCropRect(nextRect));
      });
    }

    function onPointerUp() {
      setCropDragState(null);
    }

    window.addEventListener("pointermove", onPointerMove);
    window.addEventListener("pointerup", onPointerUp);

    return () => {
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", onPointerUp);
    };
  }, [cropDragState, cropImageSize.displayHeight, cropImageSize.displayWidth]);

  function validateImages() {
    const errs = { front: "", back: "", selfie: "" };
    if (!frontImage.previewUrl) errs.front = "Ghana Card front image is required.";
    if (!backImage.previewUrl) errs.back = "Ghana Card back image is required.";
    if (!selfieImage.previewUrl) errs.selfie = "Selfie with Ghana Card is required.";
    setImageErrors(errs);
    return !errs.front && !errs.back && !errs.selfie;
  }

  async function onSubmit(values: FormValues) {
    if (!validateImages()) return;
    setIsSubmitting(true);

    try {
      const readFileAsBytes = async (
        file: File,
      ): Promise<Uint8Array<ArrayBuffer>> => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () =>
            resolve(
              new Uint8Array(
                reader.result as ArrayBuffer,
              ) as Uint8Array<ArrayBuffer>,
            );
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.readAsArrayBuffer(file);
        });
      };

      const readFileAsDataUrl = async (file: File): Promise<string> => {
        return new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result ?? ""));
          reader.onerror = () => reject(new Error("Failed to read file"));
          reader.readAsDataURL(file);
        });
      };

      const readPreviewDimensions = async (previewUrl: string) => {
        const image = await loadImage(previewUrl);
        return {
          width: image.naturalWidth,
          height: image.naturalHeight,
        };
      };

      const [
        frontBytes,
        backBytes,
        selfieBytes,
        frontPreviewUrl,
        backPreviewUrl,
        selfiePreviewUrl,
        frontDimensions,
        backDimensions,
        selfieDimensions,
      ] = await Promise.all([
        frontImage.file
          ? readFileAsBytes(frontImage.file)
          : fetch(frontImage.previewUrl)
              .then((response) => response.arrayBuffer())
              .then(
                (buffer) =>
                  new Uint8Array(buffer) as Uint8Array<ArrayBuffer>,
              ),
        backImage.file
          ? readFileAsBytes(backImage.file)
          : fetch(backImage.previewUrl)
              .then((response) => response.arrayBuffer())
              .then(
                (buffer) =>
                  new Uint8Array(buffer) as Uint8Array<ArrayBuffer>,
              ),
        selfieImage.file
          ? readFileAsBytes(selfieImage.file)
          : fetch(selfieImage.previewUrl)
              .then((response) => response.arrayBuffer())
              .then(
                (buffer) =>
                  new Uint8Array(buffer) as Uint8Array<ArrayBuffer>,
              ),
        frontImage.file
          ? readFileAsDataUrl(frontImage.file)
          : Promise.resolve(frontImage.previewUrl),
        backImage.file
          ? readFileAsDataUrl(backImage.file)
          : Promise.resolve(backImage.previewUrl),
        selfieImage.file
          ? readFileAsDataUrl(selfieImage.file)
          : Promise.resolve(selfieImage.previewUrl),
        frontImage.file
          ? readImageDimensions(frontImage.file)
          : readPreviewDimensions(frontImage.previewUrl),
        backImage.file
          ? readImageDimensions(backImage.file)
          : readPreviewDimensions(backImage.previewUrl),
        selfieImage.file
          ? readImageDimensions(selfieImage.file)
          : readPreviewDimensions(selfieImage.previewUrl),
      ]);

      const frontBlob = ExternalBlob.fromBytes(frontBytes);
      const backBlob = ExternalBlob.fromBytes(backBytes);
      const selfieBlob = ExternalBlob.fromBytes(selfieBytes);

      const result = await submitMutation.mutateAsync({
        fullName: values.fullName.trim(),
        phoneNumber: values.phoneNumber.trim(),
        accountNumber: values.accountNumber.trim(),
        extraInfo: values.extraInfo.trim() || null,
        ghanaCardFrontKey: frontBlob,
        ghanaCardBackKey: backBlob,
        ghanaCardSelfieKey: selfieBlob,
        ghanaCardFrontPreviewUrl: frontPreviewUrl,
        ghanaCardBackPreviewUrl: backPreviewUrl,
        ghanaCardSelfiePreviewUrl: selfiePreviewUrl,
        ghanaCardFrontMimeType: frontImage.file?.type || "image/jpeg",
        ghanaCardBackMimeType: backImage.file?.type || "image/jpeg",
        ghanaCardSelfieMimeType: selfieImage.file?.type || "image/jpeg",
        ghanaCardFrontSizeBytes: frontImage.file
          ? BigInt(frontImage.file.size)
          : undefined,
        ghanaCardBackSizeBytes: backImage.file
          ? BigInt(backImage.file.size)
          : undefined,
        ghanaCardSelfieSizeBytes: selfieImage.file
          ? BigInt(selfieImage.file.size)
          : undefined,
        ghanaCardFrontWidth: BigInt(frontDimensions.width),
        ghanaCardFrontHeight: BigInt(frontDimensions.height),
        ghanaCardBackWidth: BigInt(backDimensions.width),
        ghanaCardBackHeight: BigInt(backDimensions.height),
        ghanaCardSelfieWidth: BigInt(selfieDimensions.width),
        ghanaCardSelfieHeight: BigInt(selfieDimensions.height),
      });

      if (result.__kind__ === "err") {
        toast.error(result.err);
        return;
      }

      setSuccessData({
        fullName: values.fullName.trim(),
        phoneNumber: values.phoneNumber.trim(),
        accountNumber: values.accountNumber.trim(),
        reference: result.ok.referenceId,
      });
      toast.success(result.ok.message);
    } catch (e) {
      const msg =
        e instanceof Error ? e.message : "Submission failed. Please try again.";
      toast.error(msg);
    } finally {
      setIsSubmitting(false);
    }
  }

  function onInvalid(formErrors: FieldErrors<FormValues>) {
    const firstMessage = Object.values(formErrors)[0]?.message;
    toast.error(
      typeof firstMessage === "string"
        ? firstMessage
        : "Please complete all required fields before submitting.",
    );
  }

  function handleReset() {
    reset({ fullName: "", phoneNumber: "", accountNumber: "", extraInfo: "" });
    if (frontImage.previewUrl) URL.revokeObjectURL(frontImage.previewUrl);
    if (backImage.previewUrl) URL.revokeObjectURL(backImage.previewUrl);
    if (selfieImage.previewUrl) URL.revokeObjectURL(selfieImage.previewUrl);
    setFrontImage(EMPTY_IMAGE);
    setBackImage(EMPTY_IMAGE);
    setSelfieImage(EMPTY_IMAGE);
    setImageErrors({ front: "", back: "", selfie: "" });
    setSuccessData(null);
    submitMutation.reset();
  }

  return (
    <PublicLayout>
      <section className="bg-card border-b border-border">
        <div className="max-w-3xl mx-auto px-4 py-7 sm:px-6 lg:px-8">
          <Link
            to="/reactivation"
            className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground transition-smooth hover:text-foreground"
            data-ocid="reactivation_form.back_link"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Reactivation Portal
          </Link>
          <span className="block text-xs font-semibold uppercase tracking-widest text-primary/80">
            Online Application
          </span>
          <h1 className="mt-1 font-display text-2xl font-bold text-foreground sm:text-3xl">
            Online Reactivation Form
          </h1>
          <p className="mt-1.5 max-w-xl text-sm text-muted-foreground">
            Complete this form to submit your dormant account reactivation
            request online. You will need photos of your Ghana Card front, back,
            and a selfie.
          </p>
          {formMode === "edit" && existingSubmission && (
            <div className="mt-4 rounded-xl border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-muted-foreground">
              An existing submission was found for this account. You can review
              your details, make corrections, and submit again to update the
              same record.
            </div>
          )}
        </div>
      </section>

      <section className="max-w-3xl mx-auto px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        {successData ? (
          <SuccessOverlay data={successData} onReset={handleReset} />
        ) : (
          <div className="space-y-6">
            <div className="hidden lg:block">
              <div className="sticky top-24 rounded-2xl border border-border bg-card p-4 shadow-sm">
                <div className="flex items-start gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
                    <FileText className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                      Submission Summary
                    </p>
                    <p className="mt-1 text-base font-semibold text-foreground">
                      {prefillName || existingSubmission?.fullName || "Selected customer"}
                    </p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Account Number:{" "}
                      <span className="font-mono text-foreground">
                        {prefillAccount || existingSubmission?.accountNumber || "-"}
                      </span>
                    </p>
                    <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                      Review the customer details below, then upload the three
                      required Ghana Card images clearly.
                    </p>
                  </div>
                </div>
              </div>
            </div>

            <form
              onSubmit={handleSubmit(onSubmit, onInvalid)}
              noValidate
              data-ocid="reactivation_form.section"
            >
              <div className="space-y-6">
                <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
                  <h2 className="mb-4 flex items-center gap-2 font-display font-semibold text-foreground">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                      1
                    </span>
                    Customer Details
                  </h2>
                  <div className="space-y-6">
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        Identity Details
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                        <div className="sm:col-span-2 space-y-1.5">
                          <Label htmlFor="fullName" className="text-sm font-medium">
                            Full Name <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="fullName"
                            placeholder="Enter your full legal name"
                            {...register("fullName", {
                              required: "Full name is required.",
                              minLength: {
                                value: 2,
                                message: "Name must be at least 2 characters.",
                              },
                            })}
                            data-ocid="reactivation_form.full_name_input"
                            disabled={isSubmitting}
                            aria-describedby={
                              errors.fullName ? "fullName-error" : undefined
                            }
                          />
                          {errors.fullName && (
                            <FieldError message={errors.fullName.message} />
                          )}
                        </div>

                        <div className="space-y-1.5">
                          <Label
                            htmlFor="accountNumber"
                            className="text-sm font-medium"
                          >
                            Account Number <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="accountNumber"
                            placeholder="Enter your account number"
                            {...register("accountNumber", {
                              required: "Account number is required.",
                            })}
                            data-ocid="reactivation_form.account_number_input"
                            disabled={isSubmitting}
                          />
                          {errors.accountNumber && (
                            <FieldError message={errors.accountNumber.message} />
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="border-t border-border pt-6">
                      <p className="text-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
                        Contact Details
                      </p>
                      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4">
                        <div className="space-y-1.5">
                          <Label
                            htmlFor="phoneNumber"
                            className="text-sm font-medium"
                          >
                            Phone Number <span className="text-destructive">*</span>
                          </Label>
                          <Input
                            id="phoneNumber"
                            type="tel"
                            inputMode="numeric"
                            placeholder="e.g. 0241234567"
                            maxLength={10}
                            {...register("phoneNumber", {
                              required: "Phone number is required.",
                              pattern: {
                                value: /^\d{10}$/,
                                message:
                                  "Enter a valid 10-digit Ghana phone number (digits only).",
                              },
                              onChange: (e) => {
                                e.target.value = e.target.value
                                  .replace(/\D/g, "")
                                  .slice(0, 10);
                              },
                            })}
                            data-ocid="reactivation_form.phone_input"
                            disabled={isSubmitting}
                          />
                          <p className="text-xs text-muted-foreground">
                            Ghana number: exactly 10 digits
                          </p>
                          {errors.phoneNumber && (
                            <FieldError message={errors.phoneNumber.message} />
                          )}
                        </div>

                        <div className="sm:col-span-2 space-y-1.5">
                          <Label htmlFor="extraInfo" className="text-sm font-medium">
                            Additional Information{" "}
                            <span className="font-normal text-muted-foreground">
                              (optional)
                            </span>
                          </Label>
                          <Textarea
                            id="extraInfo"
                            placeholder="Any additional details you'd like to share with the bank..."
                            rows={3}
                            {...register("extraInfo")}
                            data-ocid="reactivation_form.extra_info_textarea"
                            disabled={isSubmitting}
                            className="resize-none"
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border border-border bg-card p-4 shadow-sm sm:p-6">
                  <h2 className="mb-1 flex items-center gap-2 font-display font-semibold text-foreground">
                    <span className="flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-bold text-primary">
                      2
                    </span>
                    Ghana Card Documents
                  </h2>
                  <p className="mb-4 ml-8 text-sm text-muted-foreground">
                    Upload clear photos of your Ghana National ID Card. All three
                    images are required.
                  </p>
                  <div className="mb-4 ml-0 flex items-start gap-2 rounded-xl border border-border/70 bg-muted/20 px-3 py-3 text-xs leading-relaxed text-muted-foreground sm:ml-8">
                    <Info className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-primary" />
                    Make sure all edges of the card are visible, the text is clear,
                    and the photo is taken in good lighting without blur.
                  </div>

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 sm:gap-4">
                    <div>
                      <ImageUploadCard
                        label="Ghana Card - Front"
                        guidance="Make sure the full front side is visible and readable."
                        required
                        field={frontImage}
                        onSelect={openCropper("front", "Ghana Card - Front")}
                        onClear={clearImage(setFrontImage, frontImage)}
                        onPreview={() =>
                          openPreview(frontImage.previewUrl, "Ghana Card - Front")
                        }
                        ocidPrefix="reactivation_form.ghana_card_front"
                        disabled={isSubmitting}
                      />
                      {imageErrors.front && (
                        <FieldError message={imageErrors.front} />
                      )}
                    </div>
                    <div>
                      <ImageUploadCard
                        label="Ghana Card - Back"
                        guidance="Upload the full back side clearly with no cut edges."
                        required
                        field={backImage}
                        onSelect={openCropper("back", "Ghana Card - Back")}
                        onClear={clearImage(setBackImage, backImage)}
                        onPreview={() =>
                          openPreview(backImage.previewUrl, "Ghana Card - Back")
                        }
                        ocidPrefix="reactivation_form.ghana_card_back"
                        disabled={isSubmitting}
                      />
                      {imageErrors.back && (
                        <FieldError message={imageErrors.back} />
                      )}
                    </div>
                    <div>
                      <ImageUploadCard
                        label="Selfie with Ghana Card"
                        guidance="Hold the card clearly beside your face so both are visible."
                        required
                        field={selfieImage}
                        onSelect={openCropper("selfie", "Selfie with Ghana Card")}
                        onClear={clearImage(setSelfieImage, selfieImage)}
                        onPreview={() =>
                          openPreview(
                            selfieImage.previewUrl,
                            "Selfie with Ghana Card",
                          )
                        }
                        ocidPrefix="reactivation_form.selfie"
                        disabled={isSubmitting}
                      />
                      {imageErrors.selfie && (
                        <FieldError message={imageErrors.selfie} />
                      )}
                    </div>
                  </div>
                </div>

                <div className="sticky bottom-3 z-10 -mx-2 rounded-2xl border border-border/80 bg-background/92 px-3 py-3 shadow-lg backdrop-blur sm:static sm:z-auto sm:-mx-0 sm:rounded-none sm:border-0 sm:bg-transparent sm:px-0 sm:py-0 sm:shadow-none">
                  <div className="flex flex-col items-center justify-between gap-3 sm:flex-row sm:gap-4">
                  <p className="max-w-sm text-center text-xs text-muted-foreground sm:text-left">
                    By submitting this form, you confirm that the information
                    provided is accurate and the documents are genuine.
                  </p>
                  <Button
                    type="submit"
                    size="lg"
                    disabled={isSubmitting}
                    className="min-w-[180px] w-full gap-2 sm:w-auto"
                    data-ocid="reactivation_form.submit_button"
                  >
                    {isSubmitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        Uploading documents...
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        Submit Reactivation
                      </>
                    )}
                  </Button>
                  </div>
                </div>
              </div>
            </form>
          </div>
        )}
      </section>

      <ImagePreviewModal
        open={previewModal.open}
        onOpenChange={(o) => setPreviewModal((p) => ({ ...p, open: o }))}
        src={previewModal.src}
        alt={previewModal.title}
        title={previewModal.title}
      />

      <Dialog
        open={Boolean(cropState)}
        onOpenChange={(open) => {
          if (!open) closeCropper();
        }}
      >
        <DialogContent
          className="max-h-[92vh] overflow-y-auto sm:max-w-2xl"
          data-ocid="reactivation_form.crop_dialog"
        >
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Crop className="h-5 w-5 text-primary" />
              Crop {cropState?.label}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-5">
            <p className="text-sm leading-relaxed text-muted-foreground">
              Drag across the image to draw the crop area. You can drag the box
              to move it or pull the corner handles to adjust it before
              attaching.
            </p>

            <div className="rounded-2xl border border-border bg-muted/20 p-3 sm:p-4">
              <div className="flex justify-between gap-3 pb-3 text-xs text-muted-foreground">
                <span>Drag to select</span>
                <button
                  type="button"
                  className="font-medium text-primary hover:underline"
                  onClick={() => setCropRect(null)}
                >
                  Reset selection
                </button>
              </div>
              <div className="max-h-[56vh] overflow-auto rounded-xl border border-border bg-black/90 p-2 sm:max-h-[62vh] sm:p-3">
                <div
                  ref={cropCanvasRef}
                  className="relative mx-auto w-fit cursor-crosshair select-none"
                  onPointerDown={handleCropCanvasPointerDown}
                >
                  {cropState && (
                    <img
                      ref={cropImageRef}
                      src={cropState.sourceUrl}
                      alt={`Crop ${cropState.label}`}
                      className="block max-h-[48vh] max-w-full rounded-lg sm:max-h-[54vh]"
                      draggable={false}
                      onLoad={(event) => {
                        setCropImageSize({
                          naturalWidth: event.currentTarget.naturalWidth,
                          naturalHeight: event.currentTarget.naturalHeight,
                          displayWidth: event.currentTarget.clientWidth,
                          displayHeight: event.currentTarget.clientHeight,
                        });
                      }}
                    />
                  )}

                  {cropRect && cropRect.width > 5 && cropRect.height > 5 && (
                    <>
                      <div
                        className="pointer-events-none absolute inset-0 bg-black/45"
                        style={{
                          clipPath: `polygon(0% 0%, 0% 100%, ${cropRect.x}px 100%, ${cropRect.x}px ${cropRect.y}px, ${cropRect.x + cropRect.width}px ${cropRect.y}px, ${cropRect.x + cropRect.width}px ${cropRect.y + cropRect.height}px, ${cropRect.x}px ${cropRect.y + cropRect.height}px, ${cropRect.x}px 100%, 100% 100%, 100% 0%)`,
                        }}
                      />
                      <div
                        className="absolute border-2 border-primary shadow-[0_0_0_999px_rgba(0,0,0,0.05)]"
                        style={{
                          left: cropRect.x,
                          top: cropRect.y,
                          width: cropRect.width,
                          height: cropRect.height,
                        }}
                        onPointerDown={(event) => beginCropMove(event, "move")}
                      >
                        <div className="pointer-events-none absolute inset-0 border border-white/70" />
                        {[
                          { mode: "resize-nw", className: "-left-2 -top-2 cursor-nwse-resize" },
                          { mode: "resize-ne", className: "-right-2 -top-2 cursor-nesw-resize" },
                          { mode: "resize-sw", className: "-bottom-2 -left-2 cursor-nesw-resize" },
                          { mode: "resize-se", className: "-bottom-2 -right-2 cursor-nwse-resize" },
                        ].map((handle) => (
                          <span
                            key={handle.mode}
                            className={`absolute h-5 w-5 rounded-full border-2 border-background bg-primary shadow sm:h-4 sm:w-4 ${handle.className}`}
                            onPointerDown={(event) =>
                              beginCropMove(
                                event,
                                handle.mode as CropDragMode,
                              )
                            }
                          />
                        ))}
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-border bg-muted/20 px-3.5 py-3 text-xs leading-relaxed text-muted-foreground sm:px-4">
              Tip: if you want a different area, drag again on the picture to
              draw a new crop box.
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={closeCropper}
              className="w-full sm:w-auto"
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={applyCrop}
              className="w-full gap-2 sm:w-auto"
              disabled={!cropRect || cropRect.width < 10 || cropRect.height < 10}
            >
              <Crop className="h-4 w-4" />
              Crop and Upload
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </PublicLayout>
  );
}
