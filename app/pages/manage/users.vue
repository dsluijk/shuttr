<template>
  <div>
    <UPageHeader
      title="Users"
      description="View and manage all registered users."
      icon="i-lucide-users"
    />

    <UPageBody v-if="data !== undefined && providerData !== undefined">
      <UPageCard
        variant="subtle"
        class="overflow-x-auto"
        :ui="{
          container: 'p-0 sm:p-0',
        }"
      >
        <UTable
          :data="data"
          :columns="columns"
          :loading="status === 'pending'"
        >
          <template #role-cell="{ row }">
            <UBadge
              v-bind="roleProps[row.getValue('role') as keyof typeof roleProps]"
              class="capitalize"
              variant="subtle"
            >
              {{ row.getValue("role") }}
            </UBadge>
          </template>

          <template #providers-cell="{ row }">
            <UTooltip
              v-for="provider of mapProviders(row)"
              :key="provider.id"
              :text="provider.providerData?.displayName"
              :delayDuration="0"
              class="size-4 mr-2"
            >
              <UIcon
                :name="`i-simple-icons-${
                  providerData[
                    provider['provider'] as keyof typeof providerData
                  ].icon
                }`"
              />
            </UTooltip>
          </template>

          <template #actions-cell="{ row }">
            <UModal
              v-if="canManage(row.original)"
              title="Are you sure?"
              :ui="{ footer: 'justify-end' }"
            >
              <UButton
                icon="i-lucide-trash"
                color="error"
                variant="soft"
                size="sm"
              >
                Delete
              </UButton>

              <template #body>
                Do you really want to delete the user "{{ row.original.name }}"?
                Their favorites are removed as well. They can still sign in
                again, which creates a new account.
              </template>

              <template #footer="{ close }">
                <UFieldGroup>
                  <UButton
                    label="Delete"
                    color="error"
                    variant="soft"
                    @click="() => deleteUser(row.original, close)"
                  />
                  <UButton
                    label="Cancel"
                    color="neutral"
                    variant="soft"
                    @click="close"
                  />
                </UFieldGroup>
              </template>
            </UModal>
          </template>
        </UTable>
      </UPageCard>
    </UPageBody>
  </div>
</template>

<script setup lang="ts">
import type { TableColumn, TableRow } from "@nuxt/ui";
import type { FetchError } from "ofetch";

import { listUsers } from "~~/shared/utils/abilities";

useSeoMeta({
  title: "Manage Users",
  ogTitle: "Manage Users",
  description: "Manage photo gallery users",
  ogDescription: "Manage photo gallery users",
});

await authorize(listUsers);

const toast = useToast();
const { user: sessionUser } = useUserSession();

const { data, status } = await useFetch("/api/users");
const { data: providerData } = await useFetch("/api/auth");
type UserData = NonNullable<typeof data.value>[number];

const roleProps = {
  guest: { color: "info" } as const,
  publisher: { color: "warning" } as const,
  admin: { color: "error" } as const,
} as const;

// Mirrors the `manageUser` ability: admins can delete everyone but themselves.
const canManage = (user: UserData) => user.id !== sessionUser.value?.id;

const columns: TableColumn<UserData>[] = [
  {
    accessorKey: "name",
    header: "Name",
  },
  {
    accessorKey: "email",
    header: "Email",
  },
  {
    accessorKey: "role",
    header: "Role",
  },
  {
    accessorKey: "providers",
    header: "Providers",
  },
  {
    id: "actions",
    header: "Actions",
  },
];

const mapProviders = (row: TableRow<UserData>) => {
  const providers = row.getValue("providers") as UserData["providers"];
  return providers
    .map((provider) => ({
      ...provider,
      providerData: providerData.value && providerData.value[provider.provider],
    }))
    .filter((provider) => provider.providerData?.active);
};

const deleteUser = async (user: UserData, close: () => void) => {
  try {
    await useRequestFetch()(`/api/users/${user.id}`, {
      method: "DELETE",
    });
  } catch (error) {
    console.error(error);
    toast.add({
      title: "User not deleted",
      description:
        (error as FetchError)?.data?.message
        ?? "The user could not be deleted.",
      icon: "i-lucide-user-x",
      color: "error",
    });
    return;
  } finally {
    close();
  }

  data.value = data.value?.filter((other) => other.id !== user.id);
  toast.add({
    title: "User deleted",
    description: `The user "${user.name}" has been deleted.`,
    icon: "i-lucide-user-x",
    color: "error",
  });
};
</script>
