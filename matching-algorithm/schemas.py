"""Pydantic schemas for the name similarity API."""

from __future__ import annotations

from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

MAX_NAME_LENGTH = 150
MAX_DUPLICATE_CANDIDATES = 50

RomanisationVariantKind = Literal[
    "mock-reference",
    "spelling-candidate",
    "spacing-candidate",
    "name-order-candidate",
]

CompareMethod = Literal["levenshtein", "dictionary-assisted", "hybrid-xgboost", "unavailable"]

MatchDecision = Literal["no_match", "review", "likely_match", "unavailable"]

THRESHOLD_VERSION = "v1-50-80"
REVIEW_THRESHOLD = 50
LIKELY_MATCH_THRESHOLD = 80


class CompareRequest(BaseModel):
    """Request body for name comparison."""

    model_config = ConfigDict(extra="forbid")

    firstName: str = Field(
        ...,
        min_length=1,
        max_length=MAX_NAME_LENGTH,
        description="First name to compare (Khmer, Latin, or mixed script).",
        examples=["សុខ ដារ៉ា"],
    )
    secondName: str = Field(
        ...,
        min_length=1,
        max_length=MAX_NAME_LENGTH,
        description="Second name to compare against firstName.",
        examples=["Sokh Dara"],
    )


class RomanizeRequest(BaseModel):
    """Request body for Khmer name romanization."""

    model_config = ConfigDict(extra="forbid")

    khmerName: str = Field(
        ...,
        min_length=1,
        max_length=MAX_NAME_LENGTH,
        description="Khmer name to romanize.",
        examples=["សុខ ដារ៉ា"],
    )


class RomanizeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    romanizedNames: list[str] = Field(
        ..., description="Possible Latin spellings, in preferred-candidate order."
    )
    method: Literal["dictionary", "rule-based"] = Field(
        ..., description="Romanization method used."
    )
    note: str = Field(..., description="Limitation of the generated spelling.")


class DuplicateCheckRequest(BaseModel):
    """Request body for comparing one name against candidate names."""

    model_config = ConfigDict(extra="forbid")

    name: str = Field(
        ...,
        min_length=1,
        max_length=MAX_NAME_LENGTH,
        description="Name to compare against each candidate.",
        examples=["សុខ ដារ៉ា"],
    )
    candidates: list[
        Annotated[str, Field(min_length=1, max_length=MAX_NAME_LENGTH)]
    ] = Field(
        ...,
        min_length=1,
        max_length=MAX_DUPLICATE_CANDIDATES,
        description=f"Candidate names to compare (1–{MAX_DUPLICATE_CANDIDATES}).",
        examples=[["Sokh Dara", "Sok Dara"]],
    )


class CompareResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    score: int | None = Field(
        None,
        ge=0,
        le=100,
        description="Similarity score 0-100, or null when comparison is unavailable.",
    )
    explanation: str = Field(..., description="Human-readable explanation of the result.")
    distance: int | None = Field(None, ge=0, description="Levenshtein edit distance.")
    maxLength: int | None = Field(
        None, ge=0, description="Compared length used for score calculation."
    )
    method: CompareMethod = Field(
        ..., description="Comparison method: levenshtein, dictionary-assisted, or unavailable."
    )
    matchedVariant: str | None = Field(
        None, description="Best matched Latin variant for dictionary-assisted comparisons."
    )
    variantType: RomanisationVariantKind | None = Field(
        None, description="Kind of matched romanisation variant."
    )
    dictionaryEntry: str | None = Field(
        None, description="Khmer dictionary name used for cross-script comparison."
    )
    decision: MatchDecision = Field(
        "unavailable",
        description="Threshold band: no_match (<50), review (50-79), likely_match (>=80).",
    )
    thresholdVersion: str | None = Field(
        None,
        description="Version identifier of the threshold policy applied.",
    )


class DuplicateCandidateResult(BaseModel):
    model_config = ConfigDict(extra="forbid")

    candidate: str
    spelling: int | None = Field(
        ..., ge=0, le=100, description="Spelling similarity score, or null if unavailable."
    )
    variant: int | None = Field(
        ..., ge=0, le=100, description="Best known variant similarity score, or null if unavailable."
    )
    phonetic: int | None = Field(
        ..., ge=0, le=100, description="Phonetic similarity score, or null if unavailable."
    )
    score: int | None = Field(
        ..., ge=0, le=100, description="Hybrid comparison score, or null if comparison is unavailable."
    )
    matchedBy: Literal["spelling", "variant", "similarity"]
    decision: MatchDecision


class DuplicateCheckResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    name: str
    results: list[DuplicateCandidateResult]
    bestMatch: str | None = Field(
        ..., description="Highest-ranked candidate, or null when no score is available."
    )


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ok"]


class ErrorResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    error: str = Field(..., description="Error message.", examples=["Invalid request body"])
