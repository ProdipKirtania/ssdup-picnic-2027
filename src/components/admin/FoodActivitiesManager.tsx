"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Edit3,
  Eye,
  EyeOff,
  Gift,
  Hourglass,
  Loader2,
  Plus,
  RefreshCw,
  Shuffle,
  Sparkles,
  Trash2,
  Trophy,
  Upload,
  Utensils,
  X,
} from "lucide-react";
import {
  ACTIVITY_ICON_OPTIONS,
  ActivityIcon,
} from "@/components/ActivityIcon";
import { FoodActivitiesShowcase } from "@/components/FoodActivitiesShowcase";
import { hydratePublicFoodActivities } from "@/lib/mock/food-activities-default";
import { toBengaliDigits } from "@/lib/bengali";
import type {
  ActivityIconKey,
  ActivityType,
  AdminFoodActivitiesData,
  EntertainmentActivity,
  EventScheduleItem,
  FoodMenuItem,
  FoodMenuSection,
  FoodSectionKey,
  GameCategory,
  PicnicGame,
  PublicFoodActivitiesData,
  PublicationStatus,
} from "@/types/food-activities";

type AdminSubTab = "food" | "games" | "activities" | "schedule";

const STATUS_BADGE: Record<
  PublicationStatus,
  { label: string; className: string }
> = {
  DRAFT: {
    label: "খসড়া (Draft)",
    className: "bg-slate-100 text-slate-700 border-slate-300",
  },
  PENDING_APPROVAL: {
    label: "অনুমোদনের অপেক্ষায়",
    className: "bg-[#FFF8E9] text-[#B27B12] border-[#F5C65D]",
  },
  PUBLISHED: {
    label: "প্রকাশিত (Published)",
    className: "bg-[#DFF0E3] text-[#286B50] border-[#78A98B]",
  },
};

const FOOD_SECTION_LABELS: Record<FoodSectionKey, string> = {
  BREAKFAST: "সকালের নাশতা",
  LUNCH_AMISH: "দুপুরের খাবার (আমিষ)",
  LUNCH_VEG: "দুপুরের খাবার (নিরামিষ)",
  AFTERNOON_SNACKS: "বিকেলের নাশতা",
};

const GAME_CATEGORY_LABELS: Record<GameCategory, string> = {
  CHILDREN: "শিশুদের খেলা",
  ADULT: "বড়দের খেলা",
  FAMILY: "পারিবারিক খেলা",
};

const ACTIVITY_TYPE_LABELS: Record<ActivityType, string> = {
  CULTURAL: "সাংস্কৃতিক অনুষ্ঠান",
  PHOTO_BOOTH: "ফটো বুথ",
  KIDS_CORNER: "কিডস কর্নার",
  OPEN_MIC: "ওপেন মাইক",
  LUCKY_DRAW: "র‍্যাফল ড্র",
  SPECIAL_AWARD: "বিশেষ সম্মাননা ও মেমোরি ওয়াল",
};

export function FoodActivitiesManager() {
  const [data, setData] = useState<AdminFoodActivitiesData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [activeTab, setActiveTab] = useState<AdminSubTab>("food");
  const [foodFilter, setFoodFilter] = useState<"ALL" | FoodSectionKey>("ALL");
  const [gameFilter, setGameFilter] = useState<"ALL" | GameCategory>("ALL");

  // Preview Modal state (Draft -> Preview -> Publish workflow)
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewIncludeDrafts, setPreviewIncludeDrafts] = useState(true);

  // Veg section edit modal
  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [editingSection, setEditingSection] = useState<FoodMenuSection | null>(
    null
  );
  const [secTitle, setSecTitle] = useState("");
  const [secSubtitle, setSecSubtitle] = useState("");
  const [secStatus, setSecStatus] =
    useState<PublicationStatus>("PENDING_APPROVAL");
  const [secPendingNote, setSecPendingNote] = useState("");

  // Food Item Modal state
  const [foodModalOpen, setFoodModalOpen] = useState(false);
  const [editingFoodId, setEditingFoodId] = useState<string | null>(null);
  const [foodSectionKey, setFoodSectionKey] =
    useState<FoodSectionKey>("BREAKFAST");
  const [foodName, setFoodName] = useState("");
  const [foodDesc, setFoodDesc] = useState("");
  const [foodImageUrl, setFoodImageUrl] = useState("");
  const [foodLocalPreview, setFoodLocalPreview] = useState<string | null>(null);
  const [foodStatus, setFoodStatus] = useState<PublicationStatus>("DRAFT");
  const [foodOrder, setFoodOrder] = useState(1);
  const [foodActive, setFoodActive] = useState(true);

  // Game Modal state
  const [gameModalOpen, setGameModalOpen] = useState(false);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [gameCategory, setGameCategory] = useState<GameCategory>("CHILDREN");
  const [gameName, setGameName] = useState("");
  const [gameIconKey, setGameIconKey] = useState<ActivityIconKey>("trophy");
  const [gameImageUrl, setGameImageUrl] = useState("");
  const [gameLocalPreview, setGameLocalPreview] = useState<string | null>(null);
  const [gameDesc, setGameDesc] = useState("");
  const [gameAge, setGameAge] = useState("");
  const [gameRules, setGameRules] = useState("");
  const [gameLimit, setGameLimit] = useState<string>("");
  const [gameTime, setGameTime] = useState("");
  const [gamePrize, setGamePrize] = useState("");
  const [gameStatus, setGameStatus] = useState<PublicationStatus>("DRAFT");
  const [gameOrder, setGameOrder] = useState(1);
  const [gameActive, setGameActive] = useState(true);

  // Activity Modal state
  const [actModalOpen, setActModalOpen] = useState(false);
  const [editingActId, setEditingActId] = useState<string | null>(null);
  const [actType, setActType] = useState<ActivityType>("CULTURAL");
  const [actTitle, setActTitle] = useState("");
  const [actSubtitle, setActSubtitle] = useState("");
  const [actDesc, setActDesc] = useState("");
  const [actHighlightsText, setActHighlightsText] = useState("");
  const [actIconKey, setActIconKey] = useState<ActivityIconKey>("sparkles");
  const [actImageUrl, setActImageUrl] = useState("");
  const [actLocalPreview, setActLocalPreview] = useState<string | null>(null);
  const [actTime, setActTime] = useState("");
  const [actOptional, setActOptional] = useState(false);
  const [actPrizeCatsText, setActPrizeCatsText] = useState("");
  const [actEligibleTicketsText, setActEligibleTicketsText] = useState("");
  const [actPrizeDistNote, setActPrizeDistNote] = useState("");
  const [actStatus, setActStatus] = useState<PublicationStatus>("DRAFT");
  const [actOrder, setActOrder] = useState(1);
  const [actActive, setActActive] = useState(true);

  // Lucky Draw quick picker state
  const [luckyPrizeInput, setLuckyPrizeInput] = useState("প্রথম মেগা পুরস্কার");
  const [drawingWinner, setDrawingWinner] = useState(false);

  // Schedule Modal state
  const [schModalOpen, setSchModalOpen] = useState(false);
  const [editingSchId, setEditingSchId] = useState<string | null>(null);
  const [schTitle, setSchTitle] = useState("");
  const [schStart, setSchStart] = useState("");
  const [schEnd, setSchEnd] = useState("");
  const [schRange, setSchRange] = useState("");
  const [schDesc, setSchDesc] = useState("");
  const [schStatus, setSchStatus] = useState<PublicationStatus>("DRAFT");
  const [schOrder, setSchOrder] = useState(1);
  const [schActive, setSchActive] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities");
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "তথ্য লোড করা যায়নি।");
        return;
      }
      setData(json as AdminFoodActivitiesData);
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setPreviewOpen(false);
        setSectionModalOpen(false);
        setFoodModalOpen(false);
        setGameModalOpen(false);
        setActModalOpen(false);
        setSchModalOpen(false);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  async function uploadPhoto(file: File): Promise<string | null> {
    const allowed = ["image/jpeg", "image/png", "image/webp"];
    if (!allowed.includes(file.type)) {
      setError("শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করুন।");
      return null;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError("ছবির সাইজ সর্বোচ্চ ৫ MB হতে পারবে।");
      return null;
    }
    setUploadingImage(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/v1/admin/food-activities/upload", {
        method: "POST",
        body: formData,
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "ছবি আপলোড করা যায়নি।");
        return null;
      }
      setNotice("ছবি আপলোড সম্পন্ন — প্রিভিউ দেখে 'সংরক্ষণ করুন' চাপুন।");
      return json.url as string;
    } catch {
      setError("ছবি আপলোডের সময় নেটওয়ার্ক ত্রুটি হয়েছে।");
      return null;
    } finally {
      setUploadingImage(false);
    }
  }

  // Preview payload generator
  const previewData: PublicFoodActivitiesData | null = useMemo(() => {
    if (!data) return null;
    if (!previewIncludeDrafts) {
      return hydratePublicFoodActivities(
        data.food_sections,
        data.food_items,
        data.games,
        data.activities,
        data.schedule,
        data.source
      );
    }
    // Include Draft & Pending items in preview mode when toggle is enabled
    const simulatedSections = data.food_sections.map((s) => ({
      ...s,
      approval_status: "PUBLISHED" as const,
    }));
    const simulatedFood = data.food_items
      .filter((i) => i.is_active)
      .map((i) => ({ ...i, publication_status: "PUBLISHED" as const }));
    const simulatedGames = data.games
      .filter((g) => g.is_active)
      .map((g) => ({ ...g, publication_status: "PUBLISHED" as const }));
    const simulatedActs = data.activities
      .filter((a) => a.is_active)
      .map((a) => ({ ...a, publication_status: "PUBLISHED" as const }));
    const simulatedSchedule = data.schedule
      .filter((s) => s.is_active)
      .map((s) => ({ ...s, publication_status: "PUBLISHED" as const }));

    return hydratePublicFoodActivities(
      simulatedSections,
      simulatedFood,
      simulatedGames,
      simulatedActs,
      simulatedSchedule,
      data.source
    );
  }, [data, previewIncludeDrafts]);

  const filteredFoodItems = useMemo(() => {
    const items = [...(data?.food_items ?? [])].sort(
      (a, b) => a.display_order - b.display_order
    );
    if (foodFilter === "ALL") return items;
    return items.filter((item) => item.section_key === foodFilter);
  }, [data?.food_items, foodFilter]);

  const filteredGames = useMemo(() => {
    const games = [...(data?.games ?? [])].sort(
      (a, b) => a.display_order - b.display_order
    );
    if (gameFilter === "ALL") return games;
    return games.filter((g) => g.category === gameFilter);
  }, [data?.games, gameFilter]);

  const sortedActivities = useMemo(
    () =>
      [...(data?.activities ?? [])].sort(
        (a, b) => a.display_order - b.display_order
      ),
    [data?.activities]
  );

  const sortedSchedule = useMemo(
    () =>
      [...(data?.schedule ?? [])].sort(
        (a, b) => a.display_order - b.display_order
      ),
    [data?.schedule]
  );

  // Generic quick mutations
  async function patchEntity(payload: Record<string, unknown>, msg: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "হালনাগাদ করা যায়নি।");
        return;
      }
      setNotice(msg);
      await loadData();
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  async function deleteEntity(entity: string, id: string, label: string) {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ entity, id }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "মুছে ফেলা যায়নি।");
        return;
      }
      setNotice(`"${label}" মুছে ফেলা হয়েছে।`);
      await loadData();
    } catch {
      setError("নেটওয়ার্ক ত্রুটি হয়েছে।");
    } finally {
      setBusy(false);
    }
  }

  // --- Food Section modal ---
  function openSectionModal(sec: FoodMenuSection) {
    setEditingSection(sec);
    setSecTitle(sec.title_bn);
    setSecSubtitle(sec.subtitle_bn);
    setSecStatus(sec.approval_status);
    setSecPendingNote(sec.pending_note_bn);
    setSectionModalOpen(true);
  }

  async function saveSectionForm(e: React.FormEvent) {
    e.preventDefault();
    if (!editingSection) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "food_section",
          id: editingSection.id,
          title_bn: secTitle.trim(),
          subtitle_bn: secSubtitle.trim(),
          approval_status: secStatus,
          pending_note_bn: secPendingNote.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সেকশন সংরক্ষণ করা যায়নি।");
        return;
      }
      setSectionModalOpen(false);
      setNotice("মেনু সেকশন অনুমোদনের অবস্থা হালনাগাদ হয়েছে।");
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  // --- Food Item modal ---
  function openNewFoodModal() {
    setEditingFoodId(null);
    setFoodSectionKey(foodFilter === "ALL" ? "BREAKFAST" : foodFilter);
    setFoodName("");
    setFoodDesc("");
    setFoodImageUrl("");
    if (foodLocalPreview) URL.revokeObjectURL(foodLocalPreview);
    setFoodLocalPreview(null);
    setFoodStatus("DRAFT");
    setFoodOrder((data?.food_items.length ?? 0) + 1);
    setFoodActive(true);
    setFoodModalOpen(true);
  }

  function openEditFoodModal(item: FoodMenuItem) {
    setEditingFoodId(item.id);
    setFoodSectionKey(item.section_key);
    setFoodName(item.name_bn);
    setFoodDesc(item.description_bn);
    setFoodImageUrl(item.image_url || "");
    if (foodLocalPreview) URL.revokeObjectURL(foodLocalPreview);
    setFoodLocalPreview(null);
    setFoodStatus(item.publication_status);
    setFoodOrder(item.display_order);
    setFoodActive(item.is_active);
    setFoodModalOpen(true);
  }

  async function saveFoodForm(e: React.FormEvent) {
    e.preventDefault();
    if (!foodName.trim()) {
      setError("খাবারের নাম লিখুন।");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: editingFoodId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "food_item",
          ...(editingFoodId ? { id: editingFoodId } : {}),
          section_key: foodSectionKey,
          name_bn: foodName.trim(),
          description_bn: foodDesc.trim(),
          image_url: foodImageUrl.trim() ? foodImageUrl.trim() : null,
          publication_status: foodStatus,
          display_order: Number(foodOrder) || 1,
          is_active: foodActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "খাবার সংরক্ষণ করা যায়নি।");
        return;
      }
      setFoodModalOpen(false);
      setNotice(
        editingFoodId
          ? "খাবারের তথ্য হালনাগাদ হয়েছে।"
          : "নতুন খাবার যুক্ত হয়েছে।"
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  // --- Game modal ---
  function openNewGameModal() {
    setEditingGameId(null);
    setGameCategory(gameFilter === "ALL" ? "CHILDREN" : gameFilter);
    setGameName("");
    setGameIconKey("trophy");
    setGameImageUrl("");
    if (gameLocalPreview) URL.revokeObjectURL(gameLocalPreview);
    setGameLocalPreview(null);
    setGameDesc("");
    setGameAge("");
    setGameRules("");
    setGameLimit("");
    setGameTime("");
    setGamePrize("");
    setGameStatus("DRAFT");
    setGameOrder((data?.games.length ?? 0) + 1);
    setGameActive(true);
    setGameModalOpen(true);
  }

  function openEditGameModal(game: PicnicGame) {
    setEditingGameId(game.id);
    setGameCategory(game.category);
    setGameName(game.name_bn);
    setGameIconKey(game.icon_key);
    setGameImageUrl(game.image_url || "");
    if (gameLocalPreview) URL.revokeObjectURL(gameLocalPreview);
    setGameLocalPreview(null);
    setGameDesc(game.description_bn);
    setGameAge(game.age_category_bn);
    setGameRules(game.rules_bn);
    setGameLimit(
      game.participant_limit !== null ? String(game.participant_limit) : ""
    );
    setGameTime(game.scheduled_time_bn);
    setGamePrize(game.prize_info_bn);
    setGameStatus(game.publication_status);
    setGameOrder(game.display_order);
    setGameActive(game.is_active);
    setGameModalOpen(true);
  }

  async function saveGameForm(e: React.FormEvent) {
    e.preventDefault();
    if (!gameName.trim()) {
      setError("খেলার নাম লিখুন।");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const parsedLimit = gameLimit.trim() ? Number(gameLimit.trim()) : null;
      const res = await fetch("/api/v1/admin/food-activities", {
        method: editingGameId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "game",
          ...(editingGameId ? { id: editingGameId } : {}),
          category: gameCategory,
          name_bn: gameName.trim(),
          icon_key: gameIconKey,
          image_url: gameImageUrl.trim() ? gameImageUrl.trim() : null,
          description_bn: gameDesc.trim(),
          age_category_bn: gameAge.trim(),
          rules_bn: gameRules.trim(),
          participant_limit:
            parsedLimit && !Number.isNaN(parsedLimit) ? parsedLimit : null,
          scheduled_time_bn: gameTime.trim(),
          prize_info_bn: gamePrize.trim(),
          publication_status: gameStatus,
          display_order: Number(gameOrder) || 1,
          is_active: gameActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "খেলা সংরক্ষণ করা যায়নি।");
        return;
      }
      setGameModalOpen(false);
      setNotice(
        editingGameId ? "খেলার তথ্য হালনাগাদ হয়েছে।" : "নতুন খেলা যুক্ত হয়েছে।"
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  // --- Activity modal ---
  function openNewActivityModal() {
    setEditingActId(null);
    setActType("CULTURAL");
    setActTitle("");
    setActSubtitle("");
    setActDesc("");
    setActHighlightsText("");
    setActIconKey("sparkles");
    setActImageUrl("");
    if (actLocalPreview) URL.revokeObjectURL(actLocalPreview);
    setActLocalPreview(null);
    setActTime("");
    setActOptional(false);
    setActPrizeCatsText("");
    setActEligibleTicketsText("");
    setActPrizeDistNote("");
    setActStatus("DRAFT");
    setActOrder((data?.activities.length ?? 0) + 1);
    setActActive(true);
    setActModalOpen(true);
  }

  function openEditActivityModal(act: EntertainmentActivity) {
    setEditingActId(act.id);
    setActType(act.activity_type);
    setActTitle(act.title_bn);
    setActSubtitle(act.subtitle_bn);
    setActDesc(act.description_bn);
    setActHighlightsText((act.highlights_bn || []).join("\n"));
    setActIconKey(act.icon_key);
    setActImageUrl(act.image_url || "");
    if (actLocalPreview) URL.revokeObjectURL(actLocalPreview);
    setActLocalPreview(null);
    setActTime(act.scheduled_time_bn);
    setActOptional(act.is_optional);
    setActPrizeCatsText((act.config_json?.prize_categories ?? []).join("\n"));
    setActEligibleTicketsText(
      act.config_json?.eligible_ticket_types_bn ?? ""
    );
    setActPrizeDistNote(act.config_json?.prize_distribution_note_bn ?? "");
    setActStatus(act.publication_status);
    setActOrder(act.display_order);
    setActActive(act.is_active);
    setActModalOpen(true);
  }

  async function saveActivityForm(e: React.FormEvent) {
    e.preventDefault();
    if (!actTitle.trim()) {
      setError("আয়োজনের শিরোনাম লিখুন।");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const highlights = actHighlightsText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);

      const existingAct = editingActId
        ? data?.activities.find((a) => a.id === editingActId)
        : null;

      const config_json =
        actType === "LUCKY_DRAW"
          ? {
              ...(existingAct?.config_json ?? {}),
              prize_categories: actPrizeCatsText
                .split("\n")
                .map((s) => s.trim())
                .filter(Boolean),
              eligible_ticket_types_bn: actEligibleTicketsText.trim(),
              prize_distribution_note_bn: actPrizeDistNote.trim(),
            }
          : existingAct?.config_json ?? {};

      const res = await fetch("/api/v1/admin/food-activities", {
        method: editingActId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "activity",
          ...(editingActId ? { id: editingActId } : {}),
          activity_type: actType,
          title_bn: actTitle.trim(),
          subtitle_bn: actSubtitle.trim(),
          description_bn: actDesc.trim(),
          highlights_bn: highlights,
          icon_key: actIconKey,
          image_url: actImageUrl.trim() ? actImageUrl.trim() : null,
          scheduled_time_bn: actTime.trim(),
          config_json,
          is_optional: actOptional,
          publication_status: actStatus,
          display_order: Number(actOrder) || 1,
          is_active: actActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "আয়োজন সংরক্ষণ করা যায়নি।");
        return;
      }
      setActModalOpen(false);
      setNotice(
        editingActId
          ? "আয়োজনের তথ্য হালনাগাদ হয়েছে।"
          : "নতুন বিশেষ আয়োজন যুক্ত হয়েছে।"
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  async function handlePickLuckyWinner(activityId: string) {
    if (!luckyPrizeInput.trim()) {
      setError("পুরস্কারের নাম লিখুন।");
      return;
    }
    setDrawingWinner(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "lucky_draw_pick",
          activity_id: activityId,
          prize_bn: luckyPrizeInput.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "বিজয়ী বাছাই করা যায়নি।");
        return;
      }
      setNotice(
        `বিজয়ী নির্বাচিত হয়েছেন: ${json.winner.winner_name_bn} (সিরিয়াল #${json.winner.ticket_serial})`
      );
      await loadData();
    } finally {
      setDrawingWinner(false);
    }
  }

  // --- Schedule modal ---
  function openNewScheduleModal() {
    setEditingSchId(null);
    setSchTitle("");
    setSchStart("");
    setSchEnd("");
    setSchRange("");
    setSchDesc("");
    setSchStatus("DRAFT");
    setSchOrder((data?.schedule.length ?? 0) + 1);
    setSchActive(true);
    setSchModalOpen(true);
  }

  function openEditScheduleModal(item: EventScheduleItem) {
    setEditingSchId(item.id);
    setSchTitle(item.title_bn);
    setSchStart(item.start_time_label);
    setSchEnd(item.end_time_label);
    setSchRange(item.time_range_display);
    setSchDesc(item.description_bn);
    setSchStatus(item.publication_status);
    setSchOrder(item.display_order);
    setSchActive(item.is_active);
    setSchModalOpen(true);
  }

  async function saveScheduleForm(e: React.FormEvent) {
    e.preventDefault();
    if (!schTitle.trim() || !schStart.trim()) {
      setError("শিরোনাম ও শুরুর সময় অবশ্যই দিন।");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/food-activities", {
        method: editingSchId ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          entity: "schedule",
          ...(editingSchId ? { id: editingSchId } : {}),
          title_bn: schTitle.trim(),
          start_time_label: schStart.trim(),
          end_time_label: schEnd.trim(),
          time_range_display: schRange.trim(),
          description_bn: schDesc.trim(),
          publication_status: schStatus,
          display_order: Number(schOrder) || 1,
          is_active: schActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সময়সূচি সংরক্ষণ করা যায়নি।");
        return;
      }
      setSchModalOpen(false);
      setNotice(
        editingSchId
          ? "সময়সূচি হালনাগাদ হয়েছে।"
          : "নতুন সময়সূচি যুক্ত হয়েছে।"
      );
      await loadData();
    } finally {
      setBusy(false);
    }
  }

  if (loading && !data) {
    return (
      <div className="flex min-h-[240px] items-center justify-center rounded-2xl border border-slate-200 bg-white p-8">
        <Loader2 className="h-6 w-6 animate-spin text-[#286B50]" />
        <span className="ml-2 text-sm font-medium text-slate-600">
          তথ্য লোড হচ্ছে...
        </span>
      </div>
    );
  }

  const vegSection = data?.food_sections.find(
    (s) => s.section_key === "LUNCH_VEG"
  );

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
        >
          {error}
        </div>
      )}
      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Workflow banner: Draft -> Preview -> Publish */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#78A98B]/45 bg-white p-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2 text-xs sm:text-sm">
          <span className="rounded-lg bg-[#DFF0E3] px-3 py-1.5 font-bold text-[#286B50]">
            খাবার: {toBengaliDigits(data?.food_items.length ?? 0)}টি
          </span>
          <span className="rounded-lg bg-[#FFF8E9] px-3 py-1.5 font-bold text-[#26352D] border border-[#F5C65D]/70">
            খেলা: {toBengaliDigits(data?.games.length ?? 0)}টি
          </span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
            আয়োজন: {toBengaliDigits(data?.activities.length ?? 0)}টি
          </span>
          <span className="rounded-lg bg-slate-100 px-3 py-1.5 font-bold text-slate-700">
            সময়সূচি: {toBengaliDigits(data?.schedule.length ?? 0)}টি
          </span>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setPreviewOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#F5C65D] px-4 py-2 text-xs font-bold text-[#1B4936] shadow-sm hover:bg-[#eab84b] sm:text-sm"
          >
            <Eye className="h-4 w-4" />
            পাবলিক প্রিভিউ দেখুন
          </button>
          <button
            type="button"
            onClick={loadData}
            disabled={loading || busy}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-100 sm:text-sm"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
            রিফ্রেশ
          </button>
        </div>
      </div>

      {/* 4 Admin Submodule Navigation Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "food", label: "১. খাবারের মেনু", Icon: Utensils },
            { key: "games", label: "২. খেলাধুলা", Icon: Trophy },
            { key: "activities", label: "৩. বিশেষ আয়োজন", Icon: Sparkles },
            { key: "schedule", label: "৪. সময়সূচি", Icon: Clock },
          ] as const
        ).map(({ key, label, Icon }) => (
          <button
            key={key}
            type="button"
            onClick={() => setActiveTab(key)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-bold transition ${
              activeTab === key
                ? "bg-[#286B50] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {/* SUBMODULE 1: FOOD MENU MANAGEMENT */}
      {activeTab === "food" && (
        <div className="space-y-4">
          {/* Vegetarian Menu Approval Banner */}
          {vegSection && (
            <div className="rounded-2xl border-2 border-[#F5C65D] bg-[#FFF8E9] p-4 shadow-sm">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#F5C65D]/45 px-2.5 py-0.5 text-xs font-bold text-[#26352D]">
                      <Hourglass className="h-3.5 w-3.5" />
                      নিরামিষ মেনু অনুমোদন অবস্থা:{" "}
                      {STATUS_BADGE[vegSection.approval_status].label}
                    </span>
                  </div>
                  <p className="text-sm font-bold text-[#286B50]">
                    {vegSection.title_bn}
                  </p>
                  <p className="text-xs text-[#26352D]/85">
                    {vegSection.approval_status === "PUBLISHED"
                      ? "নিরামিষ মেনু অনুমোদিত ও ল্যান্ডিং পেজে প্রকাশিত আছে।"
                      : vegSection.pending_note_bn}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => openSectionModal(vegSection)}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#286B50] bg-white px-3.5 py-2 text-xs font-bold text-[#286B50] hover:bg-[#DFF0E3]"
                  >
                    <Edit3 className="h-4 w-4" />
                    অবস্থা ও বার্তা সম্পাদনা
                  </button>
                  {vegSection.approval_status !== "PUBLISHED" ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        patchEntity(
                          {
                            entity: "food_section",
                            id: vegSection.id,
                            approval_status: "PUBLISHED",
                          },
                          "নিরামিষ মেনু অনুমোদন ও প্রকাশ করা হয়েছে।"
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                    >
                      অনুমোদন ও প্রকাশ করুন
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        patchEntity(
                          {
                            entity: "food_section",
                            id: vegSection.id,
                            approval_status: "PENDING_APPROVAL",
                          },
                          "নিরামিষ মেনু অনুমোদনের অপেক্ষায় (Pending) রাখা হয়েছে।"
                        )
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-amber-300 bg-white px-3.5 py-2 text-xs font-bold text-amber-800 hover:bg-amber-50"
                    >
                      অপেক্ষায় রাখুন (Pending)
                    </button>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Filter + Add food item */}
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <label
                htmlFor="food-section-filter"
                className="text-sm font-semibold text-slate-700"
              >
                বেলা অনুযায়ী ফিল্টার:
              </label>
              <select
                id="food-section-filter"
                value={foodFilter}
                onChange={(e) =>
                  setFoodFilter(e.target.value as "ALL" | FoodSectionKey)
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="ALL">সকল খাবারের মেনু</option>
                <option value="BREAKFAST">সকালের নাশতা</option>
                <option value="LUNCH_AMISH">দুপুরের খাবার (আমিষ)</option>
                <option value="LUNCH_VEG">দুপুরের খাবার (নিরামিষ)</option>
                <option value="AFTERNOON_SNACKS">বিকেলের নাশতা</option>
              </select>
            </div>
            <button
              type="button"
              onClick={openNewFoodModal}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 py-2 text-sm font-bold text-white hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন খাবার যুক্ত করুন
            </button>
          </div>

          {/* Food items grid */}
          {filteredFoodItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-6 text-center text-sm text-slate-600">
              এই বিভাগে এখনো কোনো খাবার যুক্ত করা হয়নি।
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {filteredFoodItems.map((item) => {
                const statusInfo = STATUS_BADGE[item.publication_status];
                return (
                  <div
                    key={item.id}
                    className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                      item.is_active
                        ? "border-[#78A98B]/40"
                        : "border-slate-200 opacity-75"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {item.image_url ? (
                        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-[#78A98B]/40">
                          <Image
                            src={item.image_url}
                            alt={item.name_bn}
                            fill
                            sizes="64px"
                            className="object-cover"
                          />
                        </div>
                      ) : (
                        <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                          <Utensils className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                            #{item.display_order}
                          </span>
                          <span className="rounded bg-[#FFF8E9] px-2 py-0.5 text-xs font-semibold text-[#286B50] border border-[#78A98B]/40">
                            {FOOD_SECTION_LABELS[item.section_key]}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-bold ${statusInfo.className}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                        <h3 className="text-base font-bold text-[#26352D]">
                          {item.name_bn}
                        </h3>
                        {item.description_bn && (
                          <p className="text-xs text-slate-600">
                            {item.description_bn}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          aria-label="উপরে তুলুন"
                          disabled={busy || item.display_order <= 1}
                          onClick={() =>
                            patchEntity(
                              {
                                entity: "food_item",
                                id: item.id,
                                display_order: Math.max(1, item.display_order - 1),
                              },
                              "ক্রম হালনাগাদ হয়েছে।"
                            )
                          }
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <ArrowUp className="h-4 w-4" />
                        </button>
                        <button
                          type="button"
                          aria-label="নিচে নামান"
                          disabled={busy}
                          onClick={() =>
                            patchEntity(
                              {
                                entity: "food_item",
                                id: item.id,
                                display_order: item.display_order + 1,
                              },
                              "ক্রম হালনাগাদ হয়েছে।"
                            )
                          }
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                        >
                          <ArrowDown className="h-4 w-4" />
                        </button>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        {item.publication_status !== "PUBLISHED" ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              patchEntity(
                                {
                                  entity: "food_item",
                                  id: item.id,
                                  publication_status: "PUBLISHED",
                                },
                                `"${item.name_bn}" প্রকাশিত হয়েছে।`
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                          >
                            প্রকাশ করুন
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              patchEntity(
                                {
                                  entity: "food_item",
                                  id: item.id,
                                  publication_status: "DRAFT",
                                },
                                `"${item.name_bn}" খসড়ায় নেওয়া হয়েছে।`
                              )
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                          >
                            খসড়ায় নিন
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => openEditFoodModal(item)}
                          className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#286B50] px-3 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          সম্পাদনা
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            deleteEntity("food_item", item.id, item.name_bn)
                          }
                          className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                          aria-label="মুছে ফেলুন"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* SUBMODULE 2: SPORTS & GAMES MANAGEMENT */}
      {activeTab === "games" && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
              <label
                htmlFor="game-cat-filter"
                className="text-sm font-semibold text-slate-700"
              >
                ক্যাটাগরি অনুযায়ী দেখুন:
              </label>
              <select
                id="game-cat-filter"
                value={gameFilter}
                onChange={(e) =>
                  setGameFilter(e.target.value as "ALL" | GameCategory)
                }
                className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
              >
                <option value="ALL">সকল খেলা</option>
                <option value="CHILDREN">শিশুদের খেলা</option>
                <option value="ADULT">বড়দের খেলা</option>
                <option value="FAMILY">পারিবারিক খেলা</option>
              </select>
            </div>
            <button
              type="button"
              onClick={openNewGameModal}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#286B50] px-4 py-2 text-sm font-bold text-white hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন খেলা যুক্ত করুন
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {filteredGames.map((game) => {
              const statusInfo = STATUS_BADGE[game.publication_status];
              return (
                <div
                  key={game.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm ${
                    game.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                        <ActivityIcon
                          iconKey={game.icon_key}
                          className="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                            #{game.display_order}
                          </span>
                          <span className="rounded bg-[#FFF8E9] px-2 py-0.5 text-xs font-semibold text-[#286B50] border border-[#78A98B]/40">
                            {GAME_CATEGORY_LABELS[game.category]}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-bold ${statusInfo.className}`}
                          >
                            {statusInfo.label}
                          </span>
                          {!game.is_active && (
                            <span className="rounded bg-rose-100 px-2 py-0.5 text-xs font-semibold text-rose-700">
                              লুকানো
                            </span>
                          )}
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[#26352D]">
                          {game.name_bn}
                        </h3>
                        {game.description_bn && (
                          <p className="text-xs text-slate-600">
                            {game.description_bn}
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="উপরে তুলুন"
                        disabled={busy || game.display_order <= 1}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "game",
                              id: game.id,
                              display_order: Math.max(1, game.display_order - 1),
                            },
                            "খেলার ক্রম হালনাগাদ হয়েছে।"
                          )
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="নিচে নামান"
                        disabled={busy}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "game",
                              id: game.id,
                              display_order: game.display_order + 1,
                            },
                            "খেলার ক্রম হালনাগাদ হয়েছে।"
                          )
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "game",
                              id: game.id,
                              is_active: !game.is_active,
                            },
                            "খেলার দৃশ্যমানতা হালনাগাদ হয়েছে।"
                          )
                        }
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        {game.is_active ? (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            লুকান
                          </>
                        ) : (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            সক্রিয়
                          </>
                        )}
                      </button>
                      {game.publication_status !== "PUBLISHED" && (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            patchEntity(
                              {
                                entity: "game",
                                id: game.id,
                                publication_status: "PUBLISHED",
                              },
                              `"${game.name_bn}" প্রকাশিত হয়েছে।`
                            )
                          }
                          className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          প্রকাশ করুন
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditGameModal(game)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#286B50] px-3 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        সম্পাদনা
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => deleteEntity("game", game.id, game.name_bn)}
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        aria-label="মুছে ফেলুন"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBMODULE 3: ENTERTAINMENT & ACTIVITIES MANAGEMENT */}
      {activeTab === "activities" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-600">
              সাংস্কৃতিক অনুষ্ঠান, ফটো বুথ, কিডস কর্নার, ওপেন মাইক, র‍্যাফল ড্র ও বিশেষ সম্মাননা কনফিগার করুন।
            </p>
            <button
              type="button"
              onClick={openNewActivityModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 py-2 text-sm font-bold text-white hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন আয়োজন যুক্ত করুন
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {sortedActivities.map((act) => {
              const statusInfo = STATUS_BADGE[act.publication_status];
              const isLuckyDraw = act.activity_type === "LUCKY_DRAW";
              const winners = act.config_json?.winners ?? [];
              return (
                <div
                  key={act.id}
                  className={`flex flex-col justify-between gap-4 rounded-2xl border bg-white p-4 shadow-sm ${
                    act.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-2.5">
                    <div className="flex items-start gap-3">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                        <ActivityIcon
                          iconKey={act.icon_key}
                          className="h-5 w-5"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                            #{act.display_order}
                          </span>
                          <span className="rounded bg-[#FFF8E9] px-2 py-0.5 text-xs font-semibold text-[#286B50] border border-[#78A98B]/40">
                            {ACTIVITY_TYPE_LABELS[act.activity_type]}
                          </span>
                          <span
                            className={`rounded border px-2 py-0.5 text-xs font-bold ${statusInfo.className}`}
                          >
                            {statusInfo.label}
                          </span>
                        </div>
                        <h3 className="mt-1 text-base font-bold text-[#26352D]">
                          {act.title_bn}
                        </h3>
                        {act.description_bn && (
                          <p className="text-xs text-slate-600">
                            {act.description_bn}
                          </p>
                        )}
                      </div>
                    </div>

                    {isLuckyDraw && (
                      <div className="space-y-2.5 rounded-xl border border-[#F5C65D] bg-[#FFF8E9] p-3">
                        <p className="flex items-center gap-1.5 text-xs font-bold text-[#286B50]">
                          <Gift className="h-4 w-4 text-[#B27B12]" />
                          র‍্যাফল ড্র র‍্যান্ডম বিজয়ী নির্বাচন (ডিজিটাল ও পেপার টিকিট)
                        </p>
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <input
                            type="text"
                            value={luckyPrizeInput}
                            onChange={(e) => setLuckyPrizeInput(e.target.value)}
                            placeholder="পুরস্কারের নাম (যেমন: প্রথম পুরস্কার)"
                            className="min-h-[44px] flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                          />
                          <button
                            type="button"
                            disabled={drawingWinner || busy}
                            onClick={() => handlePickLuckyWinner(act.id)}
                            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#286B50] px-4 py-2 text-xs font-bold text-white hover:bg-[#1f553f] disabled:opacity-60"
                          >
                            {drawingWinner ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <Shuffle className="h-4 w-4 text-[#F5C65D]" />
                            )}
                            র‍্যান্ডম বিজয়ী বাছাই
                          </button>
                        </div>

                        {winners.length > 0 && (
                          <div className="space-y-1.5 pt-1">
                            {winners.map((w) => (
                              <div
                                key={w.id}
                                className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-1.5 text-xs"
                              >
                                <span>
                                  <strong>{w.winner_name_bn}</strong> (#
                                  {w.ticket_serial}) — {w.prize_bn}
                                </span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchEntity(
                                      {
                                        entity: "activity",
                                        id: act.id,
                                        config_json: {
                                          ...(act.config_json ?? {}),
                                          winners: winners.filter(
                                            (x) => x.id !== w.id
                                          ),
                                        },
                                      },
                                      "বিজয়ীর এন্ট্রি সরানো হয়েছে।"
                                    )
                                  }
                                  className="min-h-[36px] px-2 text-rose-700 hover:underline"
                                >
                                  সরান
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        aria-label="উপরে তুলুন"
                        disabled={busy || act.display_order <= 1}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "activity",
                              id: act.id,
                              display_order: Math.max(1, act.display_order - 1),
                            },
                            "ক্রম হালনাগাদ হয়েছে।"
                          )
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        aria-label="নিচে নামান"
                        disabled={busy}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "activity",
                              id: act.id,
                              display_order: act.display_order + 1,
                            },
                            "ক্রম হালনাগাদ হয়েছে।"
                          )
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {act.publication_status !== "PUBLISHED" ? (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            patchEntity(
                              {
                                entity: "activity",
                                id: act.id,
                                publication_status: "PUBLISHED",
                              },
                              `"${act.title_bn}" প্রকাশিত হয়েছে।`
                            )
                          }
                          className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                        >
                          প্রকাশ করুন
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() =>
                            patchEntity(
                              {
                                entity: "activity",
                                id: act.id,
                                publication_status: "DRAFT",
                              },
                              `"${act.title_bn}" খসড়ায় নেওয়া হয়েছে।`
                            )
                          }
                          className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                        >
                          খসড়ায় নিন
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditActivityModal(act)}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#286B50] px-3 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        সম্পাদনা
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          deleteEntity("activity", act.id, act.title_bn)
                        }
                        className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                        aria-label="মুছে ফেলুন"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SUBMODULE 4: EVENT SCHEDULE MANAGEMENT */}
      {activeTab === "schedule" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4">
            <p className="text-sm text-slate-600">
              দিনব্যাপী পিকনিক সময়সূচির প্রতিটি পর্বের সময়, শিরোনাম, বিবরণ ও প্রকাশনা অবস্থা পরিচালনা করুন।
            </p>
            <button
              type="button"
              onClick={openNewScheduleModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#286B50] px-4 py-2 text-sm font-bold text-white hover:bg-[#1f553f]"
            >
              <Plus className="h-4 w-4" />
              নতুন সময়সূচি যুক্ত করুন
            </button>
          </div>

          <div className="space-y-3">
            {sortedSchedule.map((item) => {
              const statusInfo = STATUS_BADGE[item.publication_status];
              return (
                <div
                  key={item.id}
                  className={`flex flex-col justify-between gap-3 rounded-2xl border bg-white p-4 shadow-sm sm:flex-row sm:items-center ${
                    item.is_active
                      ? "border-[#78A98B]/40"
                      : "border-slate-200 opacity-75"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-xs font-bold text-slate-700">
                        #{item.display_order}
                      </span>
                      <span className="rounded-full bg-[#286B50] px-3 py-0.5 font-mono text-xs font-bold text-white">
                        {item.time_range_display}
                      </span>
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-bold ${statusInfo.className}`}
                      >
                        {statusInfo.label}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-[#26352D]">
                      {item.title_bn}
                    </h3>
                    {item.description_bn && (
                      <p className="text-xs text-slate-600">
                        {item.description_bn}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      aria-label="উপরে তুলুন"
                      disabled={busy || item.display_order <= 1}
                      onClick={() =>
                        patchEntity(
                          {
                            entity: "schedule",
                            id: item.id,
                            display_order: Math.max(1, item.display_order - 1),
                          },
                          "সময়সূচির ক্রম হালনাগাদ হয়েছে।"
                        )
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowUp className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      aria-label="নিচে নামান"
                      disabled={busy}
                      onClick={() =>
                        patchEntity(
                          {
                            entity: "schedule",
                            id: item.id,
                            display_order: item.display_order + 1,
                          },
                          "সময়সূচির ক্রম হালনাগাদ হয়েছে।"
                        )
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                    >
                      <ArrowDown className="h-4 w-4" />
                    </button>
                    {item.publication_status !== "PUBLISHED" ? (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "schedule",
                              id: item.id,
                              publication_status: "PUBLISHED",
                            },
                            `"${item.title_bn}" প্রকাশিত হয়েছে।`
                          )
                        }
                        className="inline-flex min-h-[44px] items-center rounded-xl bg-emerald-600 px-3 py-2 text-xs font-bold text-white hover:bg-emerald-700"
                      >
                        প্রকাশ করুন
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          patchEntity(
                            {
                              entity: "schedule",
                              id: item.id,
                              publication_status: "DRAFT",
                            },
                            `"${item.title_bn}" খসড়ায় নেওয়া হয়েছে।`
                          )
                        }
                        className="inline-flex min-h-[44px] items-center rounded-xl border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                      >
                        খসড়ায় নিন
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditScheduleModal(item)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-xl bg-[#286B50] px-3 py-2 text-xs font-bold text-white hover:bg-[#1f553f]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      সম্পাদনা
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        deleteEntity("schedule", item.id, item.title_bn)
                      }
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                      aria-label="মুছে ফেলুন"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* PREVIEW MODAL (Draft -> Preview -> Publish workflow) */}
      {previewOpen && previewData && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="preview-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl border border-[#78A98B]/50 bg-[#FFF8E9] p-4 shadow-2xl sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[#78A98B]/35 pb-3">
              <div>
                <h2
                  id="preview-modal-title"
                  className="text-lg font-bold text-[#286B50]"
                >
                  পাবলিক ল্যান্ডিং পেজ প্রিভিউ (Preview)
                </h2>
                <p className="text-xs text-slate-600">
                  পাবলিক পেজে দর্শনার্থীরা ঠিক কীভাবে দেখবেন তা প্রকাশের আগেই যাচাই করুন
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-[#78A98B]/50 bg-white px-3 py-2 text-xs font-bold text-[#286B50]">
                  <input
                    type="checkbox"
                    checked={previewIncludeDrafts}
                    onChange={(e) => setPreviewIncludeDrafts(e.target.checked)}
                    className="h-4 w-4 accent-[#286B50]"
                  />
                  খসড়া ও পেন্ডিংসহ প্রিভিউ দেখান
                </label>
                <button
                  type="button"
                  aria-label="প্রিভিউ বন্ধ করুন"
                  onClick={() => setPreviewOpen(false)}
                  className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            <FoodActivitiesShowcase data={previewData} />
          </div>
        </div>
      )}

      {/* SECTION APPROVAL MODAL (e.g. Lunch Veg Pending/Published) */}
      {sectionModalOpen && editingSection && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                মেনু সেকশন অনুমোদন ও বার্তা
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setSectionModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveSectionForm} className="mt-4 space-y-3">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  সেকশনের শিরোনাম *
                </label>
                <input
                  type="text"
                  required
                  value={secTitle}
                  onChange={(e) => setSecTitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  উপ-শিরোনাম
                </label>
                <input
                  type="text"
                  value={secSubtitle}
                  onChange={(e) => setSecSubtitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  অনুমোদন অবস্থা
                </label>
                <select
                  value={secStatus}
                  onChange={(e) =>
                    setSecStatus(e.target.value as PublicationStatus)
                  }
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                >
                  <option value="DRAFT">খসড়া (Draft)</option>
                  <option value="PENDING_APPROVAL">
                    অনুমোদনের অপেক্ষায় (Pending Approval)
                  </option>
                  <option value="PUBLISHED">প্রকাশিত (Published)</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  অপেক্ষমাণ অবস্থার বার্তা (Pending Note)
                </label>
                <textarea
                  rows={3}
                  value={secPendingNote}
                  onChange={(e) => setSecPendingNote(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSectionModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* FOOD ITEM MODAL */}
      {foodModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                {editingFoodId ? "খাবারের আইটেম সম্পাদনা" : "নতুন খাবার যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setFoodModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveFoodForm} className="mt-4 space-y-3.5">
              {/* Image upload preview */}
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#78A98B]/40 bg-white p-3.5 sm:flex-row">
                {foodLocalPreview || foodImageUrl ? (
                  <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-xl border border-[#78A98B]/40">
                    <Image
                      src={foodLocalPreview || foodImageUrl}
                      alt="খাবারের ছবি প্রিভিউ"
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                    <Utensils className="h-7 w-7" />
                  </div>
                )}
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <p className="text-xs font-bold text-slate-700">
                    খাবারের ছবি (ঐচ্ছিক, সর্বোচ্চ ৫ MB)
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white">
                      {uploadingImage ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Upload className="h-4 w-4" />
                      )}
                      ছবি আপলোড
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const obj = URL.createObjectURL(file);
                          if (foodLocalPreview) URL.revokeObjectURL(foodLocalPreview);
                          setFoodLocalPreview(obj);
                          const url = await uploadPhoto(file);
                          if (url) setFoodImageUrl(url);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                    {(foodImageUrl || foodLocalPreview) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (foodLocalPreview) URL.revokeObjectURL(foodLocalPreview);
                          setFoodLocalPreview(null);
                          setFoodImageUrl("");
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        সরান
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    মেনু সেকশন *
                  </label>
                  <select
                    value={foodSectionKey}
                    onChange={(e) =>
                      setFoodSectionKey(e.target.value as FoodSectionKey)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="BREAKFAST">সকালের নাশতা</option>
                    <option value="LUNCH_AMISH">দুপুরের খাবার (আমিষ)</option>
                    <option value="LUNCH_VEG">দুপুরের খাবার (নিরামিষ)</option>
                    <option value="AFTERNOON_SNACKS">বিকেলের নাশতা</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রকাশনা অবস্থা
                  </label>
                  <select
                    value={foodStatus}
                    onChange={(e) =>
                      setFoodStatus(e.target.value as PublicationStatus)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="DRAFT">খসড়া (Draft)</option>
                    <option value="PENDING_APPROVAL">অনুমোদনের অপেক্ষায়</option>
                    <option value="PUBLISHED">প্রকাশিত (Published)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  খাবারের নাম *
                </label>
                <input
                  type="text"
                  required
                  value={foodName}
                  onChange={(e) => setFoodName(e.target.value)}
                  placeholder="যেমন: লুচি / পরোটা"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    সংক্ষিপ্ত বিবরণ (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={foodDesc}
                    onChange={(e) => setFoodDesc(e.target.value)}
                    placeholder="পরিবেশন বা উপকরণের তথ্য"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={foodOrder}
                    onChange={(e) => setFoodOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={foodActive}
                  onChange={(e) => setFoodActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  আইটেমটি সক্রিয় রাখুন
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFoodModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy || uploadingImage}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white disabled:opacity-60"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* GAME MODAL */}
      {gameModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                {editingGameId ? "খেলার তথ্য সম্পাদনা" : "নতুন খেলা যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setGameModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveGameForm} className="mt-4 space-y-3.5">
              {/* Image upload preview */}
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#78A98B]/40 bg-white p-3.5 sm:flex-row">
                {gameLocalPreview || gameImageUrl ? (
                  <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-[#78A98B]/40">
                    <Image
                      src={gameLocalPreview || gameImageUrl}
                      alt="খেলার ছবি প্রিভিউ"
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                    <ActivityIcon iconKey={gameIconKey} className="h-7 w-7" />
                  </div>
                )}
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <p className="text-xs font-bold text-slate-700">
                    খেলার ছবি (ঐচ্ছিক, সর্বোচ্চ ৫ MB)
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white">
                      <Upload className="h-4 w-4" />
                      ছবি আপলোড
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const obj = URL.createObjectURL(file);
                          if (gameLocalPreview) URL.revokeObjectURL(gameLocalPreview);
                          setGameLocalPreview(obj);
                          const url = await uploadPhoto(file);
                          if (url) setGameImageUrl(url);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                    {(gameImageUrl || gameLocalPreview) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (gameLocalPreview) URL.revokeObjectURL(gameLocalPreview);
                          setGameLocalPreview(null);
                          setGameImageUrl("");
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        সরান
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্যাটাগরি *
                  </label>
                  <select
                    value={gameCategory}
                    onChange={(e) =>
                      setGameCategory(e.target.value as GameCategory)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="CHILDREN">শিশুদের খেলা</option>
                    <option value="ADULT">বড়দের খেলা</option>
                    <option value="FAMILY">পারিবারিক খেলা</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রকাশনা অবস্থা
                  </label>
                  <select
                    value={gameStatus}
                    onChange={(e) =>
                      setGameStatus(e.target.value as PublicationStatus)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="DRAFT">খসড়া (Draft)</option>
                    <option value="PENDING_APPROVAL">অনুমোদনের অপেক্ষায়</option>
                    <option value="PUBLISHED">প্রকাশিত (Published)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={gameOrder}
                    onChange={(e) => setGameOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    খেলার নাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={gameName}
                    onChange={(e) => setGameName(e.target.value)}
                    placeholder="যেমন: Musical Chair"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    বয়স / অংশগ্রহণকারী ধরন
                  </label>
                  <input
                    type="text"
                    value={gameAge}
                    onChange={(e) => setGameAge(e.target.value)}
                    placeholder="যেমন: শিশু (৩–১২ বছর)"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  আইকন নির্বাচন
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {ACTIVITY_ICON_OPTIONS.map(({ key, label, Icon }) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setGameIconKey(key)}
                      className={`inline-flex min-h-[44px] items-center gap-1 rounded-xl border px-2.5 py-1.5 text-xs font-semibold ${
                        gameIconKey === key
                          ? "border-[#286B50] bg-[#DFF0E3] text-[#286B50]"
                          : "border-slate-200 bg-white text-slate-700"
                      }`}
                    >
                      <Icon className="h-3.5 w-3.5" />
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    সময়সূচি
                  </label>
                  <input
                    type="text"
                    value={gameTime}
                    onChange={(e) => setGameTime(e.target.value)}
                    placeholder="সকাল ১০:০০ – ১২:৩০"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    অংশগ্রহণকারী সীমা (ঐচ্ছিক)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={1000}
                    value={gameLimit}
                    onChange={(e) => setGameLimit(e.target.value)}
                    placeholder="সীমা না থাকলে ফাঁকা"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    পুরস্কার তথ্য
                  </label>
                  <input
                    type="text"
                    value={gamePrize}
                    onChange={(e) => setGamePrize(e.target.value)}
                    placeholder="বিজয়ীদের পুরস্কার"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  সংক্ষিপ্ত বিবরণ
                </label>
                <input
                  type="text"
                  value={gameDesc}
                  onChange={(e) => setGameDesc(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  খেলার নিয়মাবলি ও নির্দেশনা
                </label>
                <textarea
                  rows={2}
                  value={gameRules}
                  onChange={(e) => setGameRules(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-3 py-2">
                <input
                  type="checkbox"
                  checked={gameActive}
                  onChange={(e) => setGameActive(e.target.checked)}
                  className="h-5 w-5 accent-[#286B50]"
                />
                <span className="text-sm font-semibold text-slate-700">
                  খেলাটি সক্রিয় রাখুন
                </span>
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setGameModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy || uploadingImage}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ACTIVITY MODAL */}
      {actModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                {editingActId
                  ? "বিশেষ আয়োজন সম্পাদনা"
                  : "নতুন বিশেষ আয়োজন যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setActModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveActivityForm} className="mt-4 space-y-3.5">
              {/* Image upload preview */}
              <div className="flex flex-col items-center gap-3 rounded-2xl border border-[#78A98B]/40 bg-white p-3.5 sm:flex-row">
                {actLocalPreview || actImageUrl ? (
                  <div className="relative h-20 w-28 shrink-0 overflow-hidden rounded-xl border border-[#78A98B]/40">
                    <Image
                      src={actLocalPreview || actImageUrl}
                      alt="আয়োজনের ছবি প্রিভিউ"
                      fill
                      sizes="120px"
                      className="object-cover"
                    />
                  </div>
                ) : (
                  <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-xl bg-[#DFF0E3] text-[#286B50]">
                    <ActivityIcon iconKey={actIconKey} className="h-7 w-7" />
                  </div>
                )}
                <div className="flex-1 space-y-2 text-center sm:text-left">
                  <p className="text-xs font-bold text-slate-700">
                    আয়োজনের ছবি (ঐচ্ছিক, সর্বোচ্চ ৫ MB)
                  </p>
                  <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
                    <label className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-[#286B50] px-3.5 py-2 text-xs font-bold text-white">
                      <Upload className="h-4 w-4" />
                      ছবি আপলোড
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        disabled={uploadingImage}
                        onChange={async (e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          const obj = URL.createObjectURL(file);
                          if (actLocalPreview) URL.revokeObjectURL(actLocalPreview);
                          setActLocalPreview(obj);
                          const url = await uploadPhoto(file);
                          if (url) setActImageUrl(url);
                          e.target.value = "";
                        }}
                        className="sr-only"
                      />
                    </label>
                    {(actImageUrl || actLocalPreview) && (
                      <button
                        type="button"
                        onClick={() => {
                          if (actLocalPreview) URL.revokeObjectURL(actLocalPreview);
                          setActLocalPreview(null);
                          setActImageUrl("");
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-bold text-rose-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        সরান
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    আয়োজনের ধরন
                  </label>
                  <select
                    value={actType}
                    onChange={(e) => setActType(e.target.value as ActivityType)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="CULTURAL">সাংস্কৃতিক অনুষ্ঠান</option>
                    <option value="PHOTO_BOOTH">ফটো বুথ</option>
                    <option value="KIDS_CORNER">কিডস কর্নার</option>
                    <option value="OPEN_MIC">ওপেন মাইক</option>
                    <option value="LUCKY_DRAW">র‍্যাফল ড্র</option>
                    <option value="SPECIAL_AWARD">বিশেষ সম্মাননা</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রকাশনা অবস্থা
                  </label>
                  <select
                    value={actStatus}
                    onChange={(e) =>
                      setActStatus(e.target.value as PublicationStatus)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="DRAFT">খসড়া (Draft)</option>
                    <option value="PENDING_APPROVAL">অনুমোদনের অপেক্ষায়</option>
                    <option value="PUBLISHED">প্রকাশিত (Published)</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={actOrder}
                    onChange={(e) => setActOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    শিরোনাম *
                  </label>
                  <input
                    type="text"
                    required
                    value={actTitle}
                    onChange={(e) => setActTitle(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    সময়সূচি
                  </label>
                  <input
                    type="text"
                    value={actTime}
                    onChange={(e) => setActTime(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  উপ-শিরোনাম
                </label>
                <input
                  type="text"
                  value={actSubtitle}
                  onChange={(e) => setActSubtitle(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  বিবরণ
                </label>
                <textarea
                  rows={2}
                  value={actDesc}
                  onChange={(e) => setActDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  মূল আকর্ষণসমূহ (প্রতি লাইনে একটি করে লিখুন)
                </label>
                <textarea
                  rows={3}
                  value={actHighlightsText}
                  onChange={(e) => setActHighlightsText(e.target.value)}
                  placeholder="সংগীত পরিবেশনা&#10;নৃত্য&#10;আবৃত্তি"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              {actType === "LUCKY_DRAW" && (
                <div className="space-y-3 rounded-2xl border border-[#F5C65D] bg-white p-3.5">
                  <p className="text-xs font-bold text-[#286B50]">
                    র‍্যাফল ড্র কনফিগারেশন
                  </p>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      পুরস্কারের ক্যাটাগরি (প্রতি লাইনে একটি)
                    </label>
                    <textarea
                      rows={3}
                      value={actPrizeCatsText}
                      onChange={(e) => setActPrizeCatsText(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      যোগ্য টিকিট বিবরণ
                    </label>
                    <input
                      type="text"
                      value={actEligibleTicketsText}
                      onChange={(e) =>
                        setActEligibleTicketsText(e.target.value)
                      }
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-700">
                      পুরস্কার বিতরণ নির্দেশনা
                    </label>
                    <input
                      type="text"
                      value={actPrizeDistNote}
                      onChange={(e) => setActPrizeDistNote(e.target.value)}
                      className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                    />
                  </div>
                </div>
              )}

              <div className="flex flex-wrap gap-3">
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <input
                    type="checkbox"
                    checked={actOptional}
                    onChange={(e) => setActOptional(e.target.checked)}
                    className="h-5 w-5 accent-[#286B50]"
                  />
                  <span className="text-sm font-semibold text-slate-700">
                    ঐচ্ছিক আয়োজন
                  </span>
                </label>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <input
                    type="checkbox"
                    checked={actActive}
                    onChange={(e) => setActActive(e.target.checked)}
                    className="h-5 w-5 accent-[#286B50]"
                  />
                  <span className="text-sm font-semibold text-slate-700">
                    সক্রিয় রাখুন
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setActModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy || uploadingImage}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SCHEDULE MODAL */}
      {schModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-3 sm:p-6"
        >
          <div className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-2xl border border-[#78A98B]/50 bg-[#FFF8E9] p-5 shadow-2xl">
            <div className="flex items-center justify-between border-b border-[#78A98B]/30 pb-3">
              <h2 className="text-lg font-bold text-[#286B50]">
                {editingSchId
                  ? "সময়সূচি সম্পাদনা"
                  : "নতুন সময়সূচি যুক্ত করুন"}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setSchModalOpen(false)}
                className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={saveScheduleForm} className="mt-4 space-y-3.5">
              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  পর্বের শিরোনাম *
                </label>
                <input
                  type="text"
                  required
                  value={schTitle}
                  onChange={(e) => setSchTitle(e.target.value)}
                  placeholder="যেমন: উদ্বোধনী অনুষ্ঠান"
                  className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    শুরুর সময় *
                  </label>
                  <input
                    type="text"
                    required
                    value={schStart}
                    onChange={(e) => setSchStart(e.target.value)}
                    placeholder="যেমন: 9:30 AM"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    শেষ সময় (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={schEnd}
                    onChange={(e) => setSchEnd(e.target.value)}
                    placeholder="যেমন: 10:00 AM"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রদর্শিত সময় (ঐচ্ছিক)
                  </label>
                  <input
                    type="text"
                    value={schRange}
                    onChange={(e) => setSchRange(e.target.value)}
                    placeholder="ফাঁকা থাকলে শুরু–শেষ স্বয়ংক্রিয়ভাবে বসবে"
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    ক্রম
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={200}
                    value={schOrder}
                    onChange={(e) => setSchOrder(Number(e.target.value) || 1)}
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-xs font-bold text-slate-700">
                  বিবরণ (ঐচ্ছিক)
                </label>
                <textarea
                  rows={2}
                  value={schDesc}
                  onChange={(e) => setSchDesc(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs font-bold text-slate-700">
                    প্রকাশনা অবস্থা
                  </label>
                  <select
                    value={schStatus}
                    onChange={(e) =>
                      setSchStatus(e.target.value as PublicationStatus)
                    }
                    className="min-h-[44px] w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base"
                  >
                    <option value="DRAFT">খসড়া (Draft)</option>
                    <option value="PENDING_APPROVAL">অনুমোদনের অপেক্ষায়</option>
                    <option value="PUBLISHED">প্রকাশিত (Published)</option>
                  </select>
                </div>
                <label className="flex min-h-[44px] cursor-pointer items-center gap-2 self-end rounded-xl border border-slate-200 bg-white px-3 py-2">
                  <input
                    type="checkbox"
                    checked={schActive}
                    onChange={(e) => setSchActive(e.target.checked)}
                    className="h-5 w-5 accent-[#286B50]"
                  />
                  <span className="text-sm font-semibold text-slate-700">
                    সক্রিয় রাখুন
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setSchModalOpen(false)}
                  className="min-h-[44px] rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="min-h-[44px] rounded-xl bg-[#286B50] px-5 py-2 text-sm font-bold text-white"
                >
                  সংরক্ষণ করুন
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
