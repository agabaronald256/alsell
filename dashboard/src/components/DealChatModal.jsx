import { useCallback, useEffect, useRef, useState } from 'react';
import { Send, X } from 'lucide-react';
import api from '../lib/api';
import useAuthStore from '../store/auth';

export default function DealChatModal({ offer, onClose }) {
  const user = useAuthStore((state) => state.user);
  const [messages, setMessages] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const bottomRef = useRef(null);

  const loadMessages = useCallback(async (initial = false) => {
    try {
      const result = await api.get(`/messages/${offer.id}`);
      setMessages(Array.isArray(result) ? result : []);
      setError('');
    } catch (loadError) {
      setError(loadError?.error || 'Could not load this conversation. Try again.');
    } finally {
      if (initial) setLoading(false);
    }
  }, [offer.id]);

  useEffect(() => {
    const initialLoad = window.setTimeout(() => loadMessages(true), 0);
    const interval = window.setInterval(() => loadMessages(), 4000);
    return () => {
      window.clearTimeout(initialLoad);
      window.clearInterval(interval);
    };
  }, [loadMessages]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  const sendMessage = async (event) => {
    event.preventDefault();
    const message = body.trim();
    if (!message || sending) return;
    setSending(true);
    try {
      await api.post('/messages', { offer_id: offer.id, body: message });
      setBody('');
      await loadMessages();
    } catch (sendError) {
      setError(sendError?.error || 'Could not send your message. Try again.');
    } finally {
      setSending(false);
    }
  };

  const otherParty = String(offer.buyer_id) === String(user?.id)
    ? (offer.seller_name || 'Seller')
    : (offer.buyer_name || 'Buyer');

  return (
    <div role="presentation" onMouseDown={(event) => event.target === event.currentTarget && onClose()} style={{ position: 'fixed', inset: 0, zIndex: 500, display: 'grid', placeItems: 'center', padding: 16, background: 'rgba(0,0,0,.78)' }}>
      <section role="dialog" aria-modal="true" aria-labelledby="deal-chat-title" style={{ width: 'min(100%, 560px)', height: 'min(680px, 86vh)', display: 'flex', flexDirection: 'column', overflow: 'hidden', border: '1px solid var(--border2)', borderRadius: 16, background: 'var(--surface)' }}>
        <header style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '16px 20px', borderBottom: '1px solid var(--border)' }}>
          <div style={{ minWidth: 0 }}>
            <h2 id="deal-chat-title" style={{ margin: 0, color: 'var(--text-primary)', fontSize: 16 }}>{otherParty}</h2>
            <div style={{ marginTop: 3, color: 'var(--text-muted)', fontSize: 12 }}>{offer.listing_title} · UGX {Number(offer.amount).toLocaleString()}</div>
          </div>
          <button type="button" onClick={onClose} aria-label="Close conversation" style={{ width: 34, height: 34, display: 'grid', placeItems: 'center', border: '1px solid var(--border)', borderRadius: 9, color: 'var(--text-secondary)', background: 'transparent' }}><X size={17} /></button>
        </header>

        <div style={{ padding: '12px 16px', color: 'var(--text-secondary)', background: 'var(--surface2)', fontSize: 12, lineHeight: 1.5 }}>
          Agree on the item, payment, and pickup or delivery here. AlSell does not process payment or delivery for this deal.
        </div>

        <div aria-live="polite" style={{ flex: 1, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 10, padding: 16 }}>
          {loading ? <div role="status" style={{ margin: 'auto', color: 'var(--text-muted)', fontSize: 12 }}>Loading conversation…</div> : messages.length === 0 ? (
            <div style={{ margin: 'auto', maxWidth: 300, color: 'var(--text-muted)', fontSize: 13, textAlign: 'center' }}>No messages yet. Send a message to agree on the next step.</div>
          ) : messages.map((message) => {
            const mine = String(message.sender_id) === String(user?.id);
            return <div key={message.id} style={{ alignSelf: mine ? 'flex-end' : 'flex-start', maxWidth: '82%', padding: '9px 12px', borderRadius: mine ? '12px 12px 3px 12px' : '12px 12px 12px 3px', color: mine ? 'var(--black)' : 'var(--text-primary)', background: mine ? 'var(--gold)' : 'var(--surface2)' }}>
              {!mine && <div style={{ marginBottom: 3, fontSize: 10, fontWeight: 700 }}>{message.sender_name || otherParty}</div>}
              <div style={{ fontSize: 13, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{message.body}</div>
              <div style={{ marginTop: 4, opacity: .65, fontSize: 10 }}>{new Date(message.sent_at).toLocaleString()}</div>
            </div>;
          })}
          <div ref={bottomRef} />
        </div>

        {error && <div role="alert" style={{ padding: '0 16px 10px', color: 'var(--red)', fontSize: 12 }}>{error}</div>}
        <form onSubmit={sendMessage} style={{ display: 'flex', gap: 8, padding: 14, borderTop: '1px solid var(--border)' }}>
          <input value={body} onChange={(event) => setBody(event.target.value)} maxLength={2000} placeholder="Write a message…" aria-label="Message" style={{ flex: 1, minWidth: 0, padding: '10px 12px', border: '1px solid var(--border2)', borderRadius: 9, color: 'var(--text-primary)', background: 'var(--surface2)' }} />
          <button type="submit" disabled={sending || !body.trim()} aria-label="Send message" style={{ display: 'inline-flex', alignItems: 'center', gap: 7, padding: '0 14px', border: 0, borderRadius: 9, color: 'var(--black)', background: 'var(--gold)', fontWeight: 700, opacity: sending || !body.trim() ? .6 : 1 }}><Send size={15} /> Send</button>
        </form>
      </section>
    </div>
  );
}
