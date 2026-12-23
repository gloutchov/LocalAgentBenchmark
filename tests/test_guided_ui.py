from __future__ import annotations

import os
import subprocess
import sys
import tempfile
import unittest
from contextlib import redirect_stderr
from io import StringIO
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import Mock, patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "src"))

from localagent_bench.guided_process import prepare_pi_path
from localagent_bench.guided_ui import (
    GuidedWindow,
    TEXT,
    THEME_PALETTES,
    _completed_task_progress,
    _sorted_model_indices,
    _summary,
    load_preferences,
    main,
    save_preferences,
)


class GuidedUiTests(unittest.TestCase):
    def test_reopen_after_restart_and_picker_fallback(self):
        window = GuidedWindow.__new__(GuidedWindow)
        window.running = False
        window.opening_dashboard = False
        window.latest_manifest = None
        window.config = Mock()
        window.events = Mock()
        window.orchestrator = Mock()
        window._update_dashboard_buttons = Mock()
        manifest = Path("results/guided-old/guided-run.json")

        with (
            patch("localagent_bench.guided_ui.find_latest_manifest", side_effect=[manifest, None]),
            patch("localagent_bench.guided_ui.threading.Thread", side_effect=lambda *, target, daemon: SimpleNamespace(start=target)),
        ):
            window.reopen()
            window.orchestrator.open_dashboard_artifact.assert_called_once_with(manifest)
            window.events.put.assert_called_once_with({"type": "dashboard_opened"})

            window.opening_dashboard = False
            window.events.reset_mock()
            window.reopen()
            window.events.put.assert_called_once_with({"type": "choose_dashboard_artifact"})

            window.opening_dashboard = False
            window.events.reset_mock()
            window.reopen(history=True)
            window.orchestrator.open_dashboard_history.assert_called_once_with()
            window.events.put.assert_called_once_with({"type": "dashboard_opened"})

    def test_guided_main_reports_missing_config_before_opening_tk(self):
        fake_tk = SimpleNamespace(Tk=Mock(), messagebox=Mock())
        stderr = StringIO()
        with tempfile.TemporaryDirectory() as folder:
            missing = Path(folder) / "missing.json"
            with patch.dict(sys.modules, {"tkinter": fake_tk}), redirect_stderr(stderr):
                self.assertEqual(2, main(["--config", str(missing)]))
        fake_tk.Tk.assert_not_called()
        self.assertIn("Configuration error", stderr.getvalue())
        self.assertIn(missing.name, stderr.getvalue())

    def test_macos_gui_uses_existing_node24_after_pi_compile_cache_startup_failure(self):
        incompatible = subprocess.CompletedProcess(
            ["pi", "--version"], 1, stderr="does not provide an export named 'enableCompileCache'",
        )
        compatible = subprocess.CompletedProcess(["pi", "--version"], 0, stderr="")
        lookup = { "brew": "/opt/homebrew/bin/brew", "node": "/usr/local/bin/node" }
        with (
            patch("localagent_bench.guided_process.sys.platform", "darwin"),
            patch("localagent_bench.guided_process.shutil.which", side_effect=lookup.get),
            patch("localagent_bench.guided_process.os.access", return_value=True),
            patch("localagent_bench.guided_process.subprocess.run", side_effect=[incompatible, compatible, compatible]) as run,
            patch.dict(os.environ, {"PATH": "/usr/local/bin"}),
        ):
            prepare_pi_path(("pi",), cwd=ROOT, timeout=30)
            expected = os.pathsep.join((str(Path("/opt/homebrew/opt/node@24/bin")), "/usr/local/bin"))
            self.assertEqual(expected, os.environ["PATH"])
            self.assertEqual(expected, run.call_args.kwargs["env"]["PATH"])
            os.environ["PATH"] = "/usr/local/bin"
            prepare_pi_path(("pi",), cwd=ROOT, timeout=30)
            self.assertEqual(3, run.call_count)
            self.assertEqual("/usr/local/bin", os.environ["PATH"])

    def test_progress_counts_completed_tasks_within_each_stage(self):
        self.assertEqual(0.0, _completed_task_progress(1, 1, 4))
        self.assertEqual(0.5, _completed_task_progress(1, 3, 4))
        self.assertEqual(1.0, _completed_task_progress(2, 1, 4))
        self.assertEqual(1.5, _completed_task_progress(2, 3, 4))
        self.assertEqual(2.5, _completed_task_progress(3, 2, 2))
        self.assertEqual(0.0, _completed_task_progress(0, 1, 2))
        self.assertEqual(0.0, _completed_task_progress(1, 1, 0))

    def test_theme_palette_keeps_controls_and_progress_legible(self):
        def luminance(color: str) -> float:
            channels = [int(color[index:index + 2], 16) / 255 for index in (1, 3, 5)]
            linear = [
                channel / 12.92 if channel <= 0.04045 else ((channel + 0.055) / 1.055) ** 2.4
                for channel in channels
            ]
            return sum(channel * weight for channel, weight in zip(linear, (0.2126, 0.7152, 0.0722)))

        def contrast(first: str, second: str) -> float:
            values = sorted((luminance(first), luminance(second)))
            return (values[1] + 0.05) / (values[0] + 0.05)

        for theme, palette in THEME_PALETTES.items():
            with self.subTest(theme=theme):
                self.assertGreaterEqual(contrast(palette["foreground"], palette["surface"]), 4.5)
                self.assertGreaterEqual(contrast(palette["selection_text"], palette["selection"]), 4.5)
                self.assertGreaterEqual(contrast(palette["disabled_foreground"], palette["disabled_background"]), 4.5)
                self.assertGreaterEqual(contrast(palette["accent"], palette["progress_track"]), 3)

    def test_translations_remain_synchronized(self):
        self.assertEqual(set(TEXT["it"]), set(TEXT["en"]))

    def test_model_sorting_is_numeric_stable_and_keeps_unknown_values_last(self):
        models = [
            {"name": "zeta", "size": 2, "thinking_capable": False},
            {"name": "Alpha", "size": 10, "thinking_capable": True},
            {"name": "middle", "size": None, "thinking_capable": None},
        ]

        def names(column, descending=False):
            return [
                models[index]["name"]
                for index in _sorted_model_indices(models, column, descending)
            ]

        self.assertEqual(["Alpha", "middle", "zeta"], names("name"))
        self.assertEqual(["zeta", "Alpha", "middle"], names("size"))
        self.assertEqual(["Alpha", "zeta", "middle"], names("size", True))
        self.assertEqual(["zeta", "Alpha", "middle"], names("thinking"))
        self.assertEqual(["Alpha", "zeta", "middle"], names("thinking", True))
        with self.assertRaises(ValueError):
            _sorted_model_indices(models, "unsupported", False)

    def test_provider_column_preserves_model_identity_for_duplicate_names(self):
        models = [
            {"name": "shared:model", "provider": "unsloth"},
            {"name": "shared:model", "provider": "ollama"},
        ]
        self.assertEqual((1, 0), _sorted_model_indices(models, "provider", False))

    def test_start_routes_mixed_and_single_provider_selections(self):
        window = GuidedWindow.__new__(GuidedWindow)
        payload = {"ok": True, "models": [{"name": "shared:model"}]}
        window.discoveries = {"ollama": payload.copy(), "unsloth": payload.copy()}
        window.models = [{"name": "shared:model", "provider": kind} for kind in window.discoveries]
        window.root = None
        window.running = False
        window.waiting_for_model = False
        window._selected_model_indices = Mock(return_value=[0, 1])
        window.thinking_enabled = Mock(**{"get.return_value": False})
        window.sandbox_enabled = Mock(**{"get.return_value": True})
        window.preliminary_enabled = Mock(**{"get.return_value": True})
        window.mode_choice = Mock(**{"get.return_value": "tournament"})
        window.questionnaire_path = None
        window._set_busy = Mock()
        window.progress_var = Mock()
        window.detail_var = Mock()
        window.progress = Mock()
        window.language_choice = Mock(**{"get.return_value": "it"})
        window.events = Mock()
        window.orchestrators = {kind: Mock() for kind in window.discoveries}

        window.orchestrator = window.orchestrators["ollama"]

        def inline_thread(*, target, daemon):
            return SimpleNamespace(start=target)

        dialog = SimpleNamespace(showwarning=Mock(), askyesno=Mock(return_value=True))
        with patch.dict(sys.modules, {"tkinter": SimpleNamespace(messagebox=dialog)}), patch(
            "localagent_bench.guided_ui.threading.Thread", side_effect=inline_thread,
        ), patch("localagent_bench.guided_ui.MultiProviderSession.run") as run_multi:
            from localagent_bench.multi_provider import ModelSelection
            run_multi.return_value = Path("results/multi/guided-run.json")
            window.start()
            dialog.showwarning.assert_not_called()
            dialog.askyesno.assert_called_once()
            run_multi.assert_called_once_with(
                [ModelSelection("ollama", "shared:model"), ModelSelection("unsloth", "shared:model")],
                thinking="off", sandbox="required", preliminary=True, callback=window.events.put, cases=None,
            )
            window._selected_model_indices.return_value = [1]
            window.start()
            run_multi.reset_mock()
            window.mode_choice.get.return_value = "custom"
            window.selected_case_ids = ("thinking_challenge",)
            window.custom_preliminary = True
            window.start()
            run_multi.assert_called_once_with(
                [ModelSelection("unsloth", "shared:model")], cases=("thinking_challenge",),
                thinking="off", sandbox="required", preliminary=True, callback=window.events.put,
            )
            self.assertEqual(2, window.phase_total)
            run_multi.reset_mock()
            window.selected_case_ids = ()
            window.start()
            run_multi.assert_called_once_with(
                [ModelSelection("unsloth", "shared:model")], cases=(), thinking="off",
                sandbox="required", preliminary=True, callback=window.events.put,
            )
            self.assertEqual(1, window.phase_total)
            run_multi.reset_mock()
            window.custom_preliminary = False
            window.questionnaire_path = Path("questions/synthetic.txt")
            window.start()
            run_multi.assert_called_once_with(
                [ModelSelection("unsloth", "shared:model")], cases=(), thinking="off",
                sandbox="required", preliminary=True, callback=window.events.put,
                questionnaire_path=window.questionnaire_path,
            )
            self.assertIn("Questionario (synthetic.txt)", dialog.askyesno.call_args.args[1])
            self.assertEqual(1, window.phase_total)
        window.orchestrators["ollama"].run.assert_not_called()
        window.orchestrators["unsloth"].run.assert_called_once_with(
            ["shared:model"], window.discoveries["unsloth"], thinking="off", sandbox="required",
            preliminary=True, callback=window.events.put,
        )

    def test_preferences_round_trip_and_reject_unknown_values(self):
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "state" / "preferences.json"
            root = Path(directory)
            save_preferences(path, {"language": "it", "theme": "dark"}, root=root)
            self.assertEqual(
                {"language": "it", "theme": "dark"}, load_preferences(path, root=root)
            )
            path.write_text('{"language":"xx","theme":"light","secret":"ignored"}', encoding="utf-8")
            self.assertEqual({"theme": "light"}, load_preferences(path, root=root))
            with self.assertRaisesRegex(ValueError, "non valide"):
                save_preferences(path, {"language": "xx", "theme": "light"}, root=root)
            with tempfile.TemporaryDirectory() as outside:
                with self.assertRaisesRegex(ValueError, "root del progetto"):
                    save_preferences(
                        Path(outside) / "preferences.json",
                        {"language": "it", "theme": "light"},
                        root=root,
                    )

    def test_source_launchers_exist_and_do_not_embed_absolute_checkout_paths(self):
        launchers = (
            ROOT / "launchers" / "LocalAgent-Benchmark.command",
            ROOT / "launchers" / "LocalAgent-Benchmark.cmd",
            ROOT / "launchers" / "LocalAgent-Benchmark.sh",
        )
        for launcher in launchers:
            with self.subTest(launcher=launcher.name):
                content = launcher.read_text(encoding="utf-8")
                self.assertIn("guided_benchmark.py", content)
                self.assertNotIn(str(ROOT), content)
        if sys.platform != "win32":
            self.assertTrue(launchers[0].stat().st_mode & 0o111)
            self.assertTrue(launchers[2].stat().st_mode & 0o111)

    def test_completion_summary_is_bilingual_and_lists_runs_and_exclusions(self):
        payload = {
            "phases": [
                {
                    "profile": "smoke",
                    "leaderboard": [{"model": "alpha", "overall_score": 91}],
                    "promoted": ["alpha"],
                    "exclusions": [{"model": "beta", "reason": "integrity"}],
                }
            ],
            "dashboard": {
                "run_directories": [
                    "results/guided/session/smoke",
                    "results/guided/session/standard",
                    "results/guided/session/full",
                ]
            },
        }
        summary = _summary(payload)
        self.assertIn("Italiano", summary)
        self.assertIn("English", summary)
        self.assertIn("promossi alpha", summary)
        self.assertIn("promoted alpha", summary)
        self.assertIn("beta [integrity]", summary)
        self.assertIn("results/guided/session/full", summary)


if __name__ == "__main__":
    unittest.main()
