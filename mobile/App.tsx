import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';
import { API_BASE, apiRequest, clearToken, listingPhotos, readToken, readUser, resolveImageUrl, saveToken, saveUser } from './src/api';
import MarketplaceWorkspaces from './src/MarketplaceWorkspaces';

type User = { id: number | string; email: string; username: string; role: string };
type Listing = {
  id: number | string;
  title: string;
  description?: string;
  price: number;
  category: string;
  condition?: string;
  location: string;
  status?: string;
  photos?: string[] | string;
  created_at?: string;
  seller?: string;
  user_id?: number | string;
  is_verified?: boolean;
  is_auction?: boolean;
  auction_current_price?: number;
  latitude?: number | null;
  longitude?: number | null;
};
type ListingResponse = { listings: Listing[]; total: number; page: number; pages: number };
type Tab = 'explore' | 'saved' | 'sell' | 'account';
type Category = { id: string; label: string; icon: string };

const C = {
  black: '#0D0D0D',
  panel: '#171717',
  panel2: '#202020',
  line: '#2C2C2C',
  gold: '#D3B152',
  goldSoft: '#F1D98E',
  white: '#F8F7F2',
  muted: '#A3A3A3',
  green: '#6DBB82',
  red: '#F07676',
};

const CATEGORIES: Category[] = [
  { id: 'all', label: 'All', icon: '✦' },
  { id: 'electronics', label: 'Electronics', icon: '⌁' },
  { id: 'fashion', label: 'Fashion', icon: '◎' },
  { id: 'cars', label: 'Cars', icon: '◉' },
  { id: 'property', label: 'Property', icon: '⌂' },
  { id: 'home', label: 'Home', icon: '▦' },
  { id: 'hobbies', label: 'Hobbies', icon: '◆' },
  { id: 'books', label: 'Books', icon: '▤' },
  { id: 'sports', label: 'Sports', icon: '◉' },
  { id: 'other', label: 'Other', icon: '·' },
];

const TABS: { id: Tab; label: string; icon: string }[] = [
  { id: 'explore', label: 'Explore', icon: '⌕' },
  { id: 'saved', label: 'Saved', icon: '♡' },
  { id: 'sell', label: 'Sell', icon: '+' },
  { id: 'account', label: 'Account', icon: '◯' },
];

const formatUGX = (amount: number) => `UGX ${Number(amount || 0).toLocaleString('en-UG')}`;
const createRequestId = () => 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (char) => {
  const random = Math.floor(Math.random() * 16);
  return (char === 'x' ? random : (random & 0x3) | 0x8).toString(16);
});

function AppButton({ title, onPress, secondary = false, disabled = false }: {
  title: string; onPress: () => void; secondary?: boolean; disabled?: boolean;
}) {
  return (
    <Pressable onPress={onPress} disabled={disabled} style={({ pressed }) => [
      styles.button,
      secondary && styles.buttonSecondary,
      disabled && styles.buttonDisabled,
      pressed && !disabled && styles.pressed,
    ]}>
      <Text style={[styles.buttonText, secondary && styles.buttonSecondaryText]}>{title}</Text>
    </Pressable>
  );
}

function Field({ label, value, onChangeText, placeholder, keyboardType, multiline = false, secureTextEntry = false }: {
  label: string; value: string; onChangeText: (value: string) => void; placeholder: string;
  keyboardType?: 'default' | 'email-address' | 'numeric'; multiline?: boolean; secureTextEntry?: boolean;
}) {
  return (
    <View style={styles.fieldWrap}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor="#777"
        keyboardType={keyboardType || 'default'}
        autoCapitalize={keyboardType === 'email-address' ? 'none' : 'sentences'}
        secureTextEntry={secureTextEntry}
        multiline={multiline}
        style={[styles.input, multiline && styles.inputMultiline]}
      />
    </View>
  );
}

function ListingTile({ listing, saved, onOpen, onSave }: {
  listing: Listing; saved: boolean; onOpen: () => void; onSave: () => void;
}) {
  const photo = resolveImageUrl(listing.photos?.[0]);
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [photo]);
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.tile, pressed && styles.tilePressed]}>
      <View style={styles.tilePhotoWrap}>
        {photo && !imageFailed ? <Image source={{ uri: photo }} resizeMode="cover" style={styles.tilePhoto} onError={() => setImageFailed(true)} /> : (
          <View style={styles.photoEmpty}><Text style={styles.photoEmptyIcon}>✦</Text><Text style={styles.photoEmptyText}>AlSell</Text></View>
        )}
        <Pressable onPress={(event) => { event.stopPropagation(); onSave(); }} hitSlop={8} style={styles.heartButton} accessibilityLabel={saved ? 'Remove saved listing' : 'Save listing'}>
          <Text style={[styles.heartText, saved && styles.heartActive]}>{saved ? '♥' : '♡'}</Text>
        </Pressable>
      </View>
      <View style={styles.tileBody}>
        <Text style={styles.tilePrice}>{formatUGX(listing.is_auction ? listing.auction_current_price || listing.price : listing.price)}</Text>
        <Text numberOfLines={1} style={styles.tileTitle}>{listing.title}</Text>
        <View style={styles.tileMeta}>
          <Text numberOfLines={1} style={styles.tileLocation}>⌖ {listing.location}</Text>
          {listing.condition ? <Text style={styles.tileCondition}>{listing.condition}</Text> : null}
        </View>
      </View>
    </Pressable>
  );
}

export default function App() {
  const [tab, setTab] = useState<Tab>('explore');
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [booting, setBooting] = useState(true);
  const [listings, setListings] = useState<Listing[]>([]);
  const [saved, setSaved] = useState<Listing[]>([]);
  const [total, setTotal] = useState(0);
  const [category, setCategory] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<Listing | null>(null);
  const [editingListing, setEditingListing] = useState<Listing | null>(null);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [form, setForm] = useState({ title: '', description: '', price: '', category: 'electronics', condition: '', location: 'Kampala', status: 'active', latitude: null as number | null, longitude: null as number | null });
  const [locationBusy, setLocationBusy] = useState(false);
  const [photoUris, setPhotoUris] = useState<string[]>([]);
  const [photoUrls, setPhotoUrls] = useState<string[]>([]);
  const [sellBusy, setSellBusy] = useState(false);
  const [offerAmount, setOfferAmount] = useState('');
  const locationRequest = useRef(0);
  const listingSubmitLock = useRef(false);
  const listingRequestId = useRef(createRequestId());

  const fetchSaved = useCallback(async (activeToken: string) => {
    try {
      const result = await apiRequest<Listing[]>('/favourites', {}, activeToken);
      setSaved(result || []);
    } catch {
      setSaved([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    readToken().then(async (storedToken) => {
      if (!active) return;
      if (!storedToken) { setBooting(false); return; }
      try {
        const storedUser = await readUser<User>();
        const status = await apiRequest<{ role: string }>('/user/status', {}, storedToken);
        if (!storedUser) throw new Error('Missing account profile');
        const validUser = { ...storedUser, role: status.role };
        if (active) { setToken(storedToken); setUser(validUser); fetchSaved(storedToken); }
      } catch {
        await clearToken();
      } finally {
        if (active) setBooting(false);
      }
    });
    return () => { active = false; };
  }, [fetchSaved]);

  const loadListings = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    else setLoading(true);
    setError('');
    try {
      if (tab === 'saved') {
        if (!token) { setListings([]); setTotal(0); return; }
        const result = await apiRequest<Listing[]>('/favourites', {}, token);
        setListings(result || []);
        setTotal(result?.length || 0);
      } else {
        const params = new URLSearchParams({ limit: '50', page: '1', sort: 'newest' });
        if (category !== 'all') params.set('category', category);
        if (search.trim()) params.set('q', search.trim());
        const result = await apiRequest<ListingResponse>(`/listings?${params.toString()}`);
        setListings(result.listings || []);
        setTotal(result.total || 0);
      }
    } catch (loadError) {
      setListings([]);
      setTotal(0);
      setError(loadError instanceof Error ? loadError.message : 'Could not load listings');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [category, search, tab, token]);

  useEffect(() => { if (!booting) loadListings(); }, [booting, loadListings]);

  const savedIds = useMemo(() => new Set(saved.map((item) => String(item.id))), [saved]);

  const openListing = useCallback((listing: Listing) => {
    setSelected(listing);
    apiRequest<Listing>(`/listings/${listing.id}`)
      .then((details) => setSelected((current) => current && String(current.id) === String(listing.id) ? { ...current, ...details } : current))
      .catch(() => {});
  }, []);

  const toggleSave = async (listing: Listing) => {
    if (!token) {
      Alert.alert('Sign in to save', 'Create an AlSell account or sign in to keep listings you like.', [
        { text: 'Not now', style: 'cancel' }, { text: 'Sign in', onPress: () => setTab('account') },
      ]);
      return;
    }
    const exists = savedIds.has(String(listing.id));
    try {
      if (exists) await apiRequest(`/favourites/${listing.id}`, { method: 'DELETE' }, token);
      else await apiRequest('/favourites', { method: 'POST', body: JSON.stringify({ listing_id: listing.id }) }, token);
      await fetchSaved(token);
    } catch (saveError) {
      Alert.alert('Could not update saved listings', saveError instanceof Error ? saveError.message : 'Try again.');
    }
  };

  const signIn = async () => {
    if (!email.trim() || !password) { Alert.alert('Complete your details', 'Enter your email and password.'); return; }
    setAuthBusy(true);
    try {
      const path = authMode === 'login' ? '/auth/login' : '/auth/register';
      const body = authMode === 'login' ? { email: email.trim(), password } : { email: email.trim(), username: username.trim(), password };
      const result = await apiRequest<{ user: User; token: string; requires_2fa?: boolean }>(path, { method: 'POST', body: JSON.stringify(body) });
      if (result.requires_2fa) {
        Alert.alert('Extra sign-in step needed', 'This account has two-step verification enabled. Complete sign-in on the AlSell website for now.');
        return;
      }
      await saveToken(result.token);
      await saveUser(result.user);
      setToken(result.token);
      setUser(result.user);
      setPassword('');
      await fetchSaved(result.token);
      Alert.alert('Welcome to AlSell', `Signed in as ${result.user.username}.`);
    } catch (authError) {
      Alert.alert('Sign in failed', authError instanceof Error ? authError.message : 'Please try again.');
    } finally {
      setAuthBusy(false);
    }
  };

  const signOut = async () => {
    await clearToken();
    setToken(null);
    setUser(null);
    setSaved([]);
    setTab('explore');
  };

  useEffect(() => {
    if (selected) setOfferAmount(String(Math.round(Number(selected.price) * 0.85)));
  }, [selected]);

  const choosePhotos = async () => {
    if (!token) { setTab('account'); Alert.alert('Sign in to sell', 'Sign in before creating a listing.'); return; }
    const remaining = 10 - Math.max(photoUris.length, photoUrls.length);
    if (remaining <= 0) { Alert.alert('Photo limit reached', 'A listing can include up to 10 photos.'); return; }
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) { Alert.alert('Photo access needed', 'Allow AlSell to select listing photos from your library.'); return; }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: remaining, quality: 0.75 });
    if (result.canceled) return;
    const selectedAssets = result.assets.slice(0, remaining);
    setPhotoUris((previous) => [...previous, ...selectedAssets.map((asset) => asset.uri)].slice(0, 10));
    setSellBusy(true);
    try {
      const uploaded: string[] = [];
      for (const asset of selectedAssets) {
        const body = new FormData();
        body.append('images', { uri: asset.uri, name: asset.fileName || `alsell-${Date.now()}.jpg`, type: asset.mimeType || 'image/jpeg' } as unknown as Blob);
        const result = await apiRequest<{ urls: string[] }>('/images', { method: 'POST', body }, token);
        uploaded.push(...(result.urls || []));
      }
      setPhotoUrls((previous) => [...previous, ...uploaded].slice(0, 10));
      if (!uploaded.length) throw new Error('No photos were uploaded.');
    } catch (uploadError) {
      Alert.alert('Photo upload failed', uploadError instanceof Error ? uploadError.message : 'Check your connection and try again.');
      setPhotoUris((previous) => previous.filter((uri) => !selectedAssets.some((asset) => asset.uri === uri)));
    } finally {
      setSellBusy(false);
    }
  };

  const useDeviceLocation = async () => {
    setLocationBusy(true);
    const requestId = ++locationRequest.current;
    try {
      const permission = await Location.requestForegroundPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Location access needed', 'Allow AlSell to access your location while using the app to fill in the nearest area.');
        return;
      }
      const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const { latitude, longitude } = position.coords;
      setForm((current) => ({ ...current, latitude, longitude, location: `${latitude.toFixed(5)}, ${longitude.toFixed(5)}` }));
      try {
        const place = await apiRequest<{ location: string }>(`/location/reverse?latitude=${encodeURIComponent(latitude)}&longitude=${encodeURIComponent(longitude)}`);
        if (requestId === locationRequest.current && place.location) {
          setForm((current) => ({ ...current, location: place.location }));
        }
      } catch {
        // Coordinates remain in the location field if a place name cannot be resolved.
      }
    } catch {
      Alert.alert('Could not get your location', 'Check that location is turned on, or enter your area manually.');
    } finally {
      setLocationBusy(false);
    }
  };

  const createListing = async () => {
    if (listingSubmitLock.current) return;
    if (!token) { setTab('account'); return; }
    if (!form.title.trim() || !form.price || !form.location.trim() || !form.condition) {
      Alert.alert('Complete your listing', 'Enter a title, price and location, then choose the item condition.');
      return;
    }
    listingSubmitLock.current = true;
    setSellBusy(true);
    try {
      const payload = { ...form, title: form.title.trim(), price: Number(form.price), location: form.location.trim(), photos: photoUrls };
      const listing = editingListing
        ? await apiRequest<Listing>(`/listings/${editingListing.id}`, { method: 'PATCH', body: JSON.stringify(payload) }, token)
        : await apiRequest<Listing>('/listings', { method: 'POST', body: JSON.stringify({ ...payload, request_id: listingRequestId.current }) }, token);
      listingRequestId.current = createRequestId();
      setEditingListing(null);
      setForm({ title: '', description: '', price: '', category: 'electronics', condition: '', location: 'Kampala', status: 'active', latitude: null, longitude: null });
      setPhotoUris([]);
      setPhotoUrls([]);
      setTab(editingListing ? 'account' : 'explore');
      setCategory('all');
      setSearch('');
      setSelected(!editingListing && listing.status === 'active' ? listing : null);
      if (editingListing) Alert.alert('Listing updated', 'Your changes are saved.');
      else if (listing.status === 'draft') Alert.alert('Draft saved', 'Only you can see this listing. You can edit and publish it later from your seller dashboard.');
      else if (listing.status === 'pending') Alert.alert('Submitted for review', 'Only you can see this listing until AlSell reviews and approves it.');
      else Alert.alert('Listing published', 'Your item is now visible in the AlSell marketplace.');
    } catch (createError) {
      Alert.alert('Could not publish listing', createError instanceof Error ? createError.message : 'Please try again.');
    } finally {
      listingSubmitLock.current = false;
      setSellBusy(false);
    }
  };

  const editListing = (listing: Listing) => {
    setEditingListing(listing);
    setForm({
      title: listing.title,
      description: listing.description || '',
      price: String(listing.price || ''),
      category: listing.category || 'other',
      condition: listing.condition || '',
      location: listing.location || '',
      status: listing.status || 'active',
      latitude: listing.latitude ?? null,
      longitude: listing.longitude ?? null,
    });
    setPhotoUris([]);
    setPhotoUrls(listingPhotos(listing.photos));
    setTab('sell');
  };

  const sendOffer = async () => {
    if (!selected) return;
    if (!token) { setTab('account'); Alert.alert('Sign in to make an offer', 'Sign in to contact this seller.'); return; }
    const amount = Number(offerAmount);
    if (!Number.isFinite(amount) || amount <= 0) { Alert.alert('Enter an offer', 'Enter a positive amount in UGX.'); return; }
    try {
      await apiRequest('/offers', { method: 'POST', body: JSON.stringify({ listing_id: selected.id, amount }) }, token);
      Alert.alert('Offer sent', 'The seller has been notified of your offer.');
      setOfferAmount('');
    } catch (offerError) {
      Alert.alert('Could not send offer', offerError instanceof Error ? offerError.message : 'Please try again.');
    }
  };

  if (booting) return <View style={styles.boot}><ActivityIndicator color={C.gold} size="large" /></View>;

  return (
    <SafeAreaView style={styles.app} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      {selected ? (
        <ListingDetails
          listing={selected}
          saved={savedIds.has(String(selected.id))}
          onBack={() => setSelected(null)}
          onSave={() => toggleSave(selected)}
          offerAmount={offerAmount}
          setOfferAmount={setOfferAmount}
          onOffer={sendOffer}
        />
      ) : (
        <>
          {tab === 'explore' && (
            <ExploreScreen
              listings={listings}
              total={total}
              loading={loading}
              refreshing={refreshing}
              error={error}
              category={category}
              setCategory={setCategory}
              searchInput={searchInput}
              setSearchInput={setSearchInput}
              onSearch={() => setSearch(searchInput)}
              onRefresh={() => loadListings(true)}
              savedIds={savedIds}
              onOpen={openListing}
              onSave={toggleSave}
            />
          )}
          {tab === 'saved' && (
            <SavedScreen
              listings={listings}
              loading={loading}
              refreshing={refreshing}
              onRefresh={() => loadListings(true)}
              onOpen={openListing}
              savedIds={savedIds}
              onSave={toggleSave}
              signedIn={Boolean(user)}
              onSignIn={() => setTab('account')}
            />
          )}
          {tab === 'sell' && (
            <SellScreen
              signedIn={Boolean(user)}
              form={form}
              setForm={setForm}
              photoUris={photoUris}
              photoUrls={photoUrls}
              busy={sellBusy}
              locationBusy={locationBusy}
              onUseDeviceLocation={useDeviceLocation}
              onChoosePhotos={choosePhotos}
              onPublish={createListing}
              editing={Boolean(editingListing)}
              onCancelEdit={() => { setEditingListing(null); setPhotoUris([]); setPhotoUrls([]); setTab('account'); }}
              onRemovePhoto={(url) => setPhotoUrls((current) => current.filter((photo) => photo !== url))}
              onSignIn={() => setTab('account')}
            />
          )}
          {tab === 'account' && (
            <AccountScreen
              user={user}
              token={token}
              authMode={authMode}
              setAuthMode={setAuthMode}
              email={email}
              setEmail={setEmail}
              password={password}
              setPassword={setPassword}
              username={username}
              setUsername={setUsername}
              busy={authBusy}
              onSubmit={signIn}
              onSignOut={signOut}
              onEditListing={editListing}
            />
          )}
          <View style={styles.tabBar}>
            {TABS.map((item) => {
              const active = tab === item.id;
              return (
                <Pressable key={item.id} accessibilityRole="tab" accessibilityState={{ selected: active }} onPress={() => setTab(item.id)} style={styles.tabItem}>
                  <Text style={[styles.tabIcon, active && styles.tabIconActive, item.id === 'sell' && styles.sellTabIcon]}>{item.icon}</Text>
                  <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{item.label}</Text>
                </Pressable>
              );
            })}
          </View>
        </>
      )}
    </SafeAreaView>
  );
}

function ScreenHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <View style={styles.screenHeader}>
      <View style={styles.brandLine}>
        <Text style={styles.brand}>al<Text style={styles.brandWhite}>sel</Text></Text>
        <Text style={styles.countryBadge}>UG</Text>
      </View>
      <Text style={styles.screenTitle}>{title}</Text>
      {subtitle ? <Text style={styles.screenSubtitle}>{subtitle}</Text> : null}
    </View>
  );
}

function ExploreScreen({ listings, total, loading, refreshing, error, category, setCategory, searchInput, setSearchInput, onSearch, onRefresh, savedIds, onOpen, onSave }: {
  listings: Listing[]; total: number; loading: boolean; refreshing: boolean; error: string; category: string;
  setCategory: (value: string) => void; searchInput: string; setSearchInput: (value: string) => void;
  onSearch: () => void; onRefresh: () => void; savedIds: Set<string>; onOpen: (listing: Listing) => void; onSave: (listing: Listing) => void;
}) {
  const header = (
    <View>
      <ScreenHeader title="Find something good." subtitle="Useful things, close to home." />
      <View style={styles.searchRow}>
        <Text style={styles.searchIcon}>⌕</Text>
        <TextInput
          accessibilityLabel="Search listings"
          value={searchInput}
          onChangeText={setSearchInput}
          onSubmitEditing={onSearch}
          returnKeyType="search"
          placeholder="Phones, cars, furniture…"
          placeholderTextColor="#777"
          style={styles.searchInput}
        />
        <Pressable onPress={onSearch} style={styles.searchButton}><Text style={styles.searchButtonText}>Search</Text></Pressable>
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.categories}>
        {CATEGORIES.map((item) => {
          const active = item.id === category;
          return <Pressable key={item.id} onPress={() => setCategory(item.id)} style={[styles.categoryChip, active && styles.categoryChipActive]}>
            <Text style={[styles.categoryText, active && styles.categoryTextActive]}>{item.icon}  {item.label}</Text>
          </Pressable>;
        })}
      </ScrollView>
      <View style={styles.resultsLine}>
        <Text style={styles.resultsCount}>{loading ? 'Loading listings…' : `${total} listings`}</Text>
        <Text style={styles.resultsHint}>Across Uganda</Text>
      </View>
      {error ? <View style={styles.errorCard}><Text style={styles.errorText}>{error}</Text><Text style={styles.apiHint}>API: {API_BASE}</Text></View> : null}
    </View>
  );

  return (
    <FlatList
      data={listings}
      keyExtractor={(item) => String(item.id)}
      numColumns={2}
      columnWrapperStyle={styles.tileRow}
      contentContainerStyle={styles.listContent}
      ListHeaderComponent={header}
      ListEmptyComponent={loading ? <ActivityIndicator color={C.gold} style={styles.centerLoader} /> : <EmptyState title="No listings found" subtitle="Try another search or category." />}
      renderItem={({ item }) => <ListingTile listing={item} saved={savedIds.has(String(item.id))} onOpen={() => onOpen(item)} onSave={() => onSave(item)} />}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.gold} colors={[C.gold]} />}
      keyboardShouldPersistTaps="handled"
    />
  );
}

function SavedScreen({ listings, loading, refreshing, onRefresh, onOpen, savedIds, onSave, signedIn, onSignIn }: {
  listings: Listing[]; loading: boolean; refreshing: boolean; onRefresh: () => void; onOpen: (listing: Listing) => void;
  savedIds: Set<string>; onSave: (listing: Listing) => void; signedIn: boolean; onSignIn: () => void;
}) {
  return <FlatList
    data={listings}
    keyExtractor={(item) => String(item.id)}
    numColumns={2}
    columnWrapperStyle={styles.tileRow}
    contentContainerStyle={styles.listContent}
    ListHeaderComponent={<ScreenHeader title="Saved for later." subtitle="Your shortlist, ready when you are." />}
    ListEmptyComponent={loading ? <ActivityIndicator color={C.gold} style={styles.centerLoader} /> : (
      <View style={styles.emptyBlock}><Text style={styles.emptyIcon}>♡</Text><Text style={styles.emptyTitle}>{signedIn ? 'Nothing saved yet' : 'Sign in to see your saved items'}</Text><Text style={styles.emptySubtitle}>Tap the heart on a listing to keep it here.</Text>{!signedIn && <AppButton title="Go to account" onPress={onSignIn} />}</View>
    )}
    renderItem={({ item }) => <ListingTile listing={item} saved={savedIds.has(String(item.id))} onOpen={() => onOpen(item)} onSave={() => onSave(item)} />}
    refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={C.gold} colors={[C.gold]} />}
  />;
}

function SellScreen({ signedIn, form, setForm, photoUris, photoUrls, busy, locationBusy, onUseDeviceLocation, onChoosePhotos, onPublish, editing = false, onCancelEdit, onRemovePhoto, onSignIn }: {
  signedIn: boolean; form: { title: string; description: string; price: string; category: string; condition: string; location: string; status: string; latitude: number | null; longitude: number | null };
  setForm: React.Dispatch<React.SetStateAction<{ title: string; description: string; price: string; category: string; condition: string; location: string; status: string; latitude: number | null; longitude: number | null }>>;
  photoUris: string[]; photoUrls: string[]; busy: boolean; locationBusy: boolean; onUseDeviceLocation: () => void; onChoosePhotos: () => void; onPublish: () => void;
  editing?: boolean; onCancelEdit?: () => void; onRemovePhoto?: (url: string) => void; onSignIn: () => void;
}) {
  const update = (key: 'title' | 'description' | 'price' | 'category' | 'condition' | 'status', value: string) => setForm((current) => ({ ...current, [key]: value }));
  if (!signedIn) return <ScrollView contentContainerStyle={styles.pageContent}><ScreenHeader title="Sell on AlSell." subtitle="Reach buyers looking nearby." /><View style={styles.signInCard}><Text style={styles.cardTitle}>Your shop starts here</Text><Text style={styles.bodyCopy}>Sign in to publish a listing and manage it from your account.</Text><AppButton title="Sign in to continue" onPress={onSignIn} /></View></ScrollView>;
  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <ScreenHeader title={editing ? 'Update your listing.' : 'Sell on AlSell.'} subtitle={editing ? 'Keep the item details and availability accurate.' : 'Make a good listing. Find a good buyer.'} />
      {editing && <AppButton title="Cancel editing" onPress={onCancelEdit || (() => {})} secondary />}
      <View style={styles.formCard}>
        <Text style={styles.formHeading}>Your listing</Text>
        <Text style={styles.fieldLabel}>PHOTOS · {photoUrls.length}/10 uploaded</Text>
        <Pressable onPress={onChoosePhotos} disabled={busy} style={styles.photoPicker}>
          {photoUrls.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ alignItems: 'center' }}>{photoUrls.map((url) => <View key={url} style={styles.photoThumbWrap}><Image source={{ uri: resolveImageUrl(url) || url }} style={styles.selectedPhoto} /><Pressable accessibilityRole="button" accessibilityLabel="Remove photo" onPress={() => onRemovePhoto?.(url)} style={styles.removePhoto}><Text style={styles.removePhotoText}>×</Text></Pressable></View>)}</ScrollView> : photoUris.length ? <ScrollView horizontal showsHorizontalScrollIndicator={false}>{photoUris.map((uri) => <Image key={uri} source={{ uri }} style={styles.selectedPhoto} />)}</ScrollView> : <Text style={styles.photoPickerText}>＋  Add product photos</Text>}
        </Pressable>
        <Field label="Title" value={form.title} onChangeText={(value) => update('title', value)} placeholder="e.g. Samsung Galaxy S23" />
        <Field label="Price · UGX" value={form.price} onChangeText={(value) => update('price', value.replace(/[^\d]/g, ''))} placeholder="450000" keyboardType="numeric" />
        <Field label="Category" value={form.category} onChangeText={(value) => update('category', value)} placeholder="electronics, fashion, cars…" />
        <View style={styles.fieldWrap}>
          <Text style={styles.fieldLabel}>ITEM CONDITION *</Text>
          <View style={styles.conditionRow}>{['Brand new', 'Like new', 'Used', 'For parts'].map((value) => <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected: form.condition === value }} onPress={() => update('condition', value)} style={[styles.conditionChip, form.condition === value && styles.conditionChipActive]}><Text style={[styles.conditionText, form.condition === value && styles.conditionTextActive]}>{value}</Text></Pressable>)}</View>
        </View>
        <View style={styles.fieldWrap}>
          <Text style={styles.fieldLabel}>LISTING STATUS</Text>
          <View style={styles.conditionRow}>{[
            { value: 'active', label: 'Publish now' },
            { value: 'pending', label: 'Submit for review' },
            { value: 'draft', label: 'Save as draft' },
          ].map((option) => <Pressable key={option.value} accessibilityRole="button" accessibilityState={{ selected: form.status === option.value }} onPress={() => update('status', option.value)} style={[styles.conditionChip, form.status === option.value && styles.conditionChipActive]}><Text style={[styles.conditionText, form.status === option.value && styles.conditionTextActive]}>{option.label}</Text></Pressable>)}</View>
          <Text style={styles.formFootnote}>{form.status === 'active' ? 'Visible to buyers after publishing.' : form.status === 'pending' ? 'Private until AlSell review is complete.' : 'Private draft; publish it later from your seller dashboard.'}</Text>
        </View>
        <Field label="Location" value={form.location} onChangeText={(value) => setForm((current) => ({ ...current, location: value, latitude: null, longitude: null }))} placeholder="Kampala" />
        <AppButton title={locationBusy ? 'Finding your location…' : '◎ Use my location'} onPress={onUseDeviceLocation} secondary disabled={locationBusy} />
        <Text style={styles.formFootnote}>Place names © OpenStreetMap</Text>
        <Field label="Description" value={form.description} onChangeText={(value) => update('description', value)} placeholder="Describe the item, its condition and any useful details…" multiline />
        <AppButton title={busy ? 'Working…' : editing ? 'Save listing changes' : form.status === 'draft' ? 'Save as draft' : form.status === 'pending' ? 'Submit for review' : 'Publish listing'} onPress={onPublish} disabled={busy} />
        <Text style={styles.formFootnote}>Listings are visible after publishing. Use original photos where possible.</Text>
      </View>
    </ScrollView>
  </KeyboardAvoidingView>;
}

function AccountScreen({ user, token, authMode, setAuthMode, email, setEmail, password, setPassword, username, setUsername, busy, onSubmit, onSignOut, onEditListing }: {
  token: string | null;
  user: User | null; authMode: 'login' | 'register'; setAuthMode: (value: 'login' | 'register') => void;
  email: string; setEmail: (value: string) => void; password: string; setPassword: (value: string) => void;
  username: string; setUsername: (value: string) => void; busy: boolean; onSubmit: () => void; onSignOut: () => void; onEditListing: (listing: Listing) => void;
}) {
  return <KeyboardAvoidingView style={styles.fill} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView contentContainerStyle={styles.pageContent} keyboardShouldPersistTaps="handled">
      <ScreenHeader title={user ? `Good to see you, ${user.username.split(' ')[0]}.` : 'Welcome to AlSell.'} subtitle={user ? 'Your marketplace account' : 'Sign in or create your account.'} />
      {user ? <View style={styles.formCard}>
        <View style={styles.profileCircle}><Text style={styles.profileInitials}>{user.username.slice(0, 1).toUpperCase()}</Text></View>
        <Text style={styles.profileName}>{user.username}</Text>
        <Text style={styles.profileEmail}>{user.email}</Text>
        <View style={styles.profileInfo}><Text style={styles.profileInfoLabel}>Account type</Text><Text style={styles.profileInfoValue}>{user.role === 'superadmin' ? 'AlSell Operations' : 'Marketplace member'}</Text></View>
        {token && <MarketplaceWorkspaces token={token} userId={user.id} onEdit={onEditListing} />}
        <AppButton title="Sign out" secondary onPress={onSignOut} />
      </View> : <View style={styles.formCard}>
        <View style={styles.authTabs}><Pressable onPress={() => setAuthMode('login')} style={[styles.authTab, authMode === 'login' && styles.authTabActive]}><Text style={[styles.authTabText, authMode === 'login' && styles.authTabTextActive]}>Sign in</Text></Pressable><Pressable onPress={() => setAuthMode('register')} style={[styles.authTab, authMode === 'register' && styles.authTabActive]}><Text style={[styles.authTabText, authMode === 'register' && styles.authTabTextActive]}>Create account</Text></Pressable></View>
        {authMode === 'register' && <Field label="Name" value={username} onChangeText={setUsername} placeholder="Your name or shop name" />}
        <Field label="Email" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" />
        <Field label="Password" value={password} onChangeText={setPassword} placeholder="Your password" secureTextEntry />
        <AppButton title={busy ? 'Please wait…' : authMode === 'login' ? 'Sign in' : 'Create account'} onPress={onSubmit} disabled={busy} />
        <Text style={styles.formFootnote}>Your AlSell website account works here too.</Text>
      </View>}
    </ScrollView>
  </KeyboardAvoidingView>;
}

function ListingDetails({ listing, saved, onBack, onSave, offerAmount, setOfferAmount, onOffer }: {
  listing: Listing; saved: boolean; onBack: () => void; onSave: () => void; offerAmount: string; setOfferAmount: (value: string) => void; onOffer: () => void;
}) {
  const { width: screenWidth } = useWindowDimensions();
  const photos = listingPhotos(listing.photos);
  const photosKey = photos.join('|');
  const [failedPhotos, setFailedPhotos] = useState<string[]>([]);
  const [activePhoto, setActivePhoto] = useState(0);
  useEffect(() => {
    setFailedPhotos([]);
    setActivePhoto(0);
  }, [listing.id, photosKey]);
  return <View style={styles.fill}>
    <View style={styles.detailTop}><Pressable onPress={onBack} style={styles.backButton}><Text style={styles.backText}>‹</Text><Text style={styles.backLabel}>Back to listings</Text></Pressable><Pressable onPress={onSave} style={styles.detailHeart}><Text style={[styles.heartText, saved && styles.heartActive]}>{saved ? '♥' : '♡'}</Text></Pressable></View>
      <ScrollView contentContainerStyle={styles.detailContent}>
        {photos.length > 0 ? (
          <>
            <ScrollView horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={(event) => setActivePhoto(Math.round(event.nativeEvent.contentOffset.x / event.nativeEvent.layoutMeasurement.width))}>
              {photos.map((photo, index) => (
                <View key={`${photo}-${index}`} style={{ width: screenWidth, height: 300 }}>
                  {failedPhotos.includes(photo) ? (
                    <View style={[styles.detailPhoto, styles.photoEmpty, { width: screenWidth }]}><Text style={styles.photoEmptyIcon}>✦</Text><Text style={styles.photoEmptyText}>Photo unavailable</Text></View>
                  ) : (
                    <Image source={{ uri: photo }} resizeMode="cover" style={[styles.detailPhoto, { width: screenWidth }]} onError={() => setFailedPhotos((current) => current.includes(photo) ? current : [...current, photo])} />
                  )}
                </View>
              ))}
            </ScrollView>
            {photos.length > 1 && <View style={styles.galleryMeta}><Text style={styles.galleryCount}>{activePhoto + 1} / {photos.length}</Text><View style={styles.galleryDots}>{photos.map((_, index) => <View key={index} style={[styles.galleryDot, activePhoto === index && styles.galleryDotActive]} />)}</View></View>}
          </>
        ) : <View style={[styles.detailPhoto, styles.photoEmpty]}><Text style={styles.photoEmptyIcon}>✦</Text><Text style={styles.photoEmptyText}>Photo unavailable</Text></View>}
      <Text style={styles.detailPrice}>{formatUGX(listing.is_auction ? listing.auction_current_price || listing.price : listing.price)}</Text>
      <Text style={styles.detailTitle}>{listing.title}</Text>
      <View style={styles.detailBadges}><Text style={styles.badge}>{listing.condition || 'Available'}</Text><Text style={styles.badge}>⌖ {listing.location}</Text>{listing.is_verified && <Text style={styles.verifiedBadge}>Verified seller</Text>}</View>
      <Text style={styles.detailSectionTitle}>About this item</Text>
      <Text style={styles.detailDescription}>{listing.description || 'Contact the seller for more details about this item.'}</Text>
      <View style={styles.sellerCard}><View style={styles.sellerAvatar}><Text style={styles.sellerInitial}>{(listing.seller || 'A').slice(0, 1).toUpperCase()}</Text></View><View style={styles.sellerCopy}><Text style={styles.sellerLabel}>Seller</Text><Text style={styles.sellerName}>{listing.seller || 'AlSell member'}</Text></View><Text style={styles.sellerTrust}>⌁ AlSell</Text></View>
      <View style={styles.offerCard}>
        <Text style={styles.detailSectionTitle}>Make an offer</Text>
        <Text style={styles.offerHint}>Send the seller a price you’re comfortable with.</Text>
        <Field label="Your offer · UGX" value={offerAmount} onChangeText={(value) => setOfferAmount(value.replace(/[^\d]/g, ''))} placeholder="Enter your offer" keyboardType="numeric" />
        <AppButton title="Send offer" onPress={onOffer} />
      </View>
    </ScrollView>
  </View>;
}

function EmptyState({ title, subtitle }: { title: string; subtitle: string }) {
  return <View style={styles.emptyBlock}><Text style={styles.emptyIcon}>⌕</Text><Text style={styles.emptyTitle}>{title}</Text><Text style={styles.emptySubtitle}>{subtitle}</Text></View>;
}

const styles = StyleSheet.create({
  app: { flex: 1, backgroundColor: C.black },
  fill: { flex: 1 },
  boot: { flex: 1, backgroundColor: C.black, alignItems: 'center', justifyContent: 'center' },
  listContent: { paddingHorizontal: 16, paddingBottom: 18, flexGrow: 1 },
  pageContent: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 32, flexGrow: 1 },
  screenHeader: { paddingTop: 14, paddingBottom: 18 },
  brandLine: { flexDirection: 'row', alignItems: 'center', marginBottom: 22 },
  brand: { color: C.gold, fontSize: 23, fontWeight: '800', letterSpacing: -1.2 },
  brandWhite: { color: C.white },
  countryBadge: { color: C.goldSoft, borderWidth: 1, borderColor: '#514526', borderRadius: 6, overflow: 'hidden', fontSize: 9, fontWeight: '700', letterSpacing: 1, paddingHorizontal: 6, paddingVertical: 3, marginLeft: 8 },
  screenTitle: { color: C.white, fontSize: 26, fontWeight: '700', letterSpacing: -0.8 },
  screenSubtitle: { color: C.muted, fontSize: 13, marginTop: 6 },
  searchRow: { height: 50, backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 13, marginBottom: 14 },
  searchIcon: { color: C.gold, fontSize: 24, marginRight: 8 },
  searchInput: { color: C.white, fontSize: 14, flex: 1, paddingVertical: 0 },
  searchButton: { backgroundColor: C.gold, borderRadius: 9, paddingHorizontal: 13, paddingVertical: 8, marginLeft: 6 },
  searchButtonText: { color: C.black, fontWeight: '800', fontSize: 12 },
  categories: { gap: 8, paddingVertical: 2, paddingRight: 16 },
  categoryChip: { borderColor: '#383838', borderWidth: 1, borderRadius: 30, paddingHorizontal: 13, paddingVertical: 9, backgroundColor: C.panel },
  categoryChipActive: { backgroundColor: C.gold, borderColor: C.gold },
  categoryText: { color: '#C0C0C0', fontSize: 12, fontWeight: '600' },
  categoryTextActive: { color: C.black },
  resultsLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 18, paddingBottom: 12 },
  resultsCount: { color: C.white, fontSize: 13, fontWeight: '700' },
  resultsHint: { color: C.muted, fontSize: 11 },
  tileRow: { gap: 12, marginBottom: 12 },
  tile: { flex: 1, backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 14, overflow: 'hidden' },
  tilePressed: { opacity: 0.85, transform: [{ scale: 0.99 }] },
  tilePhotoWrap: { height: 148, backgroundColor: '#111', position: 'relative' },
  tilePhoto: { width: '100%', height: '100%' },
  photoEmpty: { backgroundColor: '#191714', alignItems: 'center', justifyContent: 'center' },
  photoEmptyIcon: { color: C.gold, fontSize: 32 },
  photoEmptyText: { color: C.muted, fontWeight: '700', marginTop: 4 },
  heartButton: { position: 'absolute', top: 9, right: 9, width: 33, height: 33, borderRadius: 18, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.64)', borderColor: 'rgba(255,255,255,0.15)', borderWidth: 1 },
  heartText: { fontSize: 20, color: '#fff', lineHeight: 24 },
  heartActive: { color: C.gold },
  tileBody: { paddingHorizontal: 11, paddingTop: 10, paddingBottom: 11 },
  tilePrice: { color: C.gold, fontWeight: '800', fontSize: 15 },
  tileTitle: { color: '#E6E6E6', fontSize: 12, marginTop: 3, marginBottom: 8 },
  tileMeta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 5 },
  tileLocation: { color: C.muted, fontSize: 10, flex: 1 },
  tileCondition: { color: '#BDBDBD', fontSize: 9, borderColor: '#3A3A3A', borderWidth: 1, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 3 },
  centerLoader: { marginTop: 36 },
  errorCard: { backgroundColor: '#321D1D', borderColor: '#7B3838', borderWidth: 1, borderRadius: 12, padding: 12, marginBottom: 12 },
  errorText: { color: '#FFB1B1', fontSize: 12, fontWeight: '700' },
  apiHint: { color: '#D69D9D', fontSize: 10, marginTop: 6 },
  emptyBlock: { flexGrow: 1, minHeight: 240, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28 },
  emptyIcon: { color: '#5D5233', fontSize: 38, marginBottom: 10 },
  emptyTitle: { color: C.white, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySubtitle: { color: C.muted, fontSize: 12, textAlign: 'center', marginTop: 7, lineHeight: 18 },
  tabBar: { flexDirection: 'row', backgroundColor: '#121212', borderTopWidth: 1, borderTopColor: C.line, paddingTop: 8, paddingBottom: Platform.OS === 'ios' ? 25 : 9 },
  tabItem: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 3 },
  tabIcon: { color: '#858585', fontSize: 22, height: 24 },
  tabIconActive: { color: C.gold },
  sellTabIcon: { backgroundColor: C.gold, color: C.black, width: 29, height: 29, lineHeight: 28, borderRadius: 16, textAlign: 'center', fontSize: 23, fontWeight: '700', marginBottom: -5 },
  tabLabel: { color: '#858585', fontSize: 10, fontWeight: '600' },
  tabLabelActive: { color: C.goldSoft },
  button: { backgroundColor: C.gold, borderRadius: 12, minHeight: 48, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16, marginTop: 14 },
  buttonSecondary: { backgroundColor: 'transparent', borderWidth: 1, borderColor: '#514526' },
  buttonDisabled: { opacity: 0.55 },
  buttonText: { color: C.black, fontWeight: '800', fontSize: 14 },
  buttonSecondaryText: { color: C.gold },
  pressed: { opacity: 0.84 },
  signInCard: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: 20, marginTop: 12 },
  cardTitle: { color: C.white, fontSize: 18, fontWeight: '700' },
  bodyCopy: { color: C.muted, fontSize: 13, lineHeight: 19, marginTop: 8 },
  formCard: { backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 16, padding: 17, marginTop: 3 },
  formHeading: { color: C.white, fontWeight: '800', fontSize: 17, marginBottom: 16 },
  fieldWrap: { marginTop: 15 },
  fieldLabel: { color: C.muted, fontSize: 10, fontWeight: '800', letterSpacing: 1, marginBottom: 7 },
  input: { backgroundColor: C.panel2, color: C.white, borderColor: '#393939', borderWidth: 1, borderRadius: 10, minHeight: 47, paddingHorizontal: 13, paddingVertical: 10, fontSize: 14 },
  inputMultiline: { minHeight: 100, textAlignVertical: 'top' },
  photoPicker: { minHeight: 94, borderColor: '#554723', borderWidth: 1, borderStyle: 'dashed', backgroundColor: '#1D1A13', borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginTop: 7, marginBottom: 4, overflow: 'hidden' },
  photoPickerText: { color: C.goldSoft, fontWeight: '700', fontSize: 13 },
  selectedPhoto: { width: 84, height: 84, borderRadius: 10, marginHorizontal: 5 },
  photoThumbWrap: { position: 'relative', marginHorizontal: 4 },
  removePhoto: { position: 'absolute', top: 2, right: 2, width: 22, height: 22, borderRadius: 12, backgroundColor: 'rgba(13,13,13,0.88)', alignItems: 'center', justifyContent: 'center' },
  removePhotoText: { color: C.white, fontSize: 17, lineHeight: 19, fontWeight: '700' },
  conditionRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  conditionChip: { borderWidth: 1, borderColor: '#393939', backgroundColor: C.panel2, borderRadius: 20, paddingHorizontal: 10, paddingVertical: 9 },
  conditionChipActive: { backgroundColor: '#342D1B', borderColor: C.gold },
  conditionText: { color: '#BFBFBF', fontSize: 11 },
  conditionTextActive: { color: C.goldSoft, fontWeight: '700' },
  formFootnote: { color: '#777', fontSize: 10, textAlign: 'center', marginTop: 12, lineHeight: 15 },
  authTabs: { flexDirection: 'row', borderBottomColor: C.line, borderBottomWidth: 1, marginBottom: 4 },
  authTab: { flex: 1, alignItems: 'center', paddingVertical: 12, borderBottomWidth: 2, borderBottomColor: 'transparent' },
  authTabActive: { borderBottomColor: C.gold },
  authTabText: { color: C.muted, fontSize: 13, fontWeight: '700' },
  authTabTextActive: { color: C.goldSoft },
  profileCircle: { width: 66, height: 66, borderRadius: 36, backgroundColor: '#332A16', borderColor: '#63532B', borderWidth: 1, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginTop: 6 },
  profileInitials: { color: C.goldSoft, fontSize: 26, fontWeight: '800' },
  profileName: { color: C.white, fontSize: 18, fontWeight: '800', textAlign: 'center', marginTop: 12 },
  profileEmail: { color: C.muted, fontSize: 12, textAlign: 'center', marginTop: 4 },
  profileInfo: { borderTopColor: C.line, borderTopWidth: 1, paddingTop: 13, marginTop: 16 },
  profileInfoLabel: { color: C.muted, fontSize: 10, textTransform: 'uppercase', letterSpacing: 0.8 },
  profileInfoValue: { color: C.white, fontSize: 12, marginTop: 5 },
  detailTop: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomColor: C.line, borderBottomWidth: 1 },
  backButton: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  backText: { color: C.gold, fontSize: 30, lineHeight: 32 },
  backLabel: { color: C.white, fontSize: 13, fontWeight: '700' },
  detailHeart: { width: 38, height: 38, backgroundColor: C.panel2, borderRadius: 20, alignItems: 'center', justifyContent: 'center' },
  detailContent: { paddingBottom: 32 },
  detailPhoto: { width: '100%', height: 300, backgroundColor: '#1C1C1C' },
  galleryMeta: { paddingHorizontal: 18, paddingVertical: 8, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  galleryCount: { color: C.muted, fontSize: 11, fontWeight: '600' },
  galleryDots: { flexDirection: 'row', gap: 5 },
  galleryDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#555' },
  galleryDotActive: { width: 16, backgroundColor: C.gold },
  detailPrice: { color: C.gold, fontSize: 26, fontWeight: '900', paddingHorizontal: 18, marginTop: 16 },
  detailTitle: { color: C.white, fontSize: 18, fontWeight: '700', paddingHorizontal: 18, marginTop: 4, lineHeight: 24 },
  detailBadges: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingHorizontal: 18, marginTop: 13 },
  badge: { color: '#D0D0D0', backgroundColor: C.panel2, borderRadius: 18, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 6, fontSize: 10 },
  verifiedBadge: { color: '#B0E6BC', backgroundColor: '#193020', borderRadius: 18, overflow: 'hidden', paddingHorizontal: 10, paddingVertical: 6, fontSize: 10 },
  detailSectionTitle: { color: C.white, fontSize: 14, fontWeight: '800' },
  detailDescription: { color: '#C1C1C1', fontSize: 13, lineHeight: 20, paddingHorizontal: 18, marginTop: 7 },
  sellerCard: { marginHorizontal: 18, marginTop: 19, padding: 13, backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 13, flexDirection: 'row', alignItems: 'center' },
  sellerAvatar: { width: 40, height: 40, borderRadius: 22, backgroundColor: '#302717', alignItems: 'center', justifyContent: 'center' },
  sellerInitial: { color: C.goldSoft, fontWeight: '800', fontSize: 16 },
  sellerCopy: { flex: 1, marginLeft: 10 },
  sellerLabel: { color: C.muted, fontSize: 10 },
  sellerName: { color: C.white, fontSize: 13, fontWeight: '700', marginTop: 2 },
  sellerTrust: { color: C.gold, fontSize: 10, fontWeight: '700' },
  offerCard: { marginHorizontal: 18, marginTop: 18, padding: 15, backgroundColor: C.panel, borderColor: C.line, borderWidth: 1, borderRadius: 13 },
  offerHint: { color: C.muted, fontSize: 11, marginTop: 5 },
});
