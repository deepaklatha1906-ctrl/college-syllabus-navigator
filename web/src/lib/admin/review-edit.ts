/**
 * Pure document-editing logic for the admin review screen.
 *
 * The review UI edits only a subset of the normalized JSON; everything else
 * (outcomes, mappings, extra parser fields) must survive a save untouched.
 * Keeping this pure makes it unit testable without a database or request.
 */

import type { NormalizedCourse } from "./schema";

export const ACTIVITY_KINDS = [
  "ACTIVITY",
  "SUGGESTED_ACTIVITY",
  "PRACTICAL",
  "MANDATED_ACTIVITY",
  "OTHER",
] as const;

export type ActivityKindValue = (typeof ACTIVITY_KINDS)[number];

export type ActivityEdit = { kind: string; description: string };
export type TopicEdit = { title: string; content: string | null };
export type UnitEdit = {
  title: string;
  content: string | null;
  language: string;
  activities: ActivityEdit[];
  topics: TopicEdit[];
};
export type MarkEdit = { name: string; weightage: number | null };
export type CourseEdit = {
  code: string;
  title: string;
  lecture: number;
  tutorial: number;
  practical: number;
  credits: number;
  objectives: string[];
  units: UnitEdit[];
  marks: MarkEdit[];
  activities: ActivityEdit[];
};

function validKind(kind: string): ActivityKindValue {
  return (ACTIVITY_KINDS as readonly string[]).includes(kind) ? (kind as ActivityKindValue) : "OTHER";
}

function mergeActivity(
  old: { kind: string; description: string; marks?: number | null } | undefined,
  edit: ActivityEdit,
) {
  return {
    ...(old ?? {}),
    kind: validKind(edit.kind),
    description: edit.description.trim(),
    // Marks parsed from the PDF are not editable in the form - keep them.
    marks: old?.marks ?? null,
  };
}

/** Apply the review-form edits to one course, preserving everything not edited. */
export function patchCourse(course: NormalizedCourse, edit: CourseEdit): void {
  if (edit.title.trim()) course.title = edit.title.trim();
  course.code = edit.code.trim() || null;
  course.credits = {
    lecture: edit.lecture,
    tutorial: edit.tutorial,
    practical: edit.practical,
    credits: edit.credits,
  };
  course.objectives = edit.objectives.map((line) => line.trim()).filter(Boolean);

  course.units = edit.units.map((unit, unitIndex) => {
    const old = course.units[unitIndex];
    return {
      ...(old ?? { topics: [], activities: [] }),
      ordinal: unitIndex + 1,
      title: unit.title.trim() || `Unit ${unitIndex + 1}`,
      content: unit.content?.trim() || null,
      language: unit.language === "ta" ? "ta" : "en",
      activities: unit.activities.map((activity, activityIndex) =>
        mergeActivity(old?.activities[activityIndex], activity),
      ),
      topics: unit.topics.map((topic, topicIndex) => {
        const oldTopic = old?.topics[topicIndex];
        return {
          ...(oldTopic ?? { activities: [] }),
          title: topic.title.trim() || `Topic ${topicIndex + 1}`,
          content: topic.content?.trim() || null,
        };
      }),
    };
  });

  // Top-level mark components, in the same order the form rendered them.
  let markCursor = 0;
  course.mark_schemes = course.mark_schemes.map((scheme) => ({
    ...scheme,
    components: scheme.components.map((component) => {
      const mark = edit.marks[markCursor];
      markCursor += 1;
      if (!mark) return component;
      return {
        ...component,
        name: mark.name.trim() || component.name,
        weightage: mark.weightage ?? component.weightage,
      };
    }),
  }));

  course.activities = edit.activities
    .map((activity, index) => mergeActivity(course.activities[index], activity))
    .filter((activity) => activity.description.length > 0);
}

/** Split a textarea into one entry per line. */
export function splitLines(value: string): string[] {
  return value
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
}
