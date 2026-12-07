/* Home page: practice tabs, nav shadow on scroll, gentle reveal. No canvas or continuous drawing, to keep the page light. */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  var nav = document.querySelector(".nav"), ticking = false;
  function onScroll() { if (ticking) return; ticking = true; requestAnimationFrame(function () { if (nav) nav.classList.toggle("scrolled", window.scrollY > 20); ticking = false; }); }
  window.addEventListener("scroll", onScroll, { passive: true }); onScroll();

  document.querySelectorAll(".tabs button").forEach(function (b) {
    b.addEventListener("click", function () {
      document.querySelectorAll(".tabs button").forEach(function (x) { x.classList.toggle("on", x === b); x.setAttribute("aria-selected", x === b ? "true" : "false"); });
      document.querySelectorAll("[data-pane]").forEach(function (p) { p.hidden = p.getAttribute("data-pane") !== b.getAttribute("data-tab"); });
    });
  });

  var els = document.querySelectorAll(".rv");
  if ("IntersectionObserver" in window && !reduce) {
    var io = new IntersectionObserver(function (es) { es.forEach(function (e) { if (e.isIntersecting) { e.target.classList.remove("pending"); io.unobserve(e.target); } }); }, { rootMargin: "0px 0px -8% 0px" });
    els.forEach(function (el) { var r = el.getBoundingClientRect(); if (r.top > window.innerHeight) { el.classList.add("pending"); io.observe(el); } });
  }
})();
