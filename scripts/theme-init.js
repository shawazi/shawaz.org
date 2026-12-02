// Applies the saved light/dark choice before first paint, on every page (SPEC FR-9).
// Loaded as a plain blocking <script> in <head> so there is no flash of the wrong theme;
// scripts/main.js writes the same key when the toggle is used.
(function () {
  try {
    var t = localStorage.getItem("shawaz-theme");
    if (t === "light" || t === "dark") document.documentElement.setAttribute("data-theme", t);
  } catch (e) {
    // storage blocked (private mode, disabled cookies): the system theme applies
    console.warn("shawaz.org: saved theme unavailable:", e && e.message);
  }
})();
