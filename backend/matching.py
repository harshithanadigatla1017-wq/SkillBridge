"""AI skill matching for SkillBridge.

How it works
------------
Every skill (for example "React", "Node.js", "machine learning") is turned into
an embedding vector. Two skills that mean similar things end up with similar
vectors, so a project that needs "Node.js" can still match a student who lists
"Express" even though the words are different.

For each skill a project needs we find the closest skill the student has:

    similarity >= MATCH   -> "match"   (full credit)
    similarity >= RELATED -> "related" (half credit)
    otherwise             -> "missing" (no credit)

The match score is the average credit across the required skills, as 0-100.

Embedding engines
-----------------
* ``fastembed``: a small sentence-embedding model (BAAI/bge-small-en-v1.5)
  that runs locally on CPU. No API key and no per-request cost.
  The first run downloads the model (~130 MB).
* ``hashing``: a built-in fallback that needs no download. It compares skill
  names by character overlap, so "React" and "ReactJS" match, but it cannot
  know that Express and Node.js are related.

Set ``SKILLBRIDGE_EMBEDDER=hashing`` to force the fallback.
"""

from __future__ import annotations

import logging
import math
import os
import re
import threading
import zlib
from dataclasses import dataclass
from functools import lru_cache
from typing import Protocol, Sequence

logger = logging.getLogger("skillbridge.matching")

# ---------------------------------------------------------------------------
# Skill text helpers
# ---------------------------------------------------------------------------

ALIASES = {
    "js": "javascript",
    "ts": "typescript",
    "py": "python",
    "ml": "machine learning",
    "ai": "artificial intelligence",
    "dl": "deep learning",
    "nlp": "natural language processing",
    "reactjs": "react",
    "react.js": "react",
    "nodejs": "node.js",
    "node": "node.js",
    "vuejs": "vue",
    "vue.js": "vue",
    "nextjs": "next.js",
    "postgres": "postgresql",
    "mongo": "mongodb",
    "k8s": "kubernetes",
    "ui/ux": "ui design",
    "ux": "ui design",
    "ui": "ui design",
    "cpp": "c++",
    "dsa": "data structures and algorithms",
}


def parse_skills(text: str | None) -> list[str]:
    """Split a free-text skills field into a clean, de-duplicated list."""
    if not text:
        return []
    seen: set[str] = set()
    result: list[str] = []
    for part in re.split(r"[,;\n/|]+", text):
        skill = part.strip()
        if not skill:
            continue
        key = normalize(skill)
        if key and key not in seen:
            seen.add(key)
            result.append(skill)
    return result


def normalize(skill: str) -> str:
    value = re.sub(r"\s+", " ", skill.strip().lower())
    return ALIASES.get(value, value)


# ---------------------------------------------------------------------------
# Embedders
# ---------------------------------------------------------------------------

Vector = list[float]


class Embedder(Protocol):
    name: str
    match_threshold: float
    related_threshold: float

    def embed(self, texts: Sequence[str]) -> list[Vector]: ...


class HashingEmbedder:
    """Dependency-free fallback: hashed character trigrams, L2 normalised."""

    name = "hashing"
    match_threshold = 0.80
    related_threshold = 0.55
    dims = 512

    def embed(self, texts: Sequence[str]) -> list[Vector]:
        return [self._one(text) for text in texts]

    def _one(self, text: str) -> Vector:
        padded = f"  {text}  "
        vector = [0.0] * self.dims
        for i in range(len(padded) - 2):
            gram = padded[i : i + 3].encode("utf-8")
            vector[zlib.crc32(gram) % self.dims] += 1.0
        return _unit(vector)


class FastEmbedEmbedder:
    """Local sentence-embedding model through the ``fastembed`` package."""

    name = "fastembed"
    model_name = "BAAI/bge-small-en-v1.5"
    # Short skill names score high against each other with this model, so the
    # thresholds are strict. Tune these two numbers if matches feel too loose.
    match_threshold = 0.86
    related_threshold = 0.74

    def __init__(self) -> None:
        from fastembed import TextEmbedding  # imported lazily on purpose

        self._model = TextEmbedding(model_name=self.model_name)

    def embed(self, texts: Sequence[str]) -> list[Vector]:
        return [_unit([float(x) for x in row]) for row in self._model.embed(list(texts))]


def _unit(vector: Vector) -> Vector:
    norm = math.sqrt(sum(x * x for x in vector))
    return [x / norm for x in vector] if norm else vector


def _cosine(a: Vector, b: Vector) -> float:
    return sum(x * y for x, y in zip(a, b))


_lock = threading.Lock()
_embedder: Embedder | None = None


def get_embedder() -> Embedder:
    """Return the shared embedder, loading it on first use."""
    global _embedder
    if _embedder is not None:
        return _embedder
    with _lock:
        if _embedder is not None:
            return _embedder
        if os.getenv("SKILLBRIDGE_EMBEDDER", "").lower() == "hashing":
            _embedder = HashingEmbedder()
        else:
            try:
                _embedder = FastEmbedEmbedder()
                logger.info("Skill matching: using fastembed (%s)", FastEmbedEmbedder.model_name)
            except Exception as error:  # missing package, no network, etc.
                logger.warning("Skill matching: fastembed unavailable (%s). Using hashing fallback.", error)
                _embedder = HashingEmbedder()
    return _embedder


def set_embedder(embedder: Embedder | None) -> None:
    """Swap the embedder (used by tests) and clear cached vectors."""
    global _embedder
    _embedder = embedder
    _cached_vector.cache_clear()


def warmup_async() -> None:
    """Load the model in the background so the first request is not slow."""
    threading.Thread(target=get_embedder, daemon=True).start()


@lru_cache(maxsize=4096)
def _cached_vector(engine_name: str, text: str) -> tuple[float, ...]:
    return tuple(get_embedder().embed([text])[0])


def _vector(text: str) -> Vector:
    return list(_cached_vector(get_embedder().name, text))


# ---------------------------------------------------------------------------
# Matching
# ---------------------------------------------------------------------------

@dataclass
class SkillMatch:
    score: int  # 0-100
    matched: list[str]
    related: list[str]  # "Needs X, you have Y"
    missing: list[str]
    engine: str

    def as_dict(self) -> dict:
        return {
            "score": self.score,
            "matched": self.matched,
            "related": self.related,
            "missing": self.missing,
            "engine": self.engine,
        }


def match_skills(needed_text: str | None, have_text: str | None) -> SkillMatch:
    """Score how well the skills in ``have_text`` cover ``needed_text``."""
    embedder = get_embedder()
    needed = parse_skills(needed_text)
    have = parse_skills(have_text)

    if not needed:
        return SkillMatch(0, [], [], [], embedder.name)
    if not have:
        return SkillMatch(0, [], [], list(needed), embedder.name)

    have_vectors = [(skill, _vector(normalize(skill))) for skill in have]
    have_keys = {normalize(skill) for skill in have}

    matched: list[str] = []
    related: list[str] = []
    missing: list[str] = []
    credit = 0.0

    for need in needed:
        key = normalize(need)
        if key in have_keys:
            matched.append(need)
            credit += 1.0
            continue
        need_vector = _vector(key)
        best_skill, best_sim = max(
            ((skill, _cosine(need_vector, vec)) for skill, vec in have_vectors),
            key=lambda pair: pair[1],
        )
        if best_sim >= embedder.match_threshold:
            matched.append(need)
            credit += 1.0
        elif best_sim >= embedder.related_threshold:
            related.append(f"{need} (you have {best_skill})")
            credit += 0.5
        else:
            missing.append(need)

    return SkillMatch(round(100 * credit / len(needed)), matched, related, missing, embedder.name)