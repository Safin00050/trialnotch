"use client";

import { useEffect, useRef } from "react";

interface NodePoint {
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  gold: boolean;
}

export function LiveBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    // Gentle mouse parallax target
    let targetMx = 0;
    let targetMy = 0;
    let mx = 0;
    let my = 0;

    const onPointerMove = (e: PointerEvent) => {
      targetMx = (e.clientX / Math.max(width, 1) - 0.5) * 2;
      targetMy = (e.clientY / Math.max(height, 1) - 0.5) * 2;
    };
    window.addEventListener("pointermove", onPointerMove, { passive: true });

    // Create 26 calm geometric constellation nodes
    const nodeCount = width < 640 ? 16 : 26;
    const nodes: NodePoint[] = Array.from({ length: nodeCount }, (_, i) => ({
      x: ((i * 137.5) % 100) * 0.01 * width,
      y: ((i * 73.1 + 19) % 100) * 0.01 * height,
      vx: (Math.sin(i * 1.9) * 0.18 + (i % 2 === 0 ? 0.08 : -0.08)),
      vy: (Math.cos(i * 2.3) * 0.15 + (i % 3 === 0 ? 0.06 : -0.06)),
      r: i % 5 === 0 ? 2.4 : 1.5,
      gold: i % 4 === 0,
    }));

    let rafId = 0;
    const start = performance.now();

    const renderFrame = (now: number) => {
      const t = (now - start) * 0.001;
      mx += (targetMx - mx) * 0.04;
      my += (targetMy - my) * 0.04;

      // Base rich maritime-slate canvas (#131D2B)
      ctx.fillStyle = "#131D2B";
      ctx.fillRect(0, 0, width, height);

      // 1. Slow-flowing organic silk mesh radial clouds (warm muted gold, oceanic slate, muted sage)
      const clouds = [
        {
          cx: width * (0.22 + 0.14 * Math.sin(t * 0.21)) + mx * 28,
          cy: height * (0.22 + 0.12 * Math.cos(t * 0.17)) + my * 22,
          radius: Math.max(width, height) * 0.48,
          color: "rgba(44, 75, 110, 0.24)", // Soft Oceanic Slate #2C4B6E
        },
        {
          cx: width * (0.78 + 0.12 * Math.cos(t * 0.19)) - mx * 24,
          cy: height * (0.3 + 0.14 * Math.sin(t * 0.15)) + my * 18,
          radius: Math.max(width, height) * 0.44,
          color: "rgba(59, 130, 196, 0.16)", // Nordic Cerulean #3B82C4
        },
        {
          cx: width * (0.48 + 0.16 * Math.sin(t * 0.14 + 1.4)) + mx * 18,
          cy: height * (0.78 + 0.11 * Math.cos(t * 0.18 + 0.8)) - my * 20,
          radius: Math.max(width, height) * 0.46,
          color: "rgba(62, 126, 120, 0.18)", // Nordic Teal #3E7E78
        },
      ];

      for (const c of clouds) {
        const g = ctx.createRadialGradient(c.cx, c.cy, 0, c.cx, c.cy, c.radius);
        g.addColorStop(0, c.color);
        g.addColorStop(1, "rgba(19, 29, 43, 0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, width, height);
      }

      // 2. Smooth flowing sinusoidal contour lines
      const waveConfigs = [
        { yFrac: 0.22, amp: 26, freq: 0.0024, speed: 0.42, color: "rgba(59, 130, 196, 0.16)" },
        { yFrac: 0.38, amp: 32, freq: 0.002, speed: -0.34, color: "rgba(184, 199, 217, 0.11)" },
        { yFrac: 0.56, amp: 28, freq: 0.0026, speed: 0.29, color: "rgba(62, 126, 120, 0.18)" },
        { yFrac: 0.72, amp: 34, freq: 0.0018, speed: -0.38, color: "rgba(184, 199, 217, 0.1)" },
        { yFrac: 0.86, amp: 22, freq: 0.0022, speed: 0.31, color: "rgba(59, 130, 196, 0.12)" },
      ];

      ctx.lineWidth = 1.15;
      for (let wIdx = 0; wIdx < waveConfigs.length; wIdx += 1) {
        const w = waveConfigs[wIdx];
        ctx.beginPath();
        ctx.strokeStyle = w.color;
        const baseY = height * w.yFrac + my * (10 + wIdx * 3);
        const step = width < 640 ? 28 : 20;
        for (let x = 0; x <= width + step; x += step) {
          const y =
            baseY +
            Math.sin(x * w.freq + t * w.speed + mx * 0.9) * w.amp +
            Math.cos(x * w.freq * 0.55 - t * w.speed * 0.7) * (w.amp * 0.45);
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }

      // 3. Drifting clinical/geometric constellation nodes & soft connections
      const linkDist = width < 640 ? 110 : 155;
      for (const n of nodes) {
        if (!prefersReduced) {
          n.x += n.vx;
          n.y += n.vy;
          if (n.x < -20) n.x = width + 20;
          if (n.x > width + 20) n.x = -20;
          if (n.y < -20) n.y = height + 20;
          if (n.y > height + 20) n.y = -20;
        }
      }

      for (let i = 0; i < nodes.length; i += 1) {
        const a = nodes[i];
        const ax = a.x + mx * 12;
        const ay = a.y + my * 10;
        for (let j = i + 1; j < nodes.length; j += 1) {
          const b = nodes[j];
          const bx = b.x + mx * 12;
          const by = b.y + my * 10;
          const dist = Math.hypot(ax - bx, ay - by);
          if (dist < linkDist) {
            const alpha = (1 - dist / linkDist) * 0.14;
            ctx.strokeStyle =
              a.gold || b.gold
                ? `rgba(59, 130, 196, ${alpha.toFixed(3)})`
                : `rgba(184, 199, 217, ${alpha.toFixed(3)})`;
            ctx.lineWidth = 0.9;
            ctx.beginPath();
            ctx.moveTo(ax, ay);
            ctx.lineTo(bx, by);
            ctx.stroke();
          }
        }
      }

      for (const n of nodes) {
        const nx = n.x + mx * 12;
        const ny = n.y + my * 10;
        ctx.beginPath();
        ctx.arc(nx, ny, n.r, 0, Math.PI * 2);
        ctx.fillStyle = n.gold ? "rgba(123, 184, 236, 0.42)" : "rgba(184, 199, 217, 0.34)";
        ctx.fill();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(renderFrame);
      }
    };

    rafId = window.requestAnimationFrame(renderFrame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onPointerMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      data-testid="live-background-canvas"
      className="no-print pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
