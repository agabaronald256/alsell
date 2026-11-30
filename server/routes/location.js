const express = require('express');

const router = express.Router();
const resultCache = new Map();
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const MIN_REQUEST_INTERVAL_MS = 1100;
let lastLookupAt = 0;
let lookupQueue = Promise.resolve();

function getLocationLabel(address) {
  const locality = address.neighbourhood || address.suburb || address.city_district ||
    address.village || address.town || address.city || address.municipality ||
    address.county || address.state_district || address.state;
  if (!locality) return '';

  const region = address.city || address.town || address.state_district || address.state;
  return region && region.toLowerCase() !== locality.toLowerCase()
    ? `${locality}, ${region}`
    : locality;
}

router.get('/reverse', async (req, res) => {
  const latitude = Number(req.query.latitude);
  const longitude = Number(req.query.longitude);
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90 ||
      !Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return res.status(400).json({ error: 'Valid latitude and longitude are required' });
  }

  const key = `${latitude.toFixed(3)},${longitude.toFixed(3)}`;
  const cached = resultCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return res.json({ location: cached.location });

  const lookup = lookupQueue.then(async () => {
    const queuedCache = resultCache.get(key);
    if (queuedCache && queuedCache.expiresAt > Date.now()) return queuedCache.location;

    const waitMs = Math.max(0, MIN_REQUEST_INTERVAL_MS - (Date.now() - lastLookupAt));
    if (waitMs) await new Promise((resolve) => setTimeout(resolve, waitMs));

    const baseUrl = (process.env.GEOCODER_BASE_URL || 'https://nominatim.openstreetmap.org').replace(/\/$/, '');
    const url = new URL(`${baseUrl}/reverse`);
    url.searchParams.set('format', 'jsonv2');
    url.searchParams.set('lat', String(latitude));
    url.searchParams.set('lon', String(longitude));
    url.searchParams.set('zoom', '16');
    url.searchParams.set('addressdetails', '1');

    lastLookupAt = Date.now();
    const response = await fetch(url, {
      headers: {
        Accept: 'application/json',
        'User-Agent': process.env.GEOCODER_USER_AGENT || 'AlSell marketplace (https://alsel.netivon.com)',
      },
      signal: AbortSignal.timeout(8000),
    });
    if (!response.ok) throw new Error(`Geocoder returned ${response.status}`);

    const data = await response.json();
    const location = getLocationLabel(data.address || {});
    if (location) {
      if (resultCache.size >= 500) resultCache.delete(resultCache.keys().next().value);
      resultCache.set(key, { location, expiresAt: Date.now() + CACHE_TTL_MS });
    }
    return location;
  });
  lookupQueue = lookup.catch(() => {});

  try {
    const location = await lookup;
    res.json({ location });
  } catch (error) {
    console.error('Reverse geocoding failed:', error.message);
    res.status(502).json({ error: 'Could not resolve a place name for those coordinates' });
  }
});

module.exports = router;
