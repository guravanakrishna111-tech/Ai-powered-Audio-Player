from __future__ import annotations

import uuid
from pathlib import Path

from fastapi.testclient import TestClient

from app.api.routes import library as library_route
from app.api.routes import playlists as playlists_route
from app.db.connection import Database
from app.db.repository import LibraryRepository
from app.main import app

_WORKSPACE_DATA = Path(__file__).parent.parent / "data"


def _make_repo(request) -> tuple[Database, LibraryRepository]:
    _WORKSPACE_DATA.mkdir(parents=True, exist_ok=True)
    db_path = _WORKSPACE_DATA / f"_test_pl_{uuid.uuid4().hex}.db"

    def _cleanup():
        try:
            db_path.unlink(missing_ok=True)
        except OSError:
            pass

    request.addfinalizer(_cleanup)
    db = Database(db_path)
    return db, LibraryRepository(db)


def _seed_songs(db: Database) -> list[int]:
    db.execute("INSERT INTO artists (id, name, normalized_name) VALUES (1, 'Artist A', 'artist a')")
    db.execute("INSERT INTO albums (id, title, normalized_title, album_artist_id) VALUES (1, 'Album A', 'album a', 1)")
    ids = []
    for i in (1, 2, 3):
        db.execute(
            """
            INSERT INTO songs (id, file_path, file_size, file_mtime, title, artist_id, album_id, duration)
            VALUES (?, ?, 1000, 1.0, ?, 1, 1, ?)
            """,
            (i, f"/tmp/song_{i}.mp3", f"Track {i}", 180.0 + i * 10),
        )
        ids.append(i)
    return ids


def test_favorite_toggle_persists_across_repo_instances(request, monkeypatch):
    db, repo = _make_repo(request)
    _seed_songs(db)
    monkeypatch.setattr(library_route, "repo", repo)
    client = TestClient(app)

    # Initially not favourited
    res = client.get("/api/songs?favorites=true")
    assert res.status_code == 200
    assert res.json()["count"] == 0

    # Toggle ON
    res = client.post("/api/songs/1/favorite")
    assert res.status_code == 200
    assert res.json() == {"song_id": 1, "is_favorite": True}

    # Verify persistence using a fresh Database/Repository instance pointing to same SQLite file
    reloaded_repo = LibraryRepository(Database(db.db_path))
    favs = reloaded_repo.get_songs(favorites_only=True)
    assert [s["id"] for s in favs] == [1]

    # Toggle OFF
    res = client.post("/api/songs/1/favorite")
    assert res.status_code == 200
    assert res.json() == {"song_id": 1, "is_favorite": False}
    assert reloaded_repo.get_songs(favorites_only=True) == []

    # Non-existent song returns 404
    missing = client.post("/api/songs/9999/favorite")
    assert missing.status_code == 404


def test_playlist_crud_and_multi_playlist_membership(request, monkeypatch):
    db, repo = _make_repo(request)
    _seed_songs(db)
    monkeypatch.setattr(playlists_route, "repo", repo)
    client = TestClient(app)

    # Create two playlists
    p1 = client.post(
        "/api/playlists",
        json={"name": "Workout", "description": "High energy", "cover_image": "https://example.com/w.png"},
    )
    assert p1.status_code == 200
    p1_id = p1.json()["playlist"]["id"]

    p2 = client.post("/api/playlists", json={"name": "Chill"})
    assert p2.status_code == 200
    p2_id = p2.json()["playlist"]["id"]

    # Add song 1 to BOTH playlists, plus song 2 to p1
    assert client.post(f"/api/playlists/{p1_id}/songs", json={"song_id": 1}).status_code == 200
    assert client.post(f"/api/playlists/{p1_id}/songs", json={"song_id": 2}).status_code == 200
    assert client.post(f"/api/playlists/{p2_id}/songs", json={"song_id": 1}).status_code == 200

    # Verify song 1 belongs to both playlists & songs are returned in order
    detail_1 = client.get(f"/api/playlists/{p1_id}").json()["playlist"]
    detail_2 = client.get(f"/api/playlists/{p2_id}").json()["playlist"]
    assert [s["id"] for s in detail_1["songs"]] == [1, 2]
    assert [s["id"] for s in detail_2["songs"]] == [1]

    # Rename playlist 1
    renamed = client.patch(f"/api/playlists/{p1_id}", json={"name": "Gym Mix", "description": "Updated"})
    assert renamed.status_code == 200
    assert renamed.json()["playlist"]["name"] == "Gym Mix"
    assert renamed.json()["playlist"]["description"] == "Updated"

    # Remove song 1 from playlist 1; playlist 2 still keeps song 1
    removed = client.delete(f"/api/playlists/{p1_id}/songs/1")
    assert removed.status_code == 200
    assert [s["id"] for s in removed.json()["playlist"]["songs"]] == [2]
    assert client.get(f"/api/playlists/{p2_id}").json()["playlist"]["song_ids"] == [1]

    # Verify persistence across fresh DB reload
    fresh_repo = LibraryRepository(Database(db.db_path))
    reloaded_p1 = fresh_repo.get_playlist(p1_id)
    assert reloaded_p1 is not None
    assert reloaded_p1["name"] == "Gym Mix"
    assert [s["id"] for s in reloaded_p1["songs"]] == [2]

    # Delete playlist 1
    assert client.delete(f"/api/playlists/{p1_id}").status_code == 200
    assert client.get(f"/api/playlists/{p1_id}").status_code == 404
