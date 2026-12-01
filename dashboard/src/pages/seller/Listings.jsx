import { useEffect, useState } from 'react';
import api from '../../lib/api';
import Pagination from '../../components/Pagination';
import DashboardEditForm from '../../components/DashboardEditForm';
import toast from 'react-hot-toast';

export default function SellerListings() {
  const [listings, setListings] = useState([]);
  const [listingPages, setListingPages] = useState(1);
  const [filter, setFilter] = useState(() => new URLSearchParams(window.location.search).get('status') || '');
  const [page, setPage] = useState(1);
  const [editingListing, setEditingListing] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reload, setReload] = useState(0);
  const [removingId, setRemovingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const query = new URLSearchParams({ page: String(page) });
        if (filter) query.set('status', filter);
        const res = await api.get(`/seller/listings?${query.toString()}`);
        if (cancelled) return;
        setListings(res.listings || []);
        setListingPages(res.pages || 1);
        setLoadError(false);
      } catch {
        if (cancelled) return;
        setLoadError(true);
        toast.error('Could not load your listings');
      } finally { if (!cancelled) setLoading(false); }
    };
    load();
    return () => { cancelled = true; };
  }, [page, filter, reload]);

  const handleRemove = async (listing) => {
    if (!window.confirm(`Remove “${listing.title}” from your listings?`)) return;
    setRemovingId(listing.id);
    try {
      await api.delete(`/listings/${listing.id}`);
      setListings((current) => current.map((item) => item.id === listing.id ? { ...item, status: 'removed' } : item));
      toast.success('Listing removed');
    } catch (err) {
      toast.error(err.error || 'Could not remove listing');
    } finally { setRemovingId(null); }
  };

  const handleStatusChange = async (id, status) => {
    setUpdatingId(id);
    try {
      await api.patch(`/listings/${id}`, { status });
      setLoading(true);
      setReload((value) => value + 1);
      toast.success('Listing updated');
    } catch { toast.error('Failed to update listing'); }
    finally { setUpdatingId(null); }
  };

  const markSold = (listing) => {
    const confirmed = window.confirm(`Confirm that payment and handover for “${listing.title}” are complete. This will close the listing and notify the buyer.`);
    if (confirmed) handleStatusChange(listing.id, 'sold');
  };

  const filtered = listings;

  if (loading) return <div role="status" style={{ padding: 32, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>Loading your listings…</div>;

  return (
    <div style={{ padding: 28 }}>
      <div style={{ marginBottom: 20 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: 'var(--text-primary)', marginBottom: 4 }}>My Listings</h1>
          <div style={{ fontSize: 12, fontFamily: 'var(--font-mono)', color: 'var(--text-muted)' }}>Manage the items you offer on AlSell</div>
      </div>

      {loadError && <div role="alert" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, marginBottom: 16, padding: '14px 16px', border: '1px solid rgba(224,80,80,.3)', borderRadius: 10, background: 'var(--red-dim)', color: 'var(--text-primary)' }}>
        <span>We could not retrieve your listings. Your items have not been changed.</span>
        <button type="button" onClick={() => { setLoading(true); setReload((value) => value + 1); }} style={{ padding: '7px 12px', border: '1px solid var(--border2)', borderRadius: 7, color: 'var(--text-primary)', background: 'var(--surface2)' }}>Try again</button>
      </div>}

      <div style={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 12, overflow: 'hidden' }}>
        <div style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>All listings</div>
          <select value={filter} onChange={e => { setFilter(e.target.value); setPage(1); }}
            style={{ background: 'var(--surface2)', border: '1px solid var(--border)', borderRadius: 6, padding: '4px 8px', fontSize: 11, color: 'var(--text-primary)', cursor: 'pointer', outline: 'none', fontFamily: 'var(--font-mono)' }}>
            <option value="">All</option>
            <option value="active">Active</option>
            <option value="draft">Draft</option>
            <option value="pending">Pending review</option>
            <option value="sold">Sold</option>
            <option value="paused">Paused</option>
            <option value="reserved">Reserved</option>
            <option value="removed">Removed</option>
          </select>
        </div>
        {filtered.length === 0 ? (
          <div style={{ padding: 40, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>{filter ? 'No listings match this status.' : 'You have not posted any listings yet.'}</div>
        ) : filtered.map(l => (
          <div key={l.id} style={{ padding: '12px 16px', borderBottom: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 10 }}>
            {l.photos?.[0] && <img src={l.photos[0]} alt="" style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'cover', flexShrink: 0 }} />}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{l.title}</div>
              <div style={{ fontSize: 14, fontWeight: 700, fontFamily: 'var(--font-mono)', color: 'var(--gold)' }}>UGX {Number(l.price).toLocaleString()}</div>
              <div style={{ marginTop: 2, color: 'var(--text-muted)', font: '10px var(--font-mono)' }}>Listing #{l.id}</div>
              <div style={{ display: 'flex', gap: 12, marginTop: 3, fontSize: 11, color: 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>
                <span>{l.offer_count} offers</span>
                <span>{l.favourite_count} saves</span>
                <span>{l.view_count || 0} views</span>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-end' }}>
              <span style={{ fontSize: 10, fontWeight: 600, padding: '2px 7px', borderRadius: 20, background: l.status === 'active' ? 'var(--green-dim)' : l.status === 'sold' ? 'var(--blue-dim)' : 'var(--surface3)', color: l.status === 'active' ? 'var(--green)' : l.status === 'sold' ? 'var(--blue)' : 'var(--text-muted)', fontFamily: 'var(--font-mono)' }}>{l.status}</span>
              <div style={{ display: 'flex', gap: 4 }}>
                {l.status === 'active' && <button disabled={updatingId === l.id} onClick={() => handleStatusChange(l.id, 'paused')} style={{ fontSize: 10, background: 'var(--surface3)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--text-muted)', cursor: 'pointer' }}>Pause</button>}
                {l.status === 'paused' && <button onClick={() => handleStatusChange(l.id, 'active')} style={{ fontSize: 10, background: 'var(--green-dim)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--green)', cursor: 'pointer' }}>Activate</button>}
                {l.status === 'draft' && <button onClick={() => handleStatusChange(l.id, 'active')} style={{ fontSize: 10, background: 'var(--green-dim)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--green)', cursor: 'pointer' }}>Publish</button>}
                {l.status === 'pending' && <button onClick={() => handleStatusChange(l.id, 'draft')} style={{ fontSize: 10, background: 'var(--surface3)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--text-muted)', cursor: 'pointer' }}>Withdraw</button>}
                {l.status === 'reserved' && <button type="button" disabled={updatingId === l.id} onClick={() => markSold(l)} style={{ fontSize: 10, background: 'var(--green-dim)', border: 'none', borderRadius: 5, padding: '4px 8px', color: 'var(--green)', cursor: updatingId === l.id ? 'wait' : 'pointer', opacity: updatingId === l.id ? .65 : 1 }}>{updatingId === l.id ? 'Updating…' : 'Mark sold'}</button>}
                {l.status !== 'removed' && <button onClick={() => setEditingListing(l)} style={{ fontSize: 10, background: 'var(--gold-dim)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--gold)', cursor: 'pointer' }}>Edit</button>}
                {!['removed', 'reserved', 'sold'].includes(l.status) && <button type="button" disabled={removingId === l.id} onClick={() => handleRemove(l)} style={{ fontSize: 10, background: 'var(--red-dim)', border: 'none', borderRadius: 5, padding: '2px 7px', color: 'var(--red)', cursor: removingId === l.id ? 'wait' : 'pointer', opacity: removingId === l.id ? .65 : 1 }}>{removingId === l.id ? 'Removing…' : 'Remove'}</button>}
              </div>
            </div>
          </div>
        ))}
        <Pagination page={page} pages={listingPages} onPageChange={setPage} />
      </div>

      {editingListing && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 200, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'flex-start', justifyContent: 'center', padding: '40px 20px', overflowY: 'auto' }}>
          <div style={{ background: 'var(--surface)', borderRadius: 16, width: '100%', maxWidth: 500, overflow: 'hidden' }}>
            <div style={{ background: 'var(--black)', padding: '18px 24px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#fff' }}>Edit listing</div>
              <button onClick={() => setEditingListing(null)} style={{ background: 'rgba(255,255,255,0.08)', border: 'none', borderRadius: '50%', width: 28, height: 28, color: '#fff', cursor: 'pointer', fontSize: 14 }}>×</button>
            </div>
            <DashboardEditForm
              listing={editingListing}
              onSave={async (form) => {
                try {
                  await api.patch(`/listings/${editingListing.id}`, form);
                  setListings(prev => prev.map(l => l.id === editingListing.id ? { ...l, ...form } : l));
                  setEditingListing(null);
                  toast.success('Listing updated!');
                } catch (err) { toast.error(err.error || 'Failed to update'); }
              }}
              onCancel={() => setEditingListing(null)}
            />
          </div>
        </div>
      )}
    </div>
  );
}
