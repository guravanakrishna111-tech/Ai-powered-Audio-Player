from fastapi import APIRouter, HTTPException, Query

from app.services import recommender

router = APIRouter(tags=["recommendations"])


@router.get("/recommendations/{song_id}")
def get_recommendations(
    song_id: int,
    limit: int = Query(5, ge=1, le=20),
    exclude_ids: str | None = Query(None, description="Comma-separated song IDs to demote"),
) -> dict:
    parsed_excludes: list[int] | None = None
    if exclude_ids:
        parsed_excludes = []
        for token in exclude_ids.split(","):
            token = token.strip()
            if token.isdigit():
                parsed_excludes.append(int(token))
    try:
        return recommender.recommend(song_id, limit, exclude_ids=parsed_excludes)
    except HTTPException:
        raise
    except Exception as exc:  # pragma: no cover - defensive guard for API stability
        raise HTTPException(status_code=500, detail=f"Recommendation failed: {exc}") from exc

