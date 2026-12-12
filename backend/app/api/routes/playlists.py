from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.db.connection import db
from app.db.repository import LibraryRepository

router = APIRouter(tags=["playlists"])
repo = LibraryRepository(db)


class PlaylistCreatePayload(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    cover_image: str | None = None


class PlaylistUpdatePayload(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    description: str | None = Field(default=None, max_length=500)
    cover_image: str | None = None


class PlaylistSongPayload(BaseModel):
    song_id: int


@router.get("/playlists")
def list_playlists() -> dict:
    return {"playlists": repo.get_playlists()}


@router.post("/playlists")
def create_playlist(payload: PlaylistCreatePayload) -> dict:
    name = payload.name.strip()
    if not name:
        raise HTTPException(status_code=400, detail="Playlist name cannot be empty")
    playlist = repo.create_playlist(
        name=name,
        description=payload.description,
        cover_image=payload.cover_image,
    )
    return {"playlist": playlist}


@router.get("/playlists/{playlist_id}")
def get_playlist(playlist_id: int) -> dict:
    playlist = repo.get_playlist(playlist_id)
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {"playlist": playlist}


@router.patch("/playlists/{playlist_id}")
def update_playlist(playlist_id: int, payload: PlaylistUpdatePayload) -> dict:
    fields_set = payload.model_fields_set
    if payload.name is not None and not payload.name.strip():
        raise HTTPException(status_code=400, detail="Playlist name cannot be empty")

    playlist = repo.update_playlist(
        playlist_id,
        name=payload.name,
        description=payload.description,
        cover_image=payload.cover_image,
        update_description="description" in fields_set,
        update_cover="cover_image" in fields_set,
    )
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {"playlist": playlist}


@router.delete("/playlists/{playlist_id}")
def delete_playlist(playlist_id: int) -> dict:
    deleted = repo.delete_playlist(playlist_id)
    if not deleted:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {"ok": True, "playlist_id": playlist_id}


@router.post("/playlists/{playlist_id}/songs")
def add_song_to_playlist(playlist_id: int, payload: PlaylistSongPayload) -> dict:
    playlist = repo.add_song_to_playlist(playlist_id, payload.song_id)
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist or song not found")
    return {"playlist": playlist}


@router.delete("/playlists/{playlist_id}/songs/{song_id}")
def remove_song_from_playlist(playlist_id: int, song_id: int) -> dict:
    playlist = repo.remove_song_from_playlist(playlist_id, song_id)
    if not playlist:
        raise HTTPException(status_code=404, detail="Playlist not found")
    return {"playlist": playlist}
