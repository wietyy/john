const STORAGE_WRITE_FAILED_MESSAGE =
  "Your browser storage is full, so that change could not be saved. Free up space or export a backup first.";

let hasShownStorageWriteWarning = false;

export function writeStorageValue(storageKey: string, value: string): boolean {
  try {
    localStorage.setItem(storageKey, value);
    return true;
  } catch (error) {
    console.error(`Failed to write "${storageKey}" to localStorage:`, error);

    if (!hasShownStorageWriteWarning) {
      hasShownStorageWriteWarning = true;
      window.alert(STORAGE_WRITE_FAILED_MESSAGE);
    }

    return false;
  }
}
