interface Flake {
  baseX: number;
  y: number;
  radius: number;
  fallSpeed: number;
  sway: number;
  phase: number;
  alpha: number;
  depth: number;
}

/**
 * A quiet, hand-tuned snowfall. It draws on a canvas behind the stage content so
 * the letter stays comfortable to read, and settles into a still frame when the
 * visitor prefers reduced motion.
 */
export function startSnowfall(canvas: HTMLCanvasElement): void {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  let width = 0;
  let height = 0;
  let flakes: Flake[] = [];
  let raf = 0;
  let last = 0;
  let resizeTimer = 0;

  function makeFlakes(): void {
    const count = Math.max(26, Math.min(96, Math.round(width / 17)));
    flakes = Array.from({ length: count }, (_, index) => {
      const depth = Math.random();
      return {
        baseX: Math.random() * width,
        y: Math.random() * (height + 40) - 20,
        radius: 0.65 + depth * 2.05,
        fallSpeed: 17 + depth * 43,
        sway: 8 + depth * 25,
        phase: index * 1.71 + Math.random() * Math.PI * 2,
        alpha: 0.22 + depth * 0.52,
        depth,
      };
    });
  }

  function paint(timeSeconds: number): void {
    if (!ctx) return;
    ctx.clearRect(0, 0, width, height);
    for (const flake of flakes) {
      const x = flake.baseX + Math.sin(flake.phase + timeSeconds * 0.42) * flake.sway;
      const y = flake.y;

      // A faint wide halo under the brighter core gives the nearer flakes a soft, out-of-focus edge.
      if (flake.depth > 0.58) {
        ctx.beginPath();
        ctx.arc(x, y, flake.radius * 2.5, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(246, 241, 228, ${flake.alpha * 0.13})`;
        ctx.fill();
      }
      ctx.beginPath();
      ctx.arc(x, y, flake.radius, 0, Math.PI * 2);
      ctx.fillStyle = `rgba(249, 244, 232, ${flake.alpha})`;
      ctx.fill();
    }
  }

  function resize(): void {
    if (!ctx) return;
    width = window.innerWidth;
    height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    makeFlakes();
    if (motionQuery.matches) {
      paint(0);
    } else if (!raf) {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  }

  function frame(now: number): void {
    if (motionQuery.matches) {
      raf = 0;
      paint(0);
      return;
    }
    raf = requestAnimationFrame(frame);
    const time = now / 1000;
    const elapsed = last === 0 ? 0.016 : Math.min(0.048, Math.max(0, time - last));
    last = time;
    for (const flake of flakes) {
      flake.y += flake.fallSpeed * elapsed;
      if (flake.y > height + 24) {
        flake.y = -24;
        flake.baseX = Math.random() * width;
      }
    }
    paint(time);
  }

  function stop(): void {
    if (raf) cancelAnimationFrame(raf);
    raf = 0;
  }

  resize();
  window.addEventListener("resize", () => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 120);
  });
  window.setTimeout(() => {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(resize, 120);
  }, 0);
  motionQuery.addEventListener("change", () => {
    stop();
    if (motionQuery.matches) {
      paint(0);
    } else {
      last = 0;
      raf = requestAnimationFrame(frame);
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) {
      stop();
    } else if (!motionQuery.matches) {
      last = 0;
      if (!raf) raf = requestAnimationFrame(frame);
    }
  });
}
