"""FastAPI API that exposes the name similarity service."""

from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from ocr import MAX_IMAGE_BYTES, router as ocr_router

from khmer_nlp import detect_script, phonetic_key, romanize_khmer, to_latin_representation
from name_similarity import (
    KHMER_VARIANTS,
    compare_names,
    levenshtein_distance,
    normalize_name,
)
from schemas import (
    LIKELY_MATCH_THRESHOLD,
    MAX_DUPLICATE_CANDIDATES,
    MAX_NAME_LENGTH,
    REVIEW_THRESHOLD,
    THRESHOLD_VERSION,
    CompareRequest,
    CompareResponse,
    DuplicateCandidateResult,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    ErrorResponse,
    HealthResponse,
    MatchDecision,
    RomanizeRequest,
    RomanizeResponse,
)

MAX_REQUEST_BYTES = 16_384
MAX_OCR_REQUEST_BYTES = MAX_IMAGE_BYTES + 16_384

app = FastAPI(
    title="Khmer Name Matching API",
    version="0.1.0",
    description=(
        "Khmer/Latin name comparison and duplicate-candidate evidence API. "
        "Similarity scores are review signals only and do not establish identity."
    ),
    openapi_tags=[
        {"name": "health", "description": "Service health checks."},
        {"name": "names", "description": "Name comparison and duplicate-candidate operations."},
    ],
    responses={
        400: {"model": ErrorResponse, "description": "Invalid request."},
        413: {"model": ErrorResponse, "description": "Request too large."},
    },
)
app.include_router(ocr_router)


def _validation_error_response(exc: RequestValidationError) -> JSONResponse:
    errors = exc.errors()
    for error in errors:
        loc = error.get("loc", ())
        field = loc[-1] if loc else None
        err_type = error.get("type", "")

        if "candidates" in loc:
            if err_type == "missing":
                return JSONResponse(
                    status_code=422, content={"error": "candidates is required"}
                )
            if field == "candidates" and err_type == "list_type":
                return JSONResponse(
                    status_code=422, content={"error": "candidates must be an array"}
                )
            if err_type == "too_short":
                return JSONResponse(
                    status_code=422,
                    content={"error": "At least one candidate name is required"},
                )
            if err_type == "too_long":
                return JSONResponse(
                    status_code=422,
                    content={
                        "error": (
                            f"At most {MAX_DUPLICATE_CANDIDATES} candidate names are allowed"
                        )
                    },
                )
            return JSONResponse(
                status_code=422,
                content={
                    "error": (
                        f"Each candidate must be a non-empty string of at most "
                        f"{MAX_NAME_LENGTH} characters"
                    )
                },
            )
        if field == "name":
            if err_type in {"missing", "string_type"}:
                return JSONResponse(
                    status_code=422, content={"error": "name must be a string"}
                )
            if err_type == "string_too_short":
                return JSONResponse(
                    status_code=422, content={"error": "name must be non-empty"}
                )
            if err_type == "string_too_long":
                return JSONResponse(
                    status_code=422,
                    content={"error": f"name must be at most {MAX_NAME_LENGTH} characters"},
                )
        if field == "khmerName":
            if err_type in {"missing", "string_type"}:
                return JSONResponse(
                    status_code=422,
                    content={"error": "khmerName must be a string"},
                )
            if err_type == "string_too_short":
                return JSONResponse(
                    status_code=422,
                    content={"error": "khmerName must be non-empty"},
                )
            if err_type == "string_too_long":
                return JSONResponse(
                    status_code=422,
                    content={"error": f"khmerName must be at most {MAX_NAME_LENGTH} characters"},
                )
        if field in {"firstName", "secondName"}:
            if err_type in {"missing", "string_type"}:
                return JSONResponse(
                    status_code=422,
                    content={"error": "firstName and secondName must both be strings"},
                )
            if err_type == "string_too_short":
                return JSONResponse(
                    status_code=422,
                    content={"error": "firstName and secondName must both be non-empty"},
                )
            if err_type == "string_too_long":
                return JSONResponse(
                    status_code=422,
                    content={"error": f"Each name must be at most {MAX_NAME_LENGTH} characters"},
                )
            if err_type == "extra_forbidden":
                return JSONResponse(
                    status_code=422,
                    content={"error": f"Unexpected field: {field}"},
                )
            return JSONResponse(
                status_code=422,
                content={"error": "firstName and secondName must both be strings"},
            )

        if err_type == "extra_forbidden" and isinstance(field, str):
            return JSONResponse(
                status_code=422, content={"error": f"Unexpected field: {field}"}
            )
        if err_type == "json_invalid":
            return JSONResponse(
                status_code=422, content={"error": "Request body must be valid JSON"}
            )

    return JSONResponse(status_code=422, content={"error": "Invalid request body"})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    return _validation_error_response(exc)


@app.middleware("http")
async def limit_request_size(request: Request, call_next):
    max_bytes = (
        MAX_OCR_REQUEST_BYTES
        if request.url.path == "/api/ocr/extract"
        else MAX_REQUEST_BYTES
    )
    content_length = request.headers.get("content-length")
    if request.url.path == "/api/ocr/extract" and not content_length:
        return JSONResponse(status_code=411, content={"error": "Content-Length is required"})
    if content_length:
        try:
            if int(content_length) > max_bytes:
                return JSONResponse(
                    status_code=413, content={"error": "Request body is too large"}
                )
        except ValueError:
            return JSONResponse(
                status_code=400, content={"error": "Invalid Content-Length"}
            )
    return await call_next(request)


@app.get(
    "/api/health",
    response_model=HealthResponse,
    tags=["health"],
    summary="Health check",
    description="Returns service health status.",
)
def health() -> HealthResponse:
    return HealthResponse(status="ok")


async def _compare_names(payload: CompareRequest, request: Request) -> CompareResponse:
    raw_body = await request.body()
    if not raw_body:
        raise HTTPException(status_code=422, detail="Request body is required")
    if len(raw_body) > MAX_REQUEST_BYTES:
        raise HTTPException(status_code=413, detail="Request body is too large")

    if len(payload.firstName) > MAX_NAME_LENGTH or len(payload.secondName) > MAX_NAME_LENGTH:
        raise HTTPException(
            status_code=413,
            detail=f"Each name must be at most {MAX_NAME_LENGTH} characters",
        )

    return _comparison_response(payload.firstName, payload.secondName)


def _classify_score(score: int | None) -> MatchDecision:
    if score is None:
        return "unavailable"
    if score < REVIEW_THRESHOLD:
        return "no_match"
    if score < LIKELY_MATCH_THRESHOLD:
        return "review"
    return "likely_match"


def _comparison_response(first_name: str, second_name: str) -> CompareResponse:
    result = compare_names(first_name, second_name)
    method = (
        "dictionary-assisted"
        if result.method == "dictionary-assisted Levenshtein"
        else result.method.lower()
    )
    decision = _classify_score(result.score)
    return CompareResponse(
        score=result.score,
        explanation=result.explanation,
        distance=result.edit_distance,
        maxLength=result.compared_length,
        method=method,
        matchedVariant=result.matched_variant,
        variantType=result.variant_type,
        dictionaryEntry=(
            result.dictionary_entry.khmer if result.dictionary_entry is not None else None
        ),
        decision=decision,
        thresholdVersion=THRESHOLD_VERSION if result.score is not None else None,
    )


def _similarity_score(left: str, right: str) -> int | None:
    if not left or not right:
        return None
    compared_length = max(len(left), len(right))
    distance = levenshtein_distance(left, right)
    return int(((compared_length - distance) / compared_length) * 100 + 0.5)


def _duplicate_candidate_result(name: str, candidate: str) -> DuplicateCandidateResult:
    comparison = compare_names(name, candidate)
    source_latin = to_latin_representation(name)
    candidate_latin = to_latin_representation(candidate)

    entry = next(
        (
            value
            for key, value in KHMER_VARIANTS.items()
            if normalize_name(key) == normalize_name(name)
        ),
        None,
    )
    if entry is not None:
        reference = next(
            (variant for variant in entry.variants if variant.kind == "mock-reference"),
            entry.variants[0],
        )
        source_latin = normalize_name(reference.latin)

    spelling = _similarity_score(
        normalize_name(source_latin), normalize_name(candidate_latin)
    )
    variant_scores = (
        [
            score
            for variant in entry.variants
            if variant.kind != "mock-reference"
            if (
                score := _similarity_score(
                    normalize_name(variant.latin), normalize_name(candidate_latin)
                )
            )
            is not None
        ]
        if entry is not None
        else []
    )
    variant_score = max(variant_scores) if variant_scores else None
    phonetic = _similarity_score(
        phonetic_key(source_latin), phonetic_key(candidate_latin)
    )

    available_scores = [
        score
        for score in (spelling, variant_score, phonetic)
        if score is not None
    ]
    score = comparison.score if available_scores else None
    matched_by = (
        "spelling"
        if comparison.method == "dictionary-assisted Levenshtein" and spelling == 100
        else "variant"
        if comparison.method == "dictionary-assisted Levenshtein" and variant_score == 100
        else "similarity"
    )
    return DuplicateCandidateResult(
        candidate=candidate,
        spelling=spelling,
        variant=variant_score,
        phonetic=phonetic,
        score=score,
        matchedBy=matched_by,
        decision=_classify_score(score),
    )


COMPARE_RESPONSES = {
    413: {"model": ErrorResponse, "description": "Request body is too large."},
    422: {"model": ErrorResponse, "description": "Invalid request body or fields."},
    500: {"model": ErrorResponse, "description": "Internal server error."},
}

ROMANIZE_RESPONSES = {
    413: {"model": ErrorResponse, "description": "Request body is too large."},
    422: {"model": ErrorResponse, "description": "Invalid request body or Khmer name."},
    500: {"model": ErrorResponse, "description": "Internal server error."},
}

DUPLICATE_CHECK_RESPONSES = {
    413: {"model": ErrorResponse, "description": "Request body is too large."},
    422: {"model": ErrorResponse, "description": "Invalid request or candidate list."},
    500: {"model": ErrorResponse, "description": "Internal server error."},
}


@app.post(
    "/api/compare",
    response_model=CompareResponse,
    responses=COMPARE_RESPONSES,
    tags=["names"],
    summary="Compare two names",
    description=(
        "Compares two names using the hybrid dictionary + XGBoost Khmer/Latin matcher. "
        "Scores are review signals, not identity evidence."
    ),
)
async def compare(payload: CompareRequest, request: Request) -> CompareResponse:
    return await _compare_names(payload, request)


@app.post(
    "/api/duplicates/check",
    response_model=DuplicateCheckResponse,
    responses=DUPLICATE_CHECK_RESPONSES,
    tags=["names"],
    summary="Compare a name against candidate names",
    description=(
        "Uses the hybrid compare engine for each candidate while retaining component "
        "spelling, variant, and phonetic evidence, a per-candidate decision, and the "
        "highest-ranked candidate. Scores are review evidence."
    ),
)
async def check_duplicates(
    payload: DuplicateCheckRequest, request: Request
) -> DuplicateCheckResponse:
    raw_body = await request.body()
    if not raw_body:
        raise HTTPException(status_code=422, detail="Request body is required")
    if len(raw_body) > MAX_REQUEST_BYTES:
        raise HTTPException(status_code=413, detail="Request body is too large")

    results = [
        _duplicate_candidate_result(payload.name, candidate)
        for candidate in payload.candidates
    ]
    results.sort(
        key=lambda item: (
            item.score is not None,
            item.score if item.score is not None else -1,
        ),
        reverse=True,
    )
    best_match = results[0].candidate if results and results[0].score is not None else None

    return DuplicateCheckResponse(
        name=payload.name,
        results=results,
        bestMatch=best_match,
    )


@app.post(
    "/api/romanize",
    response_model=RomanizeResponse,
    responses=ROMANIZE_RESPONSES,
    tags=["names"],
    summary="Romanize a Khmer name",
    description=(
        "Returns known dictionary spelling candidates when available; otherwise returns "
        "an approximate rule-based romanization. Verify results against a trusted record."
    ),
)
async def romanize_name(
    payload: RomanizeRequest, request: Request
) -> RomanizeResponse:
    raw_body = await request.body()
    if not raw_body:
        raise HTTPException(status_code=422, detail="Request body is required")
    if len(raw_body) > MAX_REQUEST_BYTES:
        raise HTTPException(status_code=413, detail="Request body is too large")
    if detect_script(payload.khmerName) not in {"khmer", "mixed"}:
        raise HTTPException(status_code=422, detail="khmerName must contain Khmer characters")

    normalized_name = normalize_name(payload.khmerName)
    dictionary_entry = next(
        (
            entry
            for name, entry in KHMER_VARIANTS.items()
            if normalize_name(name) == normalized_name
        ),
        None,
    )
    if dictionary_entry is not None:
        romanized_names = list(
            dict.fromkeys(
                variant.latin
                for variant in dictionary_entry.variants
                if variant.kind != "name-order-candidate"
            )
        )
        method = "dictionary"
    else:
        romanized_name = romanize_khmer(payload.khmerName).title()
        romanized_names = [romanized_name] if romanized_name else []
        method = "rule-based"

    if not romanized_names:
        raise HTTPException(status_code=422, detail="Could not romanize khmerName")

    return RomanizeResponse(
        romanizedNames=romanized_names,
        method=method,
        note=(
            "Spelling suggestions only; dictionary candidates are not authoritative, "
            "and Khmer names can have multiple valid Latin spellings. Verify against a "
            "trusted record."
        ),
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(request: Request, exc: HTTPException) -> JSONResponse:
    detail = exc.detail if isinstance(exc.detail, str) else "Request failed"
    return JSONResponse(status_code=exc.status_code, content={"error": detail})


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
    return JSONResponse(status_code=500, content={"error": "Internal server error"})


def main() -> None:
    import argparse

    import uvicorn

    parser = argparse.ArgumentParser(description="Run the local similarity API.")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8000)
    args = parser.parse_args()

    uvicorn.run("api_server:app", host=args.host, port=args.port, reload=False)


if __name__ == "__main__":
    main()
