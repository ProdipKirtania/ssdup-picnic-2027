"use client";

import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  Copy,
  Lock,
  Maximize2,
  Minimize2,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Sparkles,
  Trophy,
} from "lucide-react";
import { toBengaliDigits } from "@/lib/bengali";
import type {
  RaffleDrawMode,
  RaffleOverviewData,
  RafflePoolConfig,
  RaffleWinnerRecord,
} from "@/types/raffle";

interface RaffleManagerProps {
  isSuperAdmin: boolean;
}

export function RaffleManager({ isSuperAdmin }: RaffleManagerProps) {
  const [data, setData] = useState<RaffleOverviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [config, setConfig] = useState<RafflePoolConfig>({
    include_under_3: false,
    include_committee: true,
    include_unpaid: false,
  });
  const [drawMode, setDrawMode] = useState<RaffleDrawMode>("SINGLE_STAGE");
  const [prizeTitle, setPrizeTitle] = useState("");
  const [batchCount, setBatchCount] = useState("5");

  const [latestStageWinner, setLatestStageWinner] =
    useState<RaffleWinnerRecord | null>(null);
  const [stageView, setStageView] = useState(false);

  const loadOverview = useCallback(
    async (override?: RafflePoolConfig) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams();
        if (override) {
          params.set("include_under_3", String(override.include_under_3));
          params.set("include_committee", String(override.include_committee));
          params.set("include_unpaid", String(override.include_unpaid));
        }
        const res = await fetch(`/api/v1/admin/raffle?${params.toString()}`);
        const json = await res.json();
        if (!res.ok) {
          setError(json?.message_bn || "র‍্যাফল তথ্য লোড করা যায়নি।");
          return;
        }
        const overview = json as RaffleOverviewData;
        setData(overview);
        if (overview.active_draw) {
          setConfig(overview.active_draw.config);
          setDrawMode(overview.active_draw.draw_mode);
        }
        if (!prizeTitle && overview.prize_categories.length > 0) {
          setPrizeTitle(overview.prize_categories[0]);
        }
      } catch {
        setError("নেটওয়ার্ক সমস্যা হয়েছে।");
      } finally {
        setLoading(false);
      }
    },
    [prizeTitle]
  );

  useEffect(() => {
    loadOverview();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleToggleConfig(next: RafflePoolConfig) {
    setConfig(next);
    if (!data?.active_draw) {
      await loadOverview(next);
    }
  }

  async function handleLockPool() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/raffle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "LOCK_POOL",
          draw_mode: drawMode,
          config,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "পুল লক করা যায়নি।");
        return;
      }
      setData(json.overview as RaffleOverviewData);
    } finally {
      setBusy(false);
    }
  }

  async function handleRunDraw() {
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/raffle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RUN_DRAW",
          draw_mode: drawMode,
          prize_title_bn: prizeTitle,
          count:
            drawMode === "BATCH_CATEGORY"
              ? Math.max(1, Number.parseInt(batchCount || "1", 10))
              : 1,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "র‍্যাফল ড্র চালানো যায়নি।");
        return;
      }
      setData(json.overview as RaffleOverviewData);
      const newly = json.newly_drawn as RaffleWinnerRecord[];
      if (newly && newly.length > 0) {
        setLatestStageWinner(newly[0]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleRedraw(winnerId: string) {
    const reason = window.prompt(
      "পুনঃড্র (Redraw) করার কারণ লিখুন (যেমন: অনুপস্থিত / অযোগ্য):"
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/raffle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "REDRAW",
          winner_id: winnerId,
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "পুনঃড্র করা যায়নি।");
        return;
      }
      setData(json.overview as RaffleOverviewData);
      if (json.replacement) {
        setLatestStageWinner(json.replacement as RaffleWinnerRecord);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleResetSession() {
    const reason = window.prompt(
      "বর্তমান লক করা ড্র সেশন রিসেট করার কারণ লিখুন:"
    );
    if (!reason || reason.trim().length < 3) return;
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/v1/admin/raffle", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "RESET_SESSION",
          reason: reason.trim(),
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json?.message_bn || "সেশন রিসেট করা যায়নি।");
        return;
      }
      setLatestStageWinner(null);
      setData(json.overview as RaffleOverviewData);
    } finally {
      setBusy(false);
    }
  }

  async function handleCopyWhatsapp() {
    if (!data?.whatsapp_announcement_text) return;
    try {
      await navigator.clipboard.writeText(data.whatsapp_announcement_text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore clipboard errors cleanly
    }
  }

  if (loading && !data) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600">
        র‍্যাফল ড্র ডেটা লোড হচ্ছে...
      </div>
    );
  }

  if (!data) return null;

  const isLocked = Boolean(data.active_draw);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(data.whatsapp_announcement_text)}`;

  return (
    <div className="space-y-5">
      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          {error}
        </div>
      )}

      {/* Stage Winner Spotlight (Projector-friendly) */}
      {(latestStageWinner || stageView) && (
        <section
          data-testid="raffle-stage-spotlight"
          className={`rounded-3xl border-4 border-[#F5C65D] bg-gradient-to-br from-[#1B4936] to-[#286B50] text-center text-white shadow-xl ${
            stageView ? "p-8 sm:p-14" : "p-6"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold text-[#F5C65D]">
              <Sparkles className="h-4 w-4" />
              <span>র‍্যাফল ড্র স্টেজ স্পটলাইট</span>
            </span>
            <button
              type="button"
              onClick={() => setStageView((v) => !v)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/15 px-3 text-xs font-bold text-white hover:bg-white/25"
            >
              {stageView ? (
                <>
                  <Minimize2 className="h-4 w-4" />
                  <span>স্বাভাবিক ভিউ</span>
                </>
              ) : (
                <>
                  <Maximize2 className="h-4 w-4" />
                  <span>বড় স্টেজ ভিউ</span>
                </>
              )}
            </button>
          </div>

          {latestStageWinner ? (
            <div className="mt-4 space-y-2">
              <p className="text-sm font-bold uppercase tracking-wide text-[#F5C65D] sm:text-base">
                🏆 {latestStageWinner.prize_title_bn}
              </p>
              <p className="font-mono text-4xl font-extrabold tracking-tight text-white sm:text-6xl">
                {latestStageWinner.ticket_code}
              </p>
              <p className="text-2xl font-bold text-[#DFF0E3] sm:text-4xl">
                {latestStageWinner.winner_name_bn}
              </p>
              <p className="text-xs text-emerald-100 sm:text-sm">
                ট্র্যাকিং: {latestStageWinner.tracking_code} • টিকিটের ধরন:{" "}
                {latestStageWinner.ticket_type_bn}
              </p>
            </div>
          ) : (
            <p className="py-6 text-base text-[#DFF0E3]">
              ড্র চালালে বিজয়ী টিকিট এখানে বড় পর্দায় প্রদর্শিত হবে।
            </p>
          )}
        </section>
      )}

      {/* Pool Eligibility & SHA-256 Audit Lock */}
      <section className="rounded-2xl border border-[#78A98B]/60 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-base font-bold text-[#286B50]">
              <ShieldCheck className="h-5 w-5 text-[#286B50]" />
              <span>ধাপ ১: যোগ্য টিকিট পুল কনফিগার ও লক করুন</span>
            </h2>
            <p className="text-xs text-slate-600">
              ডিফল্টভাবে শুধুমাত্র পরিশোধিত (`PAID` / `FREE`) এবং সক্রিয় (`SOLD`) টিকিট অন্তর্ভুক্ত হয়; একজন অংশগ্রহণকারী একবারই বিজয়ী হতে পারবেন।
            </p>
          </div>
          <span
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              isLocked
                ? "bg-emerald-100 text-emerald-800"
                : "bg-amber-100 text-amber-900"
            }`}
          >
            {isLocked
              ? `পুল লকড (${toBengaliDigits(data.eligible_preview.total_eligible)}টি বাকি)`
              : `পুল প্রিভিউ: ${toBengaliDigits(data.eligible_preview.total_eligible)}টি যোগ্য টিকিট`}
          </span>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {[
            {
              key: "include_under_3" as const,
              label: "অনূর্ধ্ব ৩ (ফ্রি) শিশু অন্তর্ভুক্ত",
            },
            {
              key: "include_committee" as const,
              label: "কমিটি সদস্য অন্তর্ভুক্ত",
            },
            {
              key: "include_unpaid" as const,
              label: "বকেয়া/সংরক্ষিত টিকিট অন্তর্ভুক্ত",
            },
          ].map((opt) => (
            <label
              key={opt.key}
              className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-xl border border-slate-200 bg-[#FFFDF7] px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <input
                type="checkbox"
                disabled={isLocked || busy}
                checked={config[opt.key]}
                onChange={(e) =>
                  handleToggleConfig({ ...config, [opt.key]: e.target.checked })
                }
                className="h-4 w-4 accent-[#286B50]"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-3 py-2 text-xs">
          <div className="min-w-0">
            <span className="font-bold text-slate-700">পুল অডিট SHA-256 হ্যাশ: </span>
            <span
              data-testid="raffle-pool-hash"
              className="break-all font-mono text-[11px] text-[#1E3A8A]"
            >
              {data.active_draw?.pool_hash_sha256 ||
                data.eligible_preview.pool_hash_sha256}
            </span>
          </div>

          <div className="flex flex-wrap gap-2">
            {!isLocked ? (
              <button
                type="button"
                disabled={busy || data.eligible_preview.total_eligible === 0}
                onClick={handleLockPool}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#286B50] px-4 text-xs font-bold text-white hover:bg-[#1E533E] disabled:opacity-50"
              >
                <Lock className="h-4 w-4" />
                <span>যোগ্য পুল লক করুন</span>
              </button>
            ) : (
              isSuperAdmin && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={handleResetSession}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-red-300 bg-white px-4 text-xs font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>নতুন ড্র সেশন শুরু</span>
                </button>
              )
            )}
          </div>
        </div>
      </section>

      {/* Draw Execution Controls */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="flex items-center gap-2 text-base font-bold text-[#1E3A8A]">
          <Trophy className="h-5 w-5 text-[#D97706]" />
          <span>ধাপ ২: ক্রিপ্টোগ্রাফিক র‍্যাফল ড্র পরিচালনা (৩টি মোড)</span>
        </h2>

        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          {(
            [
              {
                mode: "SINGLE_STAGE" as const,
                title: "একক স্টেজ ড্র",
                desc: "একবারে ১টি পুরস্কারের বিজয়ী নির্বাচন",
              },
              {
                mode: "BATCH_CATEGORY" as const,
                title: "ব্যাচ ক্যাটাগরি ড্র",
                desc: "একসাথে একাধিক (যেমন ৫টি সান্ত্বনা পুরস্কার)",
              },
              {
                mode: "TIER_ALL" as const,
                title: "পূর্ণ পুরস্কার সুইপ",
                desc: "বাকি থাকা সব পুরস্কারের তালিকা একসাথে",
              },
            ] as const
          ).map((item) => (
            <button
              key={item.mode}
              type="button"
              onClick={() => setDrawMode(item.mode)}
              className={`min-h-[54px] rounded-xl border p-3 text-left transition-colors ${
                drawMode === item.mode
                  ? "border-[#286B50] bg-[#DFF0E3]/60 text-[#26352D]"
                  : "border-slate-200 bg-[#FFFDF7] text-slate-700"
              }`}
            >
              <p className="text-xs font-bold sm:text-sm">{item.title}</p>
              <p className="text-[11px] text-slate-600">{item.desc}</p>
            </button>
          ))}
        </div>

        <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-4">
          {drawMode !== "TIER_ALL" && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-xs font-bold text-slate-700">
                পুরস্কারের নাম / ক্যাটাগরি
              </label>
              <input
                type="text"
                list="prize-categories-list"
                value={prizeTitle}
                onChange={(e) => setPrizeTitle(e.target.value)}
                placeholder="যেমন: প্রথম মেগা পুরস্কার"
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
              <datalist id="prize-categories-list">
                {data.prize_categories.map((cat) => (
                  <option key={cat} value={cat} />
                ))}
              </datalist>
            </div>
          )}

          {drawMode === "BATCH_CATEGORY" && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700">
                বিজয়ী সংখ্যা
              </label>
              <input
                type="number"
                min={1}
                max={25}
                value={batchCount}
                onChange={(e) => setBatchCount(e.target.value)}
                className="min-h-[44px] w-full rounded-xl border border-slate-300 px-3 text-base"
              />
            </div>
          )}

          <div className="flex items-end sm:col-span-1">
            <button
              type="button"
              disabled={
                busy || !isLocked || data.eligible_preview.total_eligible === 0
              }
              onClick={handleRunDraw}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#B91C1C] px-4 text-sm font-bold text-white hover:bg-[#991B1B] disabled:opacity-50"
            >
              <Sparkles className="h-4 w-4" />
              <span>ড্র চালান</span>
            </button>
          </div>
        </div>
      </section>

      {/* Winners List + WhatsApp Announcement */}
      <section className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-[#1E3A8A]">
            ঘোষিত বিজয়ী তালিকা ({toBengaliDigits(data.winners.length)} জন)
          </h2>
          {data.winners.length > 0 && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleCopyWhatsapp}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                {copied ? (
                  <>
                    <CheckCircle2 className="h-4 w-4 text-emerald-700" />
                    <span>কপি হয়েছে</span>
                  </>
                ) : (
                  <>
                    <Copy className="h-4 w-4" />
                    <span>টেক্সট কপি করুন</span>
                  </>
                )}
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 text-xs font-bold text-white hover:bg-emerald-800"
              >
                <Share2 className="h-4 w-4" />
                <span>WhatsApp-এ শেয়ার করুন</span>
              </a>
            </div>
          )}
        </div>

        {data.winners.length === 0 ? (
          <p className="mt-3 text-xs text-slate-500">
            এখনো কোনো বিজয়ী নির্বাচিত হয়নি। পুল লক করে ড্র শুরু করুন।
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {data.winners.map((w) => (
              <div
                key={w.id}
                data-testid="raffle-winner-row"
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-[#FFFDF7] p-3 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-[#286B50] px-2 py-0.5 font-mono font-bold text-white">
                      {w.ticket_code}
                    </span>
                    <strong className="text-sm text-[#1E3A8A]">
                      {w.prize_title_bn}
                    </strong>
                  </div>
                  <p className="text-sm font-bold text-[#26352D]">
                    {w.winner_name_bn}
                  </p>
                  <p className="text-slate-600">
                    ট্র্যাকিং: {w.tracking_code} • {w.ticket_type_bn} • ড্র:{" "}
                    {new Date(w.drawn_at).toLocaleTimeString("bn-BD")}
                  </p>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setLatestStageWinner(w)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 font-bold text-slate-700"
                  >
                    <Maximize2 className="h-3.5 w-3.5" />
                    <span>স্টেজে দেখুন</span>
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleRedraw(w.id)}
                    className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-red-200 bg-white px-3 font-bold text-red-700 hover:bg-red-50 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>পুনঃড্র (Redraw)</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {data.voided_winners.length > 0 && (
          <div className="mt-4 border-t border-slate-200 pt-3">
            <h3 className="text-xs font-bold text-slate-600">
              পুনঃড্র হওয়া / বাতিল ফলাফল ({toBengaliDigits(data.voided_winners.length)})
            </h3>
            <div className="mt-2 space-y-1.5">
              {data.voided_winners.map((vw) => (
                <div
                  key={vw.id}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-[11px] text-slate-600"
                >
                  <span className="font-mono font-bold line-through">
                    {vw.ticket_code}
                  </span>{" "}
                  — {vw.winner_name_bn} ({vw.prize_title_bn}) • কারণ:{" "}
                  <strong className="text-red-700">{vw.redraw_reason}</strong>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
