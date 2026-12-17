import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { apiRequest } from './api';

type Offer = {
  id: number;
  buyer_id: number | string;
  seller_id: number | string;
  amount: number;
  status: string;
  listing_title: string;
  listing_price: number;
  buyer_name?: string;
};
type Listing = { id: number | string; title: string; price: number; status: string; category: string; location: string; description?: string; condition?: string; photos?: string[] | string; latitude?: number | null; longitude?: number | null; offer_count?: number; favourite_count?: number };
type Message = { id: number; sender_id: number | string; sender_name?: string; body: string; sent_at: string };
type Props = { token: string; userId: number | string };

const palette = { bg: '#0D0D0D', panel: '#171717', panel2: '#202020', line: '#2C2C2C', gold: '#D3B152', goldSoft: '#F1D98E', white: '#F8F7F2', muted: '#A3A3A3', green: '#6DBB82', red: '#F07676' };
const ugx = (amount: number) => `UGX ${Number(amount || 0).toLocaleString('en-UG')}`;

function Action({ title, onPress, secondary = false, danger = false, disabled = false }: { title: string; onPress: () => void; secondary?: boolean; danger?: boolean; disabled?: boolean }) {
  return <Pressable accessibilityRole="button" onPress={onPress} disabled={disabled} style={[styles.action, secondary && styles.actionSecondary, danger && styles.actionDanger, disabled && styles.disabled]}><Text style={[styles.actionText, secondary && styles.actionTextSecondary, danger && styles.actionTextDanger]}>{title}</Text></Pressable>;
}

function ScreenTitle({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={styles.titleWrap}><Text style={styles.eyebrow}>ALSELL WORKSPACE</Text><Text style={styles.title}>{title}</Text><Text style={styles.subtitle}>{subtitle}</Text></View>;
}

export default function MarketplaceWorkspaces({ token, userId, onEdit }: Props & { onEdit: (listing: Listing) => void }) {
  const [screen, setScreen] = useState<'home' | 'seller' | 'offers' | 'chat'>('home');
  const [activeOffer, setActiveOffer] = useState<Offer | null>(null);
  const openChat = (offer: Offer) => { setActiveOffer(offer); setScreen('chat'); };
  if (screen === 'seller') return <SellerWorkspace token={token} onBack={() => setScreen('home')} onChat={openChat} onEdit={onEdit} />;
  if (screen === 'offers') return <OffersWorkspace token={token} userId={userId} onBack={() => setScreen('home')} onChat={openChat} />;
  if (screen === 'chat' && activeOffer) return <DealConversation token={token} userId={userId} offer={activeOffer} onBack={() => setScreen(String(activeOffer.seller_id) === String(userId) ? 'seller' : 'offers')} />;

  return <View style={styles.workspaceMenu}>
    <ScreenTitle title="Your marketplace" subtitle="Manage what you sell and keep buyer conversations moving." />
    <Action title="Seller workspace  ›" onPress={() => setScreen('seller')} />
    <Action title="Offers and messages  ›" onPress={() => setScreen('offers')} secondary />
  </View>;
}

function SellerWorkspace({ token, onBack, onChat, onEdit }: { token: string; onBack: () => void; onChat: (offer: Offer) => void; onEdit: (listing: Listing) => void }) {
  const [overview, setOverview] = useState<any>(null);
  const [listings, setListings] = useState<Listing[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [working, setWorking] = useState<number | string | null>(null);
  const [counterAmounts, setCounterAmounts] = useState<Record<number, string>>({});

  const load = useCallback(async () => {
    setBusy(true); setError('');
    try {
      const [stats, listingData, offerData] = await Promise.all([
        apiRequest<any>('/seller/overview', {}, token),
        apiRequest<{ listings: Listing[] }>('/seller/listings?page=1&limit=50', {}, token),
        apiRequest<{ offers: Offer[] }>('/seller/offers?page=1&limit=50', {}, token),
      ]);
      setOverview(stats); setListings(listingData.listings || []); setOffers(offerData.offers || []);
    } catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Could not load seller workspace.'); }
    finally { setBusy(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const updateListing = async (listing: Listing, status: string) => {
    setWorking(listing.id);
    try { await apiRequest(`/listings/${listing.id}`, { method: 'PATCH', body: JSON.stringify({ status }) }, token); await load(); }
    catch (err) { Alert.alert('Could not update listing', err instanceof Error ? err.message : 'Please try again.'); }
    finally { setWorking(null); }
  };
  const updateOffer = async (offer: Offer, action: 'accept' | 'decline') => {
    setWorking(offer.id);
    try { await apiRequest(`/offers/${offer.id}/${action}`, { method: 'PATCH' }, token); await load(); }
    catch (err) { Alert.alert('Could not update offer', err instanceof Error ? err.message : 'Please try again.'); }
    finally { setWorking(null); }
  };
  const counterOffer = async (offer: Offer) => {
    const amount = Number(counterAmounts[offer.id]);
    if (!Number.isFinite(amount) || amount <= 0) { Alert.alert('Enter a counter offer', 'Enter a positive amount in UGX.'); return; }
    setWorking(offer.id);
    try { await apiRequest(`/offers/${offer.id}/counter`, { method: 'PATCH', body: JSON.stringify({ amount }) }, token); await load(); }
    catch (err) { Alert.alert('Could not send counter offer', err instanceof Error ? err.message : 'Please try again.'); }
    finally { setWorking(null); }
  };

  return <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.backRow}><Action title="‹  Account" onPress={onBack} secondary /></View>
    <ScreenTitle title="Seller workspace" subtitle="Listings, buyer interest and offers in one place." />
    {busy ? <ActivityIndicator color={palette.gold} style={styles.loader} /> : error ? <View style={styles.panel}><Text style={styles.error}>{error}</Text><Action title="Try again" onPress={load} secondary /></View> : <>
      <View style={styles.statsRow}>
        <Stat label="Active listings" value={overview?.listings?.active ?? 0} />
        <Stat label="Offers to review" value={overview?.offers?.pending ?? 0} />
        <Stat label="Completed" value={overview?.listings?.sold ?? 0} />
      </View>
      <Text style={styles.sectionTitle}>Incoming offers</Text>
      {offers.length ? offers.map((offer) => <View key={offer.id} style={styles.panel}>
        <Text style={styles.itemTitle}>{offer.listing_title}</Text>
        <Text style={styles.body}>{offer.buyer_name || 'Buyer'} · {ugx(offer.amount)} · {offer.status}</Text>
        <View style={styles.actionsRow}>
          {offer.status === 'pending' && <><Action title="Accept" onPress={() => updateOffer(offer, 'accept')} disabled={working === offer.id} /><Action title="Decline" onPress={() => updateOffer(offer, 'decline')} secondary disabled={working === offer.id} /></>}
          <Action title="Message buyer" onPress={() => onChat(offer)} secondary />
        </View>
        {offer.status === 'pending' && <View style={styles.counterRow}><TextInput accessibilityLabel="Counter offer amount in UGX" value={counterAmounts[offer.id] || ''} onChangeText={(value) => setCounterAmounts((current) => ({ ...current, [offer.id]: value.replace(/[^\d]/g, '') }))} keyboardType="numeric" placeholder="Counter amount · UGX" placeholderTextColor="#777" style={styles.counterInput} /><Action title="Counter" onPress={() => counterOffer(offer)} secondary disabled={working === offer.id} /></View>}
        {offer.status === 'accepted' && <Text style={styles.hint}>Offer accepted. Message the buyer to agree on inspection, payment and pickup or delivery.</Text>}
      </View>) : <Text style={styles.empty}>No offers yet. New buyer offers will appear here.</Text>}

      <Text style={styles.sectionTitle}>Your listings</Text>
      {listings.length ? listings.map((listing) => <View key={listing.id} style={styles.panel}>
        <Text style={styles.itemTitle}>{listing.title}</Text>
        <Text style={styles.body}>{ugx(listing.price)} · {listing.status} · {listing.offer_count || 0} offers</Text>
        <View style={styles.actionsRow}>
          <Action title="Edit" onPress={() => onEdit(listing)} secondary />
          {listing.status === 'active' && <Action title="Pause" onPress={() => updateListing(listing, 'paused')} secondary disabled={working === listing.id} />}
          {['paused', 'reserved'].includes(listing.status) && <Action title={listing.status === 'reserved' ? 'Release reservation' : 'Republish'} onPress={() => listing.status === 'reserved' ? Alert.alert('Release this reservation?', 'This makes the item available to other buyers again.', [{ text: 'Keep reserved', style: 'cancel' }, { text: 'Release', onPress: () => updateListing(listing, 'active') }]) : updateListing(listing, 'active')} secondary disabled={working === listing.id} />}
          {['active', 'paused', 'reserved'].includes(listing.status) && <Action title="Mark sold" onPress={() => Alert.alert('Mark this item sold?', 'Only do this after you and the buyer have completed the handover.', [{ text: 'Keep listed', style: 'cancel' }, { text: 'Mark sold', onPress: () => updateListing(listing, 'sold') }])} secondary disabled={working === listing.id} />}
        </View>
      </View>) : <Text style={styles.empty}>You have no listings yet. Use Sell to post your first item.</Text>}
    </>}
  </ScrollView>;
}

function OffersWorkspace({ token, userId, onBack, onChat }: { token: string; userId: number | string; onBack: () => void; onChat: (offer: Offer) => void }) {
  const [offers, setOffers] = useState<Offer[]>([]);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try { setOffers(await apiRequest<Offer[]>('/offers/mine', {}, token)); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Could not load offers.'); }
    finally { setBusy(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);
  return <ScrollView contentContainerStyle={styles.content}>
    <View style={styles.backRow}><Action title="‹  Account" onPress={onBack} secondary /></View>
    <ScreenTitle title="Offers and messages" subtitle="Continue price discussions and coordinate the handover." />
    {busy ? <ActivityIndicator color={palette.gold} style={styles.loader} /> : error ? <View style={styles.panel}><Text style={styles.error}>{error}</Text><Action title="Try again" onPress={load} secondary /></View> : offers.length ? offers.map((offer) => {
      const seller = String(offer.seller_id) === String(userId);
      return <View key={offer.id} style={styles.panel}>
        <Text style={styles.itemTitle}>{offer.listing_title}</Text>
        <Text style={styles.body}>{seller ? `Buyer: ${offer.buyer_name || 'AlSell member'}` : 'Your offer'} · {ugx(offer.amount)}</Text>
        <Text style={styles.status}>{offer.status.toUpperCase()}</Text>
        {!seller && offer.status === 'countered' && <View style={styles.actionsRow}><Action title="Accept counter" onPress={async () => { try { await apiRequest(`/offers/${offer.id}/accept-counter`, { method: 'PATCH' }, token); await load(); } catch (err) { Alert.alert('Could not accept counter', err instanceof Error ? err.message : 'Please try again.'); } }} /><Action title="Decline counter" onPress={async () => { try { await apiRequest(`/offers/${offer.id}/decline-counter`, { method: 'PATCH' }, token); await load(); } catch (err) { Alert.alert('Could not decline counter', err instanceof Error ? err.message : 'Please try again.'); } }} secondary /></View>}
        <Action title={offer.status === 'accepted' ? 'Arrange payment and handover  ›' : 'Open conversation  ›'} onPress={() => onChat(offer)} secondary />
      </View>;
    }) : <View style={styles.panel}><Text style={styles.itemTitle}>No offers yet</Text><Text style={styles.body}>Offers you send or receive will be kept here.</Text></View>}
  </ScrollView>;
}

function DealConversation({ token, userId, offer, onBack }: { token: string; userId: number | string; offer: Offer; onBack: () => void }) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    try { setMessages(await apiRequest<Message[]>(`/messages/${offer.id}`, {}, token)); setError(''); }
    catch (loadError) { setError(loadError instanceof Error ? loadError.message : 'Could not load this conversation.'); }
    finally { setBusy(false); }
  }, [offer.id, token]);
  useEffect(() => { setBusy(true); load(); const timer = setInterval(load, 8000); return () => clearInterval(timer); }, [load]);
  const send = async () => {
    const clean = body.trim(); if (!clean || sending) return;
    setSending(true);
    try { await apiRequest('/messages', { method: 'POST', body: JSON.stringify({ offer_id: offer.id, body: clean }) }, token); setBody(''); await load(); }
    catch (sendError) { Alert.alert('Message not sent', sendError instanceof Error ? sendError.message : 'Try again.'); }
    finally { setSending(false); }
  };
  const seller = String(offer.seller_id) === String(userId);
  return <View style={styles.chatRoot}>
    <View style={styles.chatHeader}><Action title="‹  Back" onPress={onBack} secondary /><View style={styles.chatHeaderCopy}><Text numberOfLines={1} style={styles.itemTitle}>{offer.listing_title}</Text><Text style={styles.body}>{ugx(offer.amount)} · {offer.status}</Text></View></View>
    {offer.status === 'accepted' && <View style={styles.handover}><Text style={styles.handoverTitle}>Offer accepted</Text><Text style={styles.handoverText}>{seller ? 'Confirm the item is available and agree on a safe inspection, payment and pickup or delivery.' : 'Confirm the item condition and agree with the seller on safe payment and pickup or delivery.'} AlSell does not collect payment for this deal.</Text></View>}
    {busy && !messages.length ? <ActivityIndicator color={palette.gold} style={styles.loader} /> : <ScrollView contentContainerStyle={styles.messageList}>
      {error ? <Text style={styles.error}>{error}</Text> : messages.length ? messages.map((message) => {
        const own = String(message.sender_id) === String(userId);
        return <View key={message.id} style={[styles.message, own ? styles.messageOwn : styles.messageOther]}><Text style={styles.messageSender}>{own ? 'You' : message.sender_name || 'AlSell member'}</Text><Text style={styles.messageBody}>{message.body}</Text></View>;
      }) : <Text style={styles.empty}>Start the conversation with the other party.</Text>}
    </ScrollView>}
    <View style={styles.composer}><TextInput accessibilityLabel="Write a message" value={body} onChangeText={setBody} placeholder="Ask a question or agree on handover…" placeholderTextColor="#777" multiline maxLength={2000} style={styles.composerInput} /><Action title={sending ? '…' : 'Send'} onPress={send} disabled={sending || !body.trim()} /></View>
  </View>;
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return <View style={styles.stat}><Text style={styles.statValue}>{value}</Text><Text style={styles.statLabel}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  workspaceMenu: { marginTop: 18, padding: 16, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 16 },
  content: { paddingHorizontal: 18, paddingTop: 12, paddingBottom: 30 },
  titleWrap: { paddingTop: 12, paddingBottom: 17 },
  eyebrow: { color: palette.muted, fontSize: 10, letterSpacing: 1.4, fontWeight: '800' },
  title: { color: palette.white, fontSize: 24, fontWeight: '800', marginTop: 6 },
  subtitle: { color: palette.muted, fontSize: 12, lineHeight: 18, marginTop: 6 },
  backRow: { alignItems: 'flex-start', marginBottom: 4 },
  panel: { backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 13, padding: 14, marginBottom: 10 },
  itemTitle: { color: palette.white, fontSize: 14, fontWeight: '700' },
  body: { color: palette.muted, fontSize: 11, lineHeight: 16, marginTop: 5 },
  hint: { color: palette.goldSoft, fontSize: 11, lineHeight: 17, marginTop: 9 },
  status: { color: palette.goldSoft, fontSize: 9, fontWeight: '800', letterSpacing: 1, marginTop: 8 },
  sectionTitle: { color: palette.white, fontSize: 15, fontWeight: '800', marginTop: 16, marginBottom: 9 },
  statsRow: { flexDirection: 'row', gap: 8 },
  stat: { flex: 1, backgroundColor: palette.panel, borderWidth: 1, borderColor: palette.line, borderRadius: 12, padding: 12 },
  statValue: { color: palette.gold, fontSize: 20, fontWeight: '800' },
  statLabel: { color: palette.muted, fontSize: 9, marginTop: 4 },
  actionsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginTop: 10 },
  action: { minHeight: 38, paddingHorizontal: 12, paddingVertical: 9, backgroundColor: palette.gold, borderRadius: 9, justifyContent: 'center', alignItems: 'center', marginTop: 10 },
  actionSecondary: { backgroundColor: palette.panel2, borderColor: '#393939', borderWidth: 1 },
  actionDanger: { backgroundColor: '#321E1E', borderColor: '#653535', borderWidth: 1 },
  actionText: { color: palette.bg, fontSize: 11, fontWeight: '800' },
  actionTextSecondary: { color: palette.goldSoft },
  actionTextDanger: { color: palette.red },
  disabled: { opacity: 0.5 },
  empty: { color: palette.muted, fontSize: 12, lineHeight: 18, paddingVertical: 14 },
  error: { color: palette.red, fontSize: 12, lineHeight: 18, marginBottom: 8 },
  loader: { marginVertical: 28 },
  chatRoot: { flex: 1, backgroundColor: palette.bg },
  chatHeader: { minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, borderBottomWidth: 1, borderBottomColor: palette.line },
  chatHeaderCopy: { flex: 1 },
  handover: { margin: 12, padding: 12, borderRadius: 11, backgroundColor: '#211E15', borderWidth: 1, borderColor: '#514526' },
  handoverTitle: { color: palette.goldSoft, fontSize: 12, fontWeight: '800' },
  handoverText: { color: palette.white, fontSize: 11, lineHeight: 17, marginTop: 5 },
  messageList: { padding: 14, gap: 9, flexGrow: 1, justifyContent: 'flex-end' },
  message: { maxWidth: '86%', padding: 11, borderRadius: 12 },
  messageOwn: { alignSelf: 'flex-end', backgroundColor: '#342D1B' },
  messageOther: { alignSelf: 'flex-start', backgroundColor: palette.panel },
  messageSender: { color: palette.goldSoft, fontSize: 9, fontWeight: '800', marginBottom: 4 },
  messageBody: { color: palette.white, fontSize: 12, lineHeight: 18 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8, paddingHorizontal: 12, paddingVertical: 9, borderTopWidth: 1, borderTopColor: palette.line },
  composerInput: { flex: 1, maxHeight: 100, minHeight: 44, color: palette.white, backgroundColor: palette.panel2, borderWidth: 1, borderColor: '#393939', borderRadius: 10, paddingHorizontal: 12, paddingVertical: 9, fontSize: 12 },
  counterRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 7 },
  counterInput: { flex: 1, minHeight: 38, color: palette.white, backgroundColor: palette.panel2, borderWidth: 1, borderColor: '#393939', borderRadius: 9, paddingHorizontal: 10, fontSize: 11 },
});
