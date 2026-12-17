"""Normalized syllabus JSON produced by the ingestion pipeline.

This is the contract between the parser, the validators, the admin review
screen and the database writer. Keep it department-agnostic.
"""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal

from pydantic import BaseModel, Field

Severity = Literal["error", "warning", "info"]
ActivityKind = Literal["ACTIVITY", "SUGGESTED_ACTIVITY", "PRACTICAL", "MANDATED_ACTIVITY", "OTHER"]
ResourceKind = Literal["BOOK", "LINK", "OTHER"]
OutcomeType = Literal["PO", "PSO"]


class Issue(BaseModel):
    """A validation problem flagged for the admin review screen."""

    severity: Severity
    code: str
    message: str
    location: str | None = None


class CreditInfo(BaseModel):
    lecture: int = 0
    tutorial: int = 0
    practical: int = 0
    credits: float = 0


class CurriculumCourse(BaseModel):
    """One row of a semester curriculum table."""

    code: str | None
    title: str
    course_type: str | None = None
    category: str | None = None
    lecture: int = 0
    tutorial: int = 0
    practical: int = 0
    contact_periods: int | None
    credits: float | None
    semester: int


class ActivityOut(BaseModel):
    kind: ActivityKind
    description: str
    marks: float | None = None
    unit_title: str | None = None


class TopicOut(BaseModel):
    title: str
    content: str | None = None
    activities: list[ActivityOut] = Field(default_factory=list)


class UnitOut(BaseModel):
    ordinal: int
    title: str
    content: str | None = None
    language: str = "en"
    topics: list[TopicOut] = Field(default_factory=list)
    activities: list[ActivityOut] = Field(default_factory=list)


class MarkComponentOut(BaseModel):
    name: str
    weightage: float | None = None
    max_marks: float | None = None
    children: list[MarkComponentOut] = Field(default_factory=list)


class MarkSchemeOut(BaseModel):
    name: str
    components: list[MarkComponentOut] = Field(default_factory=list)


class ResourceOut(BaseModel):
    kind: ResourceKind
    title: str
    url: str | None = None


class OutcomeMappingOut(BaseModel):
    outcome_type: OutcomeType
    outcome_code: str
    weight: int | None = None


class CourseOutcomeOut(BaseModel):
    code: str
    description: str
    mappings: list[OutcomeMappingOut] = Field(default_factory=list)


class CourseOut(BaseModel):
    code: str | None
    title: str
    semester: int | None = None
    course_type: str | None = None
    category: str | None = None
    credits: CreditInfo = Field(default_factory=CreditInfo)
    has_detail: bool = False
    language: str = "en"
    objectives: list[str] = Field(default_factory=list)
    units: list[UnitOut] = Field(default_factory=list)
    activities: list[ActivityOut] = Field(default_factory=list)
    mark_schemes: list[MarkSchemeOut] = Field(default_factory=list)
    resources: list[ResourceOut] = Field(default_factory=list)
    outcomes: list[CourseOutcomeOut] = Field(default_factory=list)
    page_start: int | None = None
    page_end: int | None = None


class SemesterOut(BaseModel):
    number: int
    courses: list[CurriculumCourse] = Field(default_factory=list)


class ProgrammeInfo(BaseModel):
    university: str | None = None
    department: str | None = None
    programme: str | None = None
    regulation_year: int | None = None


class DocumentInfo(BaseModel):
    file_name: str
    page_count: int
    parser_version: str
    extracted_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class NormalizedSyllabus(BaseModel):
    document: DocumentInfo
    programme: ProgrammeInfo
    semesters: list[SemesterOut] = Field(default_factory=list)
    courses: list[CourseOut] = Field(default_factory=list)
    issues: list[Issue] = Field(default_factory=list)


MarkComponentOut.model_rebuild()
