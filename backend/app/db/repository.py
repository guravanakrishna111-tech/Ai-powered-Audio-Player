import time
from app.db.connection import Database


class LibraryRepository:
    def __init__(self, database: Database) -> None:
        self.db = database

    def get_songs(
        self,
        search: str | None = None,
        artist_id: int | None = None,
        album_id: int | None = None,
        favorites_only: bool = False,
        limit: int = 500,
        offset: int = 0,
    ) -> list[dict]:
        clauses = ["s.is_missing = 0"]
        params: list = []

        if search:
            clauses.append("(s.title LIKE ? OR ar.name LIKE ? OR al.title LIKE ?)")
            term = f"%{search}%"
            params.extend([term, term, term])
        if artist_id:
            clauses.append("s.artist_id = ?")
            params.append(artist_id)
        if album_id:
            clauses.append("s.album_id = ?")
            params.append(album_id)
        if favorites_only:
            clauses.append("s.is_favorite = 1")

        where = " AND ".join(clauses)
        rows = self.db.fetchall(
            f"""
            SELECT
                s.id, s.file_path, s.title, s.duration, s.track_number,
                s.disc_number, s.artwork_path, s.is_favorite, s.play_count,
                s.analysis_status, ar.id AS artist_id, ar.name AS artist_name,
                al.id AS album_id, al.title AS album_title, al.year AS album_year
            FROM songs s
            LEFT JOIN artists ar ON ar.id = s.artist_id
            LEFT JOIN albums al ON al.id = s.album_id
            WHERE {where}
            ORDER BY ar.name, al.title, s.disc_number, s.track_number, s.title
            LIMIT ? OFFSET ?
            """,
            (*params, limit, offset),
        )
        return [dict(row) for row in rows]

    def get_song(self, song_id: int) -> dict | None:
        row = self.db.fetchone(
            """
            SELECT
                s.*, ar.name AS artist_name, al.title AS album_title
            FROM songs s
            LEFT JOIN artists ar ON ar.id = s.artist_id
            LEFT JOIN albums al ON al.id = s.album_id
            WHERE s.id = ?
            """,
            (song_id,),
        )
        return dict(row) if row else None

    def get_artists(self) -> list[dict]:
        rows = self.db.fetchall(
            """
            SELECT ar.id, ar.name, COUNT(s.id) AS song_count
            FROM artists ar
            LEFT JOIN songs s ON s.artist_id = ar.id AND s.is_missing = 0
            GROUP BY ar.id
            HAVING song_count > 0
            ORDER BY ar.name
            """
        )
        return [dict(row) for row in rows]

    def get_albums(self) -> list[dict]:
        rows = self.db.fetchall(
            """
            SELECT al.id, al.title, al.year, al.artwork_path,
                   ar.name AS artist_name, COUNT(s.id) AS song_count
            FROM albums al
            LEFT JOIN artists ar ON ar.id = al.album_artist_id
            LEFT JOIN songs s ON s.album_id = al.id AND s.is_missing = 0
            GROUP BY al.id
            HAVING song_count > 0
            ORDER BY al.title
            """
        )
        return [dict(row) for row in rows]

    def toggle_favorite(self, song_id: int) -> bool | None:
        """Toggle favorite status for a song. Returns new boolean state, or None if song not found."""
        row = self.db.fetchone("SELECT is_favorite FROM songs WHERE id = ?", (song_id,))
        if not row:
            return None
        new_value = 0 if row["is_favorite"] else 1
        self.db.execute(
            "UPDATE songs SET is_favorite = ?, updated_at = ? WHERE id = ?",
            (new_value, time.time(), song_id),
        )
        return bool(new_value)

    def record_play(self, song_id: int) -> None:
        self.db.execute(
            """
            UPDATE songs SET play_count = play_count + 1, last_played_at = ?
            WHERE id = ?
            """,
            (time.time(), song_id),
        )

    def get_processing_stats(self) -> dict:
        total = self.db.fetchone("SELECT COUNT(*) AS c FROM songs WHERE is_missing = 0")
        analyzed = self.db.fetchone(
            "SELECT COUNT(*) AS c FROM songs WHERE analysis_status = 'complete' AND is_missing = 0"
        )
        pending_jobs = self.db.fetchone(
            "SELECT COUNT(*) AS c FROM analysis_jobs WHERE status IN ('queued', 'running')"
        )
        return {
            "total_songs": total["c"] if total else 0,
            "analyzed_songs": analyzed["c"] if analyzed else 0,
            "pending_jobs": pending_jobs["c"] if pending_jobs else 0,
        }

    def get_duplicates(self) -> list[dict]:
        rows = self.db.fetchall(
            """
            SELECT dc.id, dc.similarity_score, dc.match_reason,
                   sa.title AS title_a, sa.file_path AS path_a,
                   sb.title AS title_b, sb.file_path AS path_b
            FROM duplicate_candidates dc
            JOIN songs sa ON sa.id = dc.song_id_a
            JOIN songs sb ON sb.id = dc.song_id_b
            WHERE dc.reviewed = 0
            ORDER BY dc.similarity_score DESC
            LIMIT 100
            """
        )
        return [dict(row) for row in rows]

    # ── Playlists ────────────────────────────────────────────────────────────

    def _hydrate_playlist(self, row) -> dict:
        playlist = dict(row)
        song_rows = self.db.fetchall(
            """
            SELECT ps.song_id, s.artwork_path
            FROM playlist_songs ps
            JOIN songs s ON s.id = ps.song_id
            WHERE ps.playlist_id = ? AND s.is_missing = 0
            ORDER BY ps.position ASC, ps.added_at ASC
            """,
            (playlist["id"],),
        )
        playlist["song_ids"] = [int(r["song_id"]) for r in song_rows]
        playlist["preview_song_id"] = next(
            (int(r["song_id"]) for r in song_rows if r["artwork_path"]),
            playlist["song_ids"][0] if playlist["song_ids"] else None,
        )
        return playlist

    def get_playlists(self) -> list[dict]:
        rows = self.db.fetchall(
            """
            SELECT
                p.id, p.name, p.description, p.cover_image, p.is_smart,
                p.created_at, p.updated_at,
                COUNT(s.id) AS song_count,
                COALESCE(SUM(s.duration), 0) AS total_duration
            FROM playlists p
            LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
            LEFT JOIN songs s ON s.id = ps.song_id AND s.is_missing = 0
            GROUP BY p.id
            ORDER BY p.updated_at DESC, p.created_at DESC
            """
        )
        return [self._hydrate_playlist(row) for row in rows]

    def get_playlist(self, playlist_id: int) -> dict | None:
        row = self.db.fetchone(
            """
            SELECT
                p.id, p.name, p.description, p.cover_image, p.is_smart,
                p.created_at, p.updated_at,
                COUNT(s.id) AS song_count,
                COALESCE(SUM(s.duration), 0) AS total_duration
            FROM playlists p
            LEFT JOIN playlist_songs ps ON ps.playlist_id = p.id
            LEFT JOIN songs s ON s.id = ps.song_id AND s.is_missing = 0
            WHERE p.id = ?
            GROUP BY p.id
            """,
            (playlist_id,),
        )
        if not row:
            return None
        playlist = self._hydrate_playlist(row)
        songs = self.db.fetchall(
            """
            SELECT
                s.id, s.file_path, s.title, s.duration, s.track_number,
                s.disc_number, s.artwork_path, s.is_favorite, s.play_count,
                s.analysis_status, ar.id AS artist_id, ar.name AS artist_name,
                al.id AS album_id, al.title AS album_title, al.year AS album_year,
                ps.position, ps.added_at
            FROM playlist_songs ps
            JOIN songs s ON s.id = ps.song_id
            LEFT JOIN artists ar ON ar.id = s.artist_id
            LEFT JOIN albums al ON al.id = s.album_id
            WHERE ps.playlist_id = ? AND s.is_missing = 0
            ORDER BY ps.position ASC, ps.added_at ASC
            """,
            (playlist_id,),
        )
        playlist["songs"] = [dict(s) for s in songs]
        return playlist

    def create_playlist(
        self,
        name: str,
        description: str | None = None,
        cover_image: str | None = None,
    ) -> dict:
        now = time.time()
        cur = self.db.execute(
            """
            INSERT INTO playlists (name, description, cover_image, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?)
            """,
            (name.strip(), description.strip() if description else None, cover_image or None, now, now),
        )
        return self.get_playlist(int(cur.lastrowid))  # type: ignore[return-value]

    def update_playlist(
        self,
        playlist_id: int,
        *,
        name: str | None = None,
        description: str | None = None,
        cover_image: str | None = None,
        update_description: bool = False,
        update_cover: bool = False,
    ) -> dict | None:
        existing = self.db.fetchone("SELECT id FROM playlists WHERE id = ?", (playlist_id,))
        if not existing:
            return None

        updates = ["updated_at = ?"]
        params: list = [time.time()]

        if name is not None:
            updates.append("name = ?")
            params.append(name.strip())
        if update_description:
            updates.append("description = ?")
            params.append(description.strip() if description else None)
        if update_cover:
            updates.append("cover_image = ?")
            params.append(cover_image or None)

        params.append(playlist_id)
        self.db.execute(
            f"UPDATE playlists SET {', '.join(updates)} WHERE id = ?",
            params,
        )
        return self.get_playlist(playlist_id)

    def delete_playlist(self, playlist_id: int) -> bool:
        existing = self.db.fetchone("SELECT id FROM playlists WHERE id = ?", (playlist_id,))
        if not existing:
            return False
        self.db.execute("DELETE FROM playlists WHERE id = ?", (playlist_id,))
        return True

    def add_song_to_playlist(self, playlist_id: int, song_id: int) -> dict | None:
        playlist = self.db.fetchone("SELECT id FROM playlists WHERE id = ?", (playlist_id,))
        song = self.db.fetchone("SELECT id FROM songs WHERE id = ? AND is_missing = 0", (song_id,))
        if not playlist or not song:
            return None

        existing = self.db.fetchone(
            "SELECT 1 FROM playlist_songs WHERE playlist_id = ? AND song_id = ?",
            (playlist_id, song_id),
        )
        if not existing:
            pos_row = self.db.fetchone(
                "SELECT COALESCE(MAX(position), -1) AS max_pos FROM playlist_songs WHERE playlist_id = ?",
                (playlist_id,),
            )
            next_pos = int(pos_row["max_pos"]) + 1 if pos_row else 0
            now = time.time()
            self.db.execute(
                """
                INSERT INTO playlist_songs (playlist_id, song_id, position, added_at)
                VALUES (?, ?, ?, ?)
                """,
                (playlist_id, song_id, next_pos, now),
            )
            self.db.execute(
                "UPDATE playlists SET updated_at = ? WHERE id = ?",
                (now, playlist_id),
            )
        return self.get_playlist(playlist_id)

    def remove_song_from_playlist(self, playlist_id: int, song_id: int) -> dict | None:
        playlist = self.db.fetchone("SELECT id FROM playlists WHERE id = ?", (playlist_id,))
        if not playlist:
            return None
        self.db.execute(
            "DELETE FROM playlist_songs WHERE playlist_id = ? AND song_id = ?",
            (playlist_id, song_id),
        )
        # Re-normalize remaining positions sequentially
        remaining = self.db.fetchall(
            "SELECT song_id FROM playlist_songs WHERE playlist_id = ? ORDER BY position ASC, added_at ASC",
            (playlist_id,),
        )
        with self.db.connection() as conn:
            for idx, row in enumerate(remaining):
                conn.execute(
                    "UPDATE playlist_songs SET position = ? WHERE playlist_id = ? AND song_id = ?",
                    (idx, playlist_id, row["song_id"]),
                )
            conn.execute(
                "UPDATE playlists SET updated_at = ? WHERE id = ?",
                (time.time(), playlist_id),
            )
            conn.commit()
        return self.get_playlist(playlist_id)
