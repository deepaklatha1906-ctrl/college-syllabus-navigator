"use client";

import { useMemo, useState } from "react";

import { GRADE_BANDS } from "@/lib/grade-bands";
import { buildCalcPlan, calculateOutcome, clamp, type Scheme } from "@/lib/marks-calculator";

const inputClass =
  "w-full rounded-lg border border-zinc-300 bg-white px-3 py-2 text-sm text-zinc-900 shadow-sm outline-none transition focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200";

/**
 * Interactive mark calculator for one course.
 * Displays the scheme, takes the student's internal scores and computes the
 * end-semester marks needed to reach a target total.
 */
export function MarkCalculator({ schemes }: { schemes: Scheme[] }) {
  const [schemeIndex, setSchemeIndex] = useState(0);
  const [scores, setScores] = useState<Record<string, number>>({});
  const [target, setTarget] = useState(60);

  const scheme = schemes[schemeIndex] ?? schemes[0];
  const plan = useMemo(() => (scheme ? buildCalcPlan(scheme) : null), [scheme]);
  const outcome = useMemo(
    () => (plan ? calculateOutcome(plan, scores, target) : null),
    [plan, scores, target],
  );

  if (!scheme || !plan || !outcome) return null;

  const setScore = (key: string, value: string) => {
    const parsed = Number.parseFloat(value);
    setScores((previous) => ({ ...previous, [key]: Number.isFinite(parsed) ? parsed : 0 }));
  };

  return (
    <section
      aria-labelledby="mark-calculator-heading"
      className="rounded-xl border border-zinc-200 bg-white shadow-sm"
    >
      <div className="border-b border-zinc-100 px-5 py-4">
        <h2 id="mark-calculator-heading" className="text-lg font-semibold tracking-tight text-zinc-900">
          Mark calculator
        </h2>
        <p className="mt-1 text-sm text-zinc-500">
          Enter your internal marks to see your total and what you need in the end-semester exam.
        </p>
      </div>

      <div className="space-y-6 px-5 py-5">
        {schemes.length > 1 ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-medium uppercase tracking-wide text-zinc-500">Scheme</span>
            {schemes.map((item, index) => (
              <button
                key={index}
                type="button"
                onClick={() => {
                  setSchemeIndex(index);
                  setScores({});
                }}
                aria-pressed={index === schemeIndex}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  index === schemeIndex
                    ? "bg-emerald-600 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
                }`}
              >
                {item.name}
              </button>
            ))}
          </div>
        ) : null}

        <div>
          <h3 className="text-sm font-semibold text-zinc-900">Mark scheme</h3>
          <ul className="mt-2 divide-y divide-zinc-100 rounded-lg border border-zinc-200 text-sm">
            {scheme.components.map((component, index) => (
              <li key={index} className="px-3 py-2">
                <div className="flex items-center justify-between gap-3">
                  <span className="text-zinc-800">{component.name}</span>
                  <span className="shrink-0 text-zinc-500">
                    {component.weightage != null
                      ? `${component.weightage}%`
                      : component.maxMarks != null
                        ? `${component.maxMarks} marks`
                        : "—"}
                  </span>
                </div>
                {component.children.length > 0 ? (
                  <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-zinc-500">
                    {component.children.map((child, childIndex) => (
                      <li key={childIndex}>
                        {child.name}
                        {child.weightage != null ? ` (${child.weightage}%)` : ""}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ul>
        </div>

        <fieldset>
          <legend className="text-sm font-semibold text-zinc-900">
            {plan.caName ?? "Continuous assessment"} scores
          </legend>

          {plan.leaves.length === 0 ? (
            <label className="mt-2 block text-sm">
              <span className="mb-1 block font-medium text-zinc-700">
                Internal total (out of {plan.caWeight})
              </span>
              <input
                type="number"
                min={0}
                max={plan.caWeight}
                step={0.5}
                value={scores.ca ?? ""}
                onChange={(event) => setScore("ca", event.target.value)}
                className={inputClass}
              />
            </label>
          ) : (
            <div className="mt-2 grid gap-3 sm:grid-cols-2">
              {plan.leaves.map((leaf) => {
                const entered = clamp(scores[leaf.key] ?? 0, 0, leaf.weight);
                const contributed = entered * (leaf.courseMarks / leaf.weight);
                return (
                  <label key={leaf.key} className="block text-sm">
                    <span className="mb-1 flex items-baseline justify-between gap-2">
                      <span className="font-medium text-zinc-700">{leaf.name}</span>
                      <span className="text-xs text-zinc-400">out of {leaf.weight}</span>
                    </span>
                    <input
                      type="number"
                      min={0}
                      max={leaf.weight}
                      step={0.5}
                      value={scores[leaf.key] ?? ""}
                      onChange={(event) => setScore(leaf.key, event.target.value)}
                      className={inputClass}
                    />
                    <span className="mt-1 block text-xs text-zinc-400">
                      → {contributed.toFixed(1)} of {leaf.courseMarks.toFixed(1)} subject marks
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        <div className="rounded-lg bg-zinc-50 p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs uppercase tracking-wide text-zinc-500">Internal total</p>
              <p className="text-2xl font-semibold text-zinc-900">
                {outcome.caEarned.toFixed(1)}
                <span className="text-sm font-normal text-zinc-500"> / {plan.caWeight}</span>
              </p>
            </div>
            <label className="text-sm">
              <span className="mb-1 block text-xs uppercase tracking-wide text-zinc-500">Target total</span>
              <input
                type="number"
                min={0}
                max={100}
                step={1}
                value={target}
                onChange={(event) => setTarget(clamp(Number(event.target.value), 0, 100))}
                className={`${inputClass} w-28`}
              />
            </label>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {GRADE_BANDS.map((band) => (
              <button
                key={band.grade}
                type="button"
                onClick={() => setTarget(band.min)}
                aria-pressed={target === band.min}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  target === band.min
                    ? "bg-emerald-600 text-white"
                    : "border border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300"
                }`}
              >
                {band.grade} ({band.min}+)
              </button>
            ))}
          </div>
          <p className="mt-2 text-xs text-zinc-400">
            Grade bands are institution defaults - check your regulation or type any target total.
          </p>
        </div>

        <div aria-live="polite" className="rounded-lg border px-4 py-3 text-sm">
          {outcome.status === "reached" ? (
            <p className="border-emerald-200 text-emerald-900">
              Target reached with your internal marks. You need 0 in the end-semester exam.
            </p>
          ) : outcome.status === "possible" ? (
            <p className="text-zinc-800">
              You need{" "}
              <strong className="text-lg text-emerald-700">{outcome.neededEse.toFixed(1)}</strong>{" "}
              more marks in the end-semester exam (out of {plan.eseWeight}) - about{" "}
              {outcome.neededEsePercent?.toFixed(0)}%.
            </p>
          ) : outcome.status === "impossible" ? (
            <p className="text-red-800">
              Not reachable: even full marks in the end-semester exam gives a maximum of{" "}
              {outcome.maxTotal.toFixed(1)}.
            </p>
          ) : (
            <p className="text-amber-800">
              This course has no end-semester exam (100% continuous assessment) - the target is not
              reachable with your current marks.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
