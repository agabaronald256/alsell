export default function ShowcaseNotice({ darkMode = true }) {
  return (
    <aside
      role="note"
      aria-label="AlSell Showcase content notice"
      style={{
        maxWidth: 1200,
        margin: '12px auto 0',
        padding: '12px 16px',
        borderRadius: 10,
        border: '1px solid rgba(201,168,76,0.4)',
        background: darkMode ? 'rgba(201,168,76,0.12)' : '#fff8df',
        color: darkMode ? '#f3e4b5' : '#5f4a12',
        fontFamily: 'DM Sans,sans-serif',
        fontSize: 13,
        lineHeight: 1.5,
      }}
    >
      <strong style={{ color: darkMode ? '#e8c96a' : '#7c5e13' }}>AlSell Showcase</strong>
      {' — Listings, seller profiles, photos, prices, and activity here are curated preview content. They are not live verified offers or completed trades.'}
    </aside>
  );
}
