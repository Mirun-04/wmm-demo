/**
 * Zero-dependency IndexedDB store for event closure evidence files.
 * Prototype only — delete when Supabase Storage is connected.
 */

const DB_NAME = "wmm-evidence-db";
const DB_VERSION = 1;
const STORE_NAME = "files";

export interface StoredEvidenceRecord {
  key: string;
  blob: Blob;
  name: string;
  type: string;
  savedAt: string;
}

function openEvidenceDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("IndexedDB is not available in this browser."));
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "key" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Failed to open IndexedDB."));
  });
}

export async function saveEvidenceFile(
  key: string,
  blob: Blob,
  name: string,
  type: string
): Promise<void> {
  const db = await openEvidenceDb();
  try {
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readwrite");
      const store = tx.objectStore(STORE_NAME);
      const record: StoredEvidenceRecord = {
        key,
        blob,
        name,
        type: type || blob.type || "application/octet-stream",
        savedAt: new Date().toISOString(),
      };
      store.put(record);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error("Failed to save evidence file."));
    });
  } finally {
    db.close();
  }
}

export async function getEvidenceFile(
  key: string
): Promise<StoredEvidenceRecord | null> {
  const db = await openEvidenceDb();
  try {
    return await new Promise<StoredEvidenceRecord | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(key);
      req.onsuccess = () => resolve((req.result as StoredEvidenceRecord | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error("Failed to read evidence file."));
    });
  } finally {
    db.close();
  }
}

export async function downloadEvidenceFromDb(
  key: string,
  fallbackName: string
): Promise<boolean> {
  const rec = await getEvidenceFile(key);
  if (!rec) return false;
  const url = URL.createObjectURL(rec.blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = rec.name || fallbackName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return true;
}
