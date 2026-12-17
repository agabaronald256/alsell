import brandMark from '../assets/alsel-mark.png';
import { G } from '../constants';

export default function BrandLogo({ darkMode, size = 32, style = {} }) {
  return (
    <div
      aria-label="alsel"
      style={{ display: 'flex', alignItems: 'center', gap: 9, flexShrink: 0, whiteSpace: 'nowrap', ...style }}
    >
      <img
        src={brandMark}
        alt=""
        aria-hidden="true"
        style={{ width: size, height: size, display: 'block', objectFit: 'contain', borderRadius: 7, background: '#fff' }}
      />
      <span style={{ fontSize: size * 0.72, fontFamily: "'Clash Display','DM Sans',sans-serif", fontWeight: 800, letterSpacing: -1.1, lineHeight: 1 }}>
        <span style={{ color: G.gold }}>al</span><span style={{ color: darkMode ? '#fff' : G.ink }}>sel</span>
      </span>
    </div>
  );
}
