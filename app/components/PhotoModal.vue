<template>
  <UModal
    v-model:open="open"
    fullscreen
  >
    <template #body>
      <UButton
        icon="i-lucide-chevron-left"
        color="neutral"
        variant="ghost"
        size="xl"
        class="z-100 absolute left-4 md:left-8 xl:left-16 top-[50%] -translate-y-[50%]"
        @click="moveLeft"
      />

      <div
        ref="viewport"
        class="h-full w-full overflow-hidden touch-none"
        :class="isZoomed ? 'cursor-grab' : ''"
        v-bind="zoomHandlers"
      >
        <UnLazyImage
          v-if="photo"
          ref="swipeTarget"
          :key="photo.id"
          :src="`/photo/${photo.album}/${photo.id}/large`"
          :thumbhash="photo.thumbHash"
          :style="`aspect-ratio: ${photo.width}/${photo.height}; opacity: ${opacity}; transform: translate(${translation + offsetX}px, ${offsetY}px) scale(${scale});`"
          class="h-full w-full m-auto object-contain select-none"
          :class="
            isGesturing || isSwiping ? '' : 'transition-transform duration-200'
          "
          :height="photo.height"
          :width="photo.width"
          draggable="false"
        />
      </div>

      <UButton
        icon="i-lucide-chevron-right"
        color="neutral"
        variant="ghost"
        size="xl"
        class="z-100 absolute right-4 md:right-8 xl:right-16 top-[50%] -translate-y-[50%]"
        @click="moveRight"
      />
    </template>

    <template #actions>
      <UFieldGroup
        v-if="photo"
        class="ml-4"
      >
        <UDrawer
          :title="photo.fileName"
          description="Photo details."
          direction="left"
          inset
        >
          <UButton
            icon="i-lucide-info"
            color="neutral"
            variant="subtle"
          >
            Info
          </UButton>

          <template #content>
            <div class="flex flex-col w-96 my-8 mx-4 gap-4 h-auto">
              <UPageFeature
                :title="dateTitle"
                :description="dateDescription"
                icon="i-lucide-calendar"
              />
              <UPageFeature
                :title="photo.fileName"
                :description="fileDescription"
                icon="i-lucide-image"
              />
              <UPageFeature
                v-if="photo.cameraMake || photo.cameraModel"
                :title="`${photo.cameraMake ?? ''} ${photo.cameraModel ?? ''}`"
                :description="cameraDescription"
                icon="i-lucide-aperture"
              />
              <UPageFeature
                v-if="photo.flash"
                :title="photo.flash.split(', ')[0]"
                :description="photo.flash.split(', ')[1]"
                icon="i-lucide-lightbulb"
              />
              <UPageFeature
                v-if="photo.software"
                :title="photo.software"
                icon="i-lucide-monitor"
              />
              <UPageFeature
                v-if="photo.copyright"
                :title="photo.copyright"
                icon="i-lucide-copyright"
              />
            </div>
          </template>
        </UDrawer>
        <UButton
          :to="`/photo/${photo.album}/${photo.id}/original`"
          icon="i-lucide-download"
          color="neutral"
          variant="subtle"
          :download="photo.fileName"
          external
        >
          Download
        </UButton>
        <ClientOnly>
          <UButton
            v-if="shareUrl"
            icon="i-lucide-share-2"
            color="neutral"
            variant="subtle"
            @click="sharePhoto"
          >
            Share
          </UButton>
        </ClientOnly>
        <UButton
          v-if="loggedIn"
          icon="i-lucide-heart"
          :color="isFavorite(photo.id) ? 'error' : 'neutral'"
          variant="subtle"
          @click="toggleFavorite"
        >
          {{ isFavorite(photo.id) ? "Favorited" : "Favorite" }}
        </UButton>
      </UFieldGroup>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import dayjs from "dayjs";
import utc from "dayjs/plugin/utc.js";

import type { photo as Photo } from "~~/server/database/schema";
import type { SerializeObject } from "nitropack";

dayjs.extend(utc);

const open = ref(false);
const photo =
  defineModel<SerializeObject<Omit<typeof Photo.$inferSelect, "location">>>();
const props = defineProps<{ shareUrl?: string }>();
const emit = defineEmits<{ moveLeft: []; moveRight: [] }>();

const { loggedIn } = useUserSession();
const { isFavorite, toggle } = useFavorites();

const toggleFavorite = () => {
  if (!photo.value) return;
  toggle(photo.value.id);
};

const toast = useToast();
const { share, isSupported: shareSupported } = useShare();
const { copy } = useClipboard({ legacy: true });
const sharePhoto = async () => {
  if (!props.shareUrl) return;

  const url = new URL(props.shareUrl, location.origin).href;
  if (shareSupported.value) {
    share({ title: photo.value?.fileName ?? "", url });
    return;
  }

  await copy(url);
  toast.add({
    title: "Link copied",
    description: "The link to this photo is on your clipboard.",
    icon: "i-lucide-link",
  });
};

// A photo that's already set on mount comes from a deep link.
onMounted(() => {
  open.value = !!photo.value;
});

watch(open, (isOpen) => {
  if (!isOpen) {
    photo.value = undefined;
  }
});

watch(photo, (photo) => {
  open.value = !!photo;
});

const moveLeft = () => {
  if (!photo.value) return;
  emit("moveLeft");
};

const moveRight = () => {
  if (!photo.value) return;
  emit("moveRight");
};

onKeyStroke("ArrowLeft", () => moveLeft());
onKeyStroke("ArrowRight", () => moveRight());

const viewport = useTemplateRef<HTMLElement>("viewport");
const {
  scale,
  offsetX,
  offsetY,
  isZoomed,
  isGesturing,
  reset: resetZoom,
  handlers: zoomHandlers,
} = useImageZoom(viewport, {
  aspectRatio: () => (photo.value ? photo.value.width / photo.value.height : 1),
});

watch(() => photo.value?.id, resetZoom);

const swipeTarget = useTemplateRef<EventTarget>("swipeTarget");
const { isSwiping, lengthX } = useSwipe(swipeTarget, {
  passive: false,
  onSwipeEnd(e: TouchEvent, direction) {
    if (isZoomed.value) return;
    if (direction == "left") moveRight();
    if (direction == "right") moveLeft();
  },
});

const opacity = computed(() => {
  if (!isSwiping.value || isZoomed.value) return 1;
  const MAX_DIST = 100;
  const MIN_OPACITY = 0.2;

  const offset = Math.abs(lengthX.value);
  const dist = 1 - Math.min(offset / MAX_DIST, 1);
  return dist * (1 - MIN_OPACITY) + MIN_OPACITY;
});

const translation = computed(() => {
  if (!isSwiping.value || isZoomed.value) return 0;
  const SCALE = 0.05;
  const MAX_DIST = 10;

  return Math.max(Math.min(-lengthX.value * SCALE, MAX_DIST), -MAX_DIST);
});

const captured = computed(() => {
  if (!photo.value) {
    return undefined;
  }

  return dayjs(photo.value.dateTime).utcOffset(photo.value.offsetTime);
});

const dateTitle = computed(
  () => captured.value?.format("D MMM YYYY") ?? "Unknown",
);

const dateDescription = computed(
  () => captured.value?.format("ddd HH:mm:ss [GMT]Z") ?? "",
);

const fileDescription = computed(() => {
  if (!photo.value) return "Unknown";
  let description = "";

  description += Math.max(
    Math.round((photo.value.width * photo.value.height) / (1024 * 1024)),
    1,
  );
  description += " MP ";

  description += photo.value.width;
  description += "x";
  description += photo.value.height;
  description += " ";

  description += useDataSize(photo.value.size);
  description += " ";

  return description;
});

const cameraDescription = computed(() => {
  if (!photo.value) return "Unknown";
  let description = "";

  if (photo.value.lens) {
    description += photo.value.lens;
    description += " ";
  }

  if (photo.value.fNumber) {
    description += photo.value.fNumber;
    description += " ";
  }

  if (photo.value.exposureTime) {
    description += photo.value.exposureTime;
    description += "s ";
  }

  if (photo.value.focalLength) {
    description += photo.value.focalLength;
    description += " ";
  }

  if (photo.value.iso) {
    description += "ISO ";
    description += photo.value.iso;
    description += " ";
  }

  return description;
});
</script>
