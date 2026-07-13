// @ts-check

import { migrateState } from "./model.js";

const DATABASE_NAME = "tabnotes";
const DATABASE_VERSION = 1;
const STORE_NAME = "key-value";
const STATE_KEY = "state";
const HANDLE_KEY = "live-tsv-handle";

/** @returns {Promise<IDBDatabase>} */
const openDatabase = () =>
  new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () =>
      request.result.createObjectStore(STORE_NAME);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function request(method, key, value) {
  const database = await openDatabase();
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(
      STORE_NAME,
      method === "get" ? "readonly" : "readwrite",
    );
    const operation =
      method === "get"
        ? transaction.objectStore(STORE_NAME).get(key)
        : transaction.objectStore(STORE_NAME).put(value, key);
    operation.onsuccess = () => resolve(operation.result);
    operation.onerror = () => reject(operation.error);
    transaction.oncomplete = () => database.close();
    transaction.onabort = () => reject(transaction.error);
  });
}

export async function loadState() {
  const state = migrateState(await request("get", STATE_KEY));
  const small = await globalThis.chrome?.storage?.local?.get?.([
    "view",
    "columns",
  ]);
  return applySmallSettings(state, small);
}

export function applySmallSettings(state, small) {
  if (small?.view) state.settings.view = small.view;
  if (small?.columns) state.settings.columns = small.columns;
  return migrateState(state);
}

export async function saveState(state) {
  await request("put", STATE_KEY, state);
  await globalThis.chrome?.storage?.local?.set?.({
    view: state.settings?.view,
    columns: state.settings?.columns,
  });
}

export const loadLiveTsvHandle = () => request("get", HANDLE_KEY);
export const saveLiveTsvHandle = (handle) => request("put", HANDLE_KEY, handle);
