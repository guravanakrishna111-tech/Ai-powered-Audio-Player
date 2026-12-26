"""Safe, idempotent album reconciliation utility for existing SQLite libraries.

Earlier scanner versions ignored ``song_metadata.album_artist`` when creating
album records, which could split compilation albums or albums with featuring
artists into duplicate album rows.

This helper:
1. Optionally backs up the database file before making changes.
2. Reassigns songs whose ``song_metadata.album_artist`` differs from their
   current album's artist to the canonical ``(normalized_title, album_artist_id)``
   album row.
3. Backfills missing ``year`` and ``artwork_path`` on albums.
4. Deletes only empty orphan albums left with zero songs.

All songs, track-artist relationships, playlists, favorites, and listening
history are preserved.
"""
from __future__ import annotations

import shutil
import time
from dataclasses import dataclass
from pathlib import Path

from app.db.connection import Database
from app.metadata.normalizer import normalize_display_name, normalize_text


@dataclass
class ReconcileResult:
    backup_path: str | None = None
    songs_reassigned: int = 0
    albums_created: int = 0
    albums_backfilled: int = 0
    empty_albums_removed: int = 0


def backup_database(db_path: Path) -> Path | None:
    if not db_path.is_file():
        return None
    stamp = time.strftime("%Y%m%d_%H%M%S")
    backup = db_path.with_suffix(f"{db_path.suffix}.bak.{stamp}")
    shutil.copy2(db_path, backup)
    return backup


def reconcile_albums(database: Database, *, db_path: Path | None = None) -> ReconcileResult:
    result = ReconcileResult()
    if db_path is not None:
        backup = backup_database(db_path)
        result.backup_path = str(backup) if backup else None

    rows = database.fetchall(
        """
        SELECT
            s.id AS song_id,
            s.album_id AS current_album_id,
            s.artwork_path AS song_artwork,
            al.title AS album_title,
            al.normalized_title AS album_norm,
            al.album_artist_id AS current_album_artist_id,
            al.year AS album_year,
            sm.album_artist AS meta_album_artist
        FROM songs s
        JOIN albums al ON al.id = s.album_id
        JOIN song_metadata sm ON sm.song_id = s.id
        WHERE sm.album_artist IS NOT NULL AND TRIM(sm.album_artist) != ''
        """
    )

    for row in rows:
        meta_aa = normalize_display_name(row["meta_album_artist"])
        aa_norm = normalize_text(meta_aa)
        if not aa_norm:
            continue

        # Ensure artist row exists for album_artist
        artist_row = database.fetchone(
            "SELECT id FROM artists WHERE normalized_name = ?",
            (aa_norm,),
        )
        if artist_row:
            target_artist_id = int(artist_row["id"])
        else:
            cur = database.execute(
                "INSERT INTO artists (name, normalized_name) VALUES (?, ?)",
                (meta_aa, aa_norm),
            )
            target_artist_id = int(cur.lastrowid)

        if target_artist_id == row["current_album_artist_id"]:
            continue

        # Find or create canonical album for (normalized_title, target_artist_id)
        album_row = database.fetchone(
            "SELECT id, year, artwork_path FROM albums WHERE normalized_title = ? AND album_artist_id = ?",
            (row["album_norm"], target_artist_id),
        )
        if album_row:
            target_album_id = int(album_row["id"])
            if (row["album_year"] and not album_row["year"]) or (
                row["song_artwork"] and not album_row["artwork_path"]
            ):
                database.execute(
                    """
                    UPDATE albums
                    SET year = COALESCE(year, ?),
                        artwork_path = COALESCE(artwork_path, ?)
                    WHERE id = ?
                    """,
                    (row["album_year"], row["song_artwork"], target_album_id),
                )
                result.albums_backfilled += 1
        else:
            cur = database.execute(
                """
                INSERT INTO albums (title, normalized_title, album_artist_id, year, artwork_path)
                VALUES (?, ?, ?, ?, ?)
                """,
                (
                    normalize_display_name(row["album_title"]),
                    row["album_norm"],
                    target_artist_id,
                    row["album_year"],
                    row["song_artwork"],
                ),
            )
            target_album_id = int(cur.lastrowid)
            result.albums_created += 1

        database.execute(
            "UPDATE songs SET album_id = ? WHERE id = ?",
            (target_album_id, row["song_id"]),
        )
        result.songs_reassigned += 1

    # Remove only empty orphan albums left with zero songs
    cur = database.execute(
        """
        DELETE FROM albums
        WHERE id NOT IN (SELECT DISTINCT album_id FROM songs WHERE album_id IS NOT NULL)
        """
    )
    result.empty_albums_removed = cur.rowcount or 0
    return result
