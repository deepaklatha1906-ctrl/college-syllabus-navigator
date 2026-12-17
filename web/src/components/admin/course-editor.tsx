import {
  addActivity,
  addTopic,
  addUnit,
  removeActivity,
  removeTopic,
  removeUnit,
  updateCourse,
} from "@/app/actions/review";
import type { NormalizedCourse } from "@/lib/admin/schema";
import { ACTIVITY_KINDS } from "@/lib/admin/review-edit";

import { buttonClass, Field, inputClass } from "./ui";

const ACTIVITY_LABELS: Record<string, string> = {
  ACTIVITY: "Activity",
  SUGGESTED_ACTIVITY: "Suggested activity",
  PRACTICAL: "Practical",
  MANDATED_ACTIVITY: "Mandated activity",
  OTHER: "Other",
};

const smallButton =
  "rounded-md border border-zinc-300 bg-white px-2 py-1 text-xs font-medium text-zinc-700 hover:bg-zinc-50";

/**
 * Inline editor for one parsed subject.
 *
 * Editable: subject header, objectives, units (name/content/language), topics,
 * unit activities (including practicals), subject-level activities and the
 * top-level mark weights. Outcomes and nested mark components stay read-only -
 * they are structural parse results, corrected by re-ingesting if needed.
 */
export function CourseEditor({
  versionId,
  index,
  course,
  readOnly = false,
  defaultOpen = false,
}: {
  versionId: string;
  index: number;
  course: NormalizedCourse;
  readOnly?: boolean;
  defaultOpen?: boolean;
}) {
  const markComponents = course.mark_schemes.flatMap((scheme) =>
    scheme.components.map((component) => ({ scheme: scheme.name, component })),
  );

  return (
    <details
      id={`course-${index}`}
      open={defaultOpen}
      className="rounded-xl border border-zinc-200 bg-white shadow-sm"
    >
      <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3">
        <span className="rounded bg-zinc-100 px-2 py-0.5 font-mono text-xs text-zinc-600">
          {course.code ?? "NO CODE"}
        </span>
        <span className="font-medium text-zinc-900">{course.title}</span>
        <span className="text-xs text-zinc-500">
          {course.units.length} units · {course.mark_schemes.length} mark scheme(s) ·{" "}
          {course.activities.length} activities · {course.outcomes.length} outcomes
        </span>
        {course.units.length === 0 ? (
          <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 ring-1 ring-inset ring-amber-300">
            NO UNITS
          </span>
        ) : null}
      </summary>

      <div className="border-t border-zinc-100 p-4">
        {readOnly ? (
          <p className="mb-4 rounded-lg border border-zinc-200 bg-zinc-50 px-4 py-2 text-sm text-zinc-600">
            This version is published - content is read-only. Upload the PDF again to create an
            editable version, or rebuild from a draft.
          </p>
        ) : null}

        <form action={updateCourse.bind(null, versionId, index)} className="space-y-5">
          <fieldset disabled={readOnly} className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
              <Field label="Code">
                <input name="code" defaultValue={course.code ?? ""} className={inputClass} />
              </Field>
              <Field label="Subject name">
                <input name="title" defaultValue={course.title} className={inputClass} />
              </Field>
              <Field label="Lecture">
                <input name="lecture" type="number" min={0} max={99} defaultValue={course.credits.lecture} className={inputClass} />
              </Field>
              <Field label="Tutorial">
                <input name="tutorial" type="number" min={0} max={99} defaultValue={course.credits.tutorial} className={inputClass} />
              </Field>
              <Field label="Practical">
                <input name="practical" type="number" min={0} max={99} defaultValue={course.credits.practical} className={inputClass} />
              </Field>
              <Field label="Credits">
                <input name="credits" type="number" min={0} max={99} step="0.5" defaultValue={course.credits.credits} className={inputClass} />
              </Field>
            </div>

            <Field label="Subject details / objectives (one per line)">
              <textarea name="objectives" rows={3} defaultValue={course.objectives.join("\n")} className={inputClass} />
            </Field>

            <section>
              <h4 className="mb-2 text-sm font-semibold text-zinc-900">Units, topics to study and activities</h4>
              {!readOnly ? (
                <p className="mb-2 text-xs text-zinc-500">
                  Adding or removing a unit, topic or activity saves immediately and discards unsaved
                  edits in this form - use &ldquo;Save subject&rdquo; first if you have changes.
                </p>
              ) : null}
              {course.units.length === 0 ? (
                <p className="text-sm text-zinc-500">No units parsed yet - add one below.</p>
              ) : (
                <div className="space-y-3">
                  {course.units.map((unit, unitIndex) => (
                    <div key={unitIndex} className="rounded-lg border border-zinc-200 bg-zinc-50/60 p-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          name="unitTitle"
                          defaultValue={unit.title}
                          aria-label={`Unit ${unitIndex + 1} name`}
                          className={`${inputClass} flex-1`}
                        />
                        <select
                          name="unitLanguage"
                          defaultValue={unit.language}
                          aria-label={`Unit ${unitIndex + 1} language`}
                          className={`${inputClass} w-24`}
                        >
                          <option value="en">EN</option>
                          <option value="ta">TA</option>
                        </select>
                        {!readOnly ? (
                          <button
                            type="submit"
                            formAction={removeUnit.bind(null, versionId, index, unitIndex)}
                            formNoValidate
                            className={buttonClass("danger")}
                            title="Removes the unit immediately; unsaved edits in this form are discarded"
                          >
                            Remove unit
                          </button>
                        ) : null}
                      </div>
                      <textarea
                        name="unitContent"
                        rows={Math.min(6, Math.max(2, Math.ceil((unit.content?.length ?? 0) / 120)))}
                        defaultValue={unit.content ?? ""}
                        aria-label={`Unit ${unitIndex + 1} content`}
                        className={`${inputClass} mt-2`}
                      />

                      <div className="mt-3 rounded-md border border-zinc-200 bg-white p-2">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">Topics</h5>
                          {!readOnly ? (
                            <button
                              type="submit"
                              formAction={addTopic.bind(null, versionId, index, unitIndex)}
                              formNoValidate
                              className={smallButton}
                              title="Adds immediately; unsaved edits in this form are discarded"
                            >
                              + Add topic
                            </button>
                          ) : null}
                        </div>
                        {unit.topics.length === 0 ? (
                          <p className="mt-1 text-xs text-zinc-400">No topics - the unit content is the study material.</p>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {unit.topics.map((topic, topicIndex) => (
                              <div key={topicIndex} className="flex flex-wrap items-start gap-2">
                                <input
                                  name={`topicTitle-${unitIndex}`}
                                  defaultValue={topic.title}
                                  aria-label={`Unit ${unitIndex + 1} topic ${topicIndex + 1} title`}
                                  className={`${inputClass} flex-1`}
                                />
                                <textarea
                                  name={`topicContent-${unitIndex}`}
                                  rows={2}
                                  defaultValue={topic.content ?? ""}
                                  aria-label={`Unit ${unitIndex + 1} topic ${topicIndex + 1} content`}
                                  className={`${inputClass} flex-1`}
                                />
                                {!readOnly ? (
                                  <button
                                    type="submit"
                                    formAction={removeTopic.bind(null, versionId, index, unitIndex, topicIndex)}
                                    formNoValidate
                                    className={smallButton}
                                  >
                                    ×
                                  </button>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="mt-2 rounded-md border border-zinc-200 bg-white p-2">
                        <div className="flex items-center justify-between">
                          <h5 className="text-xs font-semibold uppercase tracking-wide text-zinc-500">
                            Activities / practicals
                          </h5>
                          {!readOnly ? (
                            <button
                              type="submit"
                              formAction={addActivity.bind(null, versionId, index, unitIndex)}
                              formNoValidate
                              className={smallButton}
                              title="Adds immediately; unsaved edits in this form are discarded"
                            >
                              + Add activity
                            </button>
                          ) : null}
                        </div>
                        {unit.activities.length === 0 ? (
                          <p className="mt-1 text-xs text-zinc-400">No activities for this unit.</p>
                        ) : (
                          <div className="mt-2 space-y-2">
                            {unit.activities.map((activity, activityIndex) => (
                              <div key={activityIndex} className="flex flex-wrap items-start gap-2">
                                <select
                                  name={`activityKind-${unitIndex}`}
                                  defaultValue={activity.kind}
                                  aria-label={`Unit ${unitIndex + 1} activity ${activityIndex + 1} kind`}
                                  className={`${inputClass} w-40`}
                                >
                                  {ACTIVITY_KINDS.map((kind) => (
                                    <option key={kind} value={kind}>
                                      {ACTIVITY_LABELS[kind]}
                                    </option>
                                  ))}
                                </select>
                                <textarea
                                  name={`activityDescription-${unitIndex}`}
                                  rows={2}
                                  defaultValue={activity.description}
                                  aria-label={`Unit ${unitIndex + 1} activity ${activityIndex + 1} description`}
                                  className={`${inputClass} flex-1`}
                                />
                                {activity.marks != null ? (
                                  <span className="self-center text-xs text-zinc-500">{activity.marks} marks</span>
                                ) : null}
                                {!readOnly ? (
                                  <button
                                    type="submit"
                                    formAction={removeActivity.bind(null, versionId, index, unitIndex, activityIndex)}
                                    formNoValidate
                                    className={smallButton}
                                  >
                                    ×
                                  </button>
                                ) : null}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            <section>
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-semibold text-zinc-900">Subject-level activities</h4>
                {!readOnly ? (
                  <button
                    type="submit"
                    formAction={addActivity.bind(null, versionId, index, null)}
                    formNoValidate
                    className={smallButton}
                    title="Adds immediately; unsaved edits in this form are discarded"
                  >
                    + Add subject activity
                  </button>
                ) : null}
              </div>
              {course.activities.length === 0 ? (
                <p className="mt-1 text-sm text-zinc-500">No subject-level activities.</p>
              ) : (
                <div className="mt-2 space-y-2">
                  {course.activities.map((activity, activityIndex) => (
                    <div key={activityIndex} className="flex flex-wrap items-start gap-2">
                      <select
                        name="courseActivityKind"
                        defaultValue={activity.kind}
                        aria-label={`Subject activity ${activityIndex + 1} kind`}
                        className={`${inputClass} w-40`}
                      >
                        {ACTIVITY_KINDS.map((kind) => (
                          <option key={kind} value={kind}>
                            {ACTIVITY_LABELS[kind]}
                          </option>
                        ))}
                      </select>
                      <textarea
                        name="courseActivityDescription"
                        rows={2}
                        defaultValue={activity.description}
                        aria-label={`Subject activity ${activityIndex + 1} description`}
                        className={`${inputClass} flex-1`}
                      />
                      {activity.marks != null ? (
                        <span className="self-center text-xs text-zinc-500">{activity.marks} marks</span>
                      ) : null}
                      {!readOnly ? (
                        <button
                          type="submit"
                          formAction={removeActivity.bind(null, versionId, index, null, activityIndex)}
                          formNoValidate
                          className={smallButton}
                        >
                          ×
                        </button>
                      ) : null}
                    </div>
                  ))}
                </div>
              )}
            </section>

            {markComponents.length > 0 ? (
              <section>
                <h4 className="mb-2 text-sm font-semibold text-zinc-900">Mark scheme - top level</h4>
                <div className="space-y-2">
                  {markComponents.map(({ scheme, component }, componentIndex) => (
                    <div key={componentIndex} className="flex flex-wrap items-center gap-2">
                      <span className="w-16 shrink-0 text-xs text-zinc-500">{scheme}</span>
                      <input
                        name="markName"
                        defaultValue={component.name}
                        aria-label={`Mark component ${componentIndex + 1} name`}
                        className={`${inputClass} flex-1`}
                      />
                      <input
                        name="markWeightage"
                        type="number"
                        min={0}
                        max={100}
                        step="0.01"
                        defaultValue={component.weightage ?? ""}
                        aria-label={`Mark component ${componentIndex + 1} weightage`}
                        className={`${inputClass} w-28`}
                      />
                      <span className="text-xs text-zinc-500">%</span>
                    </div>
                  ))}
                </div>
              </section>
            ) : null}

            {!readOnly ? (
              <button type="submit" className={buttonClass("primary")}>
                Save subject
              </button>
            ) : null}
          </fieldset>
        </form>

        {!readOnly ? (
          <form action={addUnit.bind(null, versionId, index)} className="mt-3">
            <button type="submit" className={buttonClass("secondary")}>
              Add unit
            </button>
          </form>
        ) : null}
      </div>
    </details>
  );
}
