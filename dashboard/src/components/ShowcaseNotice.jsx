export default function ShowcaseNotice() {
  return (
    <aside
      role="note"
      aria-label="Showcase account notice"
      style={{
        margin: '16px 24px 0',
        padding: '12px 15px',
        border: '1px solid var(--gold-border)',
        borderRadius: 10,
        background: 'var(--gold-dim)',
        color: 'var(--text-primary)',
        fontSize: 12,
        lineHeight: 1.5,
      }}
    >
      <strong style={{ color: 'var(--gold)' }}>Showcase account.</strong>
      {' This profile and its listings, messages, reviews, and account activity are curated preview content, not real marketplace activity.'}
    </aside>
  );
}
