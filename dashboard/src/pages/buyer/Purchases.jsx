import { useEffect, useState } from 'react';
import { ShoppingBag, Package, Star, X } from 'lucide-react';
import { format, parseISO } from 'date-fns';
import api from '../../lib/api';
import StatCard from '../../components/StatCard';
import toast from 'react-hot-toast';

export default function BuyerPurchases() {
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [reviewTarget, setReviewTarget] = useState(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState('');
  const [submittingReview, setSubmittingReview] = useState(false);

  useEffect(() => {
    const load = async () => {
      try {
        const res = await api.get('/buyer/purchases');
        setPurchases(res);
      } catch { toast.error('Failed to load purchase history'); }
      finally { setLoading(false); }
    };
    load();
  }, []);

  const submitReview = async (event) => {
    event.preventDefault();
    if (!reviewTarget || submittingReview) return;
    setSubmittingReview(true);
    try {
      await api.post('/reviews', {
        listing_id: reviewTarget.listing_id,
        rating: reviewRating,
        comment: reviewComment,
      });
      setPurchases(current => current.map(p =>
        String(p.listing_id) === String(reviewTarget.listing_id) ? { ...p, reviewed: true } : p
      ));
      setReviewTarget(null);
      setReviewComment('');
      toast.success('Review submitted');
    } catch (error) {
      toast.error(error.response?.data?.error || 'Could not submit review');
    } finally {
      setSubmittingReview(false);
    }
  };

  if (loading) return <div style={{ padding: 32, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>Loading purchase history...</div>;

  const totalSpent = purchases.reduce((s, p) => s + Number(p.amount), 0);

  return (
    <div style={{ padding: 28 }}>
      <div style={{ marginBottom: 28 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>Purchase History</h1>
        <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>Completed deals marked sold by the seller. Payment and handover are arranged directly between buyer and seller.</div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(180px, 1fr))', gap: 14, marginBottom: 24 }}>
        <StatCard label="Total purchases" value={purchases.length} icon={ShoppingBag} color="var(--gold)" />
        <StatCard label="Total spent" value={`UGX ${totalSpent.toLocaleString()}`} icon={Package} color="var(--green)" />
      </div>

      {purchases.length === 0 ? (
        <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>
          No completed deals yet. An accepted offer appears here after the seller marks the item sold.
        </div>
      ) : (
        <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['Item', 'Seller', 'Amount', 'Date', 'Review'].map(h => (
                  <th key={h} style={{ textAlign: 'left', fontSize: 10, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', padding: '10px 14px' }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {purchases.map(p => (
                <tr key={`${p.purchase_type}-${p.id}`} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '10px 14px', fontSize: 13, color: 'var(--text-primary)' }}>{p.listing_title || `Listing #${p.listing_id}`}</td>
                  <td style={{ padding: '10px 14px', fontSize: 12, color: 'var(--text-secondary)' }}>{p.seller_name || '—'}</td>
                  <td style={{ padding: '10px 14px', fontSize: 13, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>UGX {Number(p.amount).toLocaleString()}</td>
                  <td style={{ padding: '10px 14px', fontSize: 11, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>{format(parseISO(p.updated_at), 'MMM d, yyyy')}</td>
                  <td style={{ padding: '10px 14px' }}>
                    {p.reviewed ? <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>Reviewed</span> : (
                      <button onClick={() => { setReviewTarget(p); setReviewRating(5); setReviewComment(''); }} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, border: '1px solid var(--border)', borderRadius: 7, padding: '6px 9px', color: 'var(--gold)', background: 'transparent', cursor: 'pointer', fontSize: 11 }}>
                        <Star size={12} /> Review seller
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {reviewTarget && (
        <div onClick={() => !submittingReview && setReviewTarget(null)} style={{ position: 'fixed', inset: 0, zIndex: 1000, background: 'rgba(0,0,0,.65)', display: 'grid', placeItems: 'center', padding: 16 }}>
          <form onSubmit={submitReview} onClick={e => e.stopPropagation()} style={{ width: 'min(100%, 440px)', background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 14, padding: 22 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <h2 style={{ margin: 0, color: 'var(--text-primary)', fontSize: 18 }}>Review seller</h2>
              <button type="button" onClick={() => setReviewTarget(null)} aria-label="Close review" style={{ border: 0, color: 'var(--text-muted)', background: 'transparent', cursor: 'pointer' }}><X size={18} /></button>
            </div>
            <div style={{ color: 'var(--text-muted)', fontSize: 12, marginBottom: 16 }}>{reviewTarget.listing_title} · {reviewTarget.seller_name}</div>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16 }} aria-label={`Rating: ${reviewRating} out of 5`}>
              {[1, 2, 3, 4, 5].map(value => (
                <button key={value} type="button" onClick={() => setReviewRating(value)} aria-label={`${value} star${value === 1 ? '' : 's'}`} style={{ padding: 2, border: 0, background: 'transparent', color: value <= reviewRating ? 'var(--gold)' : 'var(--border)', cursor: 'pointer' }}><Star size={24} fill={value <= reviewRating ? 'currentColor' : 'none'} /></button>
              ))}
            </div>
            <textarea value={reviewComment} onChange={e => setReviewComment(e.target.value)} maxLength={1000} placeholder="Share a short note about the transaction (optional)" style={{ width: '100%', minHeight: 100, boxSizing: 'border-box', border: '1px solid var(--border)', borderRadius: 8, padding: 10, color: 'var(--text-primary)', background: 'var(--background)', resize: 'vertical' }} />
            <button disabled={submittingReview} type="submit" style={{ width: '100%', marginTop: 14, padding: 11, border: 0, borderRadius: 8, background: 'var(--gold)', color: '#17130a', fontWeight: 700, cursor: submittingReview ? 'wait' : 'pointer' }}>{submittingReview ? 'Submitting…' : 'Submit review'}</button>
          </form>
        </div>
      )}
    </div>
  );
}
