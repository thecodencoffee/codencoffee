import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';

interface HomeCursorBuilderProps {
  rootRef: React.RefObject<HTMLDivElement | null>;
  reposCount: number;
  initialPointer?: { x: number; y: number } | null;
  onComplete: () => void;
}

type TargetKind =
  | 'horizon'
  | 'svg-logo'
  | 'text-writer'
  | 'text-clip'
  | 'box'
  | 'portrait';

interface BuildTarget {
  el: HTMLElement;
  kind: TargetKind;
  label: string;
  docTop: number;
  docLeft: number;
  width: number;
  height: number;
  startP: number;
  endP: number;
  primaryCursor: number;
  secondaryCursor: number;
  completed: boolean;
  // For true character-by-character multi-line text writing (e.g. About Me, headings, paragraphs)
  fullText?: string;
  writtenSpan?: HTMLSpanElement;
  caretSpan?: HTMLSpanElement;
  unwrittenSpan?: HTMLSpanElement;
  preparedForWriting?: boolean;
}

interface VirtualCursor {
  id: number;
  x: number;
  y: number;
  targetX: number;
  targetY: number;
  angleOffset: number;
  radiusOffset: number;
  spawnDelay: number;
  activeLabel: string;
  isWorking: boolean;
}

const CURSOR_COUNT = 18;

/**
 * Full-page multi-cursor scratch builder for initial entry / refresh on any page.
 * 1. Holds a 100% blank black page (#020202) and waits until the user's cursor is inside the web viewport.
 * 2. As soon as the user's cursor is inside the website, takes all 18 duplicated cursors directly out from inside the user's cursor.
 * 3. Rebuilds every SVG, horizon arc, card, portrait silhouette, and writes every heading & paragraph (including About Me)
 *    character-by-character while keeping the active section centered via smooth auto-scroll down to the footer.
 * 4. Once finished at the footer, pulls all 18 duplicated cursors back inside the user's live cursor and guarantees
 *    all DOM elements (including async-loaded Featured Projects and Recently Updated Repositories) are 100% restored.
 */
export const HomeCursorBuilder: React.FC<HomeCursorBuilderProps> = ({
  rootRef,
  reposCount,
  initialPointer = null,
  onComplete,
}) => {
  const hasInitialPointer = Boolean(
    initialPointer &&
      initialPointer.x >= 0 &&
      initialPointer.y >= 0 &&
      typeof window !== 'undefined' &&
      initialPointer.x <= window.innerWidth &&
      initialPointer.y <= window.innerHeight
  );

  const [waitingForCursorInside, setWaitingForCursorInside] = useState<boolean>(
    !hasInitialPointer
  );
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const sensorGridRef = useRef<HTMLDivElement | null>(null);

  const pointerPosRef = useRef<{ x: number; y: number; isInside: boolean }>({
    x: hasInitialPointer && initialPointer ? initialPointer.x : 0,
    y: hasInitialPointer && initialPointer ? initialPointer.y : 0,
    isInside: hasInitialPointer,
  });

  const targetsRef = useRef<BuildTarget[]>([]);
  const dividerElsRef = useRef<
    { el: HTMLElement; docTop: number; startP: number }[]
  >([]);
  const touchedElsRef = useRef<Set<HTMLElement>>(new Set());
  const touchedDividersRef = useRef<Set<HTMLElement>>(new Set());

  const scannedDomVersionRef = useRef<number>(0);
  const domVersionRef = useRef<number>(0);
  const isInternalTextMutationRef = useRef<boolean>(false);

  // Restore a text-writer element back to its clean plain text node
  const restoreTextTarget = (t: BuildTarget) => {
    if (t.preparedForWriting && typeof t.fullText === 'string') {
      isInternalTextMutationRef.current = true;
      t.el.textContent = t.fullText;
      isInternalTextMutationRef.current = false;
      t.preparedForWriting = false;
      t.writtenSpan = undefined;
      t.caretSpan = undefined;
      t.unwrittenSpan = undefined;
    }
  };

  // Guaranteed complete DOM cleanup so no card or text node can ever stay hidden
  const restoreAllElements = () => {
    targetsRef.current.forEach((t) => {
      restoreTextTarget(t);
      t.el.style.opacity = '';
      t.el.style.clipPath = '';
      t.el.style.transition = '';
      t.el.removeAttribute('data-cb-managed');
    });
    touchedElsRef.current.forEach((el) => {
      el.style.opacity = '';
      el.style.clipPath = '';
      el.style.transition = '';
      el.removeAttribute('data-cb-managed');
    });
    touchedElsRef.current.clear();

    dividerElsRef.current.forEach((d) => {
      d.el.style.borderColor = '';
    });
    touchedDividersRef.current.forEach((el) => {
      el.style.borderColor = '';
    });
    touchedDividersRef.current.clear();

    const rootEl = rootRef.current;
    if (rootEl) {
      rootEl
        .querySelectorAll<HTMLElement>('[data-cb-managed="1"]')
        .forEach((el) => {
          el.style.opacity = '';
          el.style.clipPath = '';
          el.style.transition = '';
          el.removeAttribute('data-cb-managed');
        });
    }
  };

  // Signal post-commit DOM update whenever async GitHub repos arrive
  useEffect(() => {
    domVersionRef.current += 1;
  }, [reposCount]);

  // Track user's live cursor position and detect the exact moment the cursor is inside the web viewport
  useEffect(() => {
    const markCursorInside = (x: number, y: number) => {
      if (
        x >= 0 &&
        y >= 0 &&
        x <= window.innerWidth &&
        y <= window.innerHeight
      ) {
        pointerPosRef.current = { x, y, isInside: true };
        setWaitingForCursorInside(false);
      }
    };

    const handlePointer = (e: MouseEvent | PointerEvent) => {
      if (e.clientX > 0 || e.clientY > 0) {
        markCursorInside(e.clientX, e.clientY);
      }
    };

    const handleTouch = (e: TouchEvent) => {
      if (e.touches && e.touches.length > 0) {
        markCursorInside(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    window.addEventListener('pointermove', handlePointer, { passive: true });
    window.addEventListener('mousemove', handlePointer, { passive: true });
    window.addEventListener('mouseenter', handlePointer, { passive: true });
    window.addEventListener('pointerdown', handlePointer, { passive: true });
    window.addEventListener('touchstart', handleTouch, { passive: true });

    // Poll stationary `:hover` on the sensor grid in case the user refreshed with their cursor already resting inside the page
    const hoverPollId = window.setInterval(() => {
      if (pointerPosRef.current.isInside) {
        window.clearInterval(hoverPollId);
        return;
      }
      if (sensorGridRef.current) {
        const hoveredCell =
          sensorGridRef.current.querySelector<HTMLElement>('[data-cell]:hover');
        if (hoveredCell) {
          const r = hoveredCell.getBoundingClientRect();
          markCursorInside(r.left + r.width * 0.5, r.top + r.height * 0.5);
          window.clearInterval(hoverPollId);
        }
      }
    }, 40);

    return () => {
      window.clearInterval(hoverPollId);
      window.removeEventListener('pointermove', handlePointer);
      window.removeEventListener('mousemove', handlePointer);
      window.removeEventListener('mouseenter', handlePointer);
      window.removeEventListener('pointerdown', handlePointer);
      window.removeEventListener('touchstart', handleTouch);
    };
  }, []);

  // Prepare all buildable DOM targets and keep them hidden (opacity: 0) while waiting for cursor and during build
  const scanAndPrepareTargets = (currentGlobalP: number) => {
    const rootEl = rootRef.current;
    if (!rootEl) return;

    // Sync DOM version snapshot so we only re-scan after actual post-commit DOM changes
    scannedDomVersionRef.current = domVersionRef.current;

    // If we are already near the end of the build or in outro, never hide late-arriving dynamic cards
    if (currentGlobalP >= 0.85) {
      return;
    }

    const scrollY = window.scrollY || 0;
    const docHeight = Math.max(
      document.documentElement.scrollHeight,
      document.body.scrollHeight,
      window.innerHeight + 100
    );

    // 1. Hide only top-level section/footer horizontal divider lines (never borders inside cards)
    const dividerCandidates = rootEl.querySelectorAll<HTMLElement>(
      'main section, footer, footer > div > div[class*="border-t"]'
    );
    const dividers: { el: HTMLElement; docTop: number; startP: number }[] = [];
    dividerCandidates.forEach((el) => {
      const rect = el.getBoundingClientRect();
      const docTop = rect.top + scrollY;
      const normY = Math.max(
        0,
        Math.min(1, docTop / Math.max(1, docHeight - 150))
      );
      const startP = 0.04 + normY * 0.84;
      if (currentGlobalP < startP) {
        el.style.borderColor = 'transparent';
        touchedDividersRef.current.add(el);
      } else {
        el.style.borderColor = '';
      }
      dividers.push({ el, docTop, startP });
    });
    dividerElsRef.current = dividers;

    // 2. Collect clean visual build targets across Home, Discovery, Projects, Social, Header, and Footer
    const selector = [
      'header > button',
      'header nav button',
      'header a',
      '.messy-white-flow-root',
      '.scroll-drawn-face-root',
      '.social-dot-orb-root',
      'main .rounded-2xl',
      'main .rounded-3xl',
      'main .rounded-full[class*="bg-[#0"]',
      'main section > div.text-xs',
      'main h1',
      'main h2',
      'main h3',
      'main h4',
      'main p',
      'main li',
      'main button',
      'main a',
      'footer button',
      'footer p',
      'footer a',
      'footer [class*="text-xs"]',
    ].join(', ');

    const rawNodes = Array.from(rootEl.querySelectorAll<HTMLElement>(selector));
    const existingMap = new Map<HTMLElement, BuildTarget>();
    targetsRef.current.forEach((t) => {
      existingMap.set(t.el, t);
    });

    const allElements: HTMLElement[] = [];
    const seen = new Set<HTMLElement>();

    rawNodes.forEach((node) => {
      if (seen.has(node)) return;
      const rect = node.getBoundingClientRect();
      if (rect.width < 4 || rect.height < 1) return;
      if (node.closest('.sm\\:hidden.fixed')) return;
      seen.add(node);
      allElements.push(node);
    });

    // Sort strictly by vertical document position, guaranteeing parent containers ALWAYS precede descendants
    const sorted = allElements.map((el) => {
      const rect = el.getBoundingClientRect();
      const docTop = rect.top + scrollY;
      const docLeft = rect.left;
      const classStr = typeof el.className === 'string' ? el.className : '';
      const isCard =
        (el.classList.contains('rounded-2xl') ||
          el.classList.contains('rounded-3xl') ||
          classStr.includes('bg-[#0')) &&
        !el.classList.contains('scroll-drawn-face-root') &&
        !el.classList.contains('social-dot-orb-root');
      const isHorizon = el.classList.contains('messy-white-flow-root');
      return {
        el,
        rect,
        docTop: isHorizon ? 30 : isCard ? docTop - 12 : docTop,
        docLeft,
      };
    });

    sorted.sort((a, b) => {
      if (Math.abs(a.docTop - b.docTop) > 18) {
        return a.docTop - b.docTop;
      }
      return a.docLeft - b.docLeft;
    });

    // Find the lowest document Y already reached by active/completed elements (for mid-build async arrivals)
    let activeWaveDocY = 0;
    if (currentGlobalP > 0) {
      targetsRef.current.forEach((t) => {
        if (
          (t.completed || currentGlobalP >= t.startP) &&
          t.kind !== 'horizon' &&
          t.el.isConnected
        ) {
          const r = t.el.getBoundingClientRect();
          const y = r.top + scrollY;
          if (y > activeWaveDocY) activeWaveDocY = y;
        }
      });
    }

    // Separate locked (already completed or currently drawing) targets from unstarted/new targets
    const lockedTargets: BuildTarget[] = [];
    const pendingItems: {
      el: HTMLElement;
      rect: DOMRect;
      docTop: number;
      docLeft: number;
      prev?: BuildTarget;
      isLateAboveWave: boolean;
    }[] = [];

    sorted.forEach((item) => {
      const prev = existingMap.get(item.el);
      if (
        prev &&
        currentGlobalP > 0 &&
        (prev.completed || currentGlobalP >= prev.startP)
      ) {
        lockedTargets.push(prev);
        return;
      }
      const isLateAboveWave =
        !prev &&
        currentGlobalP > 0.04 &&
        activeWaveDocY > 0 &&
        item.docTop < activeWaveDocY - 40;
      pendingItems.push({ ...item, prev, isLateAboveWave });
    });

    const regularPending = pendingItems.filter((p) => !p.isLateAboveWave);
    const regularCount = Math.max(1, regularPending.length);
    let regularCursor = 0;

    const windowStart =
      currentGlobalP > 0 ? Math.min(0.86, currentGlobalP + 0.01) : 0.02;
    const windowSpan = Math.max(0.04, 0.89 - windowStart);

    const newTargets: BuildTarget[] = [...lockedTargets];

    pendingItems.forEach((item, listIdx) => {
      const { el, rect, docTop, docLeft, prev, isLateAboveWave } = item;

      const classStr = typeof el.className === 'string' ? el.className : '';
      const isPureTextNode =
        (el.tagName === 'H1' ||
          el.tagName === 'H2' ||
          el.tagName === 'H3' ||
          el.tagName === 'H4' ||
          el.tagName === 'P' ||
          el.tagName === 'LI') &&
        el.childElementCount === 0 &&
        (el.textContent || '').trim().length > 0;

      let kind: TargetKind = prev ? prev.kind : 'text-clip';
      let label = prev ? prev.label : '<text/>';

      if (!prev) {
        if (el.classList.contains('messy-white-flow-root')) {
          kind = 'horizon';
          label = '<svg:horizon/>';
        } else if (
          el.classList.contains('scroll-drawn-face-root') ||
          el.classList.contains('social-dot-orb-root')
        ) {
          kind = 'portrait';
          label = el.classList.contains('social-dot-orb-root')
            ? '<canvas:orb/>'
            : '<canvas:face/>';
        } else if (
          el.closest('header') &&
          (el.querySelector('svg') || el.tagName === 'A')
        ) {
          kind = 'svg-logo';
          label = '<svg:logo/>';
        } else if (
          el.classList.contains('rounded-2xl') ||
          el.classList.contains('rounded-3xl') ||
          classStr.includes('bg-[#0') ||
          el.tagName === 'BUTTON' ||
          el.tagName === 'A'
        ) {
          kind = 'box';
          label =
            el.tagName === 'BUTTON' || el.tagName === 'A'
              ? '<button/>'
              : '<card:ui/>';
        } else if (isPureTextNode) {
          kind = 'text-writer';
          label =
            el.tagName === 'P' || el.tagName === 'LI'
              ? 'write:text'
              : `<${el.tagName.toLowerCase()}/>`;
        } else if (
          el.tagName === 'H1' ||
          el.tagName === 'H2' ||
          el.tagName === 'H3' ||
          el.tagName === 'H4'
        ) {
          kind = 'text-clip';
          label = `<${el.tagName.toLowerCase()}/>`;
        }
      }

      let startP: number;
      if (isLateAboveWave) {
        // Newly mounted cards in a section the wave just passed: draw immediately so they appear right away
        startP = Math.min(0.89, currentGlobalP + 0.004);
      } else {
        const seqFraction =
          regularCount > 1 ? regularCursor / (regularCount - 1) : 0;
        regularCursor += 1;
        startP = Math.min(0.90, windowStart + seqFraction * windowSpan);
      }

      const duration =
        kind === 'horizon'
          ? 0.08
          : kind === 'portrait'
          ? 0.075
          : kind === 'text-writer'
          ? 0.055
          : kind === 'box'
          ? 0.05
          : 0.045;
      const endP = Math.min(0.96, startP + duration);

      // Disable CSS transitions (e.g. Tailwind transition-all on Featured Projects cards) while cursor-drawing
      // so browsers like Firefox never stall opacity or clip-path frames during 60fps reveals.
      el.style.transition = 'none';
      el.style.opacity = '0';
      el.style.clipPath = '';
      el.setAttribute('data-cb-managed', '1');
      touchedElsRef.current.add(el);

      newTargets.push({
        el,
        kind,
        label,
        docTop,
        docLeft,
        width: rect.width,
        height: rect.height,
        startP,
        endP,
        primaryCursor: prev ? prev.primaryCursor : listIdx % CURSOR_COUNT,
        secondaryCursor: prev
          ? prev.secondaryCursor
          : (listIdx * 3 + 7) % CURSOR_COUNT,
        completed: false,
        fullText: prev
          ? prev.fullText
          : isPureTextNode
          ? el.textContent || ''
          : undefined,
      });
    });

    // Enforce strict invariant: every descendant target starts AFTER its ancestor card target
    for (let i = 0; i < newTargets.length; i++) {
      const child = newTargets[i];
      if (child.completed) continue;
      for (let j = 0; j < newTargets.length; j++) {
        if (i === j) continue;
        const parent = newTargets[j];
        if (!parent.completed && parent.el.contains(child.el)) {
          if (child.startP < parent.startP + 0.012) {
            child.startP = Math.min(0.91, parent.startP + 0.012);
            child.endP = Math.min(0.96, Math.max(child.endP, child.startP + 0.04));
          }
        }
      }
    }

    targetsRef.current = newTargets;
  };

  // Hide all elements synchronously before first paint so there is zero flash before cursors build the page,
  // and guarantee complete cleanup if the component unmounts early.
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
    scanAndPrepareTargets(0);
    return () => {
      restoreAllElements();
    };
  }, []);

  // Start the multi-cursor duplication & scratch-build ONLY once the user's cursor is inside the web viewport
  useEffect(() => {
    if (waitingForCursorInside) return;

    const root = rootRef.current;
    const canvas = canvasRef.current;
    if (!root || !canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let isCancelled = false;
    let rafId: number | null = null;

    // Observe any dynamically mounted cards inside <main> (e.g. Featured Projects & Recently Updated)
    const mainEl = root.querySelector('main');
    const observer =
      mainEl && typeof MutationObserver !== 'undefined'
        ? new MutationObserver((mutations) => {
            if (isInternalTextMutationRef.current) return;
            for (const m of mutations) {
              if (m.addedNodes && m.addedNodes.length > 0) {
                for (let i = 0; i < m.addedNodes.length; i++) {
                  const n = m.addedNodes[i];
                  if (n instanceof HTMLElement) {
                    domVersionRef.current += 1;
                    return;
                  }
                }
              }
            }
          })
        : null;
    if (observer && mainEl) {
      observer.observe(mainEl, { childList: true, subtree: true });
    }

    // Re-scan once right before starting in case GitHub repos resolved while waiting for cursor
    window.scrollTo(0, 0);
    scanAndPrepareTargets(0);

    const initialOriginX = pointerPosRef.current.x;
    const initialOriginY = pointerPosRef.current.y;

    // Initialize all 18 duplicated cursors inside the user's cursor coordinate
    const cursors: VirtualCursor[] = Array.from(
      { length: CURSOR_COUNT },
      (_, i) => {
        const angle = (i / CURSOR_COUNT) * Math.PI * 2;
        const ringRadius = 52 + (i % 3) * 36;
        return {
          id: i,
          x: initialOriginX,
          y: initialOriginY,
          targetX: initialOriginX + Math.cos(angle) * ringRadius,
          targetY: initialOriginY + Math.sin(angle) * ringRadius,
          angleOffset: angle,
          radiusOffset: ringRadius,
          spawnDelay: (i / CURSOR_COUNT) * 0.48,
          activeLabel: `cursor_${String(i + 1).padStart(2, '0')}`,
          isWorking: false,
        };
      }
    );

    const SPLIT_DURATION_MS = 780;
    const BUILD_DURATION_MS = 10200;
    const OUTRO_DURATION_MS = 1050;
    const startTime = performance.now();
    let currentScrollY = 0;

    const drawCursorArrow = (
      cCtx: CanvasRenderingContext2D,
      x: number,
      y: number,
      label: string,
      isWorking: boolean,
      alpha: number,
      scale = 1
    ) => {
      if (alpha <= 0.01 || scale <= 0.02) return;
      cCtx.save();
      cCtx.globalAlpha = alpha;
      cCtx.translate(x, y);
      cCtx.scale(scale, scale);

      if (isWorking) {
        cCtx.shadowColor = 'rgba(255, 255, 255, 0.85)';
        cCtx.shadowBlur = 10;
      }

      // Crisp classic arrow pointer path
      cCtx.beginPath();
      cCtx.moveTo(0, 0);
      cCtx.lineTo(0, 15.5);
      cCtx.lineTo(4.2, 11.8);
      cCtx.lineTo(7.4, 18.2);
      cCtx.lineTo(9.8, 17.0);
      cCtx.lineTo(6.6, 10.6);
      cCtx.lineTo(12.2, 10.6);
      cCtx.closePath();

      cCtx.fillStyle = '#FFFFFF';
      cCtx.fill();
      cCtx.shadowBlur = 0;
      cCtx.lineWidth = 1.2;
      cCtx.strokeStyle = '#020202';
      cCtx.stroke();

      if (label && scale > 0.75) {
        cCtx.font = '600 9px "JetBrains Mono", monospace';
        const textW = cCtx.measureText(label).width;
        const pillX = 13;
        const pillY = 10;
        cCtx.fillStyle = isWorking
          ? 'rgba(255, 255, 255, 0.94)'
          : 'rgba(14, 14, 14, 0.85)';
        cCtx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
        cCtx.lineWidth = 1;
        cCtx.beginPath();
        cCtx.roundRect(pillX, pillY, textW + 8, 14, 7);
        cCtx.fill();
        cCtx.stroke();

        cCtx.fillStyle = isWorking ? '#020202' : 'rgba(255, 255, 255, 0.85)';
        cCtx.fillText(label, pillX + 4, pillY + 10);
      }

      cCtx.restore();
    };

    const animate = (now: number) => {
      if (isCancelled) return;

      const elapsed = now - startTime;
      const dpr = window.devicePixelRatio || 1;
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      if (canvas.width !== vw * dpr || canvas.height !== vh * dpr) {
        canvas.width = vw * dpr;
        canvas.height = vh * dpr;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, vw, vh);

      const liveUserX = pointerPosRef.current.x;
      const liveUserY = pointerPosRef.current.y;

      // Phase 1: Take all 18 duplicated cursors directly out from INSIDE the user's live cursor
      if (elapsed <= SPLIT_DURATION_MS) {
        // Keep newly loaded GitHub repos hidden cleanly during Phase 1 so they don't flash before Phase 2
        if (scannedDomVersionRef.current !== domVersionRef.current) {
          scanAndPrepareTargets(0);
        }

        const splitT = Math.max(0, Math.min(1, elapsed / SPLIT_DURATION_MS));

        ctx.save();
        ctx.strokeStyle = `rgba(255, 255, 255, ${(1 - splitT * 0.7) * 0.75})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(liveUserX, liveUserY, 6 + splitT * 52, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        cursors.forEach((c) => {
          const localSpawn = Math.max(
            0,
            Math.min(1, (splitT - c.spawnDelay) / (1 - c.spawnDelay))
          );
          const easeOut = 1 - Math.pow(1 - localSpawn, 3);

          c.x = liveUserX + Math.cos(c.angleOffset) * c.radiusOffset * easeOut;
          c.y = liveUserY + Math.sin(c.angleOffset) * c.radiusOffset * easeOut;

          const cursorScale = 0.12 + easeOut * 0.88;

          if (localSpawn > 0.01) {
            ctx.save();
            ctx.strokeStyle = `rgba(255, 255, 255, ${((1 - localSpawn * 0.65) * 0.4).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 3]);
            ctx.beginPath();
            ctx.moveTo(liveUserX, liveUserY);
            ctx.lineTo(c.x, c.y);
            ctx.stroke();
            ctx.restore();

            drawCursorArrow(
              ctx,
              c.x,
              c.y,
              c.activeLabel,
              true,
              Math.min(1, localSpawn * 2.5),
              cursorScale
            );
          }
        });

        ctx.restore();
        rafId = requestAnimationFrame(animate);
        return;
      }

      // Phase 2: Full-Page From-Scratch Construction + Camera Auto-Scroll Synchronized with Active Elements
      const buildElapsed = elapsed - SPLIT_DURATION_MS;
      const globalP = Math.max(
        0,
        Math.min(1, buildElapsed / BUILD_DURATION_MS)
      );

      if (scannedDomVersionRef.current !== domVersionRef.current) {
        scanAndPrepareTargets(globalP);
      }

      // Reveal horizontal section/footer divider borders when globalP reaches their startP
      dividerElsRef.current.forEach((div) => {
        if (globalP >= div.startP) {
          div.el.style.borderColor = '';
        }
      });

      cursors.forEach((c) => {
        c.isWorking = false;
      });

      const targets = targetsRef.current;
      let activeDocYSum = 0;
      let activeDocYCount = 0;

      for (let i = 0; i < targets.length; i++) {
        const t = targets[i];

        if (globalP < t.startP) {
          continue;
        }

        if (globalP >= t.endP) {
          if (!t.completed) {
            t.completed = true;
            restoreTextTarget(t);
            t.el.style.opacity = '';
            t.el.style.clipPath = '';
            t.el.style.transition = '';
            t.el.removeAttribute('data-cb-managed');
          }
          continue;
        }

        // Element is actively being constructed right now
        const denom = Math.max(0.001, t.endP - t.startP);
        const localP = Math.max(0, Math.min(1, (globalP - t.startP) / denom));
        const easeLocal = 1 - Math.pow(1 - localP, 2.0);
        const rect = t.el.getBoundingClientRect();

        // Accumulate active element document Y so auto-scroll keeps the active writing wave right in front of the user
        if (t.kind !== 'horizon') {
          activeDocYSum += rect.top + (window.scrollY || 0) + rect.height * 0.5;
          activeDocYCount += 1;
        }

        // Ensure no managed ancestor card is stuck at opacity: 0 while its child is drawing
        let ancestor = t.el.parentElement;
        while (ancestor && ancestor !== root) {
          if (ancestor.style.opacity === '0') {
            ancestor.style.transition = 'none';
            ancestor.style.opacity = '1';
          }
          ancestor = ancestor.parentElement;
        }

        t.el.style.transition = 'none';
        t.el.style.opacity = '1';

        const c1 = cursors[t.primaryCursor];
        const c2 = cursors[t.secondaryCursor];

        if (t.kind === 'horizon') {
          const rightClip = Math.max(0, 100 - easeLocal * 100);
          t.el.style.clipPath = `inset(0 ${rightClip.toFixed(1)}% 0 0)`;

          const arcX = vw * easeLocal;
          const normX = (arcX - vw * 0.5) / (vw * 0.55);
          const arcY = 140 + normX * normX * 220;

          c1.targetX = arcX;
          c1.targetY = arcY;
          c1.activeLabel = '<svg:arc/>';
          c1.isWorking = true;

          c2.targetX = vw - arcX;
          c2.targetY = arcY;
          c2.activeLabel = 'stroke:#FFF';
          c2.isWorking = true;

          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.75)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(arcX, arcY, 8, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        } else if (t.kind === 'text-writer' && t.fullText) {
          // True character-by-character live writing for About Me and all pure text headings & paragraphs
          if (!t.preparedForWriting) {
            t.preparedForWriting = true;
            isInternalTextMutationRef.current = true;
            t.el.textContent = '';
            const wSpan = document.createElement('span');
            const cSpan = document.createElement('span');
            cSpan.style.display = 'inline-block';
            cSpan.style.width = '0px';
            cSpan.style.height = '1em';
            const uSpan = document.createElement('span');
            uSpan.style.opacity = '0';
            uSpan.textContent = t.fullText;

            t.el.appendChild(wSpan);
            t.el.appendChild(cSpan);
            t.el.appendChild(uSpan);
            isInternalTextMutationRef.current = false;

            t.writtenSpan = wSpan;
            t.caretSpan = cSpan;
            t.unwrittenSpan = uSpan;
          }

          const charCount = Math.max(
            1,
            Math.min(
              t.fullText.length,
              Math.ceil(easeLocal * t.fullText.length)
            )
          );
          if (t.writtenSpan && t.unwrittenSpan) {
            isInternalTextMutationRef.current = true;
            t.writtenSpan.textContent = t.fullText.slice(0, charCount);
            t.unwrittenSpan.textContent = t.fullText.slice(charCount);
            isInternalTextMutationRef.current = false;
          }

          const caretRect = t.caretSpan
            ? t.caretSpan.getBoundingClientRect()
            : rect;
          const tipX =
            caretRect.left > 0
              ? caretRect.left
              : rect.left + rect.width * easeLocal;
          const tipY =
            caretRect.top > 0
              ? caretRect.top + Math.max(8, caretRect.height * 0.55)
              : rect.top + rect.height * 0.55;

          c1.targetX = Math.max(12, Math.min(vw - 20, tipX));
          c1.targetY = Math.max(12, Math.min(vh - 20, tipY));
          c1.activeLabel = t.label;
          c1.isWorking = true;

          if (tipY >= -20 && tipY <= vh + 20) {
            ctx.save();
            ctx.fillStyle = '#FFFFFF';
            ctx.shadowColor = 'rgba(255, 255, 255, 0.9)';
            ctx.shadowBlur = 8;
            ctx.fillRect(tipX, tipY - 8, 2, 15);
            ctx.restore();
          }
        } else if (t.kind === 'text-clip' || t.kind === 'svg-logo') {
          const rightClip = Math.max(0, 100 - easeLocal * 100);
          t.el.style.clipPath = `inset(0 ${rightClip.toFixed(1)}% 0 0)`;

          const tipX = rect.left + rect.width * easeLocal;
          const tipY = rect.top + rect.height * 0.55;

          c1.targetX = Math.max(12, Math.min(vw - 20, tipX));
          c1.targetY = Math.max(12, Math.min(vh - 20, tipY));
          c1.activeLabel = t.label;
          c1.isWorking = true;

          if (rect.top >= -40 && rect.bottom <= vh + 40) {
            ctx.save();
            ctx.fillStyle = '#FFFFFF';
            ctx.fillRect(
              tipX,
              rect.top + 2,
              2,
              Math.max(10, rect.height - 4)
            );
            ctx.restore();
          }
        } else {
          // Box / Card / Button / Portrait: Two cursors drag out a live white blueprint wireframe
          const clipX = Math.max(0, 100 - easeLocal * 100);
          const clipY = Math.max(0, 100 - easeLocal * 100);
          t.el.style.clipPath = `inset(0 ${clipX.toFixed(1)}% ${clipY.toFixed(1)}% 0)`;

          const dragW = rect.width * easeLocal;
          const dragH = rect.height * easeLocal;
          const cornerX = rect.left + dragW;
          const cornerY = rect.top + dragH;

          c1.targetX = Math.max(12, Math.min(vw - 20, cornerX));
          c1.targetY = Math.max(12, Math.min(vh - 20, cornerY));
          c1.activeLabel = t.label;
          c1.isWorking = true;

          c2.targetX = Math.max(
            12,
            Math.min(vw - 20, rect.left + dragW * 0.25)
          );
          c2.targetY = Math.max(12, Math.min(vh - 20, rect.top));
          c2.activeLabel = `${Math.round(dragW)}×${Math.round(dragH)}`;
          c2.isWorking = true;

          if (rect.top >= -100 && rect.bottom <= vh + 100) {
            ctx.save();
            ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 3]);
            ctx.strokeRect(rect.left, rect.top, dragW, dragH);
            ctx.setLineDash([]);

            const corners = [
              [rect.left, rect.top],
              [cornerX, rect.top],
              [rect.left, cornerY],
              [cornerX, cornerY],
            ];
            ctx.strokeStyle = '#FFFFFF';
            corners.forEach(([cx, cy]) => {
              ctx.beginPath();
              ctx.moveTo(cx - 4, cy);
              ctx.lineTo(cx + 4, cy);
              ctx.moveTo(cx, cy - 4);
              ctx.lineTo(cx, cy + 4);
              ctx.stroke();
            });
            ctx.restore();
          }
        }
      }

      // Synchronized Camera Auto-Scroll: keeps the active build wave centered in front of the user
      const docHeight = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );
      const maxScroll = Math.max(0, docHeight - vh);
      let idealScrollY = currentScrollY;

      if (globalP >= 0.94) {
        idealScrollY = maxScroll;
      } else if (activeDocYCount > 0 && globalP > 0.11) {
        const avgActiveDocY = activeDocYSum / activeDocYCount;
        idealScrollY = Math.max(
          currentScrollY,
          Math.min(maxScroll, avgActiveDocY - vh * 0.48)
        );
      }

      if (Math.abs(idealScrollY - currentScrollY) > 0.5) {
        currentScrollY += (idealScrollY - currentScrollY) * 0.085;
        window.scrollTo(0, currentScrollY);
      }

      const isOutro = buildElapsed > BUILD_DURATION_MS;
      const returnT = isOutro
        ? Math.max(
            0,
            Math.min(1, (buildElapsed - BUILD_DURATION_MS) / OUTRO_DURATION_MS)
          )
        : 0;

      if (isOutro) {
        // Phase 3: All 18 duplicated cursors fly directly back inside the user's live cursor
        const easeReturn = returnT * returnT * (3 - 2 * returnT);
        const pullRate = 0.16 + easeReturn * 0.78;

        cursors.forEach((c) => {
          c.targetX = liveUserX;
          c.targetY = liveUserY;
          c.activeLabel = '';
          c.isWorking = true;
          c.x += (liveUserX - c.x) * pullRate;
          c.y += (liveUserY - c.y) * pullRate;
        });

        ctx.save();
        const ringAlpha = Math.sin(returnT * Math.PI) * 0.8;
        ctx.strokeStyle = `rgba(255, 255, 255, ${ringAlpha.toFixed(3)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(
          liveUserX,
          liveUserY,
          Math.max(2, (1 - easeReturn) * 64),
          0,
          Math.PI * 2
        );
        ctx.stroke();

        ctx.setLineDash([3, 3]);
        ctx.lineWidth = 1;
        ctx.strokeStyle = `rgba(255, 255, 255, ${((1 - returnT) * 0.4).toFixed(3)})`;
        cursors.forEach((c) => {
          ctx.beginPath();
          ctx.moveTo(c.x, c.y);
          ctx.lineTo(liveUserX, liveUserY);
          ctx.stroke();
        });
        ctx.restore();
      } else {
        cursors.forEach((c, idx) => {
          if (!c.isWorking) {
            const waveX =
              vw * 0.5 + Math.cos(elapsed * 0.0022 + idx * 0.95) * (vw * 0.38);
            const waveY =
              vh * 0.48 + Math.sin(elapsed * 0.0028 + idx * 1.15) * (vh * 0.32);
            c.targetX = waveX;
            c.targetY = waveY;
            c.activeLabel = `builder_${String(idx + 1).padStart(2, '0')}`;
          }

          const lerpRate = c.isWorking ? 0.32 : 0.09;
          c.x += (c.targetX - c.x) * lerpRate;
          c.y += (c.targetY - c.y) * lerpRate;
        });
      }

      const outroAlpha = !isOutro
        ? 1
        : returnT < 0.85
        ? 1
        : Math.max(0, (1 - returnT) / 0.15);
      const outroScale = !isOutro ? 1 : Math.max(0.12, 1 - returnT * 0.88);

      if (!isOutro) {
        ctx.save();
        for (let i = 0; i < cursors.length; i++) {
          for (let j = i + 1; j < cursors.length; j++) {
            if (!cursors[i].isWorking && !cursors[j].isWorking) continue;
            const dx = cursors[i].x - cursors[j].x;
            const dy = cursors[i].y - cursors[j].y;
            const dist = Math.sqrt(dx * dx + dy * dy);
            if (dist < 190) {
              const lineAlpha = (1 - dist / 190) * 0.22;
              ctx.strokeStyle = `rgba(255, 255, 255, ${lineAlpha.toFixed(3)})`;
              ctx.lineWidth = 0.8;
              ctx.beginPath();
              ctx.moveTo(cursors[i].x, cursors[i].y);
              ctx.lineTo(cursors[j].x, cursors[j].y);
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }

      cursors.forEach((c) => {
        drawCursorArrow(
          ctx,
          c.x,
          c.y,
          c.activeLabel,
          c.isWorking,
          outroAlpha,
          outroScale
        );
      });

      ctx.restore();

      if (buildElapsed < BUILD_DURATION_MS + OUTRO_DURATION_MS) {
        rafId = requestAnimationFrame(animate);
      } else {
        restoreAllElements();
        onComplete();
      }
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      isCancelled = true;
      if (observer) {
        observer.disconnect();
      }
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
      }
      restoreAllElements();
    };
  }, [waitingForCursorInside, rootRef]);

  return (
    <>
      {/* Pure Blackout Screen + Cursor-Inside Sensor Grid: stays blank black until user's cursor is inside our web */}
      {waitingForCursorInside && (
        <div
          ref={sensorGridRef}
          aria-hidden="true"
          onMouseEnter={(e) => {
            pointerPosRef.current = {
              x: e.clientX,
              y: e.clientY,
              isInside: true,
            };
            setWaitingForCursorInside(false);
          }}
          onPointerMove={(e) => {
            pointerPosRef.current = {
              x: e.clientX,
              y: e.clientY,
              isInside: true,
            };
            setWaitingForCursorInside(false);
          }}
          className="fixed inset-0 z-[100] bg-[#020202] grid grid-cols-14 grid-rows-10"
        >
          {Array.from({ length: 140 }).map((_, idx) => (
            <div
              key={idx}
              data-cell={idx}
              onMouseEnter={(e) => {
                pointerPosRef.current = {
                  x: e.clientX,
                  y: e.clientY,
                  isInside: true,
                };
                setWaitingForCursorInside(false);
              }}
              className="w-full h-full"
            />
          ))}
        </div>
      )}

      {/* Full-Viewport Multi-Cursor Swarm & Wireframe Construction Canvas */}
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[99] w-full h-full"
      />
    </>
  );
};
