/**
 * Browser file-save helper. Kept out of `domain/` so the domain layer stays pure
 * and DOM-free, and so every "save a file" path in the app behaves the same.
 */
export function downloadBlob(data: BlobPart, filename: string, type: string): void {
  const url = URL.createObjectURL(new Blob([data], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadText(text: string, filename: string, type: string): void {
  downloadBlob(text, filename, type);
}
