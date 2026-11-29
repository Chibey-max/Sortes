"use client";

import { memo, useCallback, useEffect, useRef, useState } from "react";
import { StoryView } from "./views/StoryView";
import { FrameScrubber } from "./frameScrubber";
import { FRAME_COUNT, frameUrl } from "./frames";
import { THEME_EVENT } from "@/lib/theme";

export interface StoryProps { mode?: "auto" | "scroll" | "fixed"; theme?: "light" | "dark"; p?: number; h?: string }
const FEND = 0.9;
const STEPS: [string, string, number][] = [["I", "House", 0.16], ["II", "You", 0.32], ["III", "Block", 0.46], ["IV", "Draw", 0.61], ["V", "Lot", 0.96]];
const SEGS: [number, number, number][] = [[-1, 0.07, 0.045], [0.085, 0.23, 0.04], [0.245, 0.38, 0.04], [0.395, 0.52, 0.04], [0.535, 0.67, 0.04], [0.9, 2, 0.05]];
type Decl = { prop: string; tpl: string; keys: string[] };
const TEMPLATES = new WeakMap<HTMLElement, Decl[]>();
const cl = (x: number) => Math.max(0, Math.min(1, x));
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const k = (pp: number, a: number, b: number) => cl((pp - a) / (b - a));
const win = (pp: number, a: number, b: number, f: number) => Math.min(cl((pp - a) / f), cl((b - pp) / f));
const lp = (pp: number, i: number) => cl((pp - SEGS[i][0]) / (SEGS[i][1] - SEGS[i][0]));

/**
 * Everything that moves continuously with scroll: opacities, offsets, the progress bar. These are
 * written straight onto the few elements that use them, so scrolling never re-renders React.
 */
function motion(pp: number): Record<string, string> {
  const m: Record<string, string> = {};
  SEGS.forEach((s, i) => {
    const o = win(pp, s[0], s[1], s[2]);
    const dir = pp < (s[0] + s[1]) / 2 ? 1 : -1;
    m["--o" + i] = o.toFixed(3);
    m["--y" + i] = (dir * (1 - o) * 16).toFixed(1) + "px";
    m["--r" + i] = (dir * (1 - o) * 4).toFixed(1) + "deg";
  });
  m["--h1w"] = (Math.min(1, lp(pp, 1) / 0.62) * 100).toFixed(1) + "%";
  const l4 = lp(pp, 4);
  m["--io0"] = (0.25 + 0.75 * cl(l4 / 0.12)).toFixed(2);
  m["--io1"] = (0.25 + 0.75 * cl((l4 - 0.12) / 0.12)).toFixed(2);
  m["--io2"] = (0.25 + 0.75 * cl((l4 - 0.24) / 0.12)).toFixed(2);
  m["--resB"] = (0.15 + 0.5 * cl((l4 - 0.78) / 0.1)).toFixed(2);
  const cap = win(pp, 0.69, 0.83, 0.025);
  m["--capOp"] = cap.toFixed(3); m["--capY"] = ((1 - cap) * 24).toFixed(1) + "px";
  m["--wmOp"] = k(pp, 0.84, 0.92).toFixed(3); m["--wmx"] = (6 - 12 * ease(k(pp, 0.84, 1))).toFixed(2) + "cqw";
  m["--d1y"] = ((1 - ease(k(pp, 0.88, 0.95))) * 60).toFixed(1) + "px"; m["--d1o"] = k(pp, 0.88, 0.93).toFixed(3);
  m["--d2y"] = ((1 - ease(k(pp, 0.9, 0.97))) * -60).toFixed(1) + "px"; m["--d2o"] = k(pp, 0.9, 0.95).toFixed(3);
  m["--skOp"] = (1 - k(pp, 0.8, 0.86)).toFixed(2);
  return m;
}

/** Everything that changes in steps (labels, colours, which card takes clicks). Re-rendered only when it changes. */
function discrete(pp: number, dark: boolean) {
  const C = dark
    ? { g: "#5e8a4a", a: "#e0703f", lab: "#a89a87", ink: "#f7f2e9", on: "#2a211a", off: "#140f0b", ond: "rgba(240,163,122,.4)", offd: "rgba(240,200,160,.1)" }
    : { g: "#4f7a3d", a: "#a3401d", lab: "#6f6558", ink: "#16110d", on: "#f1e8da", off: "#efe8dc", ond: "rgba(196,85,45,.35)", offd: "rgba(22,17,13,.08)" };
  const out: Record<string, any> = {};
  SEGS.forEach((s, i) => { out["pe" + i] = win(pp, s[0], s[1], s[2]) > 0.5 ? "auto" : "none"; });
  const l1 = lp(pp, 1);
  out.chain = [{ n: 126, v: "0x2f40…b13d", vc: C.lab }, { n: 127, v: "0x9b2e…41c0", vc: C.lab }, { n: 128, v: l1 > 0.62 ? "0x4e17…a9c3" : "sealing…", vc: l1 > 0.62 ? C.a : C.lab }];
  out.h1s = l1 > 0.78 ? "Locked, ML-DSA-87 signature verified" : l1 > 0.62 ? "Link #128 locked on chain" : "Writing link #128";
  out.h1d = l1 > 0.62 ? C.g : C.a;
  const l2 = lp(pp, 2);
  const pressed = l2 > 0.48 && l2 < 0.58, done = l2 >= 0.58;
  out.wallet = [{ k: "Method", v: "commit(bytes32)" }, { k: "Commitment", v: "0x6c40…b215" }, { k: "Value", v: "1 QOR" }];
  out.apBg = done ? C.g : C.a; out.apS = pressed ? "0.95" : "1"; out.apG = pressed ? 18 : 0;
  out.apT = done ? "Approved" : "Approve"; out.rejOp = done ? "0.35" : "1";
  out.h2s = done ? "Commitment on chain. Your secret never left this browser." : "Waiting for your signature";
  out.h2d = done ? C.g : C.a;
  const l3 = lp(pp, 3);
  const bl = (i: number, t: number) => { const on = l3 > t; return { bg: i === 2 && on ? C.a : on ? C.on : C.off, bd: on ? C.ond : C.offd, fg: i === 2 && on ? "#f7f2e9" : C.ink }; };
  out.blocks = [
    { l: "Commit", n: "#…905", s: l3 > 0.12 ? "included" : "pending", ...bl(0, 0.12) },
    { l: "+1", n: "#…906", s: l3 > 0.42 ? "mined" : "waiting", ...bl(1, 0.42) },
    { l: "Lock", n: "#…907", s: l3 > 0.72 ? "sealed" : "unknown", ...bl(2, 0.72) },
  ];
  out.h3s = l3 > 0.72 ? "Lock block #…907 sealed the draw" : "Waiting two blocks after your commit";
  out.h3d = l3 > 0.72 ? C.g : C.a;
  const l4 = lp(pp, 4);
  out.inputs = [
    { k: "House value", v: "0x4e17…a9c3", c: "#c39556" },
    { k: "Your secret", v: "0x1f88…07de", c: dark ? "#f6f1e8" : "#ffffff" },
    { k: "Lock block", v: "0xd03a…5e19", c: "#141110" },
  ];
  const full = "0x3f9a2c71e08bd4c21e";
  const nch = Math.round(cl((l4 - 0.38) / 0.4) * full.length);
  out.res = nch < 3 ? "0x……" : full.slice(0, Math.min(nch, 6)) + (nch >= full.length ? "…c21e" : "…");
  out.h4s = l4 > 0.8 ? "One white ball out. Row seven lit." : l4 > 0.38 ? "Hashing the three inputs" : "Inputs arriving";
  out.h4d = l4 > 0.8 ? C.g : C.a;
  out.capHidden = win(pp, 0.69, 0.83, 0.025) > 0.5 ? "false" : "true";
  const l5 = k(pp, 0.92, 1);
  out.checks = ["House chain", "Your secret", "Lock block", "Result hash", "Traits", "Deadlines"].map((t, i) => { const ok = l5 > 0.1 + i * 0.13; return { t, ok: ok ? 1 : 0, bg: ok ? C.a : "transparent", bd: ok ? C.a : C.offd, fg: ok ? C.ink : C.lab }; });
  const active = pp >= 0.86 ? 4 : pp >= 0.53 ? 3 : pp >= 0.39 ? 2 : pp >= 0.24 ? 1 : pp >= 0.08 ? 0 : -1;
  out.active = active;
  out.markStyle = STEPS.map((_, i) => ({ cur: i === active ? "step" : "false", bg: i === active ? C.ink : "transparent", fg: i === active ? (dark ? "#16110d" : "#f7f2e9") : i < active ? C.ink : C.lab }));
  const ev: [string, string, string][] = [["house_locked", "#128 0x4e17…a9c3", "#b48a52"], ["commit_received", "0x6c40…b215", dark ? "#f6f1e8" : "#a89a87"], ["block_sealed", "#…907 0xd03a…5e19", "#16110d"], ["lot_drawn", "#271 legendary", C.a], ["proof_verified", "6 of 6 checks", C.g]];
  out.events = ev.concat(ev).map((x) => ({ k: x[0], v: x[1], c: x[2] }));
  return out;
}

/**
 * The pinned scroll story. The section is pinned for several screens and scroll progress scrubs 144
 * rendered frames of the kleroterion, each shown only once the browser has decoded it off the main thread.
 * Per scroll frame the only work is: read one rect, write a few inline styles, blit one decoded frame.
 * React re-renders only when a label or colour changes (a few dozen times over the whole story).
 */
export const Story = memo(function Story({ mode = "auto", theme = "light", p: pProp = 0.03, h = "900px" }: StoryProps) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const setRoot = useCallback((el: HTMLDivElement | null) => { rootRef.current = el; }, []);
  const dark = theme === "dark";
  const [p, setP] = useState<number | null>(null);
  const [paused, setPaused] = useState(false);
  const kickRef = useRef<() => void>(() => {});
  const cur = useRef(0), tgt = useRef(0), acc = useRef(0), last = useRef<number | null>(null), rm = useRef(false), pausedRef = useRef(false);
  const darkRef = useRef(dark);
  const [initVars] = useState(() => motion(cl(pProp)));
  pausedRef.current = paused;
  darkRef.current = dark;

  useEffect(() => {
    rm.current = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const root = rootRef.current;
    const stage = root?.querySelector("canvas.seq") as HTMLCanvasElement | null;
    const scrub = stage ? new FrameScrubber(stage, FRAME_COUNT, frameUrl) : null;

    // Each moving element's inline style references var(--x). Instead of setting the variables on the
    // root (which restyles the whole story every frame), write the resolved values onto just the
    // declarations that use them, and only when a value changed.
    const targets: { el: HTMLElement; decls: Decl[] }[] = [];
    root?.querySelectorAll<HTMLElement>("[style]").forEach((el) => {
      let decls = TEMPLATES.get(el);
      if (!decls) {
        decls = [];
        for (const part of (el.getAttribute("style") || "").split(";")) {
          const at = part.indexOf(":");
          if (at < 0) continue;
          const prop = part.slice(0, at).trim(), tpl = part.slice(at + 1).trim();
          const keys = [...tpl.matchAll(/var\(--(\w+)\)/g)].map((x) => "--" + x[1]);
          if (keys.length && !prop.startsWith("--")) decls.push({ prop, tpl, keys });
        }
        // Remember the templates: once values are written the attribute no longer holds var(--…).
        TEMPLATES.set(el, decls);
      }
      if (decls.length) targets.push({ el, decls });
    });
    let prev: Record<string, string> = {};
    const paint = (m: Record<string, string>) => {
      for (const t of targets) for (const d of t.decls) {
        if (!d.keys.some((key) => m[key] !== prev[key])) continue;
        t.el.style.setProperty(d.prop, d.tpl.replace(/var\((--\w+)\)/g, (_, key) => m[key] ?? "0"));
      }
      prev = m;
      // Pause the looping scroll cue and the closing ticker while they are faded out.
      const cue = +m["--o0"] > 0.01, end = +m["--o5"] > 0.01;
      if (cue !== (root!.dataset.cue === "1")) { if (cue) root!.dataset.cue = "1"; else delete root!.dataset.cue; }
      if (end !== (root!.dataset.end === "1")) { if (end) root!.dataset.end = "1"; else delete root!.dataset.end; }
    };
    if (mode === "fixed") { const pp = cl(pProp); paint(motion(pp)); scrub?.show(1 + cl(pp / FEND) * (FRAME_COUNT - 1)); return () => scrub?.destroy(); }

    let raf = 0, visible = true, lastKey = "";
    const apply = (pp: number) => {
      paint(motion(pp));
      scrub?.show(1 + cl(pp / FEND) * (FRAME_COUNT - 1));
      const d = discrete(pp, darkRef.current);
      const key = d.active + d.h1s + d.h2s + d.h3s + d.h4s + d.apT + d.res + d.capHidden;
      if (key !== lastKey) { lastKey = key; setP(pp); }
    };
    const measure = () => {
      const host = root?.closest("[data-scrub]") as HTMLElement | null;
      if (host && root) { const r = host.getBoundingClientRect(); const span = r.height - root.offsetHeight; tgt.current = span > 0 ? cl(-r.top / span) : 0; }
    };
    // Lenis already smooths wheel scrolling, so follow it exactly; touch scrolling gets a light ease.
    const follow = () => (rm.current || (window as any).__lenis ? 1 : 0.35);
    const tick = (now: number) => {
      raf = 0;
      if (mode === "scroll") {
        measure();
        const d = tgt.current - cur.current;
        cur.current = Math.abs(d) < 0.0005 ? tgt.current : cur.current + d * follow();
      } else {
        const dt = Math.min(64, now - (last.current ?? now)); last.current = now;
        if (!pausedRef.current && !rm.current) acc.current += dt;
        const cyc = 26000; const t = (acc.current % cyc) / cyc;
        cur.current = rm.current ? 0.03 : Math.min(1, t * 1.1);
      }
      apply(cur.current);
      const moving = mode === "scroll" ? cur.current !== tgt.current : !pausedRef.current && !rm.current;
      if (visible && moving) raf = requestAnimationFrame(tick);
    };
    const kick = () => { if (!raf && visible) { last.current = null; raf = requestAnimationFrame(tick); } };
    const io = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      scrub?.setActive(visible);
      if (visible) kick();
    }, { rootMargin: "120px" });
    if (root) io.observe(root);
    const onResize = () => { scrub?.fit(); kick(); };
    const ro = stage && typeof ResizeObserver !== "undefined" ? new ResizeObserver(onResize) : null;
    if (stage && ro) ro.observe(stage);
    window.addEventListener("scroll", kick, { passive: true });
    window.addEventListener("resize", onResize);
    const onTheme = () => {
      darkRef.current = document.documentElement.dataset.theme === "dark";
      lastKey = "";
      apply(cur.current);
      kick();
    };
    window.addEventListener(THEME_EVENT, onTheme);
    kickRef.current = kick;
    kick();
    return () => { cancelAnimationFrame(raf); io.disconnect(); ro?.disconnect(); window.removeEventListener("scroll", kick); window.removeEventListener("resize", onResize); window.removeEventListener(THEME_EVENT, onTheme); scrub?.destroy(); };
  }, [mode, pProp]);

  const jump = (to: number | "past") => {
    if (mode === "scroll") {
      const root = rootRef.current; const host = root?.closest("[data-scrub]") as HTMLElement | null;
      if (!host || !root) return;
      const r = host.getBoundingClientRect(); const span = r.height - root.offsetHeight;
      const y = to === "past" ? window.scrollY + r.bottom : window.scrollY + r.top + span * to;
      const lenis = (window as any).__lenis;
      if (lenis && !rm.current) lenis.scrollTo(y, { duration: 1.4 });
      else window.scrollTo({ top: y, behavior: rm.current ? "auto" : "smooth" });
    } else if (mode === "auto" && to !== "past") {
      acc.current = (to / 1.1) * 26000; cur.current = to; setP(to); kickRef.current();
    }
  };

  const pp = mode === "fixed" || p == null ? cl(pProp) : p;
  const out: Record<string, any> = { ...discrete(pp, dark), setRoot, h, frame: frameUrl(1), theme: dark ? "dark" : "light", vars: initVars };
  out.alt = "A marble allotment machine with rows of bronze tickets and a bronze tube with a funnel.";
  out.veinOp = dark ? "0" : "1";
  out.marks = STEPS.map((s, i) => ({ n: s[0], t: s[1], go: () => jump(s[2]), ...out.markStyle[i] }));
  out.auto = mode === "auto";
  out.playing = !paused; out.paused = paused; out.playLabel = paused ? "Play the story" : "Pause the story";
  out.togglePlay = () => { pausedRef.current = !paused; setPaused((x) => !x); kickRef.current(); };
  out.canSkip = mode === "scroll"; out.skip = () => jump("past");
  out.live = out.active < 0 ? "Introduction" : "Step " + STEPS[out.active][0] + ", " + STEPS[out.active][1];
  return <StoryView v={out} />;
});
