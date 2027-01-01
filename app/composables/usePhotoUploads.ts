import pLimit from "p-limit";

import {
  computed,
  onBeforeRouteLeave,
  ref,
  useEventListener,
  watch,
} from "#imports";

export type UploadStatus =
  "queued" | "uploading" | "processing" | "done" | "skipped" | "failed";

export type UploadEntry = {
  id: number;
  file: File;
  status: UploadStatus;
  loaded: number;
  error?: string;
  retryable: boolean;
};

export type UploadSummary = {
  done: number;
  failed: number;
  skipped: number;
};

type PhotoUploadsOptions<T> = {
  url: () => string;
  onUploaded: (photo: T) => void;
  onSettled?: (summary: UploadSummary) => void;
};

const RETRY_DELAYS = [1000, 3000];
const DONE_LINGER = 2000;
const ACTIVE_STATUSES = new Set<UploadStatus>([
  "queued",
  "uploading",
  "processing",
]);

class UploadError extends Error {
  constructor(
    message: string,
    public status: number,
  ) {
    super(message);
  }
}

// Network errors (status 0), timeouts, rate limits and server errors may pass
// on a second try; other client errors won't.
const isRetryable = (status: number) =>
  status === 0 || status === 408 || status === 429 || status >= 500;

const isJpeg = (file: File) =>
  file.type
    ? file.type === "image/jpeg" || file.type === "image/jpg"
    : /\.jpe?g$/i.test(file.name);

const isSameFile = (a: File, b: File) =>
  a.name === b.name && a.size === b.size && a.lastModified === b.lastModified;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export const usePhotoUploads = <T>({
  url,
  onUploaded,
  onSettled,
}: PhotoUploadsOptions<T>) => {
  const limit = pLimit(2);
  const entries = ref<UploadEntry[]>([]);
  const requests = new Map<number, XMLHttpRequest>();
  let nextId = 0;
  // The last outcome of each file in the current batch, for `onSettled`.
  const outcomes = new Map<number, keyof UploadSummary>();
  let cleanup: ReturnType<typeof setTimeout> | undefined;

  const find = (id: number) => entries.value.find((entry) => entry.id === id);
  const remove = (id: number) => {
    entries.value = entries.value.filter((entry) => entry.id !== id);
  };

  const counts = computed(() => {
    const counts: Record<UploadStatus, number> = {
      queued: 0,
      uploading: 0,
      processing: 0,
      done: 0,
      skipped: 0,
      failed: 0,
    };
    for (const entry of entries.value) counts[entry.status]++;

    return counts;
  });

  const active = computed(() =>
    entries.value.some((entry) => ACTIVE_STATUSES.has(entry.status)),
  );

  const retryableFailed = computed(
    () =>
      entries.value.filter(
        (entry) => entry.status === "failed" && entry.retryable,
      ).length,
  );

  // Failed and skipped files aren't part of the progress, so a failure doesn't
  // leave the bar stuck short of 100%.
  const progress = computed(() => {
    let total = 0;
    let loaded = 0;
    for (const entry of entries.value) {
      if (entry.status === "failed" || entry.status === "skipped") continue;

      total += entry.file.size;
      loaded += entry.loaded;
    }

    return total === 0 ? 0 : (loaded / total) * 100;
  });

  const send = (entry: UploadEntry) =>
    new Promise<T>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      const query = new URLSearchParams({ filename: entry.file.name });

      requests.set(entry.id, xhr);
      xhr.open("POST", `${url()}?${query}`);
      xhr.responseType = "json";
      xhr.setRequestHeader(
        "content-type",
        entry.file.type || "application/octet-stream",
      );

      xhr.upload.onprogress = (event) => {
        entry.loaded = Math.min(event.loaded, entry.file.size);
      };
      // The server still has to decode and store the photo after this.
      xhr.upload.onload = () => {
        entry.loaded = entry.file.size;
        entry.status = "processing";
      };

      xhr.onload = () => {
        if (xhr.status >= 200 && xhr.status < 300) {
          resolve(xhr.response as T);
          return;
        }

        const reason =
          xhr.response?.statusMessage
          || xhr.response?.message
          || xhr.statusText
          || `Request failed with status ${xhr.status}`;
        reject(new UploadError(reason, xhr.status));
      };
      xhr.onerror = () => reject(new UploadError("Network error", 0));
      xhr.onabort = () => reject(new UploadError("Cancelled", 0));
      xhr.onloadend = () => requests.delete(entry.id);

      xhr.send(entry.file);
    });

  const fail = (entry: UploadEntry, error: string, retryable: boolean) => {
    entry.status = "failed";
    entry.error = error;
    entry.retryable = retryable;
  };

  const run = async (id: number) => {
    for (let attempt = 0; ; attempt++) {
      // Cancelled entries are removed from the list.
      const entry = find(id);
      if (!entry) return;

      entry.status = "uploading";
      entry.loaded = 0;

      try {
        const photo = await send(entry);
        if (!find(id)) return;

        entry.status = "done";
        entry.error = undefined;
        outcomes.set(id, "done");
        onUploaded(photo);
        return;
      } catch (e) {
        if (!find(id)) return;

        const error =
          e instanceof UploadError ? e : new UploadError(String(e), 0);
        entry.loaded = 0;

        if (error.status === 409) {
          entry.status = "skipped";
          entry.error = error.message;
          outcomes.set(id, "skipped");
          return;
        }

        const retryable = isRetryable(error.status);
        const delay = RETRY_DELAYS[attempt];
        if (retryable && delay !== undefined) {
          entry.status = "queued";
          entry.error = `${error.message}, retrying..`;
          await sleep(delay);
          continue;
        }

        fail(entry, error.message, retryable);
        outcomes.set(id, "failed");
        return;
      }
    }
  };

  const enqueue = (entry: UploadEntry) => {
    entry.status = "queued";
    entry.loaded = 0;
    entry.error = undefined;
    outcomes.delete(entry.id);
    limit(() => run(entry.id));
  };

  const add = (files: File[]) => {
    for (const file of files) {
      const existing = entries.value.find((entry) =>
        isSameFile(entry.file, file),
      );
      if (existing && ACTIVE_STATUSES.has(existing.status)) continue;
      if (existing) remove(existing.id);

      entries.value.push({
        id: nextId++,
        file,
        status: "queued",
        loaded: 0,
        retryable: false,
      });
      const entry = entries.value.at(-1)!;

      if (!isJpeg(file)) {
        fail(entry, "Only JPG photos are supported", false);
      } else if (file.size === 0) {
        fail(entry, "The file is empty", false);
      } else if (file.size > MAX_PHOTO_SIZE) {
        fail(entry, `Larger than ${useDataSize(MAX_PHOTO_SIZE)}`, false);
      } else {
        enqueue(entry);
      }
    }
  };

  const retry = (id: number) => {
    const entry = find(id);
    if (entry?.status === "failed" && entry.retryable) enqueue(entry);
  };

  const retryFailed = () => {
    for (const entry of entries.value) retry(entry.id);
  };

  // Only queued and uploading files can be cancelled: once the upload is sent,
  // the server finishes processing it regardless.
  const cancel = (id: number) => {
    const entry = find(id);
    if (entry?.status !== "queued" && entry?.status !== "uploading") return;

    remove(id);
    requests.get(id)?.abort();
  };

  const cancelAll = () => {
    for (const entry of entries.value) cancel(entry.id);
  };

  const dismiss = (id: number) => {
    const entry = find(id);
    if (entry && !ACTIVE_STATUSES.has(entry.status)) remove(id);
  };

  const clearFinished = () => {
    entries.value = entries.value.filter((entry) =>
      ACTIVE_STATUSES.has(entry.status),
    );
  };

  watch(active, (isActive) => {
    clearTimeout(cleanup);

    if (isActive) {
      outcomes.clear();
      return;
    }

    const summary: UploadSummary = { done: 0, failed: 0, skipped: 0 };
    for (const outcome of outcomes.values()) summary[outcome]++;
    onSettled?.(summary);
    cleanup = setTimeout(() => {
      entries.value = entries.value.filter((entry) => entry.status !== "done");
    }, DONE_LINGER);
  });

  useEventListener("beforeunload", (event: BeforeUnloadEvent) => {
    if (active.value) event.preventDefault();
  });

  onBeforeRouteLeave(() => {
    if (!active.value) return true;
    if (!window.confirm("Uploads are still running. Leave and cancel them?")) {
      return false;
    }

    cancelAll();
    return true;
  });

  return {
    entries,
    counts,
    active,
    progress,
    retryableFailed,
    add,
    retry,
    retryFailed,
    cancel,
    cancelAll,
    dismiss,
    clearFinished,
  };
};

export type PhotoUploads = ReturnType<typeof usePhotoUploads>;
