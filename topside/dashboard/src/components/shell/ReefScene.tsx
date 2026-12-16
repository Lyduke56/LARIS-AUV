"use client";

import { useEffect, useRef } from "react";
import { BACKDROP_FPS, type BackdropState } from "@/lib/motion";
import {
  between,
  boulder,
  branching,
  fish,
  fishEye,
  jellyfish,
  ridge,
  ridgeHeightFn,
  seaFan,
  seaStar,
  seeded,
  sponges,
  table,
  turtle,
  turtleEye,
  weed,
  type FishKind,
  type Rand,
} from "@/lib/reefArt";

// The reef behind the dashboard (THEME.md 10.2). Back to front:
//   light shafts from the surface
//   far rocks and coral heads         (faintest)
//   far fish schools, a passing turtle
//   jellyfish                          (line art)
//   the reef: corals, sponges, sea fans, sea stars
//   sea grass and a few close fish     (strongest light line)
// Every silhouette is navy with a cyan light line on its upper edges. Nearer
// layers are a little lighter and catch more light. The light dims with the
// vehicle's depth, like the caustics. A new critical alarm freezes the scene,
// Calm and reduced motion hold it still, and panels are solid, so it only
// shows in the gutters.

const LIGHT = "#7dd3fc";
const FILL = { far: "#08223a", farLife: "#0a2843", mid: "#0b2b48", near: "#0e3352" };
const RIM = { far: 0.16, farLife: 0.3, mid: 0.42, near: 0.55 };

type Layer = { c: HTMLCanvasElement; x: CanvasRenderingContext2D };
type Member = { dx: number; dy: number; phase: number; scale: number };
type School = {
  near: boolean;
  kind: FishKind;
  L: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  y: number;
  spread: number;
  wagHz: number;
  members: Member[];
  active: boolean;
  respawnAt: number;
};
type Turtle = { active: boolean; x: number; y: number; dir: 1 | -1; L: number; speed: number; respawnAt: number };
type Jelly = { x: number; y: number; w: number; phase: number; drift: number };
type Ray = { x: number; w: number; slant: number; phase: number };
type Weed = { x: number; h: number; w: number; phase: number };

function layer(): Layer {
  const c = document.createElement("canvas");
  return { c, x: c.getContext("2d")! };
}

export function ReefScene({ state }: { state: BackdropState }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const live = Math.random; // swimmers vary each visit; the reef layout is seeded
    let W = 0;
    let H = 0;
    let dpr = 1;
    let u = 1; // size unit, from the window height
    let t = 0;
    let version = 0;

    const farStatic = { sil: layer(), rim: layer() };
    const midStatic = { sil: layer(), rim: layer() };
    const farLife = { sil: layer(), rim: layer() };
    const nearLife = { sil: layer(), rim: layer() };
    const all = [farStatic, midStatic, farLife, nearLife];

    let rays: Ray[] = [];
    let weeds: Weed[] = [];
    const schools: School[] = [];
    const jellies: Jelly[] = [];
    const turtleState: Turtle = { active: false, x: 0, y: 0, dir: 1, L: 100, speed: 16, respawnAt: 2 };

    /** Light line on the upper edges: the silhouette minus itself moved down. */
    const lightLine = (l: { sil: Layer; rim: Layer }) => {
      const shift = Math.max(1, Math.round(1.5 * dpr));
      const r = l.rim.x;
      r.setTransform(1, 0, 0, 1, 0, 0);
      r.globalCompositeOperation = "source-over";
      r.clearRect(0, 0, l.rim.c.width, l.rim.c.height);
      r.drawImage(l.sil.c, 0, 0);
      r.globalCompositeOperation = "destination-out";
      r.drawImage(l.sil.c, 0, shift);
      r.globalCompositeOperation = "source-in";
      r.fillStyle = LIGHT;
      r.fillRect(0, 0, l.rim.c.width, l.rim.c.height);
      r.globalCompositeOperation = "source-over";
    };

    const begin = (l: { sil: Layer }, fill: string) => {
      const s = l.sil.x;
      s.setTransform(1, 0, 0, 1, 0, 0);
      s.globalCompositeOperation = "source-over";
      s.clearRect(0, 0, l.sil.c.width, l.sil.c.height);
      s.setTransform(dpr, 0, 0, dpr, 0, 0);
      s.fillStyle = fill;
      s.strokeStyle = fill;
      return s;
    };

    const buildReef = () => {
      const r: Rand = seeded(20260);
      // Far rocks and big coral heads.
      const fs = begin(farStatic, FILL.far);
      const farAt = ridgeHeightFn(r, H * 0.9, H * 0.1);
      ridge(fs, W, H, farAt);
      for (let x = between(r, 0, 120); x < W + 100; x += between(r, 140, 300) * u) {
        if (r() < 0.45) boulder(fs, r, x, farAt(x) + 6, between(r, 80, 150) * u);
        else branching(fs, r, x, farAt(x) + 4, between(r, 120, 200) * u);
      }
      lightLine(farStatic);

      // The reef proper.
      const ms = begin(midStatic, FILL.mid);
      const midAt = ridgeHeightFn(r, H * 0.975, H * 0.05);
      ridge(ms, W, H, midAt);
      for (let x = between(r, -20, 40); x < W + 40; x += between(r, 55, 135) * u) {
        const y = midAt(x) + 4;
        const pick = r();
        if (pick < 0.27) branching(ms, r, x, y, between(r, 70, 130) * u);
        else if (pick < 0.46) boulder(ms, r, x, y, between(r, 50, 110) * u);
        else if (pick < 0.6) table(ms, r, x, y, between(r, 70, 130) * u);
        else if (pick < 0.76) seaFan(ms, r, x, y, between(r, 70, 140) * u);
        else if (pick < 0.92) sponges(ms, r, x, y, between(r, 50, 100) * u);
      }
      for (let i = 0; i < Math.max(2, Math.round(W / 400)); i++) {
        const x = between(r, 0.05, 0.95) * W;
        seaStar(ms, x, midAt(x) + 10 * u, between(r, 7, 11) * u, between(r, 0, 1));
      }
      lightLine(midStatic);

      rays = Array.from({ length: Math.max(3, Math.round(W / 320)) }, () => ({
        x: between(r, -0.1, 1) * W,
        w: between(r, 40, 130) * u,
        slant: between(r, 0.12, 0.3) * H,
        phase: between(r, 0, 6.28),
      }));
      weeds = [];
      for (let x = between(r, 0, 80); x < W; x += between(r, 90, 220) * u) {
        const n = 2 + Math.floor(r() * 3);
        for (let i = 0; i < n; i++) {
          weeds.push({ x: x + between(r, -14, 14) * u, h: between(r, 60, 170) * u, w: between(r, 6, 11) * u, phase: between(r, 0, 6.28) });
        }
      }
    };

    const spawnSchool = (s: School, anywhere: boolean) => {
      const k = live();
      s.kind = s.near ? (k < 0.4 ? "round" : k < 0.7 ? "angel" : "slim") : k < 0.5 ? "slim" : k < 0.85 ? "round" : "angel";
      s.L = (s.near ? between(live, 24, 42) : between(live, 12, 19)) * u;
      s.dir = live() < 0.5 ? 1 : -1;
      s.speed = (s.near ? between(live, 24, 40) : between(live, 12, 22)) * u;
      s.spread = (s.near ? between(live, 40, 90) : between(live, 60, 130)) * u;
      s.y = between(live, 0.2, 0.78) * H;
      const count = s.near ? 1 + Math.floor(live() * 4) : 7 + Math.floor(live() * 8);
      s.members = Array.from({ length: count }, () => ({
        dx: between(live, -1, 1) * s.spread,
        dy: between(live, -0.35, 0.35) * s.spread,
        phase: between(live, 0, 6.28),
        scale: between(live, 0.85, 1.12),
      }));
      s.wagHz = s.near ? between(live, 1.2, 1.8) : between(live, 2, 2.8);
      const margin = s.spread + s.L * 2;
      s.x = anywhere ? between(live, 0, W) : s.dir > 0 ? -margin : W + margin;
      s.active = true;
    };

    const placeSwimmers = () => {
      const farCount = Math.max(3, Math.round((4 * W) / 1600));
      if (schools.length === 0) {
        for (let i = 0; i < farCount; i++) schools.push({ near: false } as School);
        schools.push({ near: true } as School, { near: true } as School, { near: true } as School);
        schools.forEach((s) => spawnSchool(s, true));
        const jn = W > 1100 ? 2 : 1;
        for (let i = 0; i < jn; i++) {
          jellies.push({ x: between(live, 0.05, 0.95) * W, y: between(live, 0.25, 0.9) * H, w: between(live, 22, 34) * u, phase: between(live, 0, 6.28), drift: between(live, -4, 4) });
        }
      }
    };

    const fit = () => {
      dpr = Math.min(1.5, window.devicePixelRatio || 1);
      W = window.innerWidth;
      H = window.innerHeight;
      u = Math.min(1.3, Math.max(0.7, H / 1000));
      canvas.width = Math.round(W * dpr);
      canvas.height = Math.round(H * dpr);
      for (const l of all) {
        for (const c of [l.sil.c, l.rim.c]) {
          c.width = canvas.width;
          c.height = canvas.height;
        }
      }
      buildReef();
      placeSwimmers();
      version++;
    };
    fit();
    window.addEventListener("resize", fit);

    const update = (dt: number) => {
      t += dt;
      for (const s of schools) {
        if (!s.active) {
          if (t >= s.respawnAt) spawnSchool(s, false);
          continue;
        }
        s.x += s.dir * s.speed * dt;
        const margin = s.spread + s.L * 2;
        if ((s.dir > 0 && s.x - margin > W) || (s.dir < 0 && s.x + margin < 0)) {
          s.active = false;
          s.respawnAt = t + between(live, 3, 10);
        }
      }
      const tt = turtleState;
      if (!tt.active && t >= tt.respawnAt) {
        tt.active = true;
        tt.dir = live() < 0.5 ? 1 : -1;
        tt.L = between(live, 90, 140) * u;
        tt.speed = between(live, 13, 19) * u;
        tt.y = between(live, 0.3, 0.6) * H;
        tt.x = tt.dir > 0 ? -tt.L : W + tt.L;
      }
      if (tt.active) {
        tt.x += tt.dir * tt.speed * dt;
        if ((tt.dir > 0 && tt.x - tt.L > W) || (tt.dir < 0 && tt.x + tt.L < 0)) {
          tt.active = false;
          tt.respawnAt = t + between(live, 45, 100);
        }
      }
      for (const j of jellies) {
        const pulse = Math.pow((Math.sin(t * 2.4 + j.phase) + 1) / 2, 2);
        j.y -= (5 + 11 * pulse) * u * dt; // they rise on each contraction
        j.x += (j.drift + Math.sin(t * 0.3 + j.phase) * 3) * dt;
        if (j.y < -j.w * 2) {
          j.y = H + j.w;
          j.x = between(live, 0.05, 0.95) * W;
        }
      }
    };

    const memberPose = (s: School, m: Member) => ({
      x: s.x + m.dx + Math.sin(t * 0.6 + m.phase) * 4,
      y: s.y + m.dy + Math.sin(t * 1.1 + m.phase) * 3,
      wag: Math.sin(t * s.wagHz * Math.PI * 2 + m.phase) * 0.35,
      tilt: Math.sin(t * 1.1 + m.phase + 1.2) * 0.06,
    });

    const drawSchools = (c: CanvasRenderingContext2D, near: boolean) => {
      for (const s of schools) {
        if (!s.active || s.near !== near) continue;
        for (const m of s.members) {
          const p = memberPose(s, m);
          c.save();
          c.translate(p.x, p.y);
          c.scale(s.dir * m.scale, m.scale);
          c.rotate(p.tilt);
          fish(c, s.kind, s.L, p.wag);
          c.restore();
        }
      }
    };

    const composite = (l: { sil: Layer; rim: Layer }, rimAlpha: number) => {
      ctx.drawImage(l.sil.c, 0, 0);
      ctx.globalAlpha = rimAlpha;
      ctx.drawImage(l.rim.c, 0, 0);
      ctx.globalAlpha = 1;
    };

    const render = (depthM: number) => {
      const light = 0.55 + 0.45 * Math.exp(-depthM / 5);
      const surface = Math.exp(-depthM / 6);
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Light shafts from the surface.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const r of rays) {
        const a = (0.035 + 0.025 * Math.sin(t * 0.15 + r.phase)) * surface;
        const x = r.x + Math.sin(t * 0.05 + r.phase) * 20;
        const g = ctx.createLinearGradient(0, 0, 0, H * 0.75);
        g.addColorStop(0, `rgba(125, 211, 252, ${a})`);
        g.addColorStop(1, "rgba(125, 211, 252, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x + r.w, 0);
        ctx.lineTo(x + r.slant + r.w * 1.8, H * 0.75);
        ctx.lineTo(x + r.slant, H * 0.75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      composite(farStatic, RIM.far * light);

      // Far life: schools and the turtle.
      const fl = begin(farLife, FILL.farLife);
      drawSchools(fl, false);
      const tt = turtleState;
      if (tt.active) {
        fl.save();
        fl.translate(tt.x, tt.y + Math.sin(t * 0.5) * 6);
        fl.scale(tt.dir, 1);
        fl.rotate(Math.sin(t * 0.5 + 1) * 0.04);
        turtle(fl, tt.L, Math.sin((t * Math.PI * 2) / 3.2));
        fl.restore();
      }
      lightLine(farLife);
      composite(farLife, RIM.farLife * light);

      // Jellyfish, in line art.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      for (const j of jellies) {
        const pulse = Math.pow((Math.sin(t * 2.4 + j.phase) + 1) / 2, 2);
        ctx.save();
        ctx.translate(j.x, j.y);
        jellyfish(ctx, j.w, pulse, t, 0.55 * light, j.phase);
        ctx.restore();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);

      composite(midStatic, RIM.mid * light);

      // Near life: sea grass and a few close fish.
      const nl = begin(nearLife, FILL.near);
      for (const w of weeds) weed(nl, w.x, H + 6, w.h, w.w, t, w.phase);
      drawSchools(nl, true);
      lightLine(nearLife);
      composite(nearLife, RIM.near * light);

      // Eyes: the same small light dot as a bubble's highlight.
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.fillStyle = `rgba(230, 246, 255, ${0.6 * light})`;
      for (const s of schools) {
        if (!s.active || !s.near) continue;
        for (const m of s.members) {
          const p = memberPose(s, m);
          const e = fishEye(s.kind, s.L);
          ctx.beginPath();
          ctx.arc(p.x + s.dir * m.scale * e.x, p.y + m.scale * e.y, e.r * m.scale, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      if (tt.active) {
        const e = turtleEye(tt.L);
        ctx.beginPath();
        ctx.arc(tt.x + tt.dir * e.x, tt.y + Math.sin(t * 0.5) * 6 + e.y, e.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.setTransform(1, 0, 0, 1, 0, 0);
    };

    let raf = 0;
    let last = performance.now();
    let lastDraw = 0;
    let stillKey = "";
    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      if (now - lastDraw < 1000 / BACKDROP_FPS) return;
      lastDraw = now;
      const dt = Math.min(0.1, (now - last) / 1000);
      last = now;
      const s = stateRef.current;
      const moving = !s.frozen && !s.calm && !s.reduced;
      if (!moving) {
        // Held still: redraw only when the light or the window changes.
        const key = `${s.depthM.toFixed(1)}|${version}`;
        if (key === stillKey) return;
        stillKey = key;
      } else {
        stillKey = "";
        update(dt);
      }
      render(s.depthM);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", fit);
    };
  }, []);

  return <canvas ref={ref} className="backdrop-layer size-full" aria-hidden />;
}
