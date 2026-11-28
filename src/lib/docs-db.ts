import { isApiMode } from "./mode";
import { api } from "@/services/api";
// IndexedDB storage for document blobs (browser only).
const DB = "importfux-docs"; const STORE = "files";

function open(): Promise<IDBDatabase> {
  return new Promise((res, rej) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
  });
}
async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((res, rej) => { const r = fn(db.transaction(STORE, mode).objectStore(STORE)); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
}
// Server mode: blobs go to the private document storage of the own backend (authorised download only).
export const putDoc = async (id: string, blob: Blob): Promise<unknown> => (isApiMode() ? api.uploadDoc(id, blob) : tx("readwrite", (s) => s.put(blob, id)));
export const getDoc = async (id: string): Promise<Blob | undefined> => (isApiMode() ? api.downloadDoc(id) : tx<Blob | undefined>("readonly", (s) => s.get(id)));
export const deleteDoc = async (id: string): Promise<unknown> => (isApiMode() ? api.deleteDoc(id) : tx("readwrite", (s) => s.delete(id)));

export async function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((res, rej) => { const fr = new FileReader(); fr.onload = () => res(String(fr.result)); fr.onerror = () => rej(fr.error); fr.readAsDataURL(b); });
}
export async function dataUrlToBlob(u: string): Promise<Blob> { return (await fetch(u)).blob(); }
