// Intro video of the 123D post (intro.mp4, written by src/figures/make_intro_video.py): camera clips of the datasets
// pile up, sort into a wall, turn into lidar, 3D boxes and HD maps behind four swipes, and dim. The video holds no
// text. This script plays it once when it scrolls into view and draws, at the times given in index.html, the tag
// that names what the clips show, the logo and the typed install command over it.
(function () {
  var fig = document.getElementById("fig-intro");
  if (!fig) return;
  var video = fig.querySelector("video");
  var card = fig.querySelector(".p123-intro-card");
  var cmd = fig.querySelector(".p123-intro-cmd");
  var typed = cmd.querySelector(".typed");
  var replay = fig.querySelector(".p123-intro-replay");
  var text = cmd.getAttribute("data-text");
  var logoAt = parseFloat(fig.getAttribute("data-logo"));  // seconds at which the logo appears
  var typeAt = parseFloat(fig.getAttribute("data-type"));  // seconds at which the typing starts
  var timed = fig.querySelectorAll("[data-show-from]");    // visible between two times
  var marks = fig.querySelectorAll("[data-from]");         // highlighted between two times
  var started = false;

  function ease(x) { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); }
  function draw() {
    var t = video.currentTime;
    card.style.opacity = ease((t - logoAt) / 0.9);
    cmd.style.opacity = ease((t - typeAt + 0.3) / 0.3);
    typed.textContent = text.slice(0, Math.max(0, Math.floor((t - typeAt) / 0.075)));
    timed.forEach(function (node) {
      node.style.opacity = ease((t - parseFloat(node.getAttribute("data-show-from"))) / 0.3) * (1 - ease((t - parseFloat(node.getAttribute("data-show-to"))) / 0.3));
    });
    marks.forEach(function (node) {
      node.classList.toggle("is-on", t >= parseFloat(node.getAttribute("data-from")) && t < parseFloat(node.getAttribute("data-to")));
    });
    replay.classList.toggle("is-on", video.ended);
    if (!video.paused && !video.ended) requestAnimationFrame(draw);
  }
  function play() { var p = video.play(); if (p && p.catch) p.catch(function () {}); }
  video.addEventListener("play", function () { requestAnimationFrame(draw); });
  video.addEventListener("ended", draw);
  video.addEventListener("seeked", draw);
  replay.addEventListener("click", function () { video.currentTime = 0; play(); });

  // Without motion: the logo and the command over the dimmed wall, no playback.
  if (window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    card.style.opacity = 1;
    cmd.style.opacity = 1;
    typed.textContent = text;
    video.preload = "auto";
    video.addEventListener("loadedmetadata", function () { video.currentTime = Math.max(0, video.duration - 0.05); });
    return;
  }
  if ("IntersectionObserver" in window) {
    new IntersectionObserver(function (entries) {
      if (entries[0].isIntersecting && !started) { started = true; play(); }
    }, { threshold: 0.45 }).observe(fig);
  } else {
    play();
  }
})();
