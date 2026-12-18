"""Exercise the local Strata contract without a model or a credential store."""

from __future__ import annotations

import http.client
import json
import sys
import threading
import unittest
from contextlib import closing, contextmanager
from dataclasses import replace
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from unittest.mock import patch
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from localagent_bench.config import ConfigError, _provider_fields, load_config, select_provider
from localagent_bench.provider_adapter import create_provider
from localagent_bench.provider_session import provider_session
from localagent_bench.providers import ContextWindowMismatch
from localagent_bench.thinking import resolve_thinking_policy


MODEL = "synthetic/strata"
SECRET = "synthetic-strata-credential-for-tests"


class StrataServing(BaseHTTPRequestHandler):
    def log_message(self, *_args):
        pass

    def reply(self, body, content_type="application/json", status=200):
        encoded = json.dumps(body).encode() if content_type == "application/json" else body
        self.send_response(status)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(encoded)))
        self.end_headers()
        self.wfile.write(encoded)

    def do_GET(self):
        self.server.calls.append((self.command, self.path, self.headers.get("Authorization")))
        if self.path != "/v1/models":
            self.reply({}, status=404)
            return
        self.reply({"data": self.server.models})

    def do_POST(self):
        self.server.calls.append((self.command, self.path, self.headers.get("Authorization")))
        payload = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
        self.server.payloads.append(payload)
        message = {"content": "OK"}
        if self.server.thinking:
            message["reasoning_content"] = "Synthetic reasoning"
        if not payload.get("stream"):
            self.reply({"choices": [{"message": message}]})
            return
        call = {"index": 0, "id": "synthetic-call", "type": "function",
                "function": {"name": "benchmark_probe", "arguments": '{"value":7}'}}
        frame = {"choices": [{"delta": {"tool_calls": [call]}, "finish_reason": "tool_calls"}]}
        self.reply(f"data: {json.dumps(frame)}\n\ndata: [DONE]\n\n".encode(), "text/event-stream")


@contextmanager
def serving():
    with ThreadingHTTPServer(("127.0.0.1", 0), StrataServing) as server:
        server.models = [{"object": "model", "id": MODEL, "context_length": 32768, "max_model_len": 32768}]
        server.calls = []
        server.payloads = []
        server.thinking = False
        worker = threading.Thread(target=server.serve_forever, kwargs={"poll_interval": 0.02}, daemon=True)
        worker.start()
        try:
            yield server
        finally:
            server.shutdown()
            worker.join()


def request(gateway, method, path, body=None):
    endpoint = urlsplit(gateway)
    with closing(http.client.HTTPConnection(endpoint.hostname, endpoint.port, timeout=4)) as connection:
        connection.request(method, path, json.dumps(body) if body is not None else None,
                           {"Content-Type": "application/json", "Authorization": "Bearer dummy-client"})
        result = connection.getresponse()
        return result.status, result.read()


class StrataTests(unittest.TestCase):
    def config(self, server):
        selected = select_provider(load_config(ROOT / "benchmark.json"), "strata")
        return replace(selected, ollama_url=f"http://127.0.0.1:{server.server_port}", provider_auth_ref="test-strata")

    def test_serving_url_accepts_v1_without_repeating_the_route(self):
        selected = select_provider(load_config(ROOT / "benchmark.json"), "strata")
        self.assertEqual("http://127.0.0.1:47831", selected.ollama_url)
        for url in ("http://example.invalid:8000/v1", "http://127.0.0.1/v1", "http://127.0.0.1:47831/v2",
                    "http://127.0.0.1:47831/v1?x=y", "http://user:pw@127.0.0.1:47831/v1"):
            with self.subTest(url=url), self.assertRaises(ConfigError):
                _provider_fields({"url": url}, "strata")

    def test_preflight_validates_streamed_tools_and_keeps_secret_host_side(self):
        with serving() as upstream, patch("localagent_bench.provider_session.resolve_credential", return_value=SECRET):
            with provider_session(self.config(upstream)) as config:
                provider = create_provider(config)
                model, = provider.list_models()
                self.assertEqual(32768, model.details["context_length"])
                off = resolve_thinking_policy("off")
                self.assertTrue(provider.preflight_thinking(model, off, timeout=5).passed)
                self.assertEqual("not_supported", provider.unload(model.name)["status"])
                self.assertTrue(all(payload["strata_mcp"] is False and payload["store"] is False
                                    for payload in upstream.payloads))
                self.assertEqual([False, True], [payload["stream"] for payload in upstream.payloads])
                self.assertEqual({"Bearer " + SECRET}, {auth for _, _, auth in upstream.calls})
                self.assertEqual({"/v1/models", "/v1/chat/completions"}, {path for _, path, _ in upstream.calls})

                upstream.thinking = True
                self.assertEqual("unexpected_thinking", provider.preflight_thinking(model, off, timeout=5).status)
                calls = len(upstream.calls)
                active = resolve_thinking_policy("medium")
                self.assertEqual("thinking_level_unverified", provider.preflight_thinking(model, active, timeout=5).status)
                self.assertEqual(calls, len(upstream.calls))

    def test_gateway_rechecks_model_and_context_and_rejects_admin_and_mcp(self):
        with serving() as upstream, patch("localagent_bench.provider_session.resolve_credential", return_value=SECRET):
            with provider_session(self.config(upstream)) as config:
                provider = create_provider(config)
                model, = provider.list_models()
                generation = {"model": model.name, "reasoning_effort": "none",
                              "messages": [{"role": "user", "content": "OK"}]}
                self.assertEqual(404, request(config.ollama_url, "GET", "/api/native/operations")[0])
                self.assertEqual(503, request(config.ollama_url, "POST", "/v1/chat/completions",
                                              {**generation, "strata_mcp": True})[0])
                upstream.models[0]["context_length"] = 4096
                with self.assertRaises(ContextWindowMismatch):
                    provider.load(model.name, timeout=1)
                self.assertIn(b"provider_gateway_context_window_mismatch",
                              request(config.ollama_url, "POST", "/v1/chat/completions", generation)[1])
                upstream.models.clear()
                self.assertEqual([], provider.list_models())
                self.assertIn(b"provider_gateway_model_not_resident",
                              request(config.ollama_url, "POST", "/v1/chat/completions", generation)[1])
                self.assertEqual([], upstream.payloads)
