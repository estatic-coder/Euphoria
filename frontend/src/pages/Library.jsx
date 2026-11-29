import { useEffect, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { MdLibraryMusic, MdKeyboardArrowRight, MdKeyboardArrowLeft } from 'react-icons/md';
import api from '../api/client';
import DotText from '../components/DotMatrix/DotText';
import { DOT_PRESETS } from '../components/DotMatrix/dotPresets';
import styles from './Library.module.css';
import { useNavigate } from 'react-router-dom';

export default function Library() {
  const [playlists, setPlaylists] = useState([]);
  const [uniqueCount, setUniqueCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [animClass, setAnimClass] = useState(''); // 'next' or 'prev'
  const timeoutRef = useRef(null);
  const navigate = useNavigate();

  const isSlidable = uniqueCount > 1;

  useEffect(() => {
    api.get('/library').then((res) => {
      let list = res.data || [];
      setUniqueCount(list.length);
      list = list.map((pl) => ({ ...pl, domKey: pl._id }));

      // Only pad for the 3D carousel when there are multiple playlists to slide between
      if (list.length > 1 && list.length < 5) {
        const padded = [...list];
        let dupIndex = 0;
        while (padded.length < 5) {
          const clone = { ...list[dupIndex % list.length] };
          clone.domKey = `${clone._id}-dup-${dupIndex}`;
          padded.push(clone);
          dupIndex++;
        }
        list = padded;
      }
      setPlaylists(list);
    }).finally(() => setLoading(false));

    return () => clearTimeout(timeoutRef.current);
  }, []);

  const handleNext = () => {
    if (!isSlidable || animClass) return;
    setPlaylists((prev) => {
      if (prev.length <= 1) return prev;
      return [...prev.slice(1), prev[0]];
    });
    setAnimClass(styles.next);
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setAnimClass(''), 600);
  };

  const handlePrev = () => {
    if (!isSlidable || animClass) return;
    setPlaylists((prev) => {
      if (prev.length <= 1) return prev;
      return [prev[prev.length - 1], ...prev.slice(0, prev.length - 1)];
    });
    setAnimClass(styles.prev);
    clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(() => setAnimClass(''), 600);
  };

  useEffect(() => {
    if (!isSlidable) return;
    const handleKeyDown = (e) => {
      if (e.key === 'ArrowRight') handleNext();
      if (e.key === 'ArrowLeft') handlePrev();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isSlidable, animClass, playlists]);

  if (loading) {
    return (
      <div className={styles.center}>
        <span className="spinner" style={{ width: 40, height: 40, borderWidth: 3 }} />
      </div>
    );
  }

  if (playlists.length === 0) {
    return (
      <div className={styles.center}>
        <div className={styles.empty}>
          <MdLibraryMusic size={64} style={{ color: 'var(--text-muted)', margin: '0 auto 16px' }} />
          <h2 style={{ color: 'var(--text-primary)' }}>Your library is empty</h2>
          <p>Parse a Spotify playlist and download some tracks to get started.</p>
        </div>
      </div>
    );
  }

  // Single playlist: clean static showcase centered in the viewport, not slidable
  if (!isSlidable) {
    const pl = playlists[0];
    return (
      <div className={styles.page}>
        <motion.div
          className={styles.heading}
          initial={{ opacity: 0, y: -16 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <DotText text="ARCHIVE" {...DOT_PRESETS.heading} />
        </motion.div>

        <div className={styles.singleShowcase}>
          <div className={styles.singleInfo}>
            <div className={styles.title}>PLAYLIST COLLECTION</div>
            <div className={styles.topic}>{pl.name}</div>
            <div className={styles.des}>
              A curated collection of parsed audio data. <br />
              Currently hosting {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}.
            </div>
            <button
              className={styles.seeMore}
              onClick={() => navigate(`/playlist/${pl._id}`)}
            >
              ENTER COLLECTION &#8599;
            </button>
          </div>
          <div className={styles.singleCoverWrap}>
            <img
              src={pl.coverArt || '/placeholder.png'}
              alt={pl.name}
              className={styles.singleCover}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <motion.div
        className={styles.heading}
        initial={{ opacity: 0, y: -16 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <DotText text="ARCHIVE" {...DOT_PRESETS.heading} />
      </motion.div>

      <div className={`${styles.carousel} ${animClass}`}>
        <div className={styles.list}>
          {playlists.map((pl) => (
            <div key={pl.domKey} className={styles.item}>
              <img
                src={pl.coverArt || '/placeholder.png'}
                alt={pl.name}
              />
              <div className={styles.introduce}>
                <div className={styles.title}>PLAYLIST COLLECTION</div>
                <div className={styles.topic}>{pl.name}</div>
                <div className={styles.des}>
                  A curated collection of parsed audio data. <br />
                  Currently hosting {pl.trackCount} {pl.trackCount === 1 ? 'track' : 'tracks'}.
                </div>
                <button
                  className={styles.seeMore}
                  onClick={() => navigate(`/playlist/${pl._id}`)}
                >
                  ENTER COLLECTION &#8599;
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className={styles.arrows}>
          <button className={styles.arrowBtn} onClick={handlePrev} title="Previous">
            <MdKeyboardArrowLeft />
          </button>
          <button className={styles.arrowBtn} onClick={handleNext} title="Next">
            <MdKeyboardArrowRight />
          </button>
        </div>
      </div>
    </div>
  );
}
