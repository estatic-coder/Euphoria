import { useEffect, useMemo, useRef, useState } from 'react';
import api from '../../api/client';
import styles from './OrbitTiles.module.css';

// Seeded deterministic-per-mount random helpers so each visit gets a fresh organic layout
const rand = (min, max) => min + Math.random() * (max - min);

const DEFAULT_COVERS = [
  { title: 'Random Access Memories', artist: 'Daft Punk', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/e8/43/5f/e8435ffa-b6b9-b171-40ab-4ff3959ab661/886443919266.jpg/400x400bb.jpg' },
  { title: 'DAMN.', artist: 'Kendrick Lamar', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/ab/16/ef/ab16efe9-e7f1-66ec-021c-5592a23f0f9e/17UMGIM88793.rgb.jpg/400x400bb.jpg' },
  { title: 'Graduation', artist: 'Kanye West', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music128/v4/39/25/2d/39252d65-2d50-b991-0962-f7a98a761271/00602517483507.rgb.jpg/400x400bb.jpg' },
  { title: 'In Rainbows', artist: 'Radiohead', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/dd/50/c7/dd50c790-99ac-d3d0-5ab8-e3891fb8fd52/634904032463.png/400x400bb.jpg' },
  { title: 'AM', artist: 'Arctic Monkeys', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/69/9c/b5/699cb5d6-115c-ff73-9d26-e57ea4350d72/887828031795.png/400x400bb.jpg' },
  { title: 'HIT ME HARD AND SOFT', artist: 'Billie Eilish', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/92/9f/69/929f69f1-9977-3a44-d674-11f70c852d1b/24UMGIM36186.rgb.jpg/400x400bb.jpg' },
  { title: 'ASTROWORLD', artist: 'Travis Scott', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/e7/49/8f/e7498f65-df8f-bead-d6e3-2a8d4d642a79/886447235317.jpg/400x400bb.jpg' },
  { title: 'SOS', artist: 'SZA', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/62/93/13/6293132e-20ff-67ab-3d1f-96bb6797a6ba/196589564955.jpg/400x400bb.jpg' },
  { title: 'Demon Days', artist: 'Gorillaz', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/1c/0f/81/1c0f818a-e458-dd84-6f1b-ccbdf5fe14d6/825646291045.jpg/400x400bb.jpg' },
  { title: 'Blinding Lights', artist: 'The Weeknd', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/61/e7/3f/61e73f94-018d-5f50-50ec-8521952bc72e/20UM1IM11629.rgb.jpg/400x400bb.jpg' },
  { title: 'Currents', artist: 'Tame Impala', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/64/48/5c/64485cc9-968c-68cc-764e-9a7c71733def/00602567155454.rgb.jpg/400x400bb.jpg' },
  { title: 'Future Nostalgia', artist: 'Dua Lipa', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music116/v4/e9/c5/a8/e9c5a8a0-d698-137b-2e85-cf3a8d9548f8/190295303372.jpg/400x400bb.jpg' },
  { title: 'Swim Good', artist: 'Frank Ocean', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/a2/5b/fb/a25bfb51-6377-a2c4-debf-9f1bcfee1151/00602527815084.rgb.jpg/400x400bb.jpg' },
  { title: 'TYLA', artist: 'Tyla', albumArt: 'https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/6f/e3/09/6fe30938-89fb-e4ae-d67a-648746c26db1/196871668248.jpg/400x400bb.jpg' },
];

/**
 * Generates randomized 3D orbital trajectories distributed around the landing perimeter
 * with 3 depth-of-field layers (near crisp, mid soft, far blurred).
 */
function createOrbitConfigs(count) {
  const configs = [];
  for (let i = 0; i < count; i++) {
    // 3 depth tiers: 0 = deep blurred, 1 = mid soft, 2 = near sharp
    const tier = i % 3;
    const baseAngle = (i / count) * Math.PI * 2 + rand(-0.28, 0.28);

    // Elliptical orbital radii in viewport % so tiles frame the center hero card organically
    const radiusX = tier === 2 ? rand(34, 46) : tier === 1 ? rand(26, 44) : rand(18, 42);
    const radiusY = tier === 2 ? rand(30, 44) : tier === 1 ? rand(24, 42) : rand(16, 40);

    const baseScale = tier === 2 ? rand(0.95, 1.12) : tier === 1 ? rand(0.76, 0.92) : rand(0.56, 0.72);
    const blurPx = tier === 2 ? 0 : tier === 1 ? 1.8 : 4.5;
    const baseOpacity = tier === 2 ? 0.86 : tier === 1 ? 0.56 : 0.30;
    const zIndex = tier === 2 ? 3 : tier === 1 ? 2 : 1;

    configs.push({
      tier,
      baseAngle,
      radiusX,
      radiusY,
      baseScale,
      blurPx,
      baseOpacity,
      zIndex,
      // Multi-harmonic frequencies create non-repeating organic wandering orbits
      orbitSpeed: rand(0.06, 0.13) * (i % 2 === 0 ? 1 : -1),
      wobbleFreqX: rand(0.22, 0.42),
      wobbleFreqY: rand(0.18, 0.38),
      wobbleAmpX: rand(3.5, 8.5),
      wobbleAmpY: rand(3.5, 8.5),
      phaseX: rand(0, Math.PI * 2),
      phaseY: rand(0, Math.PI * 2),
      phaseZ: rand(0, Math.PI * 2),
      zAmp: tier === 2 ? rand(18, 35) : rand(10, 24),
      tiltAmpX: rand(5, 11),
      tiltAmpY: rand(6, 13),
      parallaxFactor: tier === 2 ? 26 : tier === 1 ? 15 : 7,
    });
  }
  return configs;
}

export default function OrbitTiles({ pointerRef, dimmed = false }) {
  const [covers, setCovers] = useState(DEFAULT_COVERS);
  const [failedUrls, setFailedUrls] = useState(() => new Set());
  const tileRefs = useRef([]);

  useEffect(() => {
    let active = true;
    api
      .get('/album-art')
      .then((res) => {
        if (active && Array.isArray(res.data) && res.data.length > 0) {
          // Shuffle lightly so each app launch feels fresh
          const shuffled = [...res.data].sort(() => Math.random() - 0.5);
          setCovers(shuffled.slice(0, 14));
        }
      })
      .catch(() => {
        // Keep DEFAULT_COVERS on failure
      });
    return () => {
      active = false;
    };
  }, []);

  const configs = useMemo(() => createOrbitConfigs(covers.length), [covers.length]);

  useEffect(() => {
    let rafId;
    const start = performance.now();
    // Smoothly lerped pointer offset
    let smoothPx = 0;
    let smoothPy = 0;

    const tick = (now) => {
      const t = (now - start) / 1000;
      const targetPx = pointerRef?.current?.nx || 0;
      const targetPy = pointerRef?.current?.ny || 0;
      smoothPx += (targetPx - smoothPx) * 0.06;
      smoothPy += (targetPy - smoothPy) * 0.06;

      const vw = window.innerWidth;
      const vh = window.innerHeight;

      for (let i = 0; i < configs.length; i++) {
        const el = tileRefs.current[i];
        if (!el) continue;
        const c = configs[i];

        const angle = c.baseAngle + t * c.orbitSpeed;
        const xPct =
          Math.cos(angle) * c.radiusX +
          Math.sin(t * c.wobbleFreqX + c.phaseX) * c.wobbleAmpX;
        const yPct =
          Math.sin(angle) * c.radiusY +
          Math.cos(t * c.wobbleFreqY + c.phaseY) * c.wobbleAmpY;

        const tx = (xPct / 100) * vw + smoothPx * c.parallaxFactor;
        const ty = (yPct / 100) * vh + smoothPy * c.parallaxFactor;
        const tz = Math.sin(t * 0.35 + c.phaseZ) * c.zAmp;

        const rotY = Math.sin(t * 0.28 + c.phaseX) * c.tiltAmpY + smoothPx * 8;
        const rotX = Math.cos(t * 0.24 + c.phaseY) * c.tiltAmpX - smoothPy * 8;

        el.style.transform =
          `translate3d(calc(-50% + ${tx.toFixed(1)}px), calc(-50% + ${ty.toFixed(1)}px), ${tz.toFixed(1)}px) ` +
          `rotateX(${rotX.toFixed(2)}deg) rotateY(${rotY.toFixed(2)}deg) scale(${c.baseScale.toFixed(3)})`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [configs, pointerRef]);

  return (
    <div className={`${styles.stage} ${dimmed ? styles.stageDimmed : ''}`} aria-hidden="true">
      {covers.map((item, idx) => {
        const cfg = configs[idx];
        const broken = failedUrls.has(item.albumArt);
        return (
          <div
            key={`${item.albumArt}-${idx}`}
            ref={(el) => {
              tileRefs.current[idx] = el;
            }}
            className={`${styles.tile} ${cfg.tier === 2 ? styles.tileNear : ''}`}
            style={{
              zIndex: cfg.zIndex,
              opacity: cfg.baseOpacity,
              filter: cfg.blurPx > 0 ? `blur(${cfg.blurPx}px)` : undefined,
            }}
          >
            {!broken ? (
              <img
                src={item.albumArt}
                alt=""
                className={styles.cover}
                loading="eager"
                onError={() => {
                  setFailedUrls((prev) => new Set(prev).add(item.albumArt));
                }}
              />
            ) : (
              <div className={styles.fallbackTile}>
                <span className={styles.fallbackDot} />
              </div>
            )}
            <div className={styles.vignette} />
            <div className={styles.meta}>
              <span className={styles.metaTitle}>{item.title}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
}
