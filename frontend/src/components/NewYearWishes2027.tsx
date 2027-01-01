"use client";

import { useEffect, useRef, useState } from "react";

const STORAGE_KEY = "crest_ny_2027_wishes_seen_v4";
const LEGACY_STORAGE_KEYS = [
  "crest_ny_2027_wishes_seen_v3",
  "crest_ny_2027_wishes_seen_v2",
  "crest_ny_2027_wishes_seen_v1",
];
const WISHES_EXPIRES_AT_MS = Date.parse("2027-01-15T00:00:00+03:00");
const SFX_URL = "/ny2027-sfx.mp3";
let hasTriggeredThisLoad = false;

const GLYPHS: Record<string, string[]> = {
  "3": ["01110", "10001", "00001", "00110", "00001", "10001", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "0": ["01110", "10011", "10101", "10101", "11001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
};

interface Particle {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

const BURST_COLORS = ["#FFE27A", "#FF5EC4", "#3BF0FF", "#5BFF8F", "#FF9A44", "#B78BFF"];
const SIDE_BURST_TIMES = [3.25, 4.25, 5.25, 6.25];

function seekAndPlayAudio(el: HTMLAudioElement, offsetSec: number, muted: boolean) {
  el.muted = muted;
  el.volume = 0.92;
  if (muted) return;

  const clampedTarget = Math.max(0, offsetSec);
  if (el.readyState >= 1) {
    const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 7.8;
    if (clampedTarget >= dur - 0.15) return;
    if (Math.abs(el.currentTime - clampedTarget) > 0.2) {
      try {
        el.currentTime = clampedTarget;
      } catch {
        // ignore seek before ready
      }
    }
  } else {
    el.addEventListener(
      "loadedmetadata",
      () => {
        const dur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : 7.8;
        if (clampedTarget < dur - 0.15) {
          try {
            el.currentTime = clampedTarget;
          } catch {
            // ignore
          }
        }
      },
      { once: true }
    );
  }

  if (el.paused) {
    const p = el.play();
    if (p && typeof p.catch === "function") {
      p.catch(() => {});
    }
  }
}

function drawDotMatrixText(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  centerY: number,
  dotPitch: number,
  dotRadius: number,
  color: string,
  glowColor: string,
  alpha: number
) {
  if (alpha <= 0.01) return;
  const colsPerChar = 5;
  const charGap = 2;
  const totalCols = text.length * colsPerChar + Math.max(0, text.length - 1) * charGap;
  const totalWidth = (totalCols - 1) * dotPitch;
  const totalHeight = 6 * dotPitch;
  const startX = centerX - totalWidth / 2;
  const startY = centerY - totalHeight / 2;
  const clamped = Math.min(1, Math.max(0, alpha));

  ctx.save();
  ctx.globalAlpha = clamped * 0.55;
  ctx.shadowBlur = dotPitch * 1.1;
  ctx.shadowColor = "rgba(3, 6, 16, 0.9)";
  ctx.fillStyle = "rgba(8, 12, 24, 0.65)";
  for (let i = 0; i < text.length; i++) {
    const grid = GLYPHS[text[i]];
    if (!grid) continue;
    const baseCol = i * (colsPerChar + charGap);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (grid[r][c] !== "1") continue;
        const px = startX + (baseCol + c) * dotPitch;
        const py = startY + r * dotPitch;
        ctx.beginPath();
        ctx.arc(px, py, dotRadius * 1.28, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  ctx.globalAlpha = clamped;
  ctx.shadowBlur = dotPitch * 1.5;
  ctx.shadowColor = glowColor;
  ctx.fillStyle = color;
  for (let i = 0; i < text.length; i++) {
    const grid = GLYPHS[text[i]];
    if (!grid) continue;
    const baseCol = i * (colsPerChar + charGap);
    for (let r = 0; r < 7; r++) {
      for (let c = 0; c < 5; c++) {
        if (grid[r][c] !== "1") continue;
        const px = startX + (baseCol + c) * dotPitch;
        const py = startY + r * dotPitch;
        ctx.beginPath();
        ctx.arc(px, py, dotRadius, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  ctx.restore();
}

export function NewYearWishes2027() {
  const [visible, setVisible] = useState(false);
  const [opacity, setOpacity] = useState(1);
  const [muted, setMuted] = useState(false);
  const mutedRef = useRef(false);
  const audioElRef = useRef<HTMLAudioElement | null>(null);
  const startMsRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined" || hasTriggeredThisLoad) return;
    if (Date.now() >= WISHES_EXPIRES_AT_MS) return;
    hasTriggeredThisLoad = true;
    try {
      for (const oldKey of LEGACY_STORAGE_KEYS) {
        window.localStorage.removeItem(oldKey);
      }
      if (window.localStorage.getItem(STORAGE_KEY) === "1") {
        return;
      }
      window.localStorage.setItem(STORAGE_KEY, "1");
    } catch {
      return;
    }
    const frameId = window.requestAnimationFrame(() => setVisible(true));
    return () => window.cancelAnimationFrame(frameId);
  }, []);

  useEffect(() => {
    if (!visible) return;
    const startMs = performance.now();
    startMsRef.current = startMs;
    const getElapsedSec = () => (performance.now() - startMs) / 1000;

    const audioEl = audioElRef.current;
    if (audioEl) {
      seekAndPlayAudio(audioEl, 0, mutedRef.current);
    }

    const canvas = document.getElementById("ny-2027-wishes-canvas") as HTMLCanvasElement | null;
    if (!canvas) {
      return;
    }
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      return;
    }

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const particles: Particle[] = [];
    let mainBurstDone = false;
    let rainSeeded = false;
    let sideBurstIdx = 0;

    const spawnBurst = (bx: number, by: number, count: number, speedMax: number, goldBias = false) => {
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.16;
        const speed = speedMax * (0.35 + Math.random() * 0.75);
        const color = goldBias
          ? i % 3 === 0
            ? "#FFE89A"
            : "#FFB838"
          : BURST_COLORS[i % BURST_COLORS.length];
        particles.push({
          x: bx,
          y: by,
          px: bx,
          py: by,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: 0,
          maxLife: 1.4 + Math.random() * 0.9,
          color,
          size: 1.8 + Math.random() * 1.9,
        });
      }
    };

    const resumeAudioIfNeeded = (event?: Event) => {
      const target = event?.target as HTMLElement | null;
      if (target?.closest?.("[data-ny2027-controls='true']")) return;
      const el = audioElRef.current;
      if (!el || mutedRef.current || !el.paused) return;
      seekAndPlayAudio(el, getElapsedSec(), false);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setVisible(false);
      } else {
        resumeAudioIfNeeded();
      }
    };
    window.addEventListener("keydown", onKeyDown, { capture: true });
    window.addEventListener("pointerdown", resumeAudioIfNeeded, { capture: true, passive: true });
    window.addEventListener("touchstart", resumeAudioIfNeeded, { capture: true, passive: true });
    window.addEventListener("mousedown", resumeAudioIfNeeded, { capture: true, passive: true });
    window.addEventListener("click", resumeAudioIfNeeded, { capture: true, passive: true });

    const totalDuration = 8.4;

    const tick = (now: number) => {
      const t = (now - startMs) / 1000;
      const launchY = height * 0.84;
      const centerX = width * 0.5;
      const skyY = height * 0.43;

      if (t >= totalDuration) {
        setVisible(false);
        return;
      }
      if (t > 7.55) {
        setOpacity(Math.max(0, 1 - (t - 7.55) / 0.85));
      }

      ctx.clearRect(0, 0, width, height);

      // Quick 3 -> 2 -> 1 countdown (0.0s .. 0.45s) while Sample 1 rocket winds up
      const countPitch = Math.max(6, Math.min(width, height) * 0.022);
      const countRadius = countPitch * 0.34;
      if (t < 0.15) {
        drawDotMatrixText(ctx, "3", centerX, skyY, countPitch, countRadius, "#FFE68A", "#FF9F1C", 1);
      } else if (t < 0.3) {
        drawDotMatrixText(ctx, "2", centerX, skyY, countPitch, countRadius, "#FFE68A", "#FF9F1C", 1);
      } else if (t < 0.45) {
        drawDotMatrixText(ctx, "1", centerX, skyY, countPitch, countRadius, "#FFE68A", "#FF9F1C", 1);
      }

      // Rocket launch synced to Sample 1 whistle (0.40s .. 1.45s)
      if (t >= 0.4 && t < 1.45) {
        const p = (t - 0.4) / 1.05;
        const ry = launchY - (launchY - skyY) * (1 - Math.pow(1 - p, 2));
        ctx.save();
        ctx.shadowBlur = 18;
        ctx.shadowColor = "#FFD466";
        ctx.fillStyle = "#FFF7D6";
        ctx.beginPath();
        ctx.arc(centerX, ry, 3.6, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        const sx = centerX + (Math.random() - 0.5) * 4;
        const sy = ry + 4;
        particles.push({
          x: sx,
          y: sy,
          px: sx,
          py: sy - 10,
          vx: (Math.random() - 0.5) * 28,
          vy: 60 + Math.random() * 50,
          life: 0,
          maxLife: 0.45,
          color: "#FFBE42",
          size: 1.6,
        });
      }

      // Main firework explosion synced to Sample 1 peak boom (t = 1.45s)
      if (t >= 1.45 && !mainBurstDone) {
        mainBurstDone = true;
        spawnBurst(centerX, skyY, 160, Math.min(width, height) * 0.42, false);
        spawnBurst(centerX, skyY, 70, Math.min(width, height) * 0.24, true);
      }

      if (t >= 1.45 && t < 1.9) {
        const flashAlpha = Math.max(0, 1 - (t - 1.45) / 0.45) * 0.36;
        const rad = ctx.createRadialGradient(centerX, skyY, 2, centerX, skyY, Math.min(width, height) * 0.32);
        rad.addColorStop(0, `rgba(255, 248, 210, ${flashAlpha})`);
        rad.addColorStop(1, "rgba(255, 200, 90, 0)");
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, width, height);
      }

      // Golden willow shimmer rain synced to Sample 1 crackle (t = 1.85s)
      if (t >= 1.85 && !rainSeeded) {
        rainSeeded = true;
        for (let i = 0; i < 125; i++) {
          const rx = centerX + (Math.random() - 0.5) * Math.min(width * 0.55, 360);
          const ry = skyY + (Math.random() - 0.5) * Math.min(height * 0.25, 160);
          particles.push({
            x: rx,
            y: ry,
            px: rx,
            py: ry,
            vx: (Math.random() - 0.5) * 18,
            vy: 30 + Math.random() * 55,
            life: 0,
            maxLife: 2.1 + Math.random() * 0.9,
            color: i % 2 === 0 ? "#FFE484" : "#FFB938",
            size: 1.6,
          });
        }
      }

      // Secondary accent bursts synced to Sample 1 echoing shots
      while (sideBurstIdx < SIDE_BURST_TIMES.length && t >= SIDE_BURST_TIMES[sideBurstIdx]) {
        sideBurstIdx++;
        const sideX = width * (0.18 + Math.random() * 0.64);
        const sideY = height * (0.18 + Math.random() * 0.28);
        spawnBurst(sideX, sideY, 60, Math.min(width, height) * 0.22, false);
      }

      const dt = 0.016;
      for (let i = particles.length - 1; i >= 0; i--) {
        const pt = particles[i];
        pt.life += dt;
        if (pt.life >= pt.maxLife) {
          particles.splice(i, 1);
          continue;
        }
        pt.px = pt.x;
        pt.py = pt.y;
        pt.vx *= 0.97;
        pt.vy = pt.vy * 0.97 + 42 * dt;
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        const alpha = Math.max(0, 1 - pt.life / pt.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.65;
        ctx.strokeStyle = pt.color;
        ctx.lineWidth = pt.size * 1.1;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(pt.px, pt.py);
        ctx.lineTo(pt.x, pt.y);
        ctx.stroke();

        ctx.globalAlpha = alpha;
        ctx.shadowBlur = 10;
        ctx.shadowColor = pt.color;
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // "2027" + "HAPPY NEW YEAR" golden dot-matrix finale (2.35s .. end)
      if (t >= 2.35) {
        const textFade = Math.min(1, (t - 2.35) / 0.6);
        const yearPitch = Math.max(4.5, Math.min(width * 0.025, height * 0.024));
        drawDotMatrixText(
          ctx,
          "2027",
          centerX,
          height * 0.4,
          yearPitch,
          yearPitch * 0.36,
          "#FFEC9E",
          "#FFA826",
          textFade
        );

        if (t >= 2.85) {
          const subFade = Math.min(1, (t - 2.85) / 0.6);
          const subPitch = Math.max(2.1, Math.min(width * 0.0085, height * 0.011));
          drawDotMatrixText(
            ctx,
            "HAPPY NEW YEAR",
            centerX,
            height * 0.56,
            subPitch,
            subPitch * 0.36,
            "#FFE38F",
            "#FF9A1F",
            subFade
          );
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      window.removeEventListener("keydown", onKeyDown, { capture: true });
      window.removeEventListener("pointerdown", resumeAudioIfNeeded, { capture: true });
      window.removeEventListener("touchstart", resumeAudioIfNeeded, { capture: true });
      window.removeEventListener("mousedown", resumeAudioIfNeeded, { capture: true });
      window.removeEventListener("click", resumeAudioIfNeeded, { capture: true });
      if (audioEl) {
        audioEl.pause();
        audioEl.removeAttribute("src");
        audioEl.load();
      }
    };
  }, [visible]);

  const handleSoundToggle = () => {
    const el = audioElRef.current;
    const nextMuted = !muted;
    mutedRef.current = nextMuted;
    setMuted(nextMuted);
    if (!el) return;
    if (nextMuted) {
      el.muted = true;
    } else {
      const elapsed = startMsRef.current ? (performance.now() - startMsRef.current) / 1000 : 0;
      seekAndPlayAudio(el, elapsed, false);
    }
  };

  if (!visible) return null;

  return (
    <div
      role="dialog"
      aria-label="Happy New Year 2027"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 99999,
        opacity,
        transition: "opacity 0.7s ease-out",
        backgroundColor: "rgba(6, 10, 22, 0.36)",
        backdropFilter: "blur(8px) saturate(1.1)",
        WebkitBackdropFilter: "blur(8px) saturate(1.1)",
        overflow: "hidden",
      }}
    >
      <audio
        ref={audioElRef}
        src={SFX_URL}
        preload="auto"
        autoPlay
        style={{ display: "none" }}
      />
      <canvas id="ny-2027-wishes-canvas" style={{ display: "block", width: "100%", height: "100%" }} />
      <div
        data-ny2027-controls="true"
        style={{
          position: "fixed",
          top: 16,
          right: 16,
          zIndex: 100000,
          display: "flex",
          alignItems: "center",
          gap: 8,
        }}
      >
        <button
          type="button"
          onClick={handleSoundToggle}
          style={{
            padding: "7px 14px",
            borderRadius: 9999,
            border: "1px solid rgba(255, 226, 138, 0.45)",
            backgroundColor: "rgba(10, 16, 32, 0.72)",
            color: "#FFE596",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.04em",
            cursor: "pointer",
          }}
        >
          {muted ? "Sound Off" : "Sound On"}
        </button>
        <button
          type="button"
          onClick={() => setVisible(false)}
          style={{
            padding: "7px 14px",
            borderRadius: 9999,
            border: "1px solid rgba(255, 226, 138, 0.45)",
            backgroundColor: "rgba(10, 16, 32, 0.72)",
            color: "#FFE596",
            fontSize: 12,
            fontWeight: 700,
            letterSpacing: "0.04em",
            cursor: "pointer",
          }}
        >
          Skip
        </button>
      </div>
    </div>
  );
}
