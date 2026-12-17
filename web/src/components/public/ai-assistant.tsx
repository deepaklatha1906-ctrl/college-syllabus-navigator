"use client";

import { useState } from "react";

import { Markdown } from "./markdown";

type Mode = "ask" | "summary" | "plan";

type AskResponse = {
  answer: string;
  sources: {
    courseCode: string | null;
    courseTitle: string;
    unitTitle: string | null;
    courseSlug: string;
    departmentSlug: string;
    programmeSlug: string;
  }[];
  cached: boolean;
  cacheKey: string;
};

type SummaryResponse = { summary: string; unitTitle: string; cached: boolean; cacheKey: string };
type PlanResponse = { plan: string; courseTitle: string; cached: boolean; cacheKey: string };

const buttonClass =
  "inline-flex items-center justify-center rounded-lg bg-emerald-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-emerald-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 disabled:opacity-50";
const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200";
const miniButton =
  "rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-600 transition hover:bg-zinc-50 disabled:opacity-50";

/** Regenerate + delete controls shown above each AI output. */
function OutputActions({
  cached,
  disabled,
  onRegenerate,
  onDelete,
}: {
  cached: boolean;
  disabled: boolean;
  onRegenerate: () => void;
  onDelete: () => void;
}) {
  return (
    <div className="mb-2 flex items-center justify-between gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
        {cached ? "Stored answer" : "Answer"}
      </p>
      <div className="flex gap-1">
        <button type="button" onClick={onRegenerate} disabled={disabled} className={miniButton}>
          ↻ Regenerate
        </button>
        <button
          type="button"
          onClick={onDelete}
          className={miniButton}
          aria-label="Delete this output"
          title="Deletes this output from the cache"
        >
          ×
        </button>
      </div>
    </div>
  );
}

/** AI study help for one course: ask, summarize a unit, or build a study plan. */
export function AiAssistant({
  courseId,
  units,
}: {
  courseId: string;
  units: { id: string; title: string }[];
}) {
  const [mode, setMode] = useState<Mode>("ask");
  const [question, setQuestion] = useState("");
  const [unitId, setUnitId] = useState(units[0]?.id ?? "");
  const [days, setDays] = useState(5);
  const [hours, setHours] = useState(2);
  const [loading, setLoading] = useState<Mode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [answer, setAnswer] = useState<AskResponse | null>(null);
  const [summary, setSummary] = useState<SummaryResponse | null>(null);
  const [plan, setPlan] = useState<PlanResponse | null>(null);

  async function post<T>(url: string, body: unknown, kind: Mode): Promise<T | null> {
    setLoading(kind);
    setError(null);
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) {
        setError((data as { error?: string } | null)?.error ?? "Something went wrong.");
        return null;
      }
      return data as T;
    } catch {
      setError("Could not reach the AI assistant. Check your connection and try again.");
      return null;
    } finally {
      setLoading(null);
    }
  }

  const ask = async (refresh = false, prompt = question) => {
    const text = prompt.trim();
    if (text.length < 3) {
      setError("Type a question first.");
      return;
    }
    const result = await post<AskResponse>("/api/ai/ask", { question: text, refresh }, "ask");
    if (result) {
      setQuestion(text);
      setAnswer(result);
    }
  };

  const runSummary = async (refresh = false) => {
    if (!unitId) {
      setError("Choose a unit first.");
      return;
    }
    const result = await post<SummaryResponse>("/api/ai/summary", { unitId, refresh }, "summary");
    if (result) setSummary(result);
  };

  const runPlan = async (refresh = false) => {
    const result = await post<PlanResponse>(
      "/api/ai/study-plan",
      { courseId, days, hoursPerDay: hours, refresh },
      "plan",
    );
    if (result) setPlan(result);
  };

  /** Delete a stored output from the cache and hide it. */
  const deleteOutput = async (cacheKey: string, hide: () => void) => {
    hide();
    try {
      await fetch("/api/ai/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ cacheKey }),
      });
    } catch {
      // Best effort - the output is hidden locally either way.
    }
  };

  const tabs: { id: Mode; label: string }[] = [
    { id: "ask", label: "Ask a question" },
    { id: "summary", label: "Unit summary" },
    { id: "plan", label: "Study plan" },
  ];

  return (
    <section
      aria-labelledby="ai-heading"
      className="rounded-xl border border-emerald-200 bg-gradient-to-b from-emerald-50/60 to-white p-5 shadow-sm"
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 id="ai-heading" className="text-lg font-semibold tracking-tight text-zinc-900">
          AI study help
        </h2>
        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-medium text-emerald-800">
          grounded in this syllabus
        </span>
      </div>

      <div role="tablist" aria-label="AI modes" className="mt-3 flex flex-wrap gap-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={mode === tab.id}
            onClick={() => setMode(tab.id)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition ${
              mode === tab.id
                ? "bg-emerald-600 text-white"
                : "border border-emerald-200 bg-white text-emerald-800 hover:bg-emerald-50"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {mode === "ask" ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-700">Your question</span>
            <textarea
              value={question}
              onChange={(event) => setQuestion(event.target.value)}
              rows={2}
              maxLength={500}
              placeholder="e.g. What is covered in differential calculus?"
              className={inputClass}
            />
          </label>
          <button type="button" onClick={() => ask()} disabled={loading !== null} className={buttonClass}>
            {loading === "ask" ? "Thinking…" : "Ask"}
          </button>
        </div>
      ) : null}

      {mode === "summary" ? (
        <div className="mt-4 space-y-3">
          <label className="block text-sm">
            <span className="mb-1 block font-medium text-zinc-700">Unit</span>
            <select value={unitId} onChange={(event) => setUnitId(event.target.value)} className={inputClass}>
              {units.map((unit) => (
                <option key={unit.id} value={unit.id}>
                  {unit.title}
                </option>
              ))}
            </select>
          </label>
          <button type="button" onClick={() => runSummary()} disabled={loading !== null} className={buttonClass}>
            {loading === "summary" ? "Summarizing…" : "Summarize unit"}
          </button>
        </div>
      ) : null}

      {mode === "plan" ? (
        <div className="mt-4 space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Days available</span>
              <input
                type="number"
                min={1}
                max={30}
                value={days}
                onChange={(event) => setDays(Number(event.target.value))}
                className={inputClass}
              />
            </label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">Hours per day</span>
              <input
                type="number"
                min={0.5}
                max={12}
                step={0.5}
                value={hours}
                onChange={(event) => setHours(Number(event.target.value))}
                className={inputClass}
              />
            </label>
          </div>
          <button type="button" onClick={() => runPlan()} disabled={loading !== null} className={buttonClass}>
            {loading === "plan" ? "Planning…" : "Create study plan"}
          </button>
        </div>
      ) : null}

      <div aria-live="polite" className="mt-4 space-y-3">
        {error ? (
          <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>
        ) : null}

        {answer ? (
          <div className="rounded-lg border border-emerald-200 bg-white p-4 text-sm">
            <OutputActions
              cached={answer.cached}
              disabled={loading !== null}
              onRegenerate={() => ask(true)}
              onDelete={() => deleteOutput(answer.cacheKey, () => setAnswer(null))}
            />
            <Markdown>{answer.answer}</Markdown>
            {answer.sources.length > 0 ? (
              <div className="mt-3 border-t border-zinc-100 pt-2">
                <p className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Sources</p>
                <ul className="mt-1 space-y-1 text-xs">
                  {answer.sources.map((source, index) => (
                    <li key={index}>
                      <a
                        href={`/${source.departmentSlug}/${source.programmeSlug}/courses/${source.courseSlug}`}
                        className="text-emerald-700 underline decoration-emerald-300 underline-offset-2"
                      >
                        {source.courseCode ? `${source.courseCode} · ` : ""}
                        {source.courseTitle}
                        {source.unitTitle ? ` · ${source.unitTitle}` : ""}
                      </a>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>
        ) : null}

        {summary ? (
          <div className="rounded-lg border border-emerald-200 bg-white p-4 text-sm">
            <OutputActions
              cached={summary.cached}
              disabled={loading !== null}
              onRegenerate={() => runSummary(true)}
              onDelete={() => deleteOutput(summary.cacheKey, () => setSummary(null))}
            />
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {summary.unitTitle}
            </p>
            <Markdown>{summary.summary}</Markdown>
          </div>
        ) : null}

        {plan ? (
          <div className="rounded-lg border border-emerald-200 bg-white p-4 text-sm">
            <OutputActions
              cached={plan.cached}
              disabled={loading !== null}
              onRegenerate={() => runPlan(true)}
              onDelete={() => deleteOutput(plan.cacheKey, () => setPlan(null))}
            />
            <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-zinc-500">
              {plan.courseTitle} · {days} day plan
            </p>
            <Markdown>{plan.plan}</Markdown>
          </div>
        ) : null}
      </div>
    </section>
  );
}
