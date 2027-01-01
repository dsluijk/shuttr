<template>
  <div class="bg-elevated/50 space-y-2 rounded-lg p-2">
    <div class="flex items-center justify-between gap-2 px-2 pt-1">
      <span class="text-sm font-medium">{{ title }}</span>

      <div class="flex gap-1">
        <UButton
          v-if="retryableFailed > 0"
          :label="`Retry failed (${retryableFailed})`"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="retryFailed"
        />
        <UButton
          v-if="counts.queued + counts.uploading > 0"
          label="Cancel"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="cancelAll"
        />
        <UButton
          v-if="!active"
          label="Clear"
          icon="i-lucide-list-x"
          color="neutral"
          variant="ghost"
          size="xs"
          @click="clearFinished"
        />
      </div>
    </div>

    <UProgress
      v-if="active"
      :modelValue="progress"
      size="sm"
      class="px-2"
    />

    <div class="max-h-64 overflow-y-auto">
      <div
        v-for="entry of entries"
        :key="entry.id"
        class="flex items-center gap-3 rounded-md px-2 py-1.5"
      >
        <UIcon
          :name="statusIcons[entry.status].icon"
          class="size-5 shrink-0"
          :class="statusIcons[entry.status].class"
        />

        <div class="min-w-0 flex-1">
          <div class="flex items-baseline justify-between gap-2 text-sm">
            <span class="truncate">{{ entry.file.name }}</span>
            <span class="text-muted shrink-0 text-xs">
              {{ statusLabel(entry) }}
            </span>
          </div>

          <UProgress
            v-if="entry.status === 'uploading' || entry.status === 'processing'"
            :modelValue="
              entry.status === 'processing'
                ? null
                : (entry.loaded / entry.file.size) * 100
            "
            size="xs"
            class="mt-1"
          />
          <p
            v-else-if="entry.error"
            class="truncate text-xs"
            :class="entry.status === 'failed' ? 'text-error' : 'text-muted'"
          >
            {{ entry.error }}
          </p>
        </div>

        <UButton
          v-if="entry.status === 'failed' && entry.retryable"
          icon="i-lucide-rotate-ccw"
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-label="`Retry uploading ${entry.file.name}`"
          @click="retry(entry.id)"
        />
        <UButton
          v-if="entry.status === 'queued' || entry.status === 'uploading'"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-label="`Cancel uploading ${entry.file.name}`"
          @click="cancel(entry.id)"
        />
        <UButton
          v-else-if="entry.status === 'failed' || entry.status === 'skipped'"
          icon="i-lucide-x"
          color="neutral"
          variant="ghost"
          size="xs"
          :aria-label="`Dismiss ${entry.file.name}`"
          @click="dismiss(entry.id)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import type {
  PhotoUploads,
  UploadEntry,
  UploadStatus,
} from "~/composables/usePhotoUploads";

const props = defineProps<{
  uploads: PhotoUploads;
}>();

const {
  entries,
  counts,
  active,
  progress,
  retryableFailed,
  retry,
  retryFailed,
  cancel,
  cancelAll,
  dismiss,
  clearFinished,
} = props.uploads;

const statusIcons: Record<UploadStatus, { icon: string; class?: string }> = {
  queued: { icon: "i-lucide-clock", class: "text-muted" },
  uploading: { icon: "i-lucide-loader-circle", class: "animate-spin" },
  processing: { icon: "i-lucide-loader-circle", class: "animate-spin" },
  done: { icon: "i-lucide-circle-check", class: "text-success" },
  skipped: { icon: "i-lucide-circle-minus", class: "text-muted" },
  failed: { icon: "i-lucide-circle-alert", class: "text-error" },
};

const statusLabel = (entry: UploadEntry) => {
  const size = useDataSize(entry.file.size);

  switch (entry.status) {
    case "uploading":
      return `${Math.round((entry.loaded / entry.file.size) * 100)}% of ${size}`;
    case "processing":
      return "Processing";
    case "skipped":
      return "Skipped";
    case "failed":
      return "Failed";
    default:
      return size;
  }
};

const title = computed(() => {
  const { queued, uploading, processing, done, skipped, failed } = counts.value;

  if (active.value) {
    const total = queued + uploading + processing + done;
    return `Uploading ${done} of ${total}`;
  }

  return [
    done > 0 && `${done} uploaded`,
    failed > 0 && `${failed} failed`,
    skipped > 0 && `${skipped} skipped`,
  ]
    .filter(Boolean)
    .join(" · ");
});
</script>
