(function (root, factory) {
  "use strict";
  const api = factory(root.LocalAgentDashboardI18n, root.LocalAgentDashboardPreliminary, root.LocalAgentDashboardCore);
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (root) root.LocalAgentDashboardUI = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (I18n, Preliminary, Core) {
  "use strict";

  const t = (key, values) => I18n.translate(key, values);
  const SVG_NS = "http:" + "//www.w3.org/2000/svg";
  let chartSequence = 0;

  function element(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function svgElement(tag, className, attributes, text) {
    const node = document.createElementNS(SVG_NS, tag);
    if (className) node.setAttribute("class", className);
    Object.entries(attributes || {}).forEach(([key, value]) => node.setAttribute(key, String(value)));
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function formatNumber(value, digits) {
    if (typeof value !== "number" || !Number.isFinite(value)) return t("unknown");
    const locale = I18n.getLanguage() === "it" ? "it-IT" : "en-US";
    return new Intl.NumberFormat(locale, { maximumFractionDigits: digits === undefined ? 1 : digits }).format(value);
  }

  function formatDuration(value) {
    if (typeof value !== "number") return t("unknown");
    if (value < 60) return `${formatNumber(value, 1)} s`;
    const rounded = Math.round(value);
    const minutes = Math.floor(rounded / 60);
    const seconds = rounded % 60;
    return `${minutes} min ${seconds} s`;
  }

  function formatDate(value) {
    if (!value) return t("unknown");
    const parsed = new Date(value);
    if (Number.isNaN(parsed.getTime())) return value;
    return new Intl.DateTimeFormat(I18n.getLanguage() === "it" ? "it-IT" : "en-US", {
      dateStyle: "medium",
      timeStyle: "short",
    }).format(parsed);
  }

  function stateLabel(state) {
    const labels = {
      passed: "passed",
      below_threshold: "below_threshold",
      timeout: "status_timeout",
      error: "status_error",
      missing_score: "status_missing",
      integrity_excluded: "status_excluded",
    };
    return t(labels[state] || "unknown");
  }

  function badge(text, kind) {
    return element("span", `badge badge-${kind || "neutral"}`, text);
  }

  function emptyState(key) {
    return element("p", "empty-state", t(key));
  }

  function applyStaticTranslations() {
    document.documentElement.lang = I18n.getLanguage();
    document.querySelectorAll("[data-i18n]").forEach((node) => {
      node.textContent = t(node.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((node) => {
      node.setAttribute("placeholder", t(node.dataset.i18nPlaceholder));
    });
  }

  function renderPreliminary(view) {
    Preliminary.render(view);
  }

  function renderSource(meta, view) {
    const source = meta && ["snapshot", "local", "import", "history"].includes(meta.source) ? meta.source : "snapshot";
    document.getElementById("source-value").textContent = t(`source_${source}`);
    const dates = view.runs.map((run) => run.finished_at).filter(Boolean).sort();
    const latest = dates.length ? formatDate(dates[dates.length - 1]) : t("unknown");
    const dateRange = source === "history" && dates.length > 1
      ? t("history_period", { first: formatDate(dates[0]), last: latest }) : `${t("updated")}: ${latest}`;
    document.getElementById("source-meta").textContent = `${dateRange} · ${t("source_privacy")}`;
  }

  function renderKpis(view) {
    const container = document.getElementById("kpis");
    const leader = view.summary.historyLeader;
    const best = view.history ? leader?.average : view.summary.bestScore;
    const items = [
      ["runs", view.summary.runCount, "accent-blue"],
      ["models", view.summary.modelCount, "accent-cyan"],
      ["tasks", view.summary.taskCount, "accent-orange"],
      [view.history ? "best_average" : "best_score", formatNumber(best, view.history ? 2 : 1), "accent-green"],
    ];
    container.replaceChildren(
      ...items.map(([label, value, accent]) => {
        const card = element("article", `kpi-card ${accent}`);
        card.append(element("p", "kpi-label", t(label)), element("p", "kpi-value", value));
        if (label === "best_score" && best !== null) card.append(element("p", "kpi-note", t("score_suffix")));
        if (label === "best_average" && leader) {
          card.append(element("p", "kpi-note", leader.model),
            element("p", "kpi-note", t("average_sample", { count: leader.count })));
        }
        return card;
      })
    );
  }

  function renderIntegrity(view) {
    const container = document.getElementById("integrity-banner");
    const warning = view.summary.disqualifiedCount > 0 || view.summary.unverifiedThinkingCount > 0;
    container.className = `integrity-banner ${warning ? "integrity-warning" : "integrity-ok"}`;
    const copy = element("div", "integrity-copy");
    const warningDetails = [];
    if (view.summary.disqualifiedCount > 0) {
      warningDetails.push(t("integrity_detail", { count: view.summary.disqualifiedCount }));
    }
    if (view.summary.unverifiedThinkingCount > 0) {
      warningDetails.push(t("thinking_warning_detail", { count: view.summary.unverifiedThinkingCount }));
    }
    copy.append(
      element("strong", "", t(warning ? "integrity_warning" : "integrity_ok")),
      element("span", "", warningDetails.join(" "))
    );
    const counts = element("div", "outcome-counts");
    counts.append(
      badge(`${t("passed")}: ${view.summary.passedCount}`, "passed"),
      badge(`${t("below_threshold")}: ${view.summary.belowThresholdCount}`, "below"),
      badge(`${t("anomalies")}: ${view.summary.anomalousCount}`, "error")
    );
    container.replaceChildren(copy, counts);
  }

  function scoreCell(value) {
    const wrapper = element("div", "score-cell");
    wrapper.append(element("strong", "", formatNumber(value, 1)));
    if (typeof value === "number") {
      const track = element("span", "score-track");
      const fill = element("span", "score-fill");
      fill.style.width = `${Math.max(0, Math.min(100, value))}%`;
      track.append(fill);
      wrapper.append(track);
    }
    return wrapper;
  }

  function tableShell(headers) {
    const wrapper = element("div", "table-scroll");
    const table = element("table", "data-table");
    const head = document.createElement("thead");
    const row = document.createElement("tr");
    headers.forEach((header) => {
      const cell = document.createElement("th");
      cell.scope = "col";
      cell.textContent = t(header);
      row.append(cell);
    });
    head.append(row);
    const body = document.createElement("tbody");
    table.append(head, body);
    wrapper.append(table);
    return { wrapper, body };
  }

  function comparisonHeading(profile, mode, source) {
    const heading = element("div", "cohort-heading");
    heading.append(
      element("h3", "", `${profile} · ${t("thinking_control")}: ${mode}`),
      element("span", "run-id", source)
    );
    return heading;
  }

  function resultLabel(cell, row, name = "strong") {
    cell.append(element(name, "model-name", row.model));
    if (row.comparison_session || row.run_date) {
      cell.append(element("span", "result-origin", [row.run_date && formatDate(row.run_date),
        row.comparison_session && row.run_id].filter(Boolean).join(" · ")));
    }
  }

  function renderLeaderboard(view) {
    const container = document.getElementById("leaderboard");
    if (!view.comparisonRows.length) {
      container.replaceChildren(emptyState("no_leaderboard"));
      return;
    }
    const groups = Core.groupRows(view.comparisonRows);
    const grid = element("div", "cohort-grid");
    groups.forEach((items, runId) => {
      const cohort = element("section", "cohort-section");
      const first = items[0];
      const heading = comparisonHeading(first.profile, first.thinking_mode, first.comparison_session || runId);
      const { wrapper, body } = tableShell(["rank", "model", "overall", "quality", "completion", "duration"]);
      items.forEach((item) => {
        const row = document.createElement("tr");
        const position = document.createElement("td");
        position.textContent = String(item.rank);
        position.className = "rank-cell";
        const model = document.createElement("td");
        resultLabel(model, item);
        const overall = document.createElement("td");
        overall.append(scoreCell(item.overall_score));
        const quality = document.createElement("td");
        quality.textContent = formatNumber(item.quality_score, 1);
        const completion = document.createElement("td");
        completion.textContent = typeof item.completion_rate === "number" ? `${formatNumber(item.completion_rate, 1)}%` : t("unknown");
        const duration = document.createElement("td");
        duration.textContent = formatDuration(item.median_duration_seconds);
        row.append(position, model, overall, quality, completion, duration);
        body.append(row);
      });
      cohort.append(heading);
      if (first.comparison_session) cohort.append(element("p", "section-note", t("shared_scoring")));
      cohort.append(wrapper);
      grid.append(cohort);
    });
    container.replaceChildren(grid);
  }

  function renderComparison(view) {
    const container = document.getElementById("comparison");
    if (!view.comparisonRows.length) {
      container.replaceChildren(emptyState("no_leaderboard"));
      return;
    }
    const metrics = [
      ["quality", "quality_score", "bar-blue"],
      ["completion", "completion_rate", "bar-green"],
      ["speed", "speed_score", "bar-orange"],
      ["token_efficiency", "token_efficiency_score", "bar-cyan"],
    ];
    const groups = Core.groupRows(view.comparisonRows);
    const grid = element("div", "cohort-grid");
    groups.forEach((groupRows, runId) => {
      const cohort = element("section", "cohort-section");
      const first = groupRows[0];
      const cohortHeading = comparisonHeading(first.profile, first.thinking_mode, first.comparison_session || runId);
      const list = element("div", "comparison-list");
      [...groupRows]
        .sort((left, right) => (right.overall_score ?? -1) - (left.overall_score ?? -1))
        .forEach((row) => {
          const card = element("article", "comparison-row");
          const heading = element("div", "comparison-model");
          resultLabel(heading, row);
          card.append(heading);
          metrics.forEach(([label, key, color]) => {
            const metric = element("div", "metric-row");
            const caption = element("span", "metric-label", t(label));
            const track = element("span", "metric-track");
            const fill = element("span", `metric-fill ${color}`);
            const value = typeof row[key] === "number" ? Math.max(0, Math.min(100, row[key])) : 0;
            fill.style.width = `${value}%`;
            track.append(fill);
            metric.append(caption, track, element("span", "metric-value", formatNumber(row[key], 0)));
            card.append(metric);
          });
          list.append(card);
        });
      cohort.append(cohortHeading);
      if (first.comparison_session) cohort.append(element("p", "section-note", t("shared_scoring")));
      cohort.append(list);
      grid.append(cohort);
    });
    container.replaceChildren(grid);
  }

  function overallMode(mode) {
    if (mode === "off") return "instant";
    return mode === "unknown" ? "unknown" : "thinking";
  }

  function rangeSummary(scores) {
    return t("score_range", {
      best: formatNumber(scores.best, 2),
      worst: formatNumber(scores.worst, 2),
      average: formatNumber(scores.average, 2),
      count: scores.count,
    });
  }

  function renderOverallProfile(profile, models) {
    const section = element("section", "overall-profile");
    const title = element("h3", "", profile);
    title.id = `overall-title-${chartSequence += 1}`;
    section.setAttribute("aria-labelledby", title.id);
    const legend = element("div", "overall-legend");
    const modes = new Set([...models.values()].flat().map((row) => overallMode(row.thinking_mode)));
    modes.forEach((mode) => legend.append(element("span", `overall-${mode}`, t(`overall_${mode}`))));

    const plotLeft = 52;
    const plotTop = 16;
    const plotHeight = 200;
    const baseline = plotTop + plotHeight;
    const groupWidths = [...models.values()].map((rows) => Math.max(164, rows.length * 38 + 28));
    const width = plotLeft + groupWidths.reduce((sum, size) => sum + size, 0) + 10;
    const chart = svgElement("svg", "overall-chart", { width, height: 282, "aria-labelledby": title.id });
    for (let percent = 0; percent <= 100; percent += 25) {
      const y = baseline - plotHeight * percent / 100;
      chart.append(
        svgElement("line", "efficiency-grid-line", { x1: plotLeft, x2: width - 10, y1: y, y2: y }),
        svgElement("text", "efficiency-axis-tick", { x: plotLeft - 8, y: y + 4, "text-anchor": "end" }, `${percent}%`)
      );
    }

    const detail = element("p", "efficiency-focus-detail overall-detail");
    detail.setAttribute("aria-live", "polite");
    let groupLeft = plotLeft;
    [...models].forEach(([model, rows], index) => {
      const groupWidth = groupWidths[index];
      const center = groupLeft + groupWidth / 2;
      const label = svgElement("text", "efficiency-axis-tick", { x: center, y: baseline + 21, "text-anchor": "middle" });
      const chunks = model.match(/.{1,22}/gu) || [model];
      chunks.slice(0, 3).forEach((chunk, line) => {
        label.append(svgElement("tspan", "", { x: center, dy: line ? 15 : 0 }, line === 2 && chunks.length > 3 ? `${chunk}…` : chunk));
      });
      label.append(svgElement("title", "", {}, model));
      chart.append(label);
      rows.forEach((row, barIndex) => {
        const mode = overallMode(row.thinking_mode);
        const modeName = mode === "thinking" ? `${t("overall_thinking")} (${row.thinking_mode})` : t(`overall_${mode}`);
        const x = center - rows.length * 19 + barIndex * 38 + 4;
        const height = plotHeight * Math.min(100, Math.max(0, row.overall_score)) / 100;
        const scoreDetail = row.history_scores ? rangeSummary(row.history_scores)
          : `${t("overall")}: ${formatNumber(row.overall_score, 2)}% · ${t("quality")}: ${formatNumber(row.quality_score, 2)}%`;
        const summary = `${model} · ${modeName} · ${scoreDetail} · ${row.run_id}`;
        const bar = svgElement("g", `overall-bar overall-${mode}`, { tabindex: 0, role: "img", "aria-label": summary });
        bar.append(
          svgElement("title", "", {}, summary),
          svgElement("rect", "overall-bar-target", { x, y: plotTop, width: 30, height: plotHeight }),
          svgElement("rect", "overall-bar-fill", { x, y: baseline - height, width: 30, height })
        );
        const showDetail = () => { detail.textContent = summary; };
        const clearDetail = () => { detail.textContent = ""; };
        bar.addEventListener("mouseenter", showDetail);
        bar.addEventListener("mouseleave", () => { if (document.activeElement !== bar) clearDetail(); });
        bar.addEventListener("focus", showDetail);
        bar.addEventListener("blur", clearDetail);
        chart.append(bar);
      });
      groupLeft += groupWidth;
    });
    const scroller = element("div", "overall-scroll");
    scroller.append(chart);
    section.append(title, legend, scroller, detail);
    return section;
  }

  function renderOverall(view) {
    const container = document.getElementById("overall-chart");
    const profiles = new Map();
    view.leaderboard.forEach((row) => {
      if (!Number.isFinite(row.overall_score)) return;
      if (!profiles.has(row.profile)) profiles.set(row.profile, new Map());
      const models = profiles.get(row.profile);
      if (!models.has(row.model)) models.set(row.model, []);
      models.get(row.model).push(row);
    });
    const charts = [...profiles].map(([profile, models]) => {
      for (const [model, rows] of models) {
        rows.sort((a, b) => a.thinking_mode.localeCompare(b.thinking_mode) || a.run_id.localeCompare(b.run_id));
        if (view.history) {
          const grouped = Core.groupRows(rows, (row) => row.thinking_mode);
          models.set(model, [...grouped.values()].map((attempts) => {
            const { bestRow, ...scores } = Core.scoreSummary(attempts, (row) => row.overall_score);
            return { ...bestRow, history_scores: scores };
          }));
        }
      }
      return renderOverallProfile(profile, models);
    });
    container.replaceChildren(...(charts.length ? charts : [emptyState("no_leaderboard")]));
  }

  function efficiencyMetric(plot) {
    return plot.field === "median_duration_seconds"
      ? { title: "efficiency_duration", label: "duration", format: formatDuration }
      : { title: "efficiency_tokens", label: "output_tokens", format: (value) => formatNumber(value, 0) };
  }

  function efficiencyPointText(point, plot) {
    const metric = efficiencyMetric(plot);
    return t("efficiency_point", {
      model: point.run_date ? `${point.model} · ${formatDate(point.run_date)}` : point.model,
      quality: formatNumber(point.quality_score, 1),
      metric: t(metric.label),
      value: metric.format(point[plot.field]),
      completion: typeof point.completion_rate === "number"
        ? `${formatNumber(point.completion_rate, 1)}%` : t("unknown"),
    });
  }

  function modelMarker(index) {
    const kind = index % 4;
    if (kind === 1) return svgElement("rect", "efficiency-point-marker", { x: -13, y: -13, width: 26, height: 26, rx: 4 });
    if (kind === 2) return svgElement("polygon", "efficiency-point-marker", { points: "0,-17 17,0 0,17 -17,0" });
    if (kind === 3) return svgElement("polygon", "efficiency-point-marker", { points: "-8,-13 8,-13 15,0 8,13 -8,13 -15,0" });
    return svgElement("circle", "efficiency-point-marker", { r: 13 });
  }

  function renderEfficiencyPlot(cohort, plot) {
    const figure = element("figure", "efficiency-figure");
    const metric = efficiencyMetric(plot);
    const titleId = `efficiency-title-${chartSequence += 1}`;
    const header = element("figcaption", "efficiency-figure-heading");
    const copy = element("div", "");
    const title = element("h3", "", t(metric.title));
    title.id = titleId;
    copy.append(title, element("p", "", t("efficiency_scale_note")));
    header.append(copy, badge(t("efficiency_quality_axis"), "profile"));
    figure.append(header);

    if (!plot.domain || !plot.points.length) {
      figure.append(emptyState("no_efficiency"));
      return figure;
    }

    const width = 680;
    const height = 360;
    const margin = { top: 22, right: 22, bottom: 58, left: 66 };
    const chartWidth = width - margin.left - margin.right;
    const chartHeight = height - margin.top - margin.bottom;
    const logMin = Math.log10(plot.domain.minimum);
    const logMax = Math.log10(plot.domain.maximum);
    const xPosition = (value) => margin.left + ((Math.log10(value) - logMin) / (logMax - logMin)) * chartWidth;
    const yPosition = (value) => margin.top + (1 - Math.max(0, Math.min(cohort.quality_maximum, value)) / cohort.quality_maximum) * chartHeight;
    const svg = svgElement("svg", "efficiency-chart", {
      viewBox: `0 0 ${width} ${height}`,
      role: "img",
      "aria-labelledby": titleId,
      preserveAspectRatio: "xMidYMid meet",
    });
    svg.append(svgElement("rect", "efficiency-plot-background", {
      x: margin.left,
      y: margin.top,
      width: chartWidth,
      height: chartHeight,
    }));

    for (let index = 0; index <= 4; index += 1) {
      const value = cohort.quality_maximum * index / 4;
      const y = yPosition(value);
      svg.append(
        svgElement("line", "efficiency-grid-line", { x1: margin.left, y1: y, x2: width - margin.right, y2: y }),
        svgElement("text", "efficiency-axis-tick", { x: margin.left - 10, y: y + 4, "text-anchor": "end" }, formatNumber(value, 0))
      );
    }
    plot.domain.ticks.forEach((tick) => {
      const x = xPosition(tick);
      svg.append(
        svgElement("line", "efficiency-grid-line", { x1: x, y1: margin.top, x2: x, y2: height - margin.bottom }),
        svgElement("text", "efficiency-axis-tick", { x, y: height - margin.bottom + 24, "text-anchor": "middle" }, metric.format(tick))
      );
    });
    svg.append(
      svgElement("line", "efficiency-axis", { x1: margin.left, y1: margin.top, x2: margin.left, y2: height - margin.bottom }),
      svgElement("line", "efficiency-axis", { x1: margin.left, y1: height - margin.bottom, x2: width - margin.right, y2: height - margin.bottom }),
      svgElement("text", "efficiency-axis-label", { x: margin.left + chartWidth / 2, y: height - 10, "text-anchor": "middle" }, t(metric.label)),
      svgElement("text", "efficiency-axis-label", {
        x: 18,
        y: margin.top + chartHeight / 2,
        transform: `rotate(-90 18 ${margin.top + chartHeight / 2})`,
        "text-anchor": "middle",
      }, t("quality"))
    );

    const onFront = new Set(plot.pareto.map((point) => `${point[plot.field]}:${point.quality_score}`));
    if (plot.pareto.length > 1) {
      const points = plot.pareto.map((point) => `${xPosition(point[plot.field])},${yPosition(point.quality_score)}`);
      svg.append(svgElement("polyline", "efficiency-pareto", { points: points.join(" "), "aria-hidden": "true" }));
    }
    const detail = element("p", "efficiency-focus-detail", t("efficiency_focus_hint"));
    detail.setAttribute("aria-live", "polite");
    plot.points.forEach((point) => {
      const x = xPosition(point[plot.field]);
      const y = yPosition(point.quality_score);
      const efficient = onFront.has(`${point[plot.field]}:${point.quality_score}`);
      const label = efficiencyPointText(point, plot) + (efficient ? ` ${t("efficiency_pareto")}.` : "");
      const group = svgElement("g", `efficiency-point efficiency-point-${point.state}${efficient ? " on-pareto" : ""}`, {
        transform: `translate(${x} ${y})`,
        tabindex: "0",
        role: "img",
        "aria-label": label,
      });
      group.append(
        modelMarker(point.marker),
        svgElement("text", "efficiency-point-rank", { x: 0, y: 4, "text-anchor": "middle" }, point.marker + 1),
        svgElement("title", "", {}, label)
      );
      const show = () => { detail.textContent = label; };
      const reset = () => {
        if (document.activeElement !== group) detail.textContent = t("efficiency_focus_hint");
      };
      group.addEventListener("mouseenter", show);
      group.addEventListener("mouseleave", reset);
      group.addEventListener("focus", show);
      group.addEventListener("blur", () => { detail.textContent = t("efficiency_focus_hint"); });
      svg.append(group);
    });

    const key = element("ol", "efficiency-model-key");
    plot.points.forEach((point) => {
      const item = element("li", `efficiency-key-item efficiency-key-${point.state}`);
      const label = element("code", "efficiency-key-model", point.model);
      label.title = point.model;
      item.append(
        element("span", `efficiency-key-rank shape-${point.marker % 4}`, point.marker + 1),
        label,
        element("span", "efficiency-key-value", `${formatNumber(point.quality_score, 1)} · ${metric.format(point[plot.field])}`)
      );
      key.append(item);
    });
    const legend = element("div", "efficiency-legend");
    [
      ["complete", "efficiency_complete"],
      ["partial", "efficiency_partial"],
      ["below", "efficiency_below"],
    ].forEach(([state, label]) => {
      const item = element("span", "efficiency-legend-item");
      item.append(element("span", `efficiency-legend-marker efficiency-legend-${state}`), element("span", "", t(label)));
      legend.append(item);
    });
    if (plot.pareto.length) {
      const item = element("span", "efficiency-legend-item");
      item.append(element("span", "efficiency-pareto-key"), element("span", "", t("efficiency_pareto")));
      legend.append(item);
    }
    figure.append(svg, detail, key, legend);
    if (plot.omitted_count > 0) {
      figure.append(element("p", "efficiency-omitted", t("efficiency_omitted", { count: plot.omitted_count })));
    }
    return figure;
  }

  function renderEfficiency(view) {
    const container = document.getElementById("efficiency");
    if (!view.efficiency.length) {
      container.replaceChildren(emptyState("no_efficiency"));
      return;
    }
    const cohorts = element("div", "efficiency-cohorts");
    view.efficiency.forEach((cohort) => {
      const section = element("section", "efficiency-cohort");
      const heading = comparisonHeading(cohort.profile, cohort.thinking_mode, cohort.session_id || cohort.run_id);
      const charts = element("div", "efficiency-chart-grid");
      charts.append(renderEfficiencyPlot(cohort, cohort.duration), renderEfficiencyPlot(cohort, cohort.tokens));
      section.append(heading, charts);
      cohorts.append(section);
    });
    container.replaceChildren(cohorts);
  }

  function modelList(models) {
    const list = element("ul", "model-list");
    models.forEach((model) => list.append(element("li", "", model)));
    return list;
  }

  function renderFunnel(view) {
    const container = document.getElementById("funnel");
    if (!view.funnel.length) {
      container.replaceChildren(emptyState("no_funnel"));
      return;
    }
    const grid = element("div", "funnel-grid");
    view.funnel.forEach((stage, index) => {
      const wrapper = element("div", "funnel-stage-wrap");
      const stageNode = element("article", "funnel-stage");
      const heading = element("div", "stage-heading");
      heading.append(element("span", "stage-number", String(index + 1).padStart(2, "0")), element("h3", "", stage.profile));
      stageNode.append(heading);
      const participantTitle = element("p", "stage-label", `${t("participants")} · ${stage.participants.length}`);
      stageNode.append(participantTitle, modelList(stage.participants));
      if (stage.next_profile) {
        const transition = element("div", "transition-summary");
        transition.append(
          badge(`${t("continued")}: ${stage.continued_to_next.length}`, "passed"),
          badge(`${t("not_run_next")}: ${stage.not_run_in_next.length}`, "neutral")
        );
        stageNode.append(transition);
      } else {
        stageNode.append(element("p", "final-stage", t("final_stage")));
      }
      if (stage.new_participants.length && index > 0) {
        stageNode.append(element("p", "stage-note", `${t("new_participants")}: ${stage.new_participants.join(", ")}`));
      }
      wrapper.append(stageNode);
      if (index < view.funnel.length - 1) wrapper.append(element("span", "funnel-arrow", "→"));
      grid.append(wrapper);
    });
    container.replaceChildren(grid);
  }

  function renderTasks(view, onDetails) {
    const container = document.getElementById("tasks");
    const parts = [];
    if (view.exclusions && view.exclusions.length) {
      parts.push(element("h3", "", t("exclusions")));
      parts.push(element("p", "section-note", t("exclusion_note")));
      const exclusionList = element("div", "exclusion-list");
      view.exclusions.forEach((exclusion) => {
        const card = element("article", "exclusion-card");
        card.append(element("h4", "", exclusion.model));
        const details = element("dl", "exclusion-details");
        const entries = [
          ["profile", `${exclusion.profile} · ${exclusion.run_id}`],
          ["exclusion_scope", exclusion.case_id || t("preflight_or_run")],
          ["exclusion_reason", t(`exclusion_${exclusion.reason}`)],
          ["sandbox", `${exclusion.sandbox_backend} · ${t(exclusion.sandbox_enforced ? "enforced" : "not_enforced")}`],
        ];
        entries.forEach(([label, value]) => details.append(element("dt", "", t(label)), element("dd", "", value)));
        card.append(details);
        exclusionList.append(card);
      });
      parts.push(exclusionList);
    }
    if (!view.taskResults.length && !parts.length) {
      container.replaceChildren(emptyState("no_tasks"));
      return;
    }
    if (!view.taskResults.length) {
      container.replaceChildren(...parts);
      return;
    }
    const scoreHeading = view.history ? "best_score" : "overall";
    const { wrapper, body } = tableShell(["model", "case", "profile", "thinking_control", "state", scoreHeading, "duration", "output_tokens", "actions"]);
    view.taskResults.forEach((task) => {
      const row = document.createElement("tr");
      const model = document.createElement("td");
      resultLabel(model, task);
      const caseCell = document.createElement("td");
      const title = I18n.getLanguage() === "it" ? task.case_title : task.case_title_en;
      caseCell.append(element("span", "task-title", title), element("span", "run-id", task.case_id));
      const profile = document.createElement("td");
      profile.append(badge(task.profile, "profile"));
      const thinking = document.createElement("td");
      thinking.textContent = task.thinking_mode;
      const state = document.createElement("td");
      const stateKind = task.state === "passed" ? "passed" : task.state === "below_threshold" ? "below" : "error";
      state.append(badge(stateLabel(task.state), stateKind));
      const score = document.createElement("td");
      const scores = task.history_scores;
      score.textContent = scores?.count ? `${formatNumber(scores.best, 2)}%` : formatNumber(view.history ? null : task.score, 1);
      const summary = scores?.count ? rangeSummary(scores) : "";
      if (summary) score.title = summary;
      const duration = document.createElement("td");
      duration.textContent = formatDuration(task.duration_seconds);
      const tokens = document.createElement("td");
      tokens.textContent = formatNumber(task.output_tokens, 0);
      const actions = document.createElement("td");
      const button = element("button", "detail-button", t("details"));
      button.type = "button";
      if (summary) button.setAttribute("aria-label", `${t("details")} · ${title} · ${summary}`);
      button.addEventListener("click", () => onDetails(task));
      actions.append(button);
      row.append(model, caseCell, profile, thinking, state, score, duration, tokens, actions);
      body.append(row);
    });
    container.replaceChildren(...parts, wrapper);
  }

  const SESSION_REASONS = {
    model_wait_timeout: "model_wait_timeout", model_unavailable: "model_unavailable",
    provider_or_preflight_failed: "provider_or_preflight_failed", timeout: "timeout",
    task_failed: "task_failed", thinking_control: "thinking_control", thinking_unverified: "thinking_control",
    integrity: "integrity",
  };

  function sessionOutcomeTable(rows, session, title) {
    const section = element("section", "session-outcomes");
    section.append(element("h4", "", t(title)));
    if (!rows.length) {
      section.append(emptyState("session_no_outcomes"));
      return section;
    }
    const { wrapper, body } = tableShell(["provider", "model", "profile", "session_outcome", "session_wait"]);
    wrapper.querySelector("table").setAttribute("aria-label", t(title));
    rows.forEach((row) => {
      const key = row.reason ? SESSION_REASONS[row.reason] || "unclassified" : row.status;
      const profile = session.questionnaire && row.profile === "preliminary" ? t("questionnaire") : row.profile;
      const values = [Core.PROVIDER_LABELS[row.provider], row.model, profile, t(`session_${key}`),
        row.manual_wait_seconds === null ? "—" : formatNumber(row.manual_wait_seconds, 2) + " s"];
      const line = body.insertRow();
      values.forEach((value) => line.append(element("td", "", value)));
    });
    section.append(wrapper);
    return section;
  }

  function renderSession(sessions, view, history) {
    const panel = document.getElementById("session-panel");
    const results = document.getElementById("session-results");
    const available = sessions.filter((session) => session.phases.length);
    panel.hidden = available.length === 0;
    document.getElementById("session-heading").textContent = t("session_heading");
    document.getElementById("funnel-panel").hidden = history || (view.runs.length > 0 && view.runs.every((run) => run.session_id));
    results.replaceChildren();
    for (const session of available) {
      const section = element("section", "session-summary");
      const cases = Array.isArray(session.case_ids) ? session.case_ids : [];
      const selection = session.preliminary ? [session.questionnaire ? t("questionnaire") : "Preliminary", ...cases] : cases;
      if (selection.length || history) {
        const heading = selection.length ? `${t("session_custom_heading")} · ${session.id}` : session.id;
        section.append(element("h3", "", heading));
      }
      section.append(element("p", "", t(`session_${session.status}`)));
      if (selection.length) section.append(element("p", "session-cases", `${t("session_cases")} ${selection.join(", ")}`));
      const { completed, other } = Core.sessionOutcomeGroups(session.phases);
      const grid = element("div", "session-outcome-grid");
      grid.append(sessionOutcomeTable(completed, session, "session_successes"),
        sessionOutcomeTable(other, session, "session_other_outcomes"));
      section.append(grid);
      results.append(section);
    }
  }

  function renderRuns(view) {
    const container = document.getElementById("run-list");
    container.replaceChildren(
      ...view.runs.map((run) => {
        const details = element("details", "run-card");
        const summary = document.createElement("summary");
        const title = element("span", "run-summary-main");
        title.append(element("strong", "", run.id), badge(run.questionnaire?.length ? t("questionnaire") : run.profile, "profile"));
        summary.append(title, element("span", "run-date", formatDate(run.finished_at)));
        const grid = element("dl", "metadata-grid");
        const thinking = run.thinking_control || {
          status: "unverified",
          requested: "unknown",
          reasoning_effort: null,
        };
        const thinkingStatus = thinking.status === "unverified" ? t("thinking_unverified") : thinking.status;
        const thinkingValue = `${thinking.requested} · ${thinkingStatus}${
          thinking.reasoning_effort ? ` · ${thinking.reasoning_effort}` : ""
        }`;
        const entries = [
          ["benchmark_version", run.benchmark_version],
          ["sandbox", `${run.sandbox.backend} · ${t(run.sandbox.enforced ? "enforced" : "not_enforced")}`],
          ["integrity", run.integrity.status],
          ["thinking_control", thinkingValue],
          ["models", run.participants.length],
          ["commit", run.provenance.repository_commit ? run.provenance.repository_commit.slice(0, 12) : t("unknown")],
        ];
        if (run.provider) entries.push(["provider", Core.PROVIDER_LABELS[run.provider]]);
        if (run.load_seconds !== null && run.load_seconds !== undefined) {
          entries.push(["session_load", formatNumber(run.load_seconds, 2) + " s"]);
        }
        entries.forEach(([label, value]) => {
          grid.append(element("dt", "", t(label)), element("dd", "", value));
        });
        details.append(summary, grid);
        return details;
      })
    );
  }

  function showTaskDialog(task) {
    const dialog = document.getElementById("task-dialog");
    const title = I18n.getLanguage() === "it" ? task.case_title : task.case_title_en;
    document.getElementById("dialog-title").textContent = title;
    const content = document.getElementById("dialog-content");
    const grid = element("dl", "dialog-grid");
    const entries = [
      ["model", task.model],
      ["profile", task.profile],
      ["thinking_control", task.thinking_mode],
      ["run", task.run_id],
      ["state", stateLabel(task.state)],
      ["status", task.status],
      ["overall", formatNumber(task.score, 1)],
      ["max_score", formatNumber(task.max_score, 1)],
      ["repetition", task.repetition],
      ["duration", formatDuration(task.duration_seconds)],
      ["output_tokens", formatNumber(task.output_tokens, 0)],
      ["tool_calls", formatNumber(task.tool_calls, 0)],
      ["tool_errors", formatNumber(task.tool_errors, 0)],
      ["cpu", typeof task.cpu_seconds === "number" ? `${formatNumber(task.cpu_seconds, 2)} s` : t("unknown")],
      ["energy", typeof task.energy_joules === "number" ? `${formatNumber(task.energy_joules, 1)} J` : t("unknown")],
      ["integrity_valid", task.integrity_valid === null ? t("unknown") : t(task.integrity_valid ? "yes" : "no")],
    ];
    entries.forEach(([label, value]) => grid.append(element("dt", "", t(label)), element("dd", "", value)));
    const scores = task.history_scores;
    if (scores) {
      const attempts = t("history_attempts", { count: task.attempt_count });
      const summary = scores.count ? `${rangeSummary(scores)} · ${attempts}` : attempts;
      content.replaceChildren(element("p", "section-note", summary), grid);
    } else {
      content.replaceChildren(grid);
    }
    if (typeof dialog.showModal === "function") dialog.showModal();
    else dialog.setAttribute("open", "");
  }

  return {
    applyStaticTranslations,
    renderComparison,
    renderEfficiency,
    renderOverall,
    renderFunnel,
    renderIntegrity,
    renderKpis,
    renderLeaderboard,
    renderPreliminary,
    renderRuns,
    renderSession,
    renderSource,
    renderTasks,
    showTaskDialog,
  };
});
