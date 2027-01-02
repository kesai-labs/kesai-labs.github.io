// Citation tooltips. Hovering or focusing a citation such as [12] shows the
// matching entry of the reference list in a card next to it, so the reader
// does not have to jump to the end of the post and back. The card stays open
// while the pointer is over it, so the links inside remain usable.
(function () {
  var links = document.querySelectorAll('.blog-body sup a[href^="#ref-"]');
  if (!links.length) return;

  var tip = document.createElement("div");
  tip.className = "cite-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.appendChild(tip);

  var current = null;
  var hideTimer = null;

  function entryFor(link) {
    return document.getElementById(link.getAttribute("href").slice(1));
  }

  // Position of the entry in the reference list, independent of the number
  // printed in the citation, so a mismatch between the two is visible.
  function listNumber(entry) {
    var items = entry.parentElement ? entry.parentElement.children : [];
    for (var i = 0; i < items.length; i++) {
      if (items[i] === entry) return String(i + 1);
    }
    return "";
  }

  function fill(link, entry) {
    var cited = link.textContent.trim().replace(/^\[|\]$/g, "");
    var listed = listNumber(entry);
    var head = document.createElement("div");
    head.className = "cite-tip-head";
    if (listed && listed !== cited) {
      head.classList.add("is-mismatch");
      head.textContent = "Citation [" + cited + "] points to reference " + listed;
    } else {
      head.textContent = "Reference " + (listed || cited);
    }
    var body = document.createElement("div");
    body.className = "cite-tip-body";
    body.innerHTML = entry.innerHTML;
    tip.innerHTML = "";
    tip.appendChild(head);
    tip.appendChild(body);
  }

  function place(link) {
    var rect = link.getBoundingClientRect();
    var gap = 8;
    var margin = 12;
    tip.style.left = "0px";
    tip.style.top = "0px";
    var width = tip.offsetWidth;
    var height = tip.offsetHeight;
    var viewportWidth = document.documentElement.clientWidth;
    var left = Math.max(margin, Math.min(rect.left, viewportWidth - width - margin));
    var below = rect.bottom + gap + height <= window.innerHeight;
    var top = below ? rect.bottom + gap : rect.top - gap - height;
    tip.style.left = left + window.scrollX + "px";
    tip.style.top = top + window.scrollY + "px";
  }

  function show(link) {
    var entry = entryFor(link);
    if (!entry) return;
    clearTimeout(hideTimer);
    if (current !== link) {
      fill(link, entry);
      current = link;
    }
    tip.hidden = false;
    place(link);
  }

  function hide() {
    tip.hidden = true;
    current = null;
  }

  function scheduleHide() {
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, 150);
  }

  links.forEach(function (link) {
    link.addEventListener("mouseenter", function () { show(link); });
    link.addEventListener("mouseleave", scheduleHide);
    link.addEventListener("focus", function () { show(link); });
    link.addEventListener("blur", scheduleHide);
  });
  tip.addEventListener("mouseenter", function () { clearTimeout(hideTimer); });
  tip.addEventListener("mouseleave", scheduleHide);
  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") hide();
  });
})();

// 123D post widgets: series toggles for the radar charts and the before/after
// detection example.
(function () {
  // ---- Series toggles of the radar charts -----------------------------------
  document.querySelectorAll("[data-toggles]").forEach(function (controls) {
    var svg = document.querySelector("svg." + controls.dataset.toggles);
    if (!svg) return;
    var groups = svg.querySelectorAll(".p123-series");
    var names = [];
    groups.forEach(function (g) { if (names.indexOf(g.dataset.name) < 0) names.push(g.dataset.name); });
    names.forEach(function (name) {
      var first = svg.querySelector('.p123-series[data-name="' + name + '"] polygon');
      var b = document.createElement("button");
      b.type = "button";
      b.style.setProperty("--c", first.getAttribute("stroke"));
      b.innerHTML = '<span class="dot"></span>';
      b.appendChild(document.createTextNode(name));
      var sync = function () {
        var on = !svg.querySelector('.p123-series[data-name="' + name + '"]').classList.contains("is-off");
        b.setAttribute("aria-pressed", on ? "true" : "false");
      };
      b.addEventListener("click", function () {
        svg.querySelectorAll('.p123-series[data-name="' + name + '"]').forEach(function (g) { g.classList.toggle("is-off"); });
        sync();
      });
      sync();
      controls.appendChild(b);
    });
  });

  // ---- Before/after image ---------------------------------------------------
  document.querySelectorAll("#fig-det-example").forEach(function (fig) {
    var img = fig.querySelector(".p123-swap");
    var buttons = fig.querySelectorAll("button[data-src]");
    buttons.forEach(function (b) {
      new Image().src = b.dataset.src;
      b.addEventListener("click", function () {
        img.src = b.dataset.src;
        buttons.forEach(function (o) { o.setAttribute("aria-pressed", o === b ? "true" : "false"); });
      });
    });
  });
})();

// Code example: hovering, focusing or tapping an underlined variable shows what it holds for a real scene. The cards
// are written in index.html (.p123-inspect); src/figures/make_code_example.py runs the example and makes their images.
(function () {
  var source = document.querySelector(".p123-inspect");
  var tokens = document.querySelectorAll(".blog-body pre [data-inspect]");
  if (!source || !tokens.length) return;

  var tip = document.createElement("div");
  tip.className = "cite-tip code-tip";
  tip.setAttribute("role", "tooltip");
  tip.hidden = true;
  document.body.appendChild(tip);
  var current = null;
  var block = tokens[0].closest("pre");

  function place(token) {
    var rect = token.getBoundingClientRect();
    var gap = 8, margin = 12;
    tip.style.left = "0px";
    tip.style.top = "0px";
    var width = tip.offsetWidth, height = tip.offsetHeight;
    var left = Math.max(margin, Math.min(rect.left, document.documentElement.clientWidth - width - margin));
    // Below the code block, or above it when there is no room below, so that the card never covers the code.
    var frame = block.getBoundingClientRect();
    var top = frame.bottom + gap + height <= window.innerHeight ? frame.bottom + gap
      : frame.top - gap - height >= margin ? frame.top - gap - height : rect.bottom + gap;
    tip.style.left = left + window.scrollX + "px";
    tip.style.top = top + window.scrollY + "px";
  }
  function show(token) {
    var card = source.querySelector('[data-var="' + token.dataset.inspect + '"]');
    if (!card) return;
    if (current !== token) {
      tip.innerHTML = card.innerHTML;
      tip.querySelectorAll("img").forEach(function (img) { img.loading = "eager"; });
    }
    current = token;
    tokens.forEach(function (other) { other.classList.toggle("is-open", other === token); });
    tip.hidden = false;
    place(token);
  }
  function hide() {
    tip.hidden = true;
    current = null;
    tokens.forEach(function (other) { other.classList.remove("is-open"); });
  }

  tokens.forEach(function (token) {
    token.addEventListener("mouseenter", function () { show(token); });
    token.addEventListener("mouseleave", hide);
    token.addEventListener("focus", function () { show(token); });
    token.addEventListener("blur", hide);
    token.addEventListener("click", function (event) { event.stopPropagation(); show(token); });
  });
  document.addEventListener("click", hide);
  document.addEventListener("keydown", function (event) { if (event.key === "Escape") hide(); });

  // When the code scrolls into view: fetch the images of the cards and flash the variables once, as a hint.
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  if ("IntersectionObserver" in window) {
    var observer = new IntersectionObserver(function (entries) {
      if (!entries[0].isIntersecting) return;
      observer.disconnect();
      source.querySelectorAll("img").forEach(function (img) { new Image().src = img.getAttribute("src"); });
      if (reduced) return;
      tokens.forEach(function (token, index) {
        setTimeout(function () {
          token.classList.add("is-hint");
          token.addEventListener("animationend", function () { token.classList.remove("is-hint"); }, { once: true });
        }, 500 + 220 * index);
      });
    }, { threshold: 0.6 });
    observer.observe(block);
  }
})();
