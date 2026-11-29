import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { MdOfflineBolt, MdDevices, MdHighQuality } from 'react-icons/md';
import { SiSpotify } from 'react-icons/si';
import api from '../api/client';
import DotText from '../components/DotMatrix/DotText';
import DOT_PRESETS from '../components/DotMatrix/dotPresets';
import OrbitTiles from '../components/OrbitTiles/OrbitTiles';
import styles from './Home.module.css';

const LOADING_STEPS = [
  'CONNECTING TO SPOTIFY EMBED',
  'EXTRACTING TRACK METADATA',
  'BUILDING TILE MATRIX',
];

export default function Home() {
  const [url, setUrl] = useState('');
  const [loading, setLoading] = useState(false);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [error, setError] = useState('');
  const pageRef = useRef(null);
  const rafRef = useRef(null);
  const pointerRef = useRef({ nx: 0, ny: 0 });
  const navigate = useNavigate();

  useEffect(() => {
    if (!loading) {
      setElapsedSec(0);
      return;
    }
    const timer = setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [loading]);

  const handleMouseMove = (e) => {
    const x = e.clientX;
    const y = e.clientY;
    const nx = x / window.innerWidth - 0.5;
    const ny = y / window.innerHeight - 0.5;
    pointerRef.current = { nx, ny };

    const px = nx * 100;
    const py = ny * 100;
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      if (!pageRef.current) return;
      pageRef.current.style.setProperty('--mouse-x', `${x}px`);
      pageRef.current.style.setProperty('--mouse-y', `${y}px`);
      pageRef.current.style.setProperty('--px', String(px));
      pageRef.current.style.setProperty('--py', String(py));
    });
  };

  const handleMouseLeave = () => {
    pointerRef.current = { nx: 0, ny: 0 };
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (!pageRef.current) return;
    pageRef.current.style.setProperty('--mouse-x', '50%');
    pageRef.current.style.setProperty('--mouse-y', '50%');
    pageRef.current.style.setProperty('--px', '0');
    pageRef.current.style.setProperty('--py', '0');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!url.trim()) return;
    setError('');
    setLoading(true);
    try {
      const res = await api.post('/parse-playlist', { url: url.trim() });
      navigate(`/playlist/${res.data.playlistId}`, { state: res.data });
    } catch (err) {
      const backendMsg = err.response?.data?.error || err.response?.data?.message;
      setError(backendMsg || 'Failed to connect to the server. Is the backend running?');
      setLoading(false);
    }
  };

  const activeStage = elapsedSec < 2 ? 0 : elapsedSec < 5 ? 1 : 2;
  const formattedTime = `00:${String(elapsedSec).padStart(2, '0')}S`;

  return (
    <div
      ref={pageRef}
      className={styles.page}
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
    >
      <div className={styles.background} />
      <div className={styles.interactiveGlow} />
      <OrbitTiles pointerRef={pointerRef} dimmed={loading} />

      <AnimatePresence mode="wait">
        {!loading ? (
          <motion.div
            key="formState"
            className={styles.hero}
            initial={{ opacity: 0, scale: 0.95, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.04, filter: 'blur(10px)' }}
            transition={{ duration: 0.5, type: 'spring', bounce: 0.25 }}
          >
            <h1 className={styles.headline} aria-label="Redefining Local Music Streaming.">
              <DotText
                text="REDEFINING LOCAL,"
                {...DOT_PRESETS.hero}
                animated
                style={{ marginBottom: '10px' }}
              />
              <DotText
                text="MUSIC STREAMING."
                {...DOT_PRESETS.hero}
                animated
              />
            </h1>
            <p className={styles.sub}>
              Paste any public Spotify playlist. We parse it, fetch high-quality local MP3s natively, and serve it via an immersive dark matrix player.
            </p>

            <motion.form
              className={styles.form}
              onSubmit={handleSubmit}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <div className={styles.inputWrapper}>
                <SiSpotify className={styles.spotifyIcon} size={24} color="#1db954" />
                <input
                  id="playlist-url"
                  className={styles.input}
                  type="text"
                  placeholder="Paste Spotify Playlist URL..."
                  value={url}
                  onChange={(e) => setUrl(e.target.value)}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="off"
                  spellCheck="false"
                  required
                />
              </div>
              <button id="parse-btn" className={styles.parseBtn} type="submit" disabled={loading}>
                Generate Tiles
              </button>
            </motion.form>

            {error && (
              <motion.p className={styles.error} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}>
                {error}
              </motion.p>
            )}

            <motion.div
              className={styles.tileGrid}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.5 }}
            >
              <div className={styles.featureTile}>
                <SiSpotify size={24} color="#fff" />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                  <DotText text="ANY" {...DOT_PRESETS.small} animated={false} />
                  <DotText text="PLAYLIST" {...DOT_PRESETS.small} animated={false} />
                </div>
              </div>
              <div className={styles.featureTile}>
                <MdHighQuality size={28} color="#fff" />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                  <DotText text="SMART" {...DOT_PRESETS.small} animated={false} />
                  <DotText text="HD" {...DOT_PRESETS.small} animated={false} />
                </div>
              </div>
              <div className={styles.featureTile}>
                <MdOfflineBolt size={28} color="#fff" />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                  <DotText text="LOCAL" {...DOT_PRESETS.small} animated={false} />
                  <DotText text="DL" {...DOT_PRESETS.small} animated={false} />
                </div>
              </div>
              <div className={styles.featureTile}>
                <MdDevices size={26} color="#fff" />
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                  <DotText text="ZERO" {...DOT_PRESETS.small} animated={false} />
                  <DotText text="ADS" {...DOT_PRESETS.small} animated={false} />
                </div>
              </div>
            </motion.div>
          </motion.div>
        ) : (
          <motion.div
            key="loadingState"
            className={styles.loadingCard}
            initial={{ opacity: 0, scale: 0.94, y: 14 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 1.04 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            {/* Top telemetry bar */}
            <div className={styles.loadingHeader}>
              <div className={styles.loadingBadge}>
                <span className="pulse-dot" />
                <span>SPOTIFY EXTRACTOR // LIVE</span>
              </div>
              <span className={styles.loadingTimer}>{formattedTime}</span>
            </div>

            {/* Spinning minimalist vinyl + matrix equalizer */}
            <div className={styles.loadingVisual}>
              <motion.div
                className={styles.vinylSpinner}
                animate={{ rotate: 360 }}
                transition={{ repeat: Infinity, duration: 2.8, ease: 'linear' }}
              >
                <div className={styles.vinylGroove} />
                <div className={styles.vinylLabel}>
                  <div className={styles.vinylSpindle} />
                </div>
              </motion.div>

              <div className={styles.equalizerBars} aria-hidden="true">
                {Array.from({ length: 12 }).map((_, i) => (
                  <motion.span
                    key={i}
                    className={styles.eqBar}
                    animate={{
                      scaleY: [0.25, 0.95, 0.4, 1, 0.3],
                      opacity: [0.35, 1, 0.5, 1, 0.35],
                    }}
                    transition={{
                      repeat: Infinity,
                      duration: 1.1 + (i % 4) * 0.22,
                      delay: i * 0.08,
                      ease: 'easeInOut',
                    }}
                  />
                ))}
              </div>
            </div>

            {/* Dot-Matrix headline */}
            <div className={styles.loadingHeadlineWrap}>
              <DotText text="FETCHING SONGS" {...DOT_PRESETS.heading} animated={false} pulse />
              <p className={styles.loadingSub}>
                Parsing playlist tracks &amp; indexing artwork
              </p>
            </div>

            {/* 32-dot precision traveling rail */}
            <div className={styles.loadingDotsRail} aria-hidden="true">
              {Array.from({ length: 32 }).map((_, i) => {
                const isRedHead = i % 8 === 0;
                return (
                  <motion.span
                    key={i}
                    className={`${styles.railDot} ${isRedHead ? styles.railDotAccent : ''}`}
                    animate={{ opacity: [0.15, 1, 0.15] }}
                    transition={{
                      duration: 1.4,
                      repeat: Infinity,
                      delay: i * 0.04,
                      ease: 'linear',
                    }}
                  />
                );
              })}
            </div>

            {/* Step-by-step telemetry checklist */}
            <div className={styles.loadingSteps}>
              {LOADING_STEPS.map((label, idx) => {
                const isDone = idx < activeStage;
                const isCurrent = idx === activeStage;
                return (
                  <div
                    key={label}
                    className={`${styles.loadingStepRow} ${isCurrent ? styles.loadingStepActive : ''} ${isDone ? styles.loadingStepDone : ''}`}
                  >
                    <span className={styles.stepIndex}>0{idx + 1}</span>
                    <span className={styles.stepText}>{label}</span>
                    <span className={styles.stepTag}>
                      {isDone ? '[OK]' : isCurrent ? '[ACTIVE]' : '[WAIT]'}
                    </span>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
