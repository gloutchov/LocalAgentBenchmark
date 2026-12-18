"""Read only the model IDs and context limits advertised by Strata Serving."""

from __future__ import annotations

from typing import Any

from .colibri_protocol import valid_model_id


def strata_models(payload: Any) -> dict[str, int | None]:
    if not isinstance(payload, list):
        raise ValueError("Strata: catalogo non valido / invalid catalog")
    models: dict[str, int | None] = {}
    for item in payload:
        if not isinstance(item, dict) or item.get("object") != "model" or not valid_model_id(item.get("id")):
            raise ValueError("Strata: voce di catalogo non valida / invalid catalog entry")
        name = item["id"]
        if name in models:
            raise ValueError("Strata: ID modello duplicato / duplicate model ID")
        limits = [item[key] for key in ("context_length", "max_model_len", "max_context_length") if key in item]
        meta = item.get("meta")
        if isinstance(meta, dict) and "n_ctx" in meta:
            limits.append(meta["n_ctx"])
        models[name] = (limits[0] if limits and all(type(value) is int and value > 0 and value == limits[0]
                                                   for value in limits) else None)
    return models
