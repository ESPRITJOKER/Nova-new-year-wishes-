import { useEffect, useRef } from 'react';

/**
 * 60fps HTML5 Canvas atmosphere for "Nuit Dorée":
 * - Drifting golden dust sparks
 * - Delicate golden & emerald curved luminous streaks (inspired by mockup)
 * - Celebratory golden confetti & fireworks triggered via burstKey prop
 * Respects prefers-reduced-motion automatically.
 */
export default function NuitDoreeCanvas({ burstKey = 0, celebrated = false }) {
  const canvasRef = useRef(null);
  const lastBurstRef = useRef(burstKey);
  const queueRef = useRef(0);

  useEffect(() => {
    if (burstKey !== lastBurstRef.current) {
      lastBurstRef.current = burstKey;
      queueRef.current += 3;
    }
  }, [burstKey]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
    let rafId = 0;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    // Floating champagne-gold dust particles
    const starCount = Math.min(72, Math.max(32, Math.floor((width * height) / 18000)));
    const stars = Array.from({ length: starCount }, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.7 + 0.45,
      vy: -(Math.random() * 0.28 + 0.06),
      vx: (Math.random() - 0.5) * 0.14,
      baseAlpha: Math.random() * 0.55 + 0.18,
      twinkleSpeed: Math.random() * 0.025 + 0.008,
      phase: Math.random() * Math.PI * 2,
      color: Math.random() > 0.18 ? '#F3E5AB' : '#D4AF37',
    }));

    // Ambient shooting golden light streaks
    const streaks = [];
    const spawnStreak = () => {
      const fromLeft = Math.random() > 0.35;
      streaks.push({
        x: fromLeft ? -40 : width + 40,
        y: Math.random() * height * 0.72,
        vx: fromLeft ? Math.random() * 3.2 + 2.4 : -(Math.random() * 3.2 + 2.4),
        vy: Math.random() * 0.7 + 0.15,
        len: Math.random() * 130 + 90,
        alpha: 0,
        life: 0,
        maxLife: Math.random() * 90 + 90,
        gold: Math.random() > 0.22,
      });
    };

    // Fireworks + golden confetti bursts
    const sparks = [];
    const confetti = [];
    const sparkPalette = ['#F3E5AB', '#D4AF37', '#FDE68A', '#10B981', '#FFFBEB'];

    const spawnBurst = (cx, cy, count = 48) => {
      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.24;
        const speed = Math.random() * 4.5 + 1.4;
        sparks.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          size: Math.random() * 2.2 + 0.8,
          alpha: 1,
          decay: Math.random() * 0.015 + 0.011,
          color: sparkPalette[Math.floor(Math.random() * sparkPalette.length)],
        });
      }

      // Golden metallic confetti ribbons
      for (let i = 0; i < 20; i += 1) {
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 5 + 1.2;
        confetti.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 1.5,
          w: Math.random() * 7 + 4,
          h: Math.random() * 4 + 2,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.22,
          alpha: 1,
          decay: Math.random() * 0.008 + 0.006,
          color: Math.random() > 0.2 ? (Math.random() > 0.5 ? '#F3E5AB' : '#D4AF37') : '#10B981',
        });
      }
    };

    const drawStaticBackdrop = () => {
      ctx.clearRect(0, 0, width, height);
      for (const s of stars) {
        ctx.save();
        ctx.globalAlpha = s.baseAlpha;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    };

    if (reducedMotion) {
      drawStaticBackdrop();
      window.addEventListener('resize', drawStaticBackdrop);
      return () => {
        window.removeEventListener('resize', resize);
        window.removeEventListener('resize', drawStaticBackdrop);
      };
    }

    let lastStreakTime = 0;
    let lastAmbientBurst = 0;
    let frame = 0;

    const tick = (ts) => {
      frame += 1;
      ctx.clearRect(0, 0, width, height);

      // Gentle ambient golden streaks across dark background
      if (ts - lastStreakTime > 3800 && streaks.length < 3) {
        lastStreakTime = ts;
        spawnStreak();
      }

      for (let i = streaks.length - 1; i >= 0; i -= 1) {
        const st = streaks[i];
        st.x += st.vx;
        st.y += st.vy;
        st.life += 1;
        const progress = st.life / st.maxLife;
        st.alpha = Math.sin(progress * Math.PI) * 0.42;

        if (st.life >= st.maxLife) {
          streaks.splice(i, 1);
          continue;
        }

        const dir = st.vx >= 0 ? -1 : 1;
        const grad = ctx.createLinearGradient(
          st.x,
          st.y,
          st.x + dir * st.len,
          st.y - st.vy * 18
        );
        const rgb = st.gold ? '243, 229, 171' : '16, 185, 129';
        grad.addColorStop(0, `rgba(${rgb}, ${st.alpha})`);
        grad.addColorStop(0.35, `rgba(${rgb}, ${st.alpha * 0.45})`);
        grad.addColorStop(1, `rgba(${rgb}, 0)`);

        ctx.save();
        ctx.strokeStyle = grad;
        ctx.lineWidth = 1.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(st.x, st.y);
        ctx.lineTo(st.x + dir * st.len, st.y - st.vy * 18);
        ctx.stroke();

        // Bright head spark
        ctx.fillStyle = `rgba(${rgb}, ${Math.min(1, st.alpha * 1.9)})`;
        ctx.beginPath();
        ctx.arc(st.x, st.y, 1.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Drifting golden embers / stars
      for (const s of stars) {
        s.x += s.vx;
        s.y += s.vy;
        if (s.y < -8) {
          s.y = height + 8;
          s.x = Math.random() * width;
        }
        if (s.x < -8) s.x = width + 8;
        if (s.x > width + 8) s.x = -8;

        const twinkle = 0.55 + 0.45 * Math.sin(frame * s.twinkleSpeed + s.phase);
        ctx.save();
        ctx.globalAlpha = s.baseAlpha * twinkle;
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Process triggered bursts
      if (queueRef.current > 0 && frame % 12 === 0) {
        queueRef.current -= 1;
        spawnBurst(
          width * (0.22 + Math.random() * 0.56),
          height * (0.18 + Math.random() * 0.28),
          56
        );
      }

      // Gentle ambient fireworks when celebrated (unlocked/midnight)
      if (celebrated && ts - lastAmbientBurst > 2600) {
        lastAmbientBurst = ts;
        spawnBurst(
          width * (0.16 + Math.random() * 0.68),
          height * (0.14 + Math.random() * 0.28),
          38
        );
      }

      // Update sparks
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i];
        sp.vx *= 0.985;
        sp.vy = sp.vy * 0.985 + 0.04;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.alpha -= sp.decay;
        if (sp.alpha <= 0) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = sp.alpha;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Update metallic confetti
      for (let i = confetti.length - 1; i >= 0; i -= 1) {
        const c = confetti[i];
        c.vx *= 0.99;
        c.vy = c.vy * 0.99 + 0.065;
        c.x += c.vx;
        c.y += c.vy;
        c.rot += c.vrot;
        c.alpha -= c.decay;
        if (c.alpha <= 0 || c.y > height + 30) {
          confetti.splice(i, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = c.alpha;
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h);
        ctx.restore();
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [celebrated]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
    />
  );
}
