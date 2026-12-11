/**
 * Saves a file the app was handed, such as a section's CSV (T2.20), as the
 * browser's own download: on an iPhone, Safari's, which offers it to Files.
 * The address made for it is let go once the download has had time to begin.
 */
export function saveFile(file: Blob, name: string) {
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  link.rel = "noopener";
  link.hidden = true;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
