export type PublicationStatus = "DRAFT" | "PENDING_APPROVAL" | "PUBLISHED";

export type FoodSectionKey =
  | "BREAKFAST"
  | "LUNCH_AMISH"
  | "LUNCH_VEG"
  | "AFTERNOON_SNACKS";

export type GameCategory = "CHILDREN" | "ADULT" | "FAMILY";

export type ActivityType =
  | "CULTURAL"
  | "PHOTO_BOOTH"
  | "KIDS_CORNER"
  | "OPEN_MIC"
  | "LUCKY_DRAW"
  | "SPECIAL_AWARD";

export type ActivityIconKey =
  | "trophy"
  | "music"
  | "gift"
  | "zap"
  | "sparkles"
  | "target"
  | "award"
  | "dumbbell"
  | "flag"
  | "help"
  | "heart"
  | "users"
  | "smile"
  | "camera"
  | "palette"
  | "mic"
  | "ticket";

export interface FoodMenuSection {
  id: string;
  event_id: string;
  section_key: FoodSectionKey;
  title_bn: string;
  subtitle_bn: string;
  approval_status: PublicationStatus;
  pending_note_bn: string;
  display_order: number;
  updated_at: string;
}

export interface FoodMenuItem {
  id: string;
  event_id: string;
  section_key: FoodSectionKey;
  name_bn: string;
  description_bn: string;
  image_url: string | null;
  publication_status: PublicationStatus;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface PicnicGame {
  id: string;
  event_id: string;
  category: GameCategory;
  name_bn: string;
  icon_key: ActivityIconKey;
  image_url: string | null;
  description_bn: string;
  age_category_bn: string;
  rules_bn: string;
  participant_limit: number | null;
  scheduled_time_bn: string;
  prize_info_bn: string;
  publication_status: PublicationStatus;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface LuckyDrawWinnerEntry {
  id: string;
  prize_bn: string;
  ticket_serial: string;
  winner_name_bn: string;
  ticket_type_bn: string;
  drawn_at: string;
}

export interface ActivityConfigJson {
  prize_categories?: string[];
  eligible_ticket_types_bn?: string;
  prize_distribution_note_bn?: string;
  winners?: LuckyDrawWinnerEntry[];
}

export interface EntertainmentActivity {
  id: string;
  event_id: string;
  activity_type: ActivityType;
  title_bn: string;
  subtitle_bn: string;
  description_bn: string;
  highlights_bn: string[];
  icon_key: ActivityIconKey;
  image_url: string | null;
  scheduled_time_bn: string;
  config_json: ActivityConfigJson;
  is_optional: boolean;
  publication_status: PublicationStatus;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface EventScheduleItem {
  id: string;
  event_id: string;
  title_bn: string;
  start_time_label: string;
  end_time_label: string;
  time_range_display: string;
  description_bn: string;
  publication_status: PublicationStatus;
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface HydratedFoodSection extends FoodMenuSection {
  items: FoodMenuItem[];
}

export interface PublicFoodActivitiesData {
  food_sections: HydratedFoodSection[];
  games: PicnicGame[];
  activities: EntertainmentActivity[];
  schedule: EventScheduleItem[];
  source: "supabase" | "mock";
}

export interface AdminFoodActivitiesData {
  food_sections: FoodMenuSection[];
  food_items: FoodMenuItem[];
  games: PicnicGame[];
  activities: EntertainmentActivity[];
  schedule: EventScheduleItem[];
  source: "supabase" | "mock";
}
