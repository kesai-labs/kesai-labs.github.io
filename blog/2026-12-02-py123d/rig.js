// Sensor figure (Figure 1) of the 123D post: sensor timestamps (left) and sensor layout (right) of one log per dataset,
// played in slow motion. The data comes from rigs/rigs.json and rigs/<key>.webp, written by
// src/figures/make_sensor_rigs.py from py123d logs converted at native rates.
(function () {
  var fig = document.getElementById("fig-rates");
  if (!fig || !fig.classList.contains("p123-rig")) return;

  var NS = "http://www.w3.org/2000/svg";
  var VERSION = "6";
  var COLORS = { ego: "#9aa3ad", boxes: "#5fa8e8", lights: "#e8645f", lidar: "#e8d35f", radar: "#b99cf0", camera: "#f0a050" };
  // A second lidar (AV2-Sensor, PandaSet) gets its own tint. A log that stores its lidars and radars one by one
  // (KITScenes) has a row for each; the rows of the other logs stand for all lidars or radars together.
  var LIDAR_RGB = [[255, 240, 180], [150, 235, 200]];
  var LIDAR_HEX = ["#e8d35f", "#7fdcb4"];
  // Data milliseconds per second of wall time.
  var SPEEDS = [["100× slower", 10], ["50× slower", 20], ["10× slower", 100], ["Real time", 1000]];

  function el(name, attrs, parent) {
    var node = document.createElementNS(NS, name);
    for (var key in attrs) node.setAttribute(key, attrs[key]);
    if (parent) parent.appendChild(node);
    return node;
  }
  function html(name, cls, parent, text) {
    var node = document.createElement(name);
    if (cls) node.className = cls;
    if (text) node.textContent = text;
    if (parent) parent.appendChild(node);
    return node;
  }
  function hz(value) {
    return (value >= 9.75 || Math.abs(value - Math.round(value)) < 0.06 ? Math.round(value) : value.toFixed(1)) + " Hz";
  }
  // Index of the last entry <= value in a sorted array, -1 if there is none.
  function lastIndex(list, value) {
    var lo = 0, hi = list.length - 1, found = -1;
    while (lo <= hi) {
      var mid = (lo + hi) >> 1;
      if (list[mid] <= value) { found = mid; lo = mid + 1; } else hi = mid - 1;
    }
    return found;
  }

  // ---- Static structure -------------------------------------------------------------------------------------------
  var tabs = fig.querySelector(".p123-tabs");
  var main = fig.querySelector(".p123-rig-main");
  var timelineBox = html("div", "p123-rig-timeline", main);
  var viewBox = html("div", "p123-rig-view", main);
  var canvas = html("canvas", "", viewBox);
  var ctx = canvas.getContext("2d");
  var bar = fig.querySelector(".p123-rig-bar");
  var playButton = html("button", "p123-rig-play", bar);
  playButton.type = "button";
  var speedBox = html("div", "p123-rig-speeds", bar);
  speedBox.setAttribute("role", "group");
  speedBox.setAttribute("aria-label", "Playback speed");
  var readout = html("div", "p123-rig-readout", bar);
  // One sentence per dataset on how its sensors are aligned. The text is in index.html, as JSON inside the figure.
  var note = html("div", "p123-rig-note");
  fig.insertBefore(note, fig.querySelector("figcaption"));
  var notes = {};
  try { notes = JSON.parse(fig.querySelector(".p123-rig-notes").textContent); } catch (error) { notes = {}; }

  var W = 600, LABEL_W = 178, X0 = 188, X1 = 588, TOP = 30, BOTTOM = 26;
  var S = 400;  // side of the layout view in SVG units

  var state = {
    data: null, rig: null, sheets: {}, time: 0, playing: false, wanted: true, visible: false,
    speed: SPEEDS[0][1], hover: null, dragging: false, last: 0, frame: 0, reduced: false
  };
  var view = null;  // per-dataset DOM and lookup tables, rebuilt on every dataset switch

  try { state.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* older browsers */ }
  if (state.reduced) state.wanted = false;

  // ---- Building one dataset -----------------------------------------------------------------------------------------
  function build(rig) {
    state.rig = rig;
    state.hover = null;
    while (timelineBox.firstChild) timelineBox.removeChild(timelineBox.firstChild);
    Array.prototype.slice.call(viewBox.querySelectorAll("svg")).forEach(function (node) { viewBox.removeChild(node); });

    var rows = rig.rows, span = rig.span;
    // On a narrow screen the timeline gets a narrower coordinate system, which keeps its text readable.
    var narrow = timelineBox.clientWidth > 0 && timelineBox.clientWidth < 470;
    W = narrow ? 430 : 600;
    X1 = W - 12;
    // Rows share about the same total height in every dataset, so the figure does not jump between tabs.
    var ROW_H = Math.max(narrow ? 24 : 20, Math.min(40, Math.round(372 / rows.length)));
    var TICK = Math.min(8, ROW_H / 2 - 3);
    var H = TOP + ROW_H * rows.length + BOTTOM;
    var svg = el("svg", { viewBox: "0 0 " + W + " " + H, role: "img", "aria-label": "Timestamps of every modality of a " + rig.name + " log over " + span + " milliseconds" }, timelineBox);
    function x(t) { return X0 + (X1 - X0) * t / span; }

    // Bands of the lidar rotations, behind everything.
    var bandIndex = 0;
    rig.sweeps.forEach(function (sweep) {
      if (sweep.lidar !== 0) return;
      var a = Math.max(0, sweep.t0), b = Math.min(span, sweep.t1);
      if (b > a && bandIndex++ % 2 === 0) el("rect", { x: x(a), y: TOP - 4, width: x(b) - x(a), height: ROW_H * rows.length + 8, class: "rig-band" }, svg);
    });
    for (var g = 0; g <= span; g += 100) {
      el("line", { x1: x(g), y1: TOP - 4, x2: x(g), y2: TOP + ROW_H * rows.length + 4, class: "rig-grid" }, svg);
      if (narrow && g === span - 100) continue;  // on a narrow screen this label would touch the last one, which carries the unit
      el("text", { x: x(g) + (g === span ? 9 : 0), y: H - 7, class: "rig-axis", "text-anchor": g === span ? "end" : "middle" }, svg).textContent = g + (g === span ? " ms" : "");
    }

    var rowViews = rows.map(function (row, k) {
      var y = TOP + ROW_H * k + ROW_H / 2;
      var color = COLORS[row.kind];
      var group = el("g", { class: "rig-row", "data-key": row.key }, svg);
      el("rect", { x: 2, y: y - ROW_H / 2 + 1, width: W - 4, height: ROW_H - 2, rx: 6, class: "rig-row-bg" }, group);
      if (row.kind === "camera") {
        // Small arrow: where the camera looks, with the front of the vehicle at the top.
        el("path", { d: "M0,-6 L4,4.2 L0,1.8 L-4,4.2 Z", transform: "translate(15," + y + ") rotate(" + (-row.yaw) + ")", fill: color }, group);
      } else {
        el("circle", { cx: 15, cy: y, r: 3.6, fill: color }, group);
      }
      el("text", { x: 28, y: y + 4.5, class: "rig-label" + (row.kind === "camera" ? " is-mono" : "") }, group).textContent = row.label;
      el("text", { x: LABEL_W - 2, y: y + 4, class: "rig-rate", "text-anchor": "end" }, group).textContent = hz(row.hz);
      el("line", { x1: X0, y1: y, x2: X1, y2: y, class: "rig-track" }, group);
      var dense = row.t.length > 45;
      var ticks = row.t.map(function (t) {
        return el("line", { x1: x(t), y1: y - TICK, x2: x(t), y2: y + TICK, stroke: color, class: "rig-tick" + (dense ? " is-dense" : "") }, group);
      });
      group.addEventListener("pointerenter", function () { setHover(row.key); });
      group.addEventListener("pointerleave", function () { setHover(null); });
      return { row: row, group: group, ticks: ticks, y: y, lit: -1 };
    });

    var head = el("g", { class: "rig-head" }, svg);
    var headLine = el("line", { y1: TOP - 8, y2: TOP + ROW_H * rows.length + 4 }, head);
    var headText = el("text", { y: TOP - 13, "text-anchor": "middle" }, head);
    // Transparent layer on top of the tracks for scrubbing.
    var scrub = el("rect", { x: X0 - 6, y: 0, width: X1 - X0 + 12, height: TOP - 4, class: "rig-scrub" }, svg);
    var scrubLow = el("rect", { x: X0 - 6, y: TOP + ROW_H * rows.length, width: X1 - X0 + 12, height: BOTTOM, class: "rig-scrub" }, svg);
    function timeAt(event) {
      var box = svg.getBoundingClientRect();
      var px = (event.clientX - box.left) / box.width * W;
      return Math.max(0, Math.min(span, (px - X0) / (X1 - X0) * span));
    }
    function startDrag(event) {
      state.dragging = true;
      state.time = timeAt(event);
      try { svg.setPointerCapture(event.pointerId); } catch (e) { /* not capturable */ }
      event.preventDefault();
      render();
    }
    [scrub, scrubLow].forEach(function (node) { node.addEventListener("pointerdown", startDrag); });
    svg.addEventListener("pointerdown", function (event) {
      // Anywhere on the tracks, but not on the labels.
      var box = svg.getBoundingClientRect();
      if ((event.clientX - box.left) / box.width * W >= X0 - 6 && !state.dragging) startDrag(event);
    });
    svg.addEventListener("pointermove", function (event) { if (state.dragging) { state.time = timeAt(event); render(); } });
    ["pointerup", "pointercancel"].forEach(function (name) {
      svg.addEventListener(name, function () { state.dragging = false; state.last = 0; });
    });

    // ---- Layout view ------------------------------------------------------------------------------------------------
    var scale = S / (2 * rig.view);
    function sx(yLeft) { return S / 2 - (yLeft - rig.ego.cy) * scale; }
    function sy(xForward) { return S / 2 - (xForward - rig.ego.cx) * scale; }
    function dir(yaw) { var a = yaw * Math.PI / 180; return [-Math.sin(a), -Math.cos(a)]; }

    var over = el("svg", { viewBox: "0 0 " + S + " " + S, role: "img", "aria-label": "Top view of the " + rig.name + " vehicle with its cameras and lidar" }, viewBox);
    // The range labels sit a little to the right of straight ahead, clear of the labels of the front cameras.
    var ringDir = dir(-25);
    [10, 20].forEach(function (r) {
      el("circle", { cx: S / 2, cy: S / 2, r: r * scale, class: "rig-ring" }, over);
      el("text", { x: (S / 2 + ringDir[0] * r * scale + 3).toFixed(1), y: (S / 2 + ringDir[1] * r * scale - 3).toFixed(1), class: "rig-ring-label" }, over).textContent = r + " m";
    });
    var boxLayer = el("g", { class: "rig-boxes", "data-key": "box_detections_se3" }, over);

    var defs = el("defs", {}, over);
    var wedgeLayer = el("g", {}, over);
    var cameras = [];
    function sector(px, py, yaw, fov, radius) {
      var a = dir(yaw - fov / 2), b = dir(yaw + fov / 2);
      return "M" + px.toFixed(1) + "," + py.toFixed(1) + " L" + (px + a[0] * radius).toFixed(1) + "," + (py + a[1] * radius).toFixed(1) +
        " A" + radius.toFixed(1) + "," + radius.toFixed(1) + " 0 " + (fov > 180 ? 1 : 0) + " 0 " + (px + b[0] * radius).toFixed(1) + "," + (py + b[1] * radius).toFixed(1) + " Z";
    }
    function fade(id, px, py, radius, color) {
      var gradient = el("radialGradient", { id: id, gradientUnits: "userSpaceOnUse", cx: px, cy: py, r: radius }, defs);
      el("stop", { offset: 0, "stop-color": color, "stop-opacity": 1 }, gradient);
      el("stop", { offset: 0.55, "stop-color": color, "stop-opacity": 0.55 }, gradient);
      el("stop", { offset: 1, "stop-color": color, "stop-opacity": 0 }, gradient);
      return "url(#" + id + ")";
    }
    rowViews.forEach(function (rv, index) {
      var row = rv.row;
      if (row.kind !== "camera") return;
      // Narrow lenses see farther: longer frustums for the tele cameras, shorter ones for the wide cameras.
      var radius = (row.fov >= 100 ? 13 : row.fov < 40 ? 23 : 17.5) * scale;
      var px = sx(row.pos[1]), py = sy(row.pos[0]);
      var paint = fade("rig-fade-" + index, px, py, radius, COLORS.camera);
      var group = el("g", { class: "rig-cam", "data-key": row.key }, wedgeLayer);
      var fill = el("path", { d: sector(px, py, row.yaw, row.fov, radius), fill: paint, class: "rig-wedge-fill" }, group);
      [-1, 1].forEach(function (side) {
        var c = dir(row.yaw + side * row.fov / 2);
        el("line", { x1: px, y1: py, x2: px + c[0] * radius, y2: py + c[1] * radius, stroke: paint, class: "rig-wedge" }, group);
      });
      el("circle", { cx: px, cy: py, r: 1.7, class: "rig-cam-dot" }, group);
      group.addEventListener("pointerenter", function () { setHover(row.key); });
      group.addEventListener("pointerleave", function () { setHover(null); });
      cameras.push({ rv: rv, group: group, fill: fill, radius: radius, px: px, py: py });
    });
    // Labels at the far end of each frustum; cameras that look the same way get stacked labels.
    cameras.slice().sort(function (p, q) { return q.rv.row.fov - p.rv.row.fov; }).forEach(function (cam, i, sorted) {
      var row = cam.rv.row, stack = 0, same = 0;
      for (var j = 0; j < sorted.length; j++) {
        var diff = Math.abs(((sorted[j].rv.row.yaw - row.yaw + 540) % 360) - 180);
        if (diff < 14) { same++; if (j < i) stack++; }
      }
      var c = dir(row.yaw);
      // Stacked labels move closer together when a stack would not fit into the view (four front cameras).
      var step = Math.min(2.6, (rig.view - 2.3 - 17.9) / Math.max(1, same - 1));
      var r = Math.min(cam.radius, 17.5 * scale) + (0.4 + step * stack) * scale;
      r = Math.min(r, (rig.view - 1.4) * scale / Math.max(Math.abs(c[0]), Math.abs(c[1])));
      var lx = Math.max(26, Math.min(S - 26, S / 2 + c[0] * r)), ly = Math.max(10, Math.min(S - 5, S / 2 + c[1] * r + 3));
      el("text", { x: lx.toFixed(1), y: ly.toFixed(1), class: "rig-cam-label", "text-anchor": "middle" }, cam.group).textContent = row.label;
    });

    var egoGroup = el("g", { class: "rig-ego", "data-key": "ego_state_se3" }, over);
    var ew = rig.ego.w * scale, elen = rig.ego.l * scale;
    el("rect", { x: S / 2 - ew / 2, y: S / 2 - elen / 2, width: ew, height: elen, rx: ew * 0.28, class: "rig-ego-body" }, egoGroup);
    el("path", { d: "M" + (S / 2 - ew * 0.3) + "," + (S / 2 - elen * 0.2) + " L" + (S / 2 + ew * 0.3) + "," + (S / 2 - elen * 0.2) + " L" + (S / 2 + ew * 0.22) + "," + (S / 2 - elen * 0.02) + " L" + (S / 2 - ew * 0.22) + "," + (S / 2 - elen * 0.02) + " Z", class: "rig-ego-glass" }, egoGroup);
    var egoPulse = el("circle", { cx: sx(0), cy: sy(0), r: 2.2, class: "rig-ego-origin" }, egoGroup);

    // One group per row: all radars (or lidars) of a merged row, a single sensor otherwise.
    var groups = {};
    function sensorGroup(cls, key) {
      return groups[key] || (groups[key] = el("g", { class: cls, "data-key": key }, over));
    }
    var radarKeys = [];
    rig.radars.forEach(function (radar) {
      var key = radar.row || "radar.radar_merged";
      if (radarKeys.indexOf(key) < 0) radarKeys.push(key);
      var radarGroup = sensorGroup("rig-radars", key);
      var c = dir(radar.yaw), px = sx(radar.pos[1]), py = sy(radar.pos[0]);
      el("line", { x1: px - c[1] * 3.2, y1: py + c[0] * 3.2, x2: px + c[1] * 3.2, y2: py - c[0] * 3.2 }, radarGroup);
      el("path", { d: "M" + (px + c[0] * 3).toFixed(1) + "," + (py + c[1] * 3).toFixed(1) + " l" + (c[0] * 4).toFixed(1) + "," + (c[1] * 4).toFixed(1), class: "rig-radar-ray" }, radarGroup);
    });

    var beams = rig.lidars.map(function (lidar, i) {
      var px = sx(lidar.pos[1]), py = sy(lidar.pos[0]), color = LIDAR_HEX[i % 2];
      var key = lidar.row || "lidar.lidar_merged", lidarGroup = sensorGroup("rig-lidars", key);
      var line = null;
      if (lidar.beam) {
        line = el("line", { x1: px, y1: py, stroke: color, class: "rig-beam" }, lidarGroup);
      } else if (lidar.fan) {
        // A lidar that does not rotate: its fixed field of view.
        var reach = 24 * scale;
        el("path", { d: sector(px, py, lidar.fan[0], lidar.fan[1], reach), fill: fade("rig-fan-" + i, px, py, reach, color), "fill-opacity": 0.14, class: "rig-trail" }, lidarGroup);
        [-1, 1].forEach(function (side) {
          var c = dir(lidar.fan[0] + side * lidar.fan[1] / 2);
          el("line", { x1: px, y1: py, x2: px + c[0] * reach, y2: py + c[1] * reach, stroke: fade("rig-fan-line-" + i, px, py, reach, color), "stroke-dasharray": "3 3", class: "rig-wedge" }, lidarGroup);
        });
      }
      var radius = rig.lidars.length > 2 ? (i === 0 ? 4.4 : 2.8) : 2.6 + (rig.lidars.length - i) * 0.9;
      var dot = el("circle", { cx: px, cy: py, r: radius, fill: "#111", stroke: color, class: "rig-lidar-dot" }, lidarGroup);
      return { key: key, px: px, py: py, line: line, dot: dot, sweeps: rig.sweeps.filter(function (s) { return s.lidar === i; }) };
    });
    [boxLayer, egoGroup].concat(Object.keys(groups).map(function (key) { return groups[key]; })).forEach(function (group) {
      var key = group.getAttribute("data-key");
      group.addEventListener("pointerenter", function () { setHover(key); });
      group.addEventListener("pointerleave", function () { setHover(null); });
    });
    el("text", { x: S / 2, y: 13, class: "rig-front", "text-anchor": "middle" }, over).textContent = "front";

    // Position of every sweep in the image sheet.
    rig.sweeps.forEach(function (sweep, index) { sweep.index = index; });

    view = {
      rows: rowViews, byKey: {}, x: x, head: head, headLine: headLine, headText: headText, cameras: cameras, beams: beams,
      boxLayer: boxLayer, boxFrame: -2, egoPulse: egoPulse, radarKeys: radarKeys, groups: groups, tick: TICK, scale: scale, svg: svg, over: over, narrow: narrow
    };
    rowViews.forEach(function (rv) { view.byKey[rv.row.key] = rv; });
    resize();
    loadSheet(rig);
    render();
  }

  // ---- Hover: a row and its sensor highlight each other ------------------------------------------------------------
  function setHover(key) {
    if (state.hover === key) return;
    state.hover = key;
    fig.classList.toggle("has-hover", key !== null);
    fig.querySelectorAll("[data-key]").forEach(function (node) {
      node.classList.toggle("is-hover", key !== null && node.getAttribute("data-key") === key);
    });
    render();
  }

  // ---- Lidar: one bird's-eye image per sweep, shown only as an afterglow behind the beam -----------------------------
  var BASE = 0.07;   // how much of the point cloud stays visible all the time
  var TRAIL = 0.26;  // length of the afterglow, in turns of the lidar
  var layer = document.createElement("canvas"), lctx = layer.getContext("2d");

  function loadSheet(rig) {
    if (state.sheets[rig.key]) return;
    var sheet = new Image();
    state.sheets[rig.key] = sheet;
    sheet.onload = function () { sheet.ready = true; render(); };
    sheet.src = "rigs/" + rig.key + ".webp?v=" + VERSION;
  }

  function resize() {
    var size = Math.round(viewBox.clientWidth * Math.min(2, window.devicePixelRatio || 1));
    if (!size || canvas.width === size) return;
    canvas.width = canvas.height = layer.width = layer.height = size;
  }

  // Canvas angle (clockwise from the right) of a heading in the vehicle frame (counterclockwise from the front).
  function angle(heading) { return -(heading + 90) * Math.PI / 180; }

  function drawLidar(t) {
    var rig = state.rig, sheet = state.sheets[rig.key], size = canvas.width;
    ctx.globalCompositeOperation = "source-over";
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#0c0c0c";  // the images are drawn additively on the background of the view
    ctx.fillRect(0, 0, size, size);
    if (!sheet || !sheet.ready || !size) return;
    var tile = rig.tile, k = size / S;
    function drawTile(target, sweep) {
      target.drawImage(sheet, (sweep.index % rig.columns) * tile, Math.floor(sweep.index / rig.columns) * tile, tile, tile, 0, 0, size, size);
    }
    view.beams.forEach(function (beam) {
      var sweeps = beam.sweeps, i;
      var strength = state.hover !== null && state.hover !== beam.key ? 0.45 : 1;
      if (!beam.line) {
        // A lidar that does not rotate: its latest complete frame, fading like the afterglow.
        var done = null;
        for (i = 0; i < sweeps.length; i++) if (sweeps[i].t1 <= t) done = sweeps[i];
        if (!done) return;
        ctx.globalCompositeOperation = "lighter";
        ctx.globalAlpha = strength * (BASE + (1 - BASE) * Math.exp(-(t - done.t1) / (TRAIL * 0.4 * (done.t1 - done.t0))));
        drawTile(ctx, done);
        return;
      }
      var current = -1;
      for (i = 0; i < sweeps.length; i++) if (sweeps[i].t0 <= t) current = i;
      if (current < 0) return;
      var sweep = sweeps[current], previous = sweeps[current - 1];
      // Where a log keeps only every other rotation (nuReasoning), the lidar turns on after the stored sweep.
      var turned = Math.max(0, (t - sweep.t0) / (sweep.t1 - sweep.t0)), phase = Math.min(1, turned);
      var cx = beam.px * k, cy = beam.py * k, clockwise = sweep.turn < 0;
      var start = angle(sweep.az0), now = angle(sweep.az0 + sweep.turn * phase), head = angle(sweep.az0 + sweep.turn * turned);

      // The latest return at every azimuth: the sweep before, overwritten up to the beam by the running sweep.
      lctx.globalCompositeOperation = "source-over";
      lctx.clearRect(0, 0, size, size);
      if (previous) drawTile(lctx, previous);
      if (phase > 0) {
        lctx.save();
        lctx.beginPath();
        lctx.moveTo(cx, cy);
        lctx.arc(cx, cy, size * 2, start, now, !clockwise);
        lctx.closePath();
        lctx.clip();
        drawTile(lctx, sweep);
        lctx.restore();
      }
      // Keep it only shortly behind the beam.
      if (lctx.createConicGradient) {
        var gradient = lctx.createConicGradient(head, cx, cy);
        [0, 0.08, 0.2, 0.4, 0.65, 1].forEach(function (x) {
          var alpha = BASE + (1 - BASE) * Math.pow(1 - x, 2.2);
          gradient.addColorStop(clockwise ? 1 - x * TRAIL : x * TRAIL, "rgba(0,0,0," + alpha.toFixed(3) + ")");
        });
        gradient.addColorStop(clockwise ? 0 : 1, "rgba(0,0,0," + BASE + ")");
        lctx.globalCompositeOperation = "destination-in";
        lctx.fillStyle = gradient;
        lctx.fillRect(0, 0, size, size);
      }
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = strength * (lctx.createConicGradient ? 1 : 0.35);
      ctx.drawImage(layer, 0, 0);
    });
  }

  // ---- One frame ----------------------------------------------------------------------------------------------------
  // How strongly an event at data time `tick` still glows at data time `t`: 0.35 s of wall time at the chosen speed.
  function glow(t, tick) {
    var wall = (t - tick) / state.speed;
    return wall < 0 ? 0 : Math.exp(-wall / 0.35);
  }

  function render() {
    if (!view) return;
    var rig = state.rig, t = state.time;
    view.headLine.setAttribute("x1", view.x(t));
    view.headLine.setAttribute("x2", view.x(t));
    view.headText.setAttribute("x", Math.max(X0 + 22, Math.min(X1 - 22, view.x(t))));
    view.headText.textContent = t.toFixed(1) + " ms";

    view.rows.forEach(function (rv) {
      var index = lastIndex(rv.row.t, t);
      if (rv.lit !== index && rv.lit >= 0) {
        rv.ticks[rv.lit].style.cssText = "";
        rv.ticks[rv.lit].setAttribute("y1", rv.y - view.tick);
        rv.ticks[rv.lit].setAttribute("y2", rv.y + view.tick);
      }
      rv.lit = index;
      rv.glow = index >= 0 ? glow(t, rv.row.t[index]) : 0;
      if (index >= 0) {
        var tick = rv.ticks[index];
        tick.style.strokeWidth = (1.8 + 2.2 * rv.glow).toFixed(2) + "px";
        tick.style.strokeOpacity = (0.7 + 0.3 * rv.glow).toFixed(2);
        tick.setAttribute("y1", rv.y - view.tick - 3 * rv.glow);
        tick.setAttribute("y2", rv.y + view.tick + 3 * rv.glow);
      }
    });

    view.cameras.forEach(function (cam) {
      cam.fill.style.fillOpacity = (0.16 + 0.74 * cam.rv.glow).toFixed(3);
    });

    view.beams.forEach(function (beam) {
      if (!beam.line) return;
      var sweep = null;
      for (var i = 0; i < beam.sweeps.length; i++) if (beam.sweeps[i].t0 <= t) sweep = beam.sweeps[i];
      if (!sweep) sweep = beam.sweeps[0];
      var azimuth = sweep.az0 + sweep.turn * (t - sweep.t0) / (sweep.t1 - sweep.t0);
      var reach = S * 1.5;
      var a = azimuth * Math.PI / 180;
      beam.line.setAttribute("x2", (beam.px - Math.sin(a) * reach).toFixed(1));
      beam.line.setAttribute("y2", (beam.py - Math.cos(a) * reach).toFixed(1));
    });
    view.beams.forEach(function (beam) {
      var lidarRow = view.byKey[beam.key];
      if (lidarRow) beam.dot.style.strokeWidth = (1.4 + 2.4 * lidarRow.glow).toFixed(2) + "px";
    });

    var egoRow = view.byKey["ego_state_se3"];
    if (egoRow) view.egoPulse.setAttribute("r", (2.2 + 2.6 * egoRow.glow).toFixed(2));
    view.radarKeys.forEach(function (key) {
      var radarRow = view.byKey[key];
      if (radarRow) view.groups[key].style.strokeOpacity = (0.55 + 0.45 * radarRow.glow).toFixed(2);
    });

    // Boxes: the latest frame at or before the playhead.
    var frame = -1;
    for (var i = 0; i < rig.boxes.length; i++) if (rig.boxes[i].t <= t) frame = i;
    if (frame !== view.boxFrame) {
      view.boxFrame = frame;
      while (view.boxLayer.firstChild) view.boxLayer.removeChild(view.boxLayer.firstChild);
      (frame >= 0 ? rig.boxes[frame].b : []).forEach(function (box) {
        var cx = S / 2 - (box[1] - rig.ego.cy) * view.scale, cy = S / 2 - (box[0] - rig.ego.cx) * view.scale;
        el("rect", { x: -box[4] * view.scale / 2, y: -box[3] * view.scale / 2, width: box[4] * view.scale, height: box[3] * view.scale, rx: 1.2, transform: "translate(" + cx.toFixed(1) + "," + cy.toFixed(1) + ") rotate(" + (-box[2]).toFixed(1) + ")" }, view.boxLayer);
      });
    }
    var boxRow = view.byKey["box_detections_se3"];
    if (boxRow) {
      view.boxLayer.style.strokeOpacity = (0.55 + 0.45 * boxRow.glow).toFixed(2);
      view.boxLayer.style.fillOpacity = (0.05 + 0.3 * boxRow.glow).toFixed(2);
    }

    drawLidar(t);

    var hovered = state.hover && view.byKey[state.hover];
    if (hovered) {
      var row = hovered.row, parts = [row.label];
      if (row.kind === "camera") {
        if (!/^\d+$/.test(row.name)) parts.push(row.name);
        parts.push((row.model === "ftheta" ? "f-theta" : row.model === "fisheye_mei" ? "fisheye" : row.model) + ", " + Math.round(row.fov) + "° wide");
      } else if (row.kind === "lidar") {
        if (row.key === "lidar.lidar_merged") parts.push(rig.lidars.map(function (lidar) { return lidar.id; }).join(" + "));
        else rig.lidars.forEach(function (lidar) { if (lidar.row === row.key && lidar.name !== lidar.id) parts.push(lidar.name); });
      } else if (row.kind === "radar") {
        if (row.key === "radar.radar_merged") parts.push(rig.radars.length + " sensors");
        else rig.radars.forEach(function (radar) { if (radar.row === row.key && radar.name !== radar.id) parts.push(radar.name); });
      }
      parts.push(hz(row.hz));
      readout.textContent = parts.join(" · ");
    } else {
      readout.textContent = "";
    }
  }

  // ---- Playback -----------------------------------------------------------------------------------------------------
  function tick(now) {
    state.frame = 0;
    if (!state.playing) return;
    if (state.last && !state.dragging) {
      var dt = Math.min(0.1, (now - state.last) / 1000);
      state.time = (state.time + dt * state.speed) % state.rig.span;
    }
    state.last = now;
    render();
    state.frame = requestAnimationFrame(tick);
  }
  function update() {
    var playing = state.wanted && state.visible && !!state.rig;
    playButton.setAttribute("aria-pressed", state.wanted ? "true" : "false");
    playButton.setAttribute("aria-label", state.wanted ? "Pause" : "Play");
    playButton.innerHTML = state.wanted ? '<span class="is-pause"></span>Pause' : '<span class="is-play"></span>Play';
    if (playing === state.playing) return;
    state.playing = playing;
    state.last = 0;
    if (playing && !state.frame) state.frame = requestAnimationFrame(tick);
  }
  playButton.addEventListener("click", function () { state.wanted = !state.wanted; update(); });
  SPEEDS.forEach(function (speed) {
    var b = html("button", "", speedBox, speed[0]);
    b.type = "button";
    b.setAttribute("aria-pressed", speed[1] === state.speed ? "true" : "false");
    b.addEventListener("click", function () {
      state.speed = speed[1];
      speedBox.querySelectorAll("button").forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      render();
    });
  });

  function select(key) {
    var rig = null;
    state.data.forEach(function (d) { if (d.key === key) rig = d; });
    if (!rig) return;
    tabs.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.key === key ? "true" : "false"); });
    state.time = 0;
    state.last = 0;
    note.innerHTML = notes[rig.key] || "";  // our own text from index.html; it may color a word
    build(rig);
    update();
  }

  function start() {
    if (state.data || !window.fetch) return;
    state.data = [];
    fetch("rigs/rigs.json?v=" + VERSION).then(function (response) { return response.json(); }).then(function (data) {
      // Tabs in alphabetical order.
      data.sort(function (a, b) { return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
      state.data = data;
      data.forEach(function (rig) {
        var b = html("button", "", tabs, rig.name);
        b.type = "button";
        b.setAttribute("role", "tab");
        b.dataset.key = rig.key;
        b.addEventListener("click", function () { select(rig.key); });
      });
      select(data[0].key);
    });
  }

  window.addEventListener("resize", function () {
    if (!view) return;
    var narrow = timelineBox.clientWidth > 0 && timelineBox.clientWidth < 470;
    if (narrow !== view.narrow) build(state.rig); else { resize(); render(); }
  });
  if ("IntersectionObserver" in window) {
    // Load shortly before the figure scrolls into view, play only while it is on screen.
    new IntersectionObserver(function (entries) { if (entries[0].isIntersecting) start(); }, { rootMargin: "800px" }).observe(fig);
    new IntersectionObserver(function (entries) { state.visible = entries[0].isIntersecting; update(); }, { threshold: 0.25 }).observe(fig);
  } else {
    state.visible = true;
    start();
  }
})();
