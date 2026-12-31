"""Discover local dashboard runs without walking arbitrary directories."""

from __future__ import annotations

from pathlib import Path

from .dashboard_app import DashboardAppError, _confined_path, discover_run_directories, resolve_run_directories
from .dashboard_data import DashboardDataError, assemble_dashboard_data, build_dashboard_data
from .guided import MANIFEST_NAME, GuidedError, _manifest_run_directories, _read_object
from .session_dashboard import load_session_dashboard


def _load_guided_history(manifest: Path, *, root: Path, results: Path) -> tuple[list[dict], dict | None]:
    payload = _read_object(manifest, root=root)
    if payload.get("mode") == "multi_provider":
        dataset, session = load_session_dashboard(manifest, root=root, results=results)
        return dataset["runs"], session

    dashboard = payload.get("dashboard")
    if (
        payload.get("schema_version") != 1
        or payload.get("status") not in {"completed", "partial", "failed", "cancelled"}
        or (isinstance(dashboard, dict) and dashboard.get("status") == "invalidated")
    ):
        raise DashboardAppError("Sessione guidata incompleta / Incomplete guided session")
    paths = _manifest_run_directories(payload)
    if not 1 <= len(paths) <= 4 or any(not isinstance(value, str) for value in paths):
        raise DashboardAppError("Run guidati non disponibili / Guided runs unavailable")
    candidates = [Path(value) for value in paths]
    if any(path.is_absolute() or ".." in path.parts or (root / path).parent != manifest.parent for path in candidates):
        raise DashboardAppError("Run fuori dalla sessione guidata / Run outside guided session")
    directories = resolve_run_directories(candidates, root=root)
    runs = build_dashboard_data(directories)["runs"]
    for run in runs:
        # Legacy single-provider sessions reused names such as smoke on every date.
        prefix = f"{manifest.parent.name}--"
        if not run["id"].startswith(prefix):
            run["id"] = prefix + run["id"]
    return runs, None


def load_dashboard_history(results: Path, *, root: Path) -> tuple[dict, list[dict], int]:
    """Collect valid standalone runs and recorded guided runs from configured results."""
    root = root.resolve()
    standalone, skipped_runs = discover_run_directories(results, root=root)
    runs: dict[str, dict] = {}
    sessions = []
    skipped = len(skipped_runs)
    if results.exists():
        directory = _confined_path(results, root=root, expected="Directory risultati")
        for manifest in sorted(directory.glob(f"guided-*/{MANIFEST_NAME}"), reverse=True):
            if manifest.parent.is_symlink() or manifest.is_symlink() or not manifest.is_file():
                continue
            try:
                selection, session = _load_guided_history(manifest, root=root, results=directory)
                # Check scoped legacy IDs against the same public schema.
                assemble_dashboard_data(list(selection))
                if any(run["id"] in runs for run in selection):
                    raise DashboardDataError("Identità run già presente / Duplicate run identity")
            except (DashboardDataError, DashboardAppError, GuidedError, OSError):
                skipped += 1
                continue
            runs.update((run["id"], run) for run in selection)
            if session:
                sessions.append(session)

    for path in standalone:
        try:
            run = build_dashboard_data([path])["runs"][0]
        except DashboardDataError:
            skipped += 1
            continue
        previous = runs.get(run["id"])
        if previous is not None:
            skipped += previous["provenance"]["report_sha256"] != run["provenance"]["report_sha256"]
            continue
        runs[run["id"]] = run

    if not runs:
        raise DashboardAppError("Nessun risultato utilizzabile nello storico / No usable results in history")
    return assemble_dashboard_data(list(runs.values())), sessions, skipped
