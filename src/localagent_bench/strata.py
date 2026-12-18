"""Adapter for a model already loaded in Strata Serving."""

from __future__ import annotations

import time

from . import providers as shared
from .ollama import OllamaModel, ThinkingPreflight
from .provider_checks import verify_tool_call
from .providers import ContextWindowMismatch, LocalProvider, ProviderError
from .strata_catalog import strata_models
from .thinking import ThinkingPolicy


class StrataProvider(LocalProvider):
    lifecycle_mode = "preloaded_manual"
    infer_capability_from_preflight = False

    def _catalog(self, timeout: float = 30) -> dict[str, int | None]:
        try:
            return strata_models(shared._request(self.url, "/v1/models", timeout=timeout).get("data"))
        except ValueError as exc:
            raise ProviderError(str(exc)) from None

    def list_models(self, *, with_digest: bool = False) -> list[OllamaModel]:
        catalog = self._catalog()
        return [self._model_from_item(
            {}, name, None, {"context_length": catalog[name], "context_length_source": "api",
                            "lifecycle_mode": self.lifecycle_mode}, with_digest=False,
        ) for name in sorted(catalog, key=str.casefold)]

    def load(self, model: str, *, timeout: float) -> None:
        catalog = self._catalog(timeout)
        if model not in catalog:
            raise ProviderError("Strata: modello non residente / model not resident")
        context = catalog[model]
        if context is None or context < self.context_window:
            raise ContextWindowMismatch(
                "Strata: contesto residente insufficiente o non verificabile / insufficient or unverifiable context"
            )

    def unload(self, model: str, *, timeout: float = 30) -> dict[str, str]:
        return {"status": "not_supported", "mode": self.lifecycle_mode}

    def preflight_thinking(self, model: OllamaModel, policy: ThinkingPolicy, *, timeout: int) -> ThinkingPreflight:
        started = time.monotonic()
        if policy.active:
            return ThinkingPreflight("thinking_level_unverified", policy.requested, policy.reasoning_effort,
                                     model.thinking_capable, False, 0, None, 0)
        try:
            result = super().preflight_thinking(model, policy, timeout=timeout)
        except ContextWindowMismatch:
            return ThinkingPreflight("context_window_mismatch", policy.requested, policy.reasoning_effort,
                                     model.thinking_capable, False, 0, None,
                                     round((time.monotonic() - started) * 1000))
        if not result.passed:
            return result
        return verify_tool_call(self.url, model, policy, result, started=started, timeout=timeout, streamed=True)

    def warmup(self, model: str, policy: ThinkingPolicy, *, timeout: int, context_window: int) -> dict:
        response = super().warmup(model, policy, timeout=timeout, context_window=context_window)
        choices = response.get("choices")
        message = choices[0].get("message") if isinstance(choices, list) and choices and isinstance(choices[0], dict) else None
        if not isinstance(message, dict) or shared.observed_reasoning(message, response.get("usage"))[0]:
            raise ProviderError("Strata: risposta warmup o thinking non valido / invalid warmup response or thinking")
        return response
