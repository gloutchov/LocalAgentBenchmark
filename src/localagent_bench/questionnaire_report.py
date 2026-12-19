"""Report only whitelisted questionnaire measurements and counts."""

from __future__ import annotations

from typing import Any

COUNTS = ("answered", "missing", "objective_correct", "objective_incorrect", "manual_pending")
METRICS = ("first_answer_seconds", "duration_seconds", "input_tokens", "output_tokens")
STATUSES = ("complete", "incomplete", "truncated", "invalid", "error", "excluded")
FIELDS = ("model", "status", "questions", "objective_questions", *COUNTS, *METRICS)


def summarize(manifest: dict[str, Any], excluded: set[str]) -> list[dict[str, Any]]:
    meta = manifest["questionnaire"]
    observations = {item["model"]: item for item in manifest.get("preliminary", {}).get("observations", [])}
    rows = []
    for model in manifest["models"]:
        attempt = {} if model in excluded else observations.get(model, {})
        row = {field: attempt.get(field) for field in (*COUNTS, *METRICS)}
        if attempt.get("status") == "error":
            row.update(dict.fromkeys(COUNTS))
        row.update(
            model=model,
            status="excluded" if model in excluded else attempt.get("status", "error"),
            questions=len(meta["question_order"]),
            objective_questions=meta["objective_questions"],
        )
        rows.append(row)
    return rows


def markdown(rows: list[dict[str, Any]]) -> str:
    lines = [
        "# Preliminary 2 · Questionario / Questionnaire",
        "",
        "| Modello / Model | Esito / Status | Risposte / Answers | Mancanti / Missing | "
        "Corrette / Correct | Errate / Incorrect | Da valutare / To review | Primo testo / First text (s) | "
        "Durata / Duration (s) | Token input / Input tokens | Token output / Output tokens |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]

    def display(value: Any) -> str:
        return "N/D · N/A" if value is None else str(value).replace("|", r"\|").replace("\n", " ").replace("\r", " ")

    for row in rows:
        answered = None if row["answered"] is None else f'{row["answered"]}/{row["questions"]}'
        correct = None if row["objective_correct"] is None else f'{row["objective_correct"]}/{row["objective_questions"]}'
        values = (row["model"], row["status"], answered, row["missing"], correct, row["objective_incorrect"],
                  row["manual_pending"], *(row[key] for key in METRICS))
        lines.append("| " + " | ".join(map(display, values)) + " |")
    lines.extend(["", "Risposte e rubrica negli artefatti locali / Answers and rubric in local artifacts.", ""])
    return "\n".join(lines)
