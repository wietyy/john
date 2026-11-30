import { useEffect, useRef, useState } from "react";
import { writeStorageValue } from "../storage";

export const CUSTOM_ICON_STORAGE_KEY = "customIcon";

const DEFAULT_ICON_URL =
  "https://raw.githubusercontent.com/wietyy/john/main/frontend/src/mike.svg";

const MAX_ICON_FILE_BYTES = 100 * 1024;

const ICON_FIELD_CLASS =
  "w-full rounded bg-app-raised px-2 py-1.5 text-sm text-app-text outline-none focus:ring-1 focus:ring-app-border-strong";

const ICON_LABEL_CLASS =
  "block text-xs uppercase tracking-wide text-app-muted";

const FAVICON_SELECTOR = "link[rel~='icon']";

// Captured once, before any effects run, so resetting restores whatever
// index.html shipped instead of the icon we previously painted over it.
const defaultFaviconHref =
  document.querySelector<HTMLLinkElement>(FAVICON_SELECTOR)?.getAttribute("href") ?? "";

function readCustomIcon(): string {
  const storedIcon = localStorage.getItem(CUSTOM_ICON_STORAGE_KEY);
  const icon = storedIcon ?? "";
  return icon;
}

function isDataUri(icon: string): boolean {
  const startsWithData = icon.startsWith("data:");
  return startsWithData;
}

function findFaviconLink(): HTMLLinkElement {
  const existingLink = document.querySelector<HTMLLinkElement>(FAVICON_SELECTOR);

  if (existingLink) {
    return existingLink;
  }

  const link = document.createElement("link");
  link.rel = "icon";
  document.head.appendChild(link);
  return link;
}

export function CustomIcon() {
  const initialIcon = readCustomIcon();
  const initialDraft = isDataUri(initialIcon) ? "" : initialIcon;

  const [customIcon, setCustomIcon] = useState(initialIcon);
  const [iconDraft, setIconDraft] = useState(initialDraft);
  const [isPickerOpen, setIsPickerOpen] = useState(false);

  const dialogRef = useRef<HTMLDialogElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const faviconLink = findFaviconLink();
    const faviconHref = customIcon || defaultFaviconHref;

    if (faviconHref) {
      faviconLink.setAttribute("href", faviconHref);
      return;
    }

    faviconLink.removeAttribute("href");
  }, [customIcon]);

  useEffect(() => {
    if (isPickerOpen) {
      const dialogElement = dialogRef.current;
      dialogElement?.showModal();
    }
  }, [isPickerOpen]);

  function openPicker(): void {
    setIsPickerOpen(true);
  }

  function closePicker(): void {
    const dialogElement = dialogRef.current;
    dialogElement?.close();
    setIsPickerOpen(false);
  }

  function applyIcon(source: string, nextDraft: string): void {
    const didSave = writeStorageValue(CUSTOM_ICON_STORAGE_KEY, source);

    if (!didSave) {
      return;
    }

    setCustomIcon(source);
    setIconDraft(nextDraft);
  }

  function applyValidatedIcon(source: string, nextDraft: string): void {
    const iconImage = new Image();

    iconImage.onload = () => {
      applyIcon(source, nextDraft);
    };

    iconImage.onerror = () => {
      const alertMessage =
        "That icon could not be loaded. Make sure it points at a valid SVG or image.";
      window.alert(alertMessage);
    };

    iconImage.src = source;
  }

  function commitIconUrl(): void {
    const trimmedUrl = iconDraft.trim();
    setIconDraft(trimmedUrl);

    const hasUrl = trimmedUrl.length > 0;

    if (!hasUrl) {
      return;
    }

    const isUnchanged = trimmedUrl === customIcon;

    if (isUnchanged) {
      return;
    }

    applyValidatedIcon(trimmedUrl, trimmedUrl);
  }

  function resetIcon(): void {
    localStorage.removeItem(CUSTOM_ICON_STORAGE_KEY);
    setCustomIcon("");
    setIconDraft("");
  }

  function browseIconFile(): void {
    fileInputRef.current?.click();
  }

  function handleIconFileChange(event: React.ChangeEvent<HTMLInputElement>): void {
    const input = event.currentTarget;
    const file = input.files?.[0];
    input.value = "";

    if (!file) {
      return;
    }

    const lowerName = file.name.toLowerCase();
    const isSvgType = file.type === "image/svg+xml";
    const isSvgFile = lowerName.endsWith(".svg");

    if (!isSvgType && !isSvgFile) {
      window.alert("Please choose an SVG file.");
      return;
    }

    const isTooLarge = file.size > MAX_ICON_FILE_BYTES;

    if (isTooLarge) {
      window.alert("That SVG is too large. Please keep it under 100 KB.");
      return;
    }

    const reader = new FileReader();

    reader.onload = () => {
      const result = reader.result;
      const isDataUrl = typeof result === "string";

      if (!isDataUrl) {
        return;
      }

      applyValidatedIcon(result, "");
    };

    reader.onerror = () => {
      window.alert("That file could not be read.");
    };

    reader.readAsDataURL(file);
  }

  const activeIcon = customIcon || DEFAULT_ICON_URL;
  const hasCustomIcon = customIcon.length > 0;

  return (
    <>
      <button
        type="button"
        onClick={openPicker}
        title="Custom icon"
        aria-label="Custom icon"
        aria-haspopup="dialog"
        className="shrink-0 rounded p-0.5 transition hover:bg-app-raised"
      >
        <img src={activeIcon} alt="" className="h-6 w-6 object-contain" />
      </button>

      <dialog
        ref={dialogRef}
        onClose={closePicker}
        className="m-auto w-full max-w-md rounded-lg border border-app-border-strong bg-app-dialog p-5 text-app-text backdrop:backdrop-blur-md"
      >
        <div className="flex flex-col gap-3">
          <h2 className="text-lg font-semibold">Custom Icon</h2>

          <p className="text-xs text-app-muted">
            This icon is used in the top-left corner and as the browser tab favicon.
          </p>

          <div className="flex items-center gap-3 rounded border border-app-border bg-app-raised px-3 py-2">
            <img
              src={activeIcon}
              alt="Current icon preview"
              className="h-10 w-10 object-contain"
            />
            <span className="text-xs text-app-muted">
              {hasCustomIcon ? "Custom icon" : "Default icon"}
            </span>
          </div>

          <label className="flex flex-col gap-1">
            <span className={ICON_LABEL_CLASS}>SVG Link</span>
            <input
              type="text"
              value={iconDraft}
              placeholder={DEFAULT_ICON_URL}
              onChange={(event) => setIconDraft(event.target.value)}
              onBlur={commitIconUrl}
              onKeyDown={(event) => {
                if (event.key === "Enter") event.currentTarget.blur();
              }}
              className={ICON_FIELD_CLASS}
            />
          </label>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={browseIconFile}
              className="rounded bg-app-button px-3 py-1 text-sm font-medium text-app-text hover:bg-app-button-hover"
            >
              Upload SVG
            </button>
            <button
              type="button"
              onClick={resetIcon}
              disabled={!hasCustomIcon}
              className="rounded px-3 py-1 text-sm font-medium text-app-text-soft hover:bg-app-raised hover:text-app-text disabled:cursor-not-allowed disabled:text-app-disabled disabled:hover:bg-transparent"
            >
              Reset to default
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept=".svg,image/svg+xml"
              onChange={handleIconFileChange}
              className="hidden"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="text-xs text-app-muted-dim">[ESC] exit</div>
            <button
              type="button"
              onClick={closePicker}
              className="rounded bg-app-button px-3 py-1 text-sm font-medium text-app-text hover:bg-app-button-hover"
            >
              Done
            </button>
          </div>
        </div>
      </dialog>
    </>
  );
}
