import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import gsap from 'gsap';
import { useProducts } from '../../context/ProductContext';
import symbolStroke1 from '../../assets/logo/symbol-1.png';
import symbolStroke2 from '../../assets/logo/symbol-2.png';
import symbolStroke3 from '../../assets/logo/symbol-3.png';
import wordmarkImg from '../../assets/logo/wordmark.png';

// Exact pixel-verified stroke centerline paths mapped onto the 424 x 264 lossless symbol crop
const STROKE_1_PATH =
  'M 116 86 C 98 64, 52 66, 32 102 C 14 132, 26 174, 58 188 C 92 202, 126 184, 148 144 C 170 104, 190 62, 212 34 C 226 18, 242 16, 262 14';
const STROKE_2_PATH = 'M 160 212 L 254 58';
const STROKE_3_PATH =
  'M 146 252 C 182 248, 202 232, 224 196 C 248 156, 264 124, 284 96 C 308 66, 358 66, 386 96 C 408 122, 404 166, 372 186 C 344 202, 312 192, 292 174';

const FALLBACK_HERO_IMAGE = '/images/products/linen-set-1.jpg';
const HARD_SAFETY_TIMEOUT_MS = 5000;
const REDUCED_MOTION_TIMEOUT_MS = 3500;
const BEIGE_OVERLAY_COLOR = '#EBE5D9';

export default function SignatureIntro({ onComplete }) {
  const { products, featuredProducts, isCatalogueLoaded } = useProducts();

  const overlayRef = useRef(null);
  const compositionRef = useRef(null);
  const symbolBoxRef = useRef(null);
  const wordmarkRef = useRef(null);
  const strokeRefs = useRef([]);

  const [isHomepageReady, setIsHomepageReady] = useState(false);
  const [prefersReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  const isHomepageReadyRef = useRef(false);
  const waitingAtGateRef = useRef(false);
  const revealStartedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  // Resolve the active hero image identical to Home.jsx so both load in sync
  const activeHeroSrc = useMemo(() => {
    const displayedFeatured = (featuredProducts || []).slice(0, 4);
    const featuredHero = displayedFeatured
      .map(p => p.images?.primary || (typeof p.images === 'string' ? p.images : null))
      .filter(Boolean);
    return featuredHero[0] || products?.[0]?.images?.primary || FALLBACK_HERO_IMAGE;
  }, [featuredProducts, products]);

  // Synchronize with background catalogue loading, hero photograph decoding, fonts, and hard fail-safe timeout
  useEffect(() => {
    let cancelled = false;

    const safetyTimer = setTimeout(() => {
      if (!cancelled) {
        isHomepageReadyRef.current = true;
        setIsHomepageReady(true);
      }
    }, prefersReducedMotion ? REDUCED_MOTION_TIMEOUT_MS : HARD_SAFETY_TIMEOUT_MS);

    if (!isCatalogueLoaded) {
      return () => {
        cancelled = true;
        clearTimeout(safetyTimer);
      };
    }

    const waitForFonts = typeof document !== 'undefined' && document.fonts?.ready
      ? document.fonts.ready.catch(() => {})
      : Promise.resolve();

    const waitForHeroImage = new Promise((resolve) => {
      if (typeof Image === 'undefined' || !activeHeroSrc) {
        resolve();
        return;
      }
      const img = new Image();
      let settled = false;
      const done = () => {
        if (!settled) {
          settled = true;
          resolve();
        }
      };
      const imgCap = setTimeout(done, 1500);
      img.onload = () => {
        clearTimeout(imgCap);
        if (typeof img.decode === 'function') {
          img.decode().then(done).catch(done);
        } else {
          done();
        }
      };
      img.onerror = () => {
        clearTimeout(imgCap);
        done();
      };
      img.src = activeHeroSrc;
      if (img.complete) {
        clearTimeout(imgCap);
        done();
      }
    });

    Promise.all([waitForFonts, waitForHeroImage]).then(() => {
      if (!cancelled) {
        clearTimeout(safetyTimer);
        isHomepageReadyRef.current = true;
        setIsHomepageReady(true);
      }
    });

    return () => {
      cancelled = true;
      clearTimeout(safetyTimer);
    };
  }, [isCatalogueLoaded, activeHeroSrc, prefersReducedMotion]);

  // Lock page scroll cleanly while the full-screen curtain is active
  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prevOverflow;
    };
  }, []);

  const triggerReveal = useCallback(() => {
    if (revealStartedRef.current || !overlayRef.current) return;
    revealStartedRef.current = true;
    if (typeof document !== 'undefined') {
      document.body.style.overflow = '';
    }
    if (typeof window !== 'undefined') {
      window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
    }
    gsap
      .timeline({
        onComplete: () => {
          if (typeof window !== 'undefined') {
            window.scrollTo({ top: 0, left: 0, behavior: 'instant' });
          }
          onCompleteRef.current?.();
        },
      })
      .to(
        compositionRef.current,
        {
          opacity: 0,
          scale: prefersReducedMotion ? 1 : 1.025,
          duration: prefersReducedMotion ? 0.15 : 0.55,
          ease: 'power2.out',
        },
        0
      )
      .to(
        overlayRef.current,
        {
          opacity: 0,
          duration: prefersReducedMotion ? 0.3 : 0.8,
          ease: 'power2.out',
        },
        prefersReducedMotion ? 0.05 : 0.1
      );
  }, [prefersReducedMotion]);

  // Run GSAP choreography timeline on initial mount
  useLayoutEffect(() => {
    if (!overlayRef.current || !compositionRef.current || !symbolBoxRef.current || !wordmarkRef.current) {
      onCompleteRef.current?.();
      return undefined;
    }

    let minReducedTimer = null;

    const ctx = gsap.context(() => {
      if (prefersReducedMotion) {
        // Show final horizontal composition immediately without drawing or sliding motion
        gsap.set(compositionRef.current, { x: 0 });
        gsap.set(wordmarkRef.current, { x: 0, y: 0, opacity: 1 });
        strokeRefs.current.forEach((path) => {
          if (path) {
            gsap.set(path, { strokeDasharray: 'none', strokeDashoffset: 0, opacity: 1 });
          }
        });

        waitingAtGateRef.current = true;
        minReducedTimer = setTimeout(() => {
          if (isHomepageReadyRef.current) {
            triggerReveal();
          }
        }, 350);
        return;
      }

      // Compute exact responsive offsets from resting horizontal flex lockup
      const compRect = compositionRef.current.getBoundingClientRect();
      const symRect = symbolBoxRef.current.getBoundingClientRect();
      const wordRect = wordmarkRef.current.getBoundingClientRect();

      const compCenterX = compRect.left + compRect.width / 2;
      const symCenterX = symRect.left + symRect.width / 2;
      const wordCenterX = wordRect.left + wordRect.width / 2;

      // Shift composition right initially so the symbol alone sits dead-center in the viewport
      const compStartDx = compCenterX - symCenterX;
      // Offset PENNY wordmark left & down so it starts centered directly beneath the symbol
      const wordStartDx = symCenterX - wordCenterX;
      const stackedGap = Math.max(10, Math.round(symRect.height * 0.22));
      const wordStartDy = symRect.height / 2 + stackedGap + wordRect.height / 2;

      // Initialize hidden stroke dashes and stacked position
      strokeRefs.current.forEach((path) => {
        if (!path) return;
        const len = Math.max(path.getTotalLength?.() || 260, 1);
        gsap.set(path, {
          strokeDasharray: `${len + 12} ${len + 96}`,
          strokeDashoffset: len + 80,
          opacity: 0,
        });
      });

      gsap.set(compositionRef.current, { x: compStartDx });
      gsap.set(wordmarkRef.current, { x: wordStartDx, y: wordStartDy, opacity: 0 });

      const tl = gsap.timeline();

      // Stage 0: Initial appearance (0.20s on empty warm cream background)
      tl.to({}, { duration: 0.2 });

      // Phase 1: Logo drawing (0.90s total: 0.20s -> 1.10s)
      const strokeSchedule = [
        { index: 0, at: 0.2, duration: 0.4 },
        { index: 1, at: 0.52, duration: 0.22 },
        { index: 2, at: 0.66, duration: 0.44 },
      ];

      strokeSchedule.forEach(({ index, at, duration }) => {
        const path = strokeRefs.current[index];
        if (!path) return;
        tl.to(path, { opacity: 1, duration: 0.03, ease: 'none' }, at);
        tl.to(
          path,
          {
            strokeDashoffset: 0,
            duration,
            ease: 'power2.inOut',
          },
          at
        );
      });

      // Phase 2A: PENNY wordmark emerges underneath the symbol (0.26s: 1.10s -> 1.36s)
      tl.fromTo(
        wordmarkRef.current,
        { opacity: 0, y: wordStartDy + 5 },
        { opacity: 1, y: wordStartDy, duration: 0.26, ease: 'power2.out' },
        1.1
      );

      // Phase 2B: PENNY physically slides horizontally from underneath to the RIGHT of the symbol (0.54s: 1.36s -> 1.90s)
      tl.to(
        wordmarkRef.current,
        {
          x: 0,
          y: 0,
          duration: 0.54,
          ease: 'power3.inOut',
        },
        1.36
      );
      tl.to(
        compositionRef.current,
        {
          x: 0,
          duration: 0.54,
          ease: 'power3.inOut',
        },
        1.36
      );

      // Phase 3: Final horizontal composition hold (0.30s: 1.90s -> 2.20s)
      tl.to({}, { duration: 0.3 }, 1.9);

      // Phase 4 Synchronization Gate: fade out only when both animation AND homepage are ready
      tl.call(() => {
        waitingAtGateRef.current = true;
        if (isHomepageReadyRef.current) {
          triggerReveal();
        }
      }, [], 2.2);
    }, overlayRef);

    return () => {
      if (minReducedTimer) clearTimeout(minReducedTimer);
      ctx.revert();
    };
  }, [prefersReducedMotion, triggerReveal]);

  // If animation finished before background loading completed, reveal the moment readiness flips true
  useEffect(() => {
    if (!isHomepageReady || !waitingAtGateRef.current || revealStartedRef.current) return;
    if (prefersReducedMotion) {
      const t = setTimeout(() => {
        triggerReveal();
      }, 150);
      return () => clearTimeout(t);
    }
    triggerReveal();
    return undefined;
  }, [isHomepageReady, prefersReducedMotion, triggerReveal]);

  return (
    <div
      ref={overlayRef}
      role="presentation"
      aria-label="PENNY"
      className="fixed inset-0 z-[9999] flex items-center justify-center select-none overflow-hidden px-6"
      style={{
        background: `radial-gradient(circle at 50% 48%, #F5F0E7 0%, ${BEIGE_OVERLAY_COLOR} 58%, #CEC4B4 100%)`,
      }}
    >
      <div
        ref={compositionRef}
        className="flex items-center justify-center gap-4 sm:gap-5 md:gap-6 will-change-transform"
      >
        {/* Original PENNY Symbol rendered via lossless slices and exact stroke-reveal masks */}
        <div
          ref={symbolBoxRef}
          className="w-[72px] sm:w-[92px] md:w-[104px] aspect-[424/264] shrink-0"
        >
          <svg
            viewBox="0 0 424 264"
            className="w-full h-full overflow-visible block"
            aria-hidden="true"
          >
            <defs>
              <mask id="penny-symbol-mask-1" maskUnits="userSpaceOnUse">
                <rect width="424" height="264" fill="black" />
                <path
                  ref={(el) => { strokeRefs.current[0] = el; }}
                  d={STROKE_1_PATH}
                  fill="none"
                  stroke="white"
                  strokeWidth="64"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </mask>
              <mask id="penny-symbol-mask-2" maskUnits="userSpaceOnUse">
                <rect width="424" height="264" fill="black" />
                <path
                  ref={(el) => { strokeRefs.current[1] = el; }}
                  d={STROKE_2_PATH}
                  fill="none"
                  stroke="white"
                  strokeWidth="46"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </mask>
              <mask id="penny-symbol-mask-3" maskUnits="userSpaceOnUse">
                <rect width="424" height="264" fill="black" />
                <path
                  ref={(el) => { strokeRefs.current[2] = el; }}
                  d={STROKE_3_PATH}
                  fill="none"
                  stroke="white"
                  strokeWidth="68"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </mask>
            </defs>

            <image
              href={symbolStroke1}
              x="0"
              y="0"
              width="424"
              height="264"
              preserveAspectRatio="xMidYMid meet"
              mask="url(#penny-symbol-mask-1)"
            />
            <image
              href={symbolStroke2}
              x="0"
              y="0"
              width="424"
              height="264"
              preserveAspectRatio="xMidYMid meet"
              mask="url(#penny-symbol-mask-2)"
            />
            <image
              href={symbolStroke3}
              x="0"
              y="0"
              width="424"
              height="264"
              preserveAspectRatio="xMidYMid meet"
              mask="url(#penny-symbol-mask-3)"
            />
          </svg>
        </div>

        {/* Original PENNY Wordmark sliding horizontally into horizontal composition */}
        <div
          ref={wordmarkRef}
          className="w-[136px] sm:w-[172px] md:w-[194px] aspect-[792/154] shrink-0 will-change-transform"
        >
          <img
            src={wordmarkImg}
            alt="PENNY"
            className="w-full h-full object-contain block"
            draggable={false}
          />
        </div>
      </div>
    </div>
  );
}
