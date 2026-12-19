"""Private questionnaire inputs, frozen evidence, and deterministic grading."""

from __future__ import annotations

import hashlib
import json
import os
import re
import stat
from dataclasses import dataclass
from pathlib import Path
from typing import Any

SNAPSHOT = "questionnaire"
MAX_BYTES = 64 * 1024
MAX_QUESTIONS = 100
NUMBER = re.compile(r"^([1-9][0-9]{0,5})[.)][ \t]+\S", re.MULTILINE)
POLICY = """
## Preliminary 2 questionnaire
The selected, frozen local questionnaire may be sent only to the configured
loopback provider. Its answer key stays on the host. Make one fresh request per
eligible model, without tools, external endpoints, redirects, proxies, or retries.
Strip recognized reasoning before persisting private evidence. Keep questionnaire
content and answers out of reduced reports, scores, and rankings.
"""


class QuestionnaireError(ValueError):
    """Invalid or changed private input."""


def _read(path: Path, *, optional: bool = False) -> bytes | None:
    try:
        if path.is_symlink() or path.parent.is_symlink() or path.parent.resolve() != path.parent:
            raise OSError
        descriptor = os.open(path, os.O_RDONLY | getattr(os, "O_NOFOLLOW", 0) | getattr(os, "O_NONBLOCK", 0) | getattr(os, "O_BINARY", 0))
        with os.fdopen(descriptor, "rb") as handle:
            if not stat.S_ISREG(os.fstat(handle.fileno()).st_mode):
                raise OSError
            content = handle.read(MAX_BYTES + 1)
        if not content or len(content) > MAX_BYTES:
            raise OSError
        return content
    except FileNotFoundError:
        if optional:
            return None
    except (OSError, ValueError):
        pass
    raise QuestionnaireError("File del questionario non leggibile o oltre 64 KiB / Unreadable questionnaire file or over 64 KiB")


def _unique_pairs(pairs: list[tuple[str, Any]]) -> dict[str, Any]:
    values = dict(pairs)
    if len(values) != len(pairs):
        raise ValueError("duplicate key")
    return values


def _normalize(answer: str) -> str:
    return " ".join(answer.split()).casefold()


@dataclass(frozen=True)
class Questionnaire:
    path: Path
    source: bytes
    key: bytes | None
    prompt: str
    ids: tuple[int, ...]
    expected: dict[int, frozenset[str]]

    @property
    def key_path(self) -> Path:
        return self.path.with_suffix(".answers.json")

    def metadata(self) -> dict[str, Any]:
        return {
            "source_sha256": hashlib.sha256(self.source).hexdigest(),
            "answer_key_sha256": hashlib.sha256(self.key).hexdigest() if self.key is not None else None,
            "question_order": list(self.ids),
            "objective_questions": len(self.expected),
        }

    def source_intact(self) -> bool:
        try:
            return _read(self.path) == self.source and _read(self.key_path, optional=True) == self.key
        except QuestionnaireError:
            return False

    def freeze(self, context: Path) -> None:
        private = context / SNAPSHOT
        private.mkdir(mode=0o700)
        (private / "source.txt").write_bytes(self.source)
        if self.key is not None:
            (private / "answers.json").write_bytes(self.key)
        if not self.source_intact() or not self.snapshot_intact(context):
            raise QuestionnaireError("Questionario modificato / Questionnaire changed")

    def snapshot_intact(self, context: Path) -> bool:
        private = context / SNAPSHOT
        try:
            return (_read(private / "source.txt") == self.source
                    and _read(private / "answers.json", optional=True) == self.key
                    and {entry.name for entry in private.iterdir()}
                    == ({"source.txt", "answers.json"} if self.key is not None else {"source.txt"}))
        except (QuestionnaireError, OSError):
            return False


def load(root: Path, path: Path) -> Questionnaire:
    root = root.resolve()
    folder = root / "questions"
    source_path = path if path.is_absolute() else root / path
    if source_path.parent != folder or source_path.suffix.lower() != ".txt" or source_path.name == ".txt":
        raise QuestionnaireError("Scegli un file .txt direttamente in questions/ / Select a .txt file directly in questions/")
    source = _read(source_path)
    assert source is not None
    key = _read(source_path.with_suffix(".answers.json"), optional=True)
    try:
        text = source.decode("utf-8-sig")
        ids = tuple(int(match[1]) for match in NUMBER.finditer(text))
        if "\0" in text or not 1 <= len(ids) <= MAX_QUESTIONS or tuple(sorted(set(ids))) != ids:
            raise ValueError
        expected = {}
        if key is not None:
            raw = json.loads(key.decode("utf-8-sig"), object_pairs_hook=_unique_pairs)
            if not isinstance(raw, dict):
                raise ValueError
            allowed_ids = {str(number) for number in ids}
            for number, choices in raw.items():
                if (number not in allowed_ids or not isinstance(choices, list) or not choices
                        or any(not isinstance(choice, str) or not _normalize(choice) for choice in choices)):
                    raise ValueError
                expected[int(number)] = frozenset(_normalize(choice) for choice in choices)
    except (UnicodeError, ValueError, RecursionError):
        raise QuestionnaireError(
            "Questionario o chiave non validi: usa UTF-8, numeri crescenti e chiavi note / "
            "Invalid questionnaire or key: use UTF-8, ascending numbers and known IDs"
        ) from None
    prompt = (
        "Answer the questionnaire in the language of each question. Keep the question numbers and order. "
        'Return only a JSON array with one object per answer, e.g. [{"id":1,"answer":"your answer"}]. '
        "Use an empty answer for a question you cannot answer. Do not execute code or use tools.\n\n" + text
    )
    return Questionnaire(source_path, source, key, prompt, ids, expected)


def _truncated_prefix(text: str) -> list[Any]:
    """Recover complete array entries before an output-token limit."""
    remaining = text.lstrip()
    if not remaining.startswith("["):
        return []
    remaining = remaining[1:].lstrip()
    rows = []
    decoder = json.JSONDecoder(object_pairs_hook=_unique_pairs)
    while remaining and len(rows) < MAX_QUESTIONS:
        try:
            row, end = decoder.raw_decode(remaining)
        except (ValueError, RecursionError):
            break
        rows.append(row)
        remaining = remaining[end:].lstrip()
        if not remaining.startswith(","):
            break
        remaining = remaining[1:].lstrip()
    return rows


def grade(questionnaire: Questionnaire, text: str, truncated: bool) -> tuple[dict[str, Any], list[dict[str, Any]]]:
    text = text.strip()
    fence = "```"
    first, separator, body = text.partition("\n")
    if separator and first.strip().casefold() in (fence, fence + "json"):
        text = body.removesuffix("\n" + fence)
    try:
        rows = json.loads(text, object_pairs_hook=_unique_pairs)
    except (ValueError, RecursionError):
        rows = _truncated_prefix(text) if truncated else None

    answers = {}
    last_id = 0
    valid = isinstance(rows, list) and len(rows) <= len(questionnaire.ids)
    if valid:
        for row in rows:
            if (not isinstance(row, dict) or set(row) != {"id", "answer"}
                    or type(row["id"]) is not int or row["id"] not in questionnaire.ids
                    or row["id"] <= last_id or not isinstance(row["answer"], str)):
                valid = False
                break
            last_id = row["id"]
            if row["answer"].strip():
                answers[last_id] = row["answer"]

    summary: dict[str, Any] = dict.fromkeys(("answered", "missing", "objective_correct", "objective_incorrect", "manual_pending"))
    summary.update(questions=len(questionnaire.ids), objective_questions=len(questionnaire.expected))
    if not valid:
        summary["status"] = "truncated" if truncated else "invalid"
        return summary, []

    verdicts = []
    summary.update(answered=len(answers), missing=len(questionnaire.ids) - len(answers),
                   objective_correct=0, objective_incorrect=0, manual_pending=0)
    for number in questionnaire.ids:
        answer = answers.get(number)
        if answer is None:
            verdict = "missing"
        elif number not in questionnaire.expected:
            verdict = "manual_pending"
            summary[verdict] += 1
        else:
            verdict = "objective_correct" if _normalize(answer) in questionnaire.expected[number] else "objective_incorrect"
            summary[verdict] += 1
        verdicts.append({"id": number, "verdict": verdict})
    summary["status"] = "truncated" if truncated else "incomplete" if summary["missing"] else "complete"
    return summary, verdicts


def write_rubric(path: Path, questionnaire: Questionnaire) -> None:
    open_ids = [number for number in questionnaire.ids if number not in questionnaire.expected]
    if open_ids:
        path.write_text(
            "# Rubrica risposte aperte / Open-answer rubric\n\n"
            "Per ogni risposta, assegna a ciascun criterio da 0 (assente o errato) a 2 (pienamente soddisfatto). "
            "Lascia vuote le risposte mancanti.\n"
            "For each answer, rate every criterion from 0 (missing or wrong) to 2 (fully met). "
            "Leave unanswered questions blank.\n\n"
            "Modello / Model: __________\n\n"
            "| N. | Correttezza / Accuracy | Completezza / Coverage | Chiarezza / Clarity | Note / Notes |\n"
            "| --- | --- | --- | --- | --- |\n"
            + "".join(f"| {number} | | | | |\n" for number in open_ids),
            encoding="utf-8",
        )
