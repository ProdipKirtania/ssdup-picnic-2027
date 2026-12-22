import { DEFAULT_EVENT_ID } from "@/lib/mock/default-data";
import type { BuildingOption } from "@/types/picnic";

export function createDefaultBuildingsSeed(): BuildingOption[] {
  const now = new Date().toISOString();
  return [
    {
      id: "bld-shantiniketan",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "শান্তিনিকেতন",
      is_other: false,
      is_active: true,
      display_order: 1,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-greenhouse",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "গ্রীন হাউস",
      is_other: false,
      is_active: true,
      display_order: 2,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-matrichaya",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "মাতৃছায়া",
      is_other: false,
      is_active: true,
      display_order: 3,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-anandabhaban",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "আনন্দ-ভবন",
      is_other: false,
      is_active: true,
      display_order: 4,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-gitabhaban",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "গীতা ভবন",
      is_other: false,
      is_active: true,
      display_order: 5,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-srutibhaban",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "শ্রুতি ভবন",
      is_other: false,
      is_active: true,
      display_order: 6,
      created_at: now,
      updated_at: now,
    },
    {
      id: "bld-other",
      event_id: DEFAULT_EVENT_ID,
      name_bn: "অন্যান্য",
      is_other: true,
      is_active: true,
      display_order: 99,
      created_at: now,
      updated_at: now,
    },
  ];
}
