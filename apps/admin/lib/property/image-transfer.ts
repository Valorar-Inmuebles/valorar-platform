export type TransferResult = { uploadUrl: string; storageKey: string; publicUrl: string };

export function uploadImageWithProgress(
  signed: TransferResult,
  file: File,
  signal: AbortSignal,
  onProgress: (loaded: number, total: number | null) => void,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    const abort = () => request.abort();
    if (signal.aborted) {
      reject(new DOMException("Carga cancelada", "AbortError"));
      return;
    }
    signal.addEventListener("abort", abort, { once: true });
    request.open("PUT", signed.uploadUrl);
    request.setRequestHeader("Content-Type", file.type);
    request.upload.onprogress = (event) => onProgress(event.loaded, event.lengthComputable ? event.total : null);
    request.onload = () => {
      signal.removeEventListener("abort", abort);
      if (request.status >= 200 && request.status < 300) resolve();
      else reject(new Error("No se pudo transferir la fotografía al almacenamiento."));
    };
    request.onerror = () => {
      signal.removeEventListener("abort", abort);
      reject(new Error("No se pudo conectar con el almacenamiento."));
    };
    request.onabort = () => {
      signal.removeEventListener("abort", abort);
      reject(new DOMException("Carga cancelada", "AbortError"));
    };
    request.send(file);
  });
}
