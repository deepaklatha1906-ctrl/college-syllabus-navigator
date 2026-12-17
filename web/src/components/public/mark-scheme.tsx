import type { MarkComponentView, MarkSchemeView } from "@/lib/syllabus";

function WeightBar({ value }: { value: number }) {
  return (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-zinc-100" role="presentation">
      <div
        className="h-full rounded-full bg-emerald-500"
        style={{ width: `${Math.min(100, Math.max(0, value))}%` }}
      />
    </div>
  );
}

function ComponentRow({ component }: { component: MarkComponentView }) {
  return (
    <li>
      <div className="flex items-center justify-between gap-3 text-sm">
        <span className="font-medium text-zinc-800">{component.name}</span>
        <span className="shrink-0 text-zinc-500">
          {component.weightage != null
            ? `${component.weightage}%`
            : component.maxMarks != null
              ? `${component.maxMarks} marks`
              : ""}
        </span>
      </div>
      {component.weightage != null ? <WeightBar value={component.weightage} /> : null}
      {component.children.length > 0 ? (
        <ul className="mt-2 space-y-1 border-l border-zinc-200 pl-3 text-xs text-zinc-600">
          {component.children.map((child, index) => (
            <li key={index} className="flex justify-between gap-2">
              <span>{child.name}</span>
              <span className="shrink-0 text-zinc-400">
                {child.weightage != null
                  ? `${child.weightage}%`
                  : child.maxMarks != null
                    ? `${child.maxMarks}`
                    : ""}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </li>
  );
}

export function MarkSchemeCard({ scheme }: { scheme: MarkSchemeView }) {
  return (
    <div className="rounded-xl border border-zinc-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-semibold text-zinc-900">{scheme.name}</h3>
      <ul className="mt-3 space-y-4">
        {scheme.components.map((component, index) => (
          <ComponentRow key={index} component={component} />
        ))}
      </ul>
    </div>
  );
}
