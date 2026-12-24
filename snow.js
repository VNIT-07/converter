(() => {
  'use strict';

  const canvas = document.getElementById('snowCanvas');
  const toggleBtn = document.getElementById('snowToggle');
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const storageKey = 'ascii-studio-snow';
  let enabled = true;
  try {
    const saved = localStorage.getItem(storageKey);
    if (saved === 'off') enabled = false;
  } catch (_) {}

  let width = 0;
  let height = 0;
  let dpr = 1;
  let flakes = [];
  let rafId = 0;
  let lastTime = 0;
  let elapsed = 0;
  let windCurrent = 0;
  let pointerWind = 0;
  let pointerTimer = 0;
  let lastPointerX = null;

  const rand = (min, max) => min + Math.random() * (max - min);

  function createFlake(initial = false) {
    const depth = Math.pow(Math.random(), 1.35); // more distant flakes for depth
    const radius = 0.8 + depth * 4.4;
    const isCrystal = depth > 0.72 && Math.random() < 0.24;
    return {
      x: rand(-40, width + 40),
      y: initial ? rand(-40, height + 20) : rand(-60, -10),
      depth,
      radius,
      speedY: 16 + depth * 56 + rand(-4, 6),
      drift: rand(-8, 8) * (0.4 + depth),
      swayAmp: rand(8, 28) * (0.35 + depth),
      swayFreq: rand(0.45, 1.35),
      phase: rand(0, Math.PI * 2),
      alpha: 0.22 + depth * 0.64,
      twinkleSpeed: rand(0.8, 2.2),
      twinklePhase: rand(0, Math.PI * 2),
      isCrystal,
      rotation: rand(0, Math.PI * 2),
      spin: rand(-0.65, 0.65)
    };
  }

  function targetCount() {
    const area = Math.max(1, width * height);
    return Math.max(70, Math.min(185, Math.round(area / 7800)));
  }

  function resize() {
    width = window.innerWidth;
    height = window.innerHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.max(1, Math.round(width * dpr));
    canvas.height = Math.max(1, Math.round(height * dpr));
    canvas.style.width = width + 'px';
    canvas.style.height = height + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const desired = targetCount();
    if (flakes.length === 0) {
      for (let i = 0; i < desired; i++) flakes.push(createFlake(true));
    } else if (flakes.length < desired) {
      while (flakes.length < desired) flakes.push(createFlake(true));
    } else if (flakes.length > desired) {
      flakes.length = desired;
    }

    if (enabled) draw();
  }

  function drawCrystal(x, y, r, rotation, alpha) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rotation);
    ctx.strokeStyle = `rgba(244, 250, 255, ${alpha.toFixed(3)})`;
    ctx.lineWidth = Math.max(0.75, r * 0.14);
    ctx.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(0, -r);
      const b1 = -r * 0.56;
      const len = r * 0.28;
      ctx.moveTo(0, b1);
      ctx.lineTo(-len * 0.72, b1 - len * 0.65);
      ctx.moveTo(0, b1);
      ctx.lineTo(len * 0.72, b1 - len * 0.65);
      ctx.stroke();
      ctx.rotate(Math.PI / 3);
    }
    ctx.restore();
  }

  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const twinkle = 0.82 + 0.18 * Math.sin(elapsed * f.twinkleSpeed + f.twinklePhase);
      const alpha = f.alpha * twinkle;

      if (f.isCrystal) {
        drawCrystal(f.x, f.y, f.radius * 1.45, f.rotation, alpha * 0.9);
      } else if (f.radius < 2.1) {
        ctx.fillStyle = `rgba(240, 248, 255, ${alpha.toFixed(3)})`;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2);
        ctx.fill();
      } else {
        const g = ctx.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.radius * 1.35);
        g.addColorStop(0, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
        g.addColorStop(0.55, `rgba(226, 242, 255, ${(alpha * 0.62).toFixed(3)})`);
        g.addColorStop(1, 'rgba(210, 232, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.radius * 1.35, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function step(dt) {
    elapsed += dt;
    const baseGust = Math.sin(elapsed * 0.22) * 26 + Math.sin(elapsed * 0.087 + 1.5) * 18;
    const targetWind = baseGust + pointerWind;
    windCurrent += (targetWind - windCurrent) * Math.min(1, dt * 1.8);
    pointerWind *= Math.pow(0.25, dt);

    for (let i = 0; i < flakes.length; i++) {
      const f = flakes[i];
      const sway = Math.sin(elapsed * f.swayFreq + f.phase) * f.swayAmp;
      const depthWind = 0.28 + f.depth * 0.95;
      f.y += f.speedY * dt;
      f.x += (f.drift + windCurrent * depthWind + sway * 0.5) * dt;
      if (f.isCrystal) f.rotation += f.spin * dt;

      if (f.y > height + f.radius * 3 + 12) {
        flakes[i] = createFlake(false);
        flakes[i].x = rand(-80, width + 80);
      } else if (f.x < -90) {
        f.x = width + 70;
      } else if (f.x > width + 90) {
        f.x = -70;
      }
    }
  }

  function shouldAnimate() {
    return enabled && !reducedMotion.matches && !document.hidden && document.body.dataset.wallpaper !== 'true';
  }

  function frame(now) {
    rafId = 0;
    if (!shouldAnimate()) return;
    const dt = lastTime ? Math.min(0.05, Math.max(0.001, (now - lastTime) * 0.001)) : 0.016;
    lastTime = now;
    step(dt);
    draw();
    rafId = requestAnimationFrame(frame);
  }

  function syncSnow() {
    canvas.hidden = !enabled;
    if (toggleBtn) {
      toggleBtn.setAttribute('aria-pressed', String(enabled));
      toggleBtn.title = enabled ? 'Turn off falling snow' : 'Turn on falling snow';
    }
    if (!enabled) {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = 0;
      ctx.clearRect(0, 0, width, height);
      return;
    }
    draw();
    if (shouldAnimate() && !rafId) {
      lastTime = 0;
      rafId = requestAnimationFrame(frame);
    }
  }

  if (toggleBtn) {
    toggleBtn.addEventListener('click', () => {
      enabled = !enabled;
      try { localStorage.setItem(storageKey, enabled ? 'on' : 'off'); } catch (_) {}
      syncSnow();
    });
  }

  window.addEventListener('resize', resize);
  window.addEventListener('pointermove', e => {
    if (!shouldAnimate()) return;
    if (lastPointerX !== null) {
      const dx = e.clientX - lastPointerX;
      pointerWind = Math.max(-55, Math.min(55, pointerWind + dx * 0.65));
    }
    lastPointerX = e.clientX;
    clearTimeout(pointerTimer);
    pointerTimer = setTimeout(() => { lastPointerX = null; }, 140);
  }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (!shouldAnimate() && rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    } else {
      syncSnow();
    }
  });
  if (reducedMotion.addEventListener) {
    reducedMotion.addEventListener('change', () => {
      if (!shouldAnimate() && rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      syncSnow();
    });
  }

  resize();
  syncSnow();
})();
