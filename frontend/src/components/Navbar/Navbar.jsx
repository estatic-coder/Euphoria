import { Link, useLocation, useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { MdLibraryMusic, MdHome, MdFolderOpen, MdSearch } from 'react-icons/md';
import DotText from '../DotMatrix/DotText';
import DOT_PRESETS from '../DotMatrix/dotPresets';
import { usePlayer } from '../../context/PlayerContext';
import styles from './Navbar.module.css';

export default function Navbar() {
  const { pathname } = useLocation();
  const [searchParams, setSearchParams] = useSearchParams();
  const query = searchParams.get('q') || '';
  const playerState = usePlayer();
  const isPlaying = playerState ? playerState.isPlaying : false;

  const navItems = [
    { to: '/', label: 'Home', icon: <MdHome size={18} /> },
    { to: '/library', label: 'Library', icon: <MdLibraryMusic size={18} /> },
  ];

  return (
    <nav className={styles.nav}>
      <Link to="/" className={styles.logo}>
        <div className={styles.logoInside}>
          <div style={{ width: '55px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {isPlaying ? (
              <motion.svg
                key="turntable"
                width="40" height="28" viewBox="0 0 54 40"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ flexShrink: 0 }}
              >
                <defs>
                  <linearGradient id="sheen" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="15%" stopColor="#fff" stopOpacity="0.2" />
                    <stop offset="30%" stopColor="#fff" stopOpacity="0.0" />
                    <stop offset="70%" stopColor="#fff" stopOpacity="0.0" />
                    <stop offset="85%" stopColor="#fff" stopOpacity="0.2" />
                  </linearGradient>
                </defs>
                {/* Turntable Base */}
                <rect x="2" y="2" width="50" height="36" rx="3" fill="#050505" stroke="#2a2a2a" strokeWidth="1.5" />
                <circle cx="6" cy="34" r="1.5" fill="#333" />
                <circle cx="10" cy="34" r="1.5" fill="#333" />
                <circle cx="6" cy="6" r="2" fill="#222" />
                
                {/* Pitch slider */}
                <rect x="46" y="20" width="2" height="12" fill="#000" rx="1" />
                <rect x="45" y="26" width="4" height="2" fill="#ccc" />

                {/* Platter Base */}
                <circle cx="24" cy="20" r="15" fill="#111" stroke="#222" strokeWidth="0.5" />

                {/* Rotating Vinyl */}
                <motion.g
                  animate={{ rotate: 360 }}
                  transition={{ repeat: Infinity, duration: 2, ease: "linear" }}
                  style={{ transformOrigin: "24px 20px" }}
                >
                  <circle cx="24" cy="20" r="14.5" fill="#0b0b0b" />
                  <circle cx="24" cy="20" r="12" fill="transparent" stroke="#141414" strokeWidth="0.5" />
                  <circle cx="24" cy="20" r="9" fill="transparent" stroke="#1a1a1a" strokeWidth="0.5" />
                  <circle cx="24" cy="20" r="6" fill="transparent" stroke="#141414" strokeWidth="0.5" />
                  {/* Label */}
                  <circle cx="24" cy="20" r="4.5" fill="#ff0b22" />
                  <circle cx="24" cy="20" r="1.5" fill="#000" />
                </motion.g>

                {/* Sheen Overlay */}
                <circle cx="24" cy="20" r="14.5" fill="url(#sheen)" style={{ pointerEvents: 'none' }} />
                {/* Spindle */}
                <circle cx="24" cy="20" r="0.6" fill="#888" />

                {/* Tonearm */}
                <circle cx="44" cy="8" r="3.5" fill="#111" stroke="#333" strokeWidth="1" />
                <path d="M 44 8 C 42 16, 42 22, 38 24" fill="none" stroke="#ccc" strokeWidth="1.5" strokeLinecap="round" />
                {/* Cartridge */}
                <g transform="translate(38, 24) rotate(20)">
                  <rect x="-2" y="0" width="4" height="6" fill="#111" stroke="#555" strokeWidth="0.5" rx="0.5" />
                  <circle cx="0" cy="4" r="0.5" fill="#ff0b22" />
                </g>
              </motion.svg>
            ) : (
              <motion.svg
                key="vinyl"
                width="24" height="24" viewBox="0 0 30 30"
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                style={{ flexShrink: 0 }}
              >
                <defs>
                  <linearGradient id="soloSheen" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="15%" stopColor="#fff" stopOpacity="0.3" />
                    <stop offset="30%" stopColor="#fff" stopOpacity="0.0" />
                    <stop offset="70%" stopColor="#fff" stopOpacity="0.0" />
                    <stop offset="85%" stopColor="#fff" stopOpacity="0.3" />
                  </linearGradient>
                </defs>
                <circle cx="15" cy="15" r="14" fill="#080808" stroke="#222" strokeWidth="0.5" />
                <circle cx="15" cy="15" r="11" fill="transparent" stroke="#161616" strokeWidth="0.5" />
                <circle cx="15" cy="15" r="8" fill="transparent" stroke="#1c1c1c" strokeWidth="0.5" />
                <circle cx="15" cy="15" r="5" fill="transparent" stroke="#161616" strokeWidth="0.5" />
                
                <circle cx="15" cy="15" r="4" fill="#ff0b22" />
                <circle cx="15" cy="15" r="1.5" fill="#000" />
                
                <circle cx="15" cy="15" r="14" fill="url(#soloSheen)" style={{ pointerEvents: 'none' }} />
                <circle cx="15" cy="15" r="0.5" fill="#888" />
              </motion.svg>
            )}
          </div>
          <DotText text="EUPHORIA" {...DOT_PRESETS.logo} animated={false} />
        </div>
      </Link>

      <div className={styles.searchContainer}>
        <span className={styles.searchIcon}><MdSearch size={14} /></span>
        <input 
          type="text" 
          className={styles.searchBox}
          placeholder="Search tracks or artists..."
          value={query}
          onChange={(e) => setSearchParams(e.target.value ? { q: e.target.value } : {})}
        />
      </div>

      <div className={styles.links}>
        {navItems.map(({ to, label, icon }) => (
          <Link key={to} to={to} className={`${styles.link} ${pathname === to ? styles.active : ''}`}>
            {icon}
            <span>{label}</span>
            {pathname === to && (
              <motion.div
                layoutId="nav-underline"
                className={styles.underline}
                transition={{ type: 'spring', stiffness: 400, damping: 30 }}
              />
            )}
          </Link>
        ))}
        {typeof window !== 'undefined' && window.euphoriaDesktop?.openMusicFolder && (
          <button
            type="button"
            className={styles.link}
            onClick={() => window.euphoriaDesktop.openMusicFolder()}
            title="Open downloaded music folder"
          >
            <MdFolderOpen size={18} />
            <span>Music</span>
          </button>
        )}
      </div>
    </nav>
  );
}
