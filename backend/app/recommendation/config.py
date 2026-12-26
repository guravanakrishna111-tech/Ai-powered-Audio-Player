from dataclasses import dataclass


# ── Version identifiers stored in recommendation_history ────────────────────
ALGORITHM_VERSION = "part2b-v1"
CONFIG_VERSION = "weights-v2"
NORMALIZATION_STATE_KEY = "recommendation_normalization_v1"

# ── Diversity re-ranking ─────────────────────────────────────────────────────
# Maximum number of times a single artist may appear in the *selected* result
# set before a penalty is applied to subsequent candidates from that artist.
DIVERSITY_MAX_PER_ARTIST: int = 2

# Fractional score reduction applied when the per-artist cap is exceeded.
# 0.15 → effective_score = original_score × 0.85
DIVERSITY_ARTIST_PENALTY: float = 0.15

# ── Repetition prevention & cooldowns ────────────────────────────────────────
# Cooldown window (seconds) during which a recently played song is demoted.
RECENTLY_PLAYED_COOLDOWN_SECONDS: float = 3600.0
# Rolling window of recent recommendation_history rows used to measure exposure.
RECENT_EXPOSURE_WINDOW: int = 100
# Penalty applied to tracks explicitly passed in `exclude_ids` (rolling client history).
EXPLICIT_EXCLUDE_PENALTY: float = 0.75
# Max penalty applied to tracks played within RECENTLY_PLAYED_COOLDOWN_SECONDS.
RECENT_PLAY_PENALTY: float = 0.40
# Penalty per recent recommendation exposure inside RECENT_EXPOSURE_WINDOW (capped).
EXPOSURE_PENALTY_PER_HIT: float = 0.06
EXPOSURE_PENALTY_CAP: float = 0.36
# Gentle boost for user-favorited songs.
FAVORITE_BOOST: float = 0.06
# Bounded novelty boost for less-exposed tracks inside RECENT_EXPOSURE_WINDOW.
# Decays smoothly as exposure grows: NOVELTY_BOOST_MAX / (1 + exposure).
NOVELTY_BOOST_MAX: float = 0.14


@dataclass(slots=True, frozen=True)
class RecommendationWeights:
    """Baseline weights for the multi-signal content-based recommender.

    These are engineering starting values — they are NOT claimed to be optimal.
    All weights in a single object so experiments can be run by substituting
    a different instance rather than patching scattered constants.

    Weights do NOT need to sum to 1.0 because the scoring code uses a
    denominator equal to the sum of *available* (non-None) component weights,
    so missing features are handled gracefully without re-normalising here.
    """
    audio: float = 0.40
    mood: float = 0.25
    genre: float = 0.15
    artist: float = 0.08
    language: float = 0.05
    album: float = 0.04
    other: float = 0.03


DEFAULT_WEIGHTS = RecommendationWeights()
