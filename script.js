/* ==========================================================================
   Abhishek Vincent® — interactions
   Smooth scroll (Lenis, graceful fallback), reveals, parallax, progress.
   ========================================================================== */

(() => {
  "use strict";

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ----------------------------------------------------------------------
     Smooth scrolling
     ---------------------------------------------------------------------- */

  let lenis = null;

  if (!reduceMotion && typeof window.Lenis === "function") {
    lenis = new window.Lenis({
      lerp: 0.085,
      wheelMultiplier: 1,
      touchMultiplier: 1.2,
      smoothWheel: true,
    });

    const raf = (time) => {
      lenis.raf(time);
      requestAnimationFrame(raf);
    };
    requestAnimationFrame(raf);
    document.documentElement.classList.add("has-lenis");
  }

  // Anchor links (in-page) use Lenis when available.
  document.querySelectorAll('a[href^="#"]').forEach((link) => {
    link.addEventListener("click", (event) => {
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;

      const target = document.querySelector(hash);
      if (!target) return;

      event.preventDefault();

      if (lenis) {
        lenis.scrollTo(target, { duration: 1.4 });
      } else {
        target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
      }
    });
  });

  /* ----------------------------------------------------------------------
     Project rows: wipe in from the edge the pointer enters, out through the
     edge it leaves. Works for mouse moves and for scrolling under a still
     cursor (a row scrolling up under the pointer is entered from its top).
     ---------------------------------------------------------------------- */

  document.querySelectorAll(".project").forEach((row) => {
    const edge = (event) => {
      const rect = row.getBoundingClientRect();
      return event.clientY < rect.top + rect.height / 2 ? "0%" : "100%";
    };
    row.addEventListener("pointerenter", (event) => {
      if (event.pointerType === "touch") return;
      row.style.setProperty("--o", edge(event));
    });
    row.addEventListener("pointerleave", (event) => {
      if (event.pointerType === "touch") return;
      row.style.setProperty("--o", edge(event));
    });
  });

  /* ----------------------------------------------------------------------
     Sliding skill tickers
     ---------------------------------------------------------------------- */

  const debounce = (fn, ms) => {
    let timer;
    return (...args) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => fn(...args), ms);
    };
  };

  const setupTickers = () => {
    document.querySelectorAll("[data-ticker]").forEach((ticker) => {
      const track = ticker.querySelector(".ticker__track");
      const group = ticker.querySelector(".ticker__group");
      if (!track || !group) return;

      // Keep the original content so resizing never compounds duplicates.
      const unit = ticker.dataset.unit || group.innerHTML;
      ticker.dataset.unit = unit;

      track.querySelectorAll(".ticker__group:not(:first-child)").forEach((node) => node.remove());
      group.innerHTML = unit;

      // Fill one full group, then clone it: the -100% shift loops seamlessly.
      let guard = 0;
      while (group.scrollWidth < ticker.offsetWidth && guard < 12) {
        group.innerHTML += unit;
        guard++;
      }

      const clone = group.cloneNode(true);
      clone.setAttribute("aria-hidden", "true");
      track.appendChild(clone);
      ticker.style.setProperty("--shift", `-${group.scrollWidth}px`);
    });
  };

  setupTickers();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(setupTickers);
  window.addEventListener("resize", debounce(setupTickers, 250));

  /* Fit the footer wordmark edge to edge */
  const fitText = () => {
    document.querySelectorAll("[data-fit]").forEach((el) => {
      const box = el.parentElement.clientWidth;
      el.style.fontSize = "100px";
      const w = el.getBoundingClientRect().width;
      if (w > 0) el.style.fontSize = `${(100 * box) / w}px`;
    });
  };
  fitText();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitText);
  window.addEventListener("resize", debounce(fitText, 150));

  /* ----------------------------------------------------------------------
     Pause heavy looping animations while off screen
     ---------------------------------------------------------------------- */

  if ("IntersectionObserver" in window) {
    const looper = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          entry.target.classList.toggle("is-paused", !entry.isIntersecting);
        });
      },
      { rootMargin: "15% 0px" }
    );
    document.querySelectorAll(".ticker").forEach((el) => looper.observe(el));
  }

  /* ----------------------------------------------------------------------
     Reveal on scroll
     ---------------------------------------------------------------------- */

  // Position-based rather than IntersectionObserver so nothing is skipped
  // during fast scrolling or instant anchor jumps.
  let pendingReveals = Array.from(
    document.querySelectorAll("[data-reveal], [data-reveal-lines]")
  );

  const revealInView = () => {
    if (reduceMotion || pendingReveals.length === 0) return;
    const vh = window.innerHeight;
    pendingReveals = pendingReveals.filter((el) => {
      const rect = el.getBoundingClientRect();
      // Anything at or above the reveal line has been seen; this also catches
      // elements skipped during very fast scrolling.
      if (rect.top < vh * 0.9) {
        el.classList.add("is-in");
        return false;
      }
      return true;
    });
  };

  if (reduceMotion) {
    pendingReveals.forEach((el) => el.classList.add("is-in"));
    pendingReveals = [];
  }

  /* ----------------------------------------------------------------------
     Fixed chrome color: invert over light sections
     ---------------------------------------------------------------------- */

  const themedSections = [];

  const collectSections = () => {
    themedSections.length = 0;
    document.querySelectorAll("main > section, .footer").forEach((el) => {
      themedSections.push({
        top: el.offsetTop,
        bottom: el.offsetTop + el.offsetHeight,
        light: el.classList.contains("section--light"),
      });
    });
  };

  const sectionIsLight = (y) => {
    for (const section of themedSections) {
      if (y >= section.top && y < section.bottom) return section.light;
    }
    return false;
  };

  collectSections();
  window.addEventListener("resize", collectSections);

  /* ----------------------------------------------------------------------
     Scroll progress + parallax
     ---------------------------------------------------------------------- */

  const progressBar = document.getElementById("progressBar");

  // Each entry measures the un-transformed parent so the transform never
  // feeds back into its own position calculation.
  const parallaxEls = Array.from(document.querySelectorAll("[data-parallax-x], [data-parallax-y]"))
    .map((el) => ({
      el,
      anchor: el.parentElement || el,
      x: parseFloat(el.dataset.parallaxX || "0"),
      y: parseFloat(el.dataset.parallaxY || "0"),
    }))
    .filter((item) => item.x !== 0 || item.y !== 0);

  let ticking = false;

  const update = () => {
    ticking = false;

    revealInView();

    if (themedSections.length) {
      document.body.classList.toggle("on-light-top", sectionIsLight(window.scrollY + 28));
      document.body.classList.toggle(
        "on-light-bottom",
        sectionIsLight(window.scrollY + window.innerHeight - 6)
      );
    }

    const max = document.documentElement.scrollHeight - window.innerHeight;
    const progress = max > 0 ? window.scrollY / max : 0;

    if (progressBar) {
      progressBar.style.transform = `scaleX(${progress.toFixed(4)})`;
    }

    if (reduceMotion) return;

    const vh = window.innerHeight;

    for (const item of parallaxEls) {
      const rect = item.anchor.getBoundingClientRect();
      if (rect.bottom < -vh * 0.5 || rect.top > vh * 1.5) continue;

      const distance = rect.top + rect.height / 2 - vh / 2;
      const x = (distance * item.x).toFixed(1);
      const y = (distance * item.y).toFixed(1);

      item.el.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    }
  };

  const requestUpdate = () => {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(update);
  };

  window.addEventListener("scroll", requestUpdate, { passive: true });
  window.addEventListener("resize", requestUpdate);
  update();

  /* ----------------------------------------------------------------------
     Local clock (IST)
     ---------------------------------------------------------------------- */

  const clock = document.getElementById("clock");

  if (clock) {
    const time = new Intl.DateTimeFormat("en-GB", {
      timeZone: "Asia/Kolkata",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    });

    const tick = () => {
      clock.textContent = `${time.format(new Date())} IST`;
    };

    tick();
    window.setInterval(tick, 1000);
  }
})();
