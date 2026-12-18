"""Keyboard-accessible case picker for the guided launcher."""

from __future__ import annotations

from textwrap import fill

from .config import BenchmarkConfig


def choose_cases(root, config: BenchmarkConfig, selected: tuple[str, ...], *, language: str, text, palette) -> tuple[str, ...] | None:
    import tkinter as tk
    from tkinter import ttk

    window = tk.Toplevel(root)
    window.title(text("case_picker"))
    window.transient(root)
    window.configure(background=palette["background"])
    window.minsize(560, 300)
    window.geometry("640x440")
    outer = ttk.Frame(window, padding=16)
    outer.pack(fill="both", expand=True)
    outer.columnconfigure(0, weight=1)
    outer.rowconfigure(1, weight=1)

    preset_bar = ttk.Frame(outer)
    preset_bar.grid(row=0, column=0, columnspan=2, sticky="ew", pady=(0, 8))
    ttk.Label(preset_bar, text=text("case_presets")).pack(side="left", padx=(0, 8))
    selected_set = set(selected)
    variables = {case_id: tk.BooleanVar(window, value=case_id in selected_set) for case_id in config.cases}
    selection_count = tk.StringVar(window)
    result = None

    def chosen() -> tuple[str, ...]:
        return tuple(case_id for case_id, flag in variables.items() if flag.get())

    def update_selection() -> None:
        count = len(chosen())
        selection_count.set(text("case_count", count=count))
        accept.configure(state="normal" if count else "disabled")

    def apply_preset(case_ids: tuple[str, ...]) -> None:
        enabled = set(case_ids)
        for case_id, flag in variables.items():
            flag.set(case_id in enabled)
        update_selection()

    for profile in config.guided.profiles:
        ttk.Button(preset_bar, text=profile.title(),
                   command=lambda ids=config.profiles[profile]: apply_preset(ids)).pack(side="left", padx=(0, 4))

    canvas = tk.Canvas(outer, background=palette["background"], highlightthickness=0, takefocus=False)
    canvas.grid(row=1, column=0, sticky="nsew")
    scrollbar = ttk.Scrollbar(outer, orient="vertical", command=canvas.yview, takefocus=False)
    scrollbar.grid(row=1, column=1, sticky="ns")
    canvas.configure(yscrollcommand=scrollbar.set)
    content = ttk.Frame(canvas, padding=(1, 5))
    content_id = canvas.create_window((0, 0), window=content, anchor="nw")
    content.bind("<Configure>", lambda _event: canvas.configure(scrollregion=canvas.bbox("all")))
    canvas.bind("<Configure>", lambda event: canvas.itemconfigure(content_id, width=event.width))

    def reveal_checkbox(event) -> None:
        height = canvas.winfo_height()
        full = content.winfo_height()
        if full <= height:
            return
        offset = canvas.canvasy(0)
        top = event.widget.winfo_y()
        bottom = top + event.widget.winfo_height()
        if top < offset:
            canvas.yview_moveto(top / full)
        elif bottom > offset + height:
            canvas.yview_moveto((bottom - height) / full)

    def scroll(event) -> None:
        if event.num in (4, 5):
            amount = -1 if event.num == 4 else 1
        else:
            amount = -1 if event.delta > 0 else 1
        canvas.yview_scroll(amount, "units")

    for pattern in ("<MouseWheel>", "<Button-4>", "<Button-5>"):
        window.bind(pattern, scroll)

    first_checkbox = None
    for case_id, flag in variables.items():
        case = config.cases[case_id]
        title = case.title_en if language == "en" and case.title_en else case.title
        checkbox = ttk.Checkbutton(content, text=fill(f"{title} ({case_id})", width=48),
                                   variable=flag, command=update_selection, takefocus=True)
        checkbox.pack(anchor="w", fill="x", pady=4)
        checkbox.bind("<FocusIn>", reveal_checkbox)
        if first_checkbox is None:
            first_checkbox = checkbox

    def save() -> None:
        nonlocal result
        current = chosen()
        if current:
            result = current
            window.destroy()

    footer = ttk.Frame(outer)
    footer.grid(row=2, column=0, columnspan=2, sticky="ew", pady=(10, 0))
    ttk.Label(footer, textvariable=selection_count).pack(side="left")
    ttk.Button(footer, text=text("case_clear"), command=lambda: apply_preset(())).pack(side="left", padx=8)
    accept = ttk.Button(footer, text=text("case_apply"), command=save)
    accept.pack(side="right")
    ttk.Button(footer, text=text("cancel"), command=window.destroy).pack(side="right", padx=(0, 6))
    update_selection()
    window.bind("<Escape>", lambda _event: window.destroy())
    window.wait_visibility()
    window.grab_set()
    (first_checkbox or accept).focus_set()
    root.wait_window(window)
    return result
