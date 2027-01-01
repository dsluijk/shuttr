<template>
  <UModal
    v-model:open="modalOpen"
    :title="label ? 'Edit Label' : 'Add Label'"
    :description="label ? 'Change an existing label.' : 'Create a new label.'"
  >
    <slot>
      <UButton
        color="primary"
        variant="subtle"
        icon="i-lucide-plus"
        block
      >
        Add Label
      </UButton>
    </slot>

    <template #body>
      <UForm
        ref="form"
        :schema="schema"
        :state="state"
        class="space-y-4"
        @submit="saveLabel"
      >
        <UFormField
          label="Title"
          name="title"
          required
        >
          <UInput
            v-model="state.title"
            placeholder="Beach"
            variant="soft"
            size="lg"
            class="w-full"
            :maxlength="24"
          />
        </UFormField>

        <UFormField
          label="Style"
          name="style"
          required
        >
          <USelect
            v-model="state.style"
            :items="styleOptions"
            variant="soft"
            size="lg"
            class="w-full"
          />
        </UFormField>

        <UFormField
          label="Icon"
          name="icon"
        >
          <InputIcon
            v-model="state.icon"
            clearable
          />
        </UFormField>

        <UFormField
          label="Color"
          name="color"
        >
          <InputColor v-model="state.color" />
        </UFormField>

        <UButton
          type="submit"
          block
        >
          Submit
        </UButton>

        <USeparator label="Preview" />

        <div class="flex justify-center">
          <Label
            :model="state"
            size="lg"
          >
            {{ state.title || "Beach" }}
          </Label>
        </div>
      </UForm>
    </template>
  </UModal>
</template>

<script setup lang="ts">
import * as z from "zod";
import type { FetchError } from "ofetch";
import type { FormSubmitEvent } from "@nuxt/ui";
import type { LabelModel } from "~/composables/useLabels";
import { LabelStyle } from "~~/server/database/schema/label";

const props = defineProps<{
  label?: LabelModel;
}>();

const emit = defineEmits<{
  save: [LabelModel];
}>();

const modalOpen = ref(false);
const form = useTemplateRef("form");
const toast = useToast();

const styleOptions = ref([
  { label: "Solid", value: LabelStyle.SOLID },
  { label: "Outline", value: LabelStyle.OUTLINE },
  { label: "Soft", value: LabelStyle.SOFT },
  { label: "Subtle", value: LabelStyle.SUBTLE },
]);

const schema = z.object({
  title: z
    .string("A title is required")
    .min(2, "Must be at least 2 characters")
    .max(24, "Cannot be longer than 24 characters"),
  style: z.enum(LabelStyle),
  icon: z.string().optional(),
  color: readableColorValidator().optional(),
});

type SchemaIn = z.input<typeof schema>;
type SchemaOut = z.output<typeof schema>;

const state = reactive<Partial<SchemaIn>>({
  title: props.label?.title ?? "",
  style: props.label?.style ?? LabelStyle.SOLID,
  icon: props.label?.icon ?? undefined,
  color: props.label?.color ?? undefined,
});

watch(modalOpen, (open) => {
  if (!open) return;

  state.title = props.label?.title ?? "";
  state.style = props.label?.style ?? LabelStyle.SOLID;
  state.icon = props.label?.icon ?? undefined;
  state.color = props.label?.color ?? undefined;
  form.value?.clear();
});

type LabelBody = Omit<SchemaOut, "icon" | "color"> & {
  icon: string | null;
  color: string | null;
};

const createLabel = (body: LabelBody) =>
  useRequestFetch()("/api/labels", { method: "POST", body });

const updateLabel = (id: string, body: LabelBody) =>
  useRequestFetch()(`/api/labels/${id}`, { method: "PATCH", body });

const saveLabel = async (event: FormSubmitEvent<SchemaOut>) => {
  const body = {
    ...event.data,
    icon: event.data.icon ?? null,
    color: event.data.color ?? null,
  };

  let savedLabel: LabelModel | undefined;
  try {
    savedLabel = props.label
      ? await updateLabel(props.label.id, body)
      : await createLabel(body);
  } catch (error) {
    const fetchError = error as FetchError;
    const reason = fetchError?.data?.message;

    if (fetchError?.statusCode === 409) {
      form.value?.setErrors([{ name: "title", message: reason }]);
      return;
    }

    console.error(error);
    toast.add({
      title: "Saving failed",
      description: reason ?? "The label could not be saved.",
      icon: "i-lucide-tag",
      color: "error",
    });
    return;
  }

  if (!savedLabel) return;

  toast.add({
    title: props.label ? "Label updated" : "Label created",
    description: `The label "${savedLabel.title}" has been saved.`,
    icon: "i-lucide-tag",
    color: "success",
  });

  emit("save", savedLabel);
  modalOpen.value = false;
};
</script>
