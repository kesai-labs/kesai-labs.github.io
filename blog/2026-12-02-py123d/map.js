// Map figure (Figure 2) of the 123D post: one area of a converted map per dataset, with every map object. Hovering
// over the map shows the objects under the cursor and their attributes; hovering over a layer in the list shows all
// of its objects. Lane groups are drawn only while their layer is hovered in the list, and the map does not report
// them under the cursor; the road surface is drawn from the lanes.
// The data comes from map/maps.json and map/<key>.json, written by src/figures/make_map_example.py.
(function () {
  var fig = document.getElementById("fig-map");
  if (!fig) return;

  var NS = "http://www.w3.org/2000/svg";
  var VERSION = "9";
  var S = 600;  // side of the map in SVG units
  // Layers from bottom to top, with the name shown in the list.
  var LAYERS = [
    ["generic_drivable", "Generic drivable area"],
    ["lane_group", "Lane group"],
    ["intersection", "Intersection"],
    ["carpark", "Car park"],
    ["walkway", "Walkway"],
    ["crosswalk", "Crosswalk"],
    ["speed_bump", "Speed bump"],
    ["stop_zone", "Stop zone"],
    ["lane", "Lane"],
    ["road_line", "Road line"],
    ["road_edge", "Road edge"]
  ];
  // Order of the list: the lane graph first.
  var LIST = ["lane", "lane_group", "intersection", "stop_zone", "crosswalk", "speed_bump", "walkway", "carpark", "generic_drivable", "road_line", "road_edge"];
  var NAMES = {};
  LAYERS.forEach(function (layer) { NAMES[layer[0]] = layer[1]; });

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
  function plural(n, word) { return n + " " + word + (n === 1 ? "" : "s"); }

  var tabs = fig.querySelector(".p123-tabs");
  var view = fig.querySelector(".p123-map-view");
  var side = fig.querySelector(".p123-map-side");
  var index = null, cache = {}, current = null;
  var data = null, byId = {}, rows = {}, info = null, linked = true;

  // ---- Building one map -----------------------------------------------------------------------------------------------
  function build(entry, map) {
    data = map;
    byId = {};
    linked = map.objects.some(function (object) { return object.layer === "lane" && (object.next.length || object.prev.length); });
    rows = {};
    while (view.firstChild) view.removeChild(view.firstChild);
    while (side.firstChild) side.removeChild(side.firstChild);
    fig.classList.remove("has-hit", "has-focus");

    var scale = S / (2 * data.half);
    function path(flat, close) {
      var d = "";
      for (var i = 0; i < flat.length; i += 2) d += (i ? "L" : "M") + (S / 2 + flat[i] * scale).toFixed(1) + "," + (S / 2 - flat[i + 1] * scale).toFixed(1);
      return d + (close ? "Z" : "");
    }
    var svg = el("svg", { viewBox: "0 0 " + S + " " + S, role: "img", "aria-label": "Map objects of one area of the converted " + entry.name + " map" }, view);
    var defs = el("defs", {}, svg);
    // Arrowheads for the highlighted lanes; a marker cannot take the color of its line in every browser.
    [["hit", "#ffbe27"], ["next", "#4cc38a"], ["prev", "#5fa8e8"], ["focus", "#ffbe27"]].forEach(function (arrow) {
      var marker = el("marker", { id: "map-arrow-" + arrow[0], viewBox: "-1 -4 9 8", markerWidth: 4.5, markerHeight: 4.5, orient: "auto", refX: 5, refY: 0 }, defs);
      el("path", { d: "M0,-3.2 L7,0 L0,3.2 Z", fill: arrow[1] }, marker);
    });

    var groups = {};
    LAYERS.forEach(function (layer) {
      // The surface of all lanes, below every layer that is drawn on the road.
      if (layer[0] === "lane_group") groups.road = el("g", { class: "map-layer map-road", "data-layer": "lane" }, svg);
      groups[layer[0]] = el("g", { class: "map-layer map-" + layer[0], "data-layer": layer[0] }, svg);
    });
    data.objects.forEach(function (object) {
      var group = el("g", { class: "map-object" }, groups[object.layer]);
      if (object.layer === "lane") el("path", { d: object.rings.map(function (ring) { return path(ring, true); }).join(" "), class: "map-surface" }, groups.road);
      if (object.rings) el("path", { d: object.rings.map(function (ring) { return path(ring, true); }).join(" "), class: "map-shape" }, group);
      if (object.lines) el("path", { d: object.lines.map(function (line) { return path(line, false); }).join(" "), class: "map-line" + (/dash/.test(object.type) ? " is-dashed" : "") + (/yellow/.test(object.type) ? " is-yellow" : "") }, group);
      if (object.center) el("path", { d: object.center.map(function (line) { return path(line, false); }).join(" "), class: "map-center" }, group);
      object.node = group;
      byId[object.layer + ":" + object.id] = object;
    });

    // Scale bar and north arrow.
    var bar = el("g", { class: "map-scale" }, svg);
    el("path", { d: "M18," + (S - 18) + " h" + (10 * scale).toFixed(1) + " m0,-4 v8 M18," + (S - 22) + " v8" }, bar);
    el("text", { x: 18 + 5 * scale, y: S - 26, "text-anchor": "middle" }, bar).textContent = "10 m";
    el("path", { d: "M" + (S - 24) + ",40 l5,13 l-5,-3.5 l-5,3.5 Z", class: "map-north" }, bar);
    el("text", { x: S - 24, y: 30, "text-anchor": "middle" }, bar).textContent = "N";

    // How the dataset stores this map, then the list of layers.
    var source = html("div", "p123-map-source", side);
    html("b", "", source, entry.place);
    html("span", "", source, "Source map: " + entry.source);
    LIST.forEach(function (key) {
      if (!entry.counts[key]) return;
      var row = html("div", "p123-map-row map-" + key, side);
      row.dataset.layer = key;
      html("i", "", row);
      html("span", "p123-map-name", row, NAMES[key]);
      html("span", "p123-map-count", row, String(entry.counts[key]));
      rows[key] = row;
      row.addEventListener("pointerenter", function () { setFocus(key); });
      row.addEventListener("pointerleave", function () { setFocus(null); });
    });
    info = html("div", "p123-map-info", side);
    setHits([]);

    function point(event) {
      var box = svg.getBoundingClientRect();
      return [((event.clientX - box.left) / box.width * S - S / 2) / scale, (S / 2 - (event.clientY - box.top) / box.height * S) / scale];
    }
    svg.addEventListener("pointermove", function (event) { setHits(pick(point(event))); });
    svg.addEventListener("pointerdown", function (event) { setHits(pick(point(event))); });
    svg.addEventListener("pointerleave", function () { setHits([]); });
  }

  // ---- What lies under a point --------------------------------------------------------------------------------------
  function inside(ring, p) {
    var hit = false;
    for (var i = 0, j = ring.length - 2; i < ring.length; j = i, i += 2) {
      var xi = ring[i], yi = ring[i + 1], xj = ring[j], yj = ring[j + 1];
      if ((yi > p[1]) !== (yj > p[1]) && p[0] < (xj - xi) * (p[1] - yi) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  }
  function distance(line, p) {
    var best = Infinity;
    for (var i = 0; i + 3 < line.length; i += 2) {
      var ax = line[i], ay = line[i + 1], dx = line[i + 2] - ax, dy = line[i + 3] - ay;
      var t = Math.max(0, Math.min(1, ((p[0] - ax) * dx + (p[1] - ay) * dy) / (dx * dx + dy * dy || 1)));
      best = Math.min(best, Math.hypot(p[0] - ax - t * dx, p[1] - ay - t * dy));
    }
    return best;
  }
  function nearest(lines, p) { return Math.min.apply(null, lines.map(function (line) { return distance(line, p); })); }

  // One object per layer: the surfaces that contain the point (of several lanes, the one whose centerline is
  // closest) and the line within reach of it. Lane groups are left out.
  function pick(p) {
    var found = {}, score = {};
    data.objects.forEach(function (object) {
      var d;
      if (object.layer === "lane_group") return;
      if (object.rings) {
        // Even-odd rule: the rings of an object are its outlines and its holes.
        if (object.rings.filter(function (ring) { return inside(ring, p); }).length % 2 === 0) return;
        d = object.center && object.center.length ? nearest(object.center, p) : 0;
      } else {
        d = nearest(object.lines, p);
        if (d > 0.6) return;
      }
      if (!(object.layer in found) || d < score[object.layer]) { found[object.layer] = object; score[object.layer] = d; }
    });
    return LIST.filter(function (key) { return found[key]; }).map(function (key) { return found[key]; });
  }

  // Attributes of an object as HTML; predecessors and successors in the colors they have on the map.
  function describe(object) {
    var parts = [];
    if (object.layer === "lane") {
      // A map whose lanes carry no links at all (nuReasoning) does not list them.
      if (linked) parts = ['<span class="is-prev">' + plural(object.prev.length, "predecessor") + "</span>", '<span class="is-next">' + plural(object.next.length, "successor") + "</span>"];
      if (object.left || object.right) parts.push(object.left && object.right ? "neighbors on both sides" : object.left ? "left neighbor" : "right neighbor");
      if (object.speed) parts.push("speed limit " + Math.round(object.speed * 3.6) + " km/h");
      if (object.type !== "surface street" && object.type !== "undefined") parts.unshift(object.type);
    } else if (object.layer === "intersection") {
      if (object.type !== "default") parts.push(object.type);
      parts.push(plural(object.groups, "lane group"));
    } else if (object.layer === "stop_zone") {
      if (object.type !== "unknown") parts.push(object.type);
      if (object.lanes) parts.push("for " + plural(object.lanes, "lane"));
    } else if (object.type && object.type !== "unknown" && object.layer !== "road_edge") {
      parts = [object.type];
    }
    return parts.join(" · ");
  }

  function mark(cls, objects) {
    fig.querySelectorAll(".map-object." + cls).forEach(function (node) { node.classList.remove(cls); });
    objects.forEach(function (object) { if (object) object.node.classList.add(cls); });
  }

  function setHits(hits) {
    mark("is-hit", hits);
    var lane = null;
    hits.forEach(function (object) { if (object.layer === "lane") lane = object; });
    mark("is-next", lane ? lane.next.map(function (id) { return byId["lane:" + id]; }) : []);
    mark("is-prev", lane ? lane.prev.map(function (id) { return byId["lane:" + id]; }) : []);
    fig.classList.toggle("has-hit", hits.length > 0);
    for (var key in rows) rows[key].classList.remove("is-hit");
    info.innerHTML = hits.length ? "" : '<p class="p123-map-hint">Hover over the map to see what lies under the cursor, or over a layer to find all of its objects.</p>';
    hits.forEach(function (object) {
      rows[object.layer].classList.add("is-hit");
      var line = html("p", "map-" + object.layer, info);
      html("b", "", line, NAMES[object.layer]);
      var detail = describe(object);
      if (detail) html("span", "", line).innerHTML = detail;
    });
  }

  function setFocus(key) {
    fig.classList.toggle("has-focus", key !== null);
    fig.querySelectorAll(".map-layer").forEach(function (node) { node.classList.toggle("is-focus", node.getAttribute("data-layer") === key); });
    for (var name in rows) rows[name].classList.toggle("is-focus", name === key);
  }

  // ---- Datasets -------------------------------------------------------------------------------------------------------
  function select(key) {
    var entry = null;
    index.forEach(function (item) { if (item.key === key) entry = item; });
    if (!entry) return;
    current = key;
    tabs.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-selected", b.dataset.key === key ? "true" : "false"); });
    if (cache[key]) { build(entry, cache[key]); return; }
    fetch("map/" + key + ".json?v=" + VERSION).then(function (response) { return response.json(); }).then(function (map) {
      cache[key] = map;
      if (current === key) build(entry, map);
    });
  }

  function start() {
    if (index || !window.fetch) return;
    index = [];
    fetch("map/maps.json?v=" + VERSION).then(function (response) { return response.json(); }).then(function (list) {
      // Tabs in alphabetical order, as in the other figures.
      list.sort(function (a, b) { return a.name.toLowerCase().localeCompare(b.name.toLowerCase()); });
      index = list;
      list.forEach(function (entry) {
        var b = html("button", "", tabs, entry.name);
        b.type = "button";
        b.setAttribute("role", "tab");
        b.dataset.key = entry.key;
        b.addEventListener("click", function () { select(entry.key); });
      });
      select(list[0].key);
    });
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries, observer) { if (entries[0].isIntersecting) { observer.disconnect(); start(); } }, { rootMargin: "800px" }).observe(fig);
  } else {
    start();
  }
})();
