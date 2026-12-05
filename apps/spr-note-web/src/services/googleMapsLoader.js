/**
 * Central Maps Script Loader & Geocoding Service
 * Supports:
 * 1. Google Maps JS API (Places & Geometry) when VITE_GOOGLE_MAPS_API_KEY is configured
 * 2. Geoapify Address Autocomplete & Reverse Geocoding (with Leaflet/OSM map) when VITE_GEOAPIFY_API_KEY is configured
 * 3. OpenStreetMap Nominatim & manual typing fallback when offline or no API keys are present
 */

let loadPromise = null;

export function getGoogleMapsApiKey() {
  return (
    import.meta.env.VITE_GOOGLE_MAPS_API_KEY ||
    (typeof window !== 'undefined' && window.__GOOGLE_MAPS_API_KEY__) ||
    ''
  );
}

export function getGeoapifyApiKey() {
  return (
    import.meta.env.VITE_GEOAPIFY_API_KEY ||
    (typeof window !== 'undefined' && window.__GEOAPIFY_API_KEY__) ||
    ''
  );
}

export function loadGoogleMaps() {
  if (typeof window === 'undefined') {
    return Promise.resolve({ isLoaded: false, hasKey: false, google: null });
  }

  if (window.google && window.google.maps) {
    return Promise.resolve({ isLoaded: true, hasKey: true, google: window.google });
  }

  const apiKey = getGoogleMapsApiKey();
  if (!apiKey) {
    return Promise.resolve({ isLoaded: false, hasKey: false, google: null });
  }

  if (loadPromise) {
    return loadPromise;
  }

  loadPromise = new Promise((resolve) => {
    // Check if script element is already added
    const existingScript = document.querySelector('script[data-google-maps-loader="true"]');
    if (existingScript) {
      if (window.google && window.google.maps) {
        resolve({ isLoaded: true, hasKey: true, google: window.google });
      } else {
        existingScript.addEventListener('load', () => {
          resolve({ isLoaded: true, hasKey: true, google: window.google });
        });
        existingScript.addEventListener('error', () => {
          resolve({ isLoaded: false, hasKey: true, google: null });
        });
      }
      return;
    }

    const script = document.createElement('script');
    script.type = 'text/javascript';
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(
      apiKey
    )}&libraries=places,geometry&loading=async`;
    script.async = true;
    script.defer = true;
    script.dataset.googleMapsLoader = 'true';

    script.onload = () => {
      resolve({ isLoaded: true, hasKey: true, google: window.google });
    };

    script.onerror = (err) => {
      console.warn('[googleMapsLoader] Failed to load Google Maps script. Using fallback.', err);
      resolve({ isLoaded: false, hasKey: true, google: null });
    };

    document.head.appendChild(script);
  });

  return loadPromise;
}

import {
  normalizeDivision,
  normalizeDistrict,
  findUpazila,
} from '../utils/bangladeshGeoData';

export function cleanDivisionName(rawDivision = '') {
  return normalizeDivision(rawDivision);
}

/**
 * Extract structured address from Google Place object or Address Components
 */
export function parseGooglePlaceComponents(place) {
  if (!place) return null;

  const components = place.address_components || [];
  let streetNumber = '';
  let route = '';
  let sublocality = '';
  let locality = '';
  let adminArea3 = '';
  let rawDistrict = '';
  let rawDivision = '';
  let postalCode = '';
  let country = 'Bangladesh';
  const allCandidateNames = [];

  for (const c of components) {
    const types = c.types || [];
    if (c.long_name) {
      allCandidateNames.push(c.long_name);
    }
    if (types.includes('street_number')) {
      streetNumber = c.long_name;
    } else if (types.includes('route')) {
      route = c.long_name;
    } else if (types.includes('sublocality_level_1') || types.includes('sublocality') || types.includes('neighborhood')) {
      sublocality = c.long_name;
    } else if (types.includes('locality')) {
      locality = c.long_name;
    } else if (types.includes('administrative_area_level_3')) {
      adminArea3 = c.long_name;
    } else if (types.includes('administrative_area_level_2')) {
      rawDistrict = c.long_name;
    } else if (types.includes('administrative_area_level_1')) {
      rawDivision = c.long_name;
    } else if (types.includes('postal_code')) {
      postalCode = c.long_name;
    } else if (types.includes('country')) {
      country = c.long_name;
    }
  }

  // Normalize division & district using Bangladesh Geo Dataset
  const division = normalizeDivision(rawDivision);
  const district = normalizeDistrict(rawDistrict || adminArea3 || locality || '', division);

  // Match Upazila / Thana
  const upazilaCandidates = [adminArea3, sublocality, locality, ...allCandidateNames].filter(Boolean);
  const upazila = findUpazila(district, upazilaCandidates, place.formatted_address || '')
    || adminArea3
    || sublocality
    || locality
    || '';

  // Build clean street address
  let streetAddress = place.formatted_address || '';
  if (streetNumber || route || sublocality) {
    streetAddress = [streetNumber, route, sublocality].filter(Boolean).join(', ');
  }

  const lat = place.geometry?.location?.lat
    ? typeof place.geometry.location.lat === 'function'
      ? place.geometry.location.lat()
      : place.geometry.location.lat
    : null;

  const lng = place.geometry?.location?.lng
    ? typeof place.geometry.location.lng === 'function'
      ? place.geometry.location.lng()
      : place.geometry.location.lng
    : null;

  return {
    address: place.formatted_address || streetAddress || '',
    street_address: streetAddress || '',
    district: district || '',
    division: division || '',
    upazila_thana: upazila || '',
    postal_code: postalCode || '',
    post_code: postalCode || '',
    country: country || 'Bangladesh',
    latitude: lat != null ? Number(lat.toFixed(6)) : null,
    longitude: lng != null ? Number(lng.toFixed(6)) : null,
    map_place_id: place.place_id || '',
  };
}

/**
 * Parse a single Geoapify JSON result (from Autocomplete or Reverse Geocode)
 * into our canonical Bangladesh-normalized address structure.
 */
export function parseGeoapifyResult(item) {
  if (!item) return null;

  const rawDivision = item.state || item.region || '';
  const rawDistrict = item.state_district || item.county || item.city || '';

  const division = normalizeDivision(rawDivision);
  const district = normalizeDistrict(rawDistrict, division);

  const upazilaCandidates = [
    item.subdistrict,
    item.district,
    item.county,
    item.city_district,
    item.municipality,
    item.town,
    item.suburb,
    item.neighbourhood,
    item.village,
  ].filter(Boolean);

  const upazila =
    findUpazila(district, upazilaCandidates, item.formatted || '') ||
    item.subdistrict ||
    item.suburb ||
    item.city ||
    '';

  const postalCode = item.postcode || '';
  const streetAddress =
    [
      item.name && item.name !== item.city && item.name !== item.state ? item.name : '',
      item.house_number,
      item.street,
      item.suburb || item.neighbourhood || item.village,
    ]
      .filter(Boolean)
      .join(', ') ||
    item.address_line1 ||
    item.formatted ||
    '';

  const lat = item.lat != null && !isNaN(Number(item.lat)) ? Number(Number(item.lat).toFixed(6)) : null;
  const lng = item.lon != null && !isNaN(Number(item.lon)) ? Number(Number(item.lon).toFixed(6)) : null;

  return {
    address: item.formatted || streetAddress || '',
    street_address: streetAddress || '',
    district: district || '',
    division: division || '',
    upazila_thana: upazila || '',
    postal_code: postalCode || '',
    post_code: postalCode || '',
    country: item.country || 'Bangladesh',
    latitude: lat,
    longitude: lng,
    map_place_id: item.place_id ? `geoapify_${item.place_id}` : '',
  };
}

/**
 * Search / Autocomplete addresses via Geoapify API (fast, 5 RPS free tier).
 */
export async function searchAddressesGeoapify(query, { countryCode = 'bd', limit = 6, signal } = {}) {
  const apiKey = getGeoapifyApiKey();
  const trimmed = String(query || '').trim();
  if (!apiKey || !trimmed) return [];

  const buildUrl = (withCountry) => {
    const filterParam = withCountry && countryCode ? `&filter=countrycode:${encodeURIComponent(countryCode)}` : '';
    return `https://api.geoapify.com/v1/geocode/autocomplete?text=${encodeURIComponent(
      trimmed
    )}${filterParam}&format=json&limit=${limit}&lang=en&apiKey=${encodeURIComponent(apiKey)}`;
  };

  let res = await fetch(buildUrl(true), { signal });
  if (!res.ok) throw new Error(`Geoapify Autocomplete HTTP ${res.status}`);
  let data = await res.json();
  let results = Array.isArray(data?.results) ? data.results : [];

  // Retry globally if country-filtered lookup yields zero matches (e.g. overseas branch)
  if (results.length === 0 && countryCode) {
    res = await fetch(buildUrl(false), { signal });
    if (res.ok) {
      data = await res.json();
      results = Array.isArray(data?.results) ? data.results : [];
    }
  }

  return results
    .filter((r) => r && r.lat != null && r.lon != null)
    .map((r) => ({
      place_id: r.place_id || `${r.lat}_${r.lon}`,
      display_name: r.formatted || r.address_line1 || trimmed,
      subtitle: r.address_line2 || [r.county || r.city, r.state, r.country].filter(Boolean).join(', '),
      lat: Number(r.lat),
      lon: Number(r.lon),
      source: 'geoapify',
      parsed: parseGeoapifyResult(r),
    }));
}

/**
 * Search addresses via OpenStreetMap Nominatim (zero-key fallback on manual search).
 */
export async function searchAddressesOSM(query, { countryCode = 'bd', limit = 5, signal } = {}) {
  const trimmed = String(query || '').trim();
  if (!trimmed) return [];

  const countryParam = countryCode ? `&countrycodes=${encodeURIComponent(countryCode)}` : '';
  const res = await fetch(
    `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(
      trimmed
    )}${countryParam}&limit=${limit}&addressdetails=1`,
    { headers: { 'Accept-Language': 'en' }, signal }
  );
  if (!res.ok) throw new Error(`OSM Search HTTP ${res.status}`);
  const data = await res.json();
  return (Array.isArray(data) ? data : []).map((item) => ({
    place_id: item.place_id || `${item.lat}_${item.lon}`,
    display_name: item.display_name,
    subtitle: '',
    lat: parseFloat(item.lat),
    lon: parseFloat(item.lon),
    source: 'osm',
    parsed: null,
  }));
}

/**
 * Reverse Geocode coordinates using Geoapify API (when VITE_GEOAPIFY_API_KEY is set).
 */
export async function reverseGeocodeGeoapify(latitude, longitude) {
  const apiKey = getGeoapifyApiKey();
  if (!apiKey) return null;

  try {
    const res = await fetch(
      `https://api.geoapify.com/v1/geocode/reverse?lat=${encodeURIComponent(
        latitude
      )}&lon=${encodeURIComponent(longitude)}&format=json&lang=en&apiKey=${encodeURIComponent(apiKey)}`
    );
    if (!res.ok) throw new Error(`Geoapify Reverse HTTP ${res.status}`);
    const data = await res.json();
    const first = Array.isArray(data?.results) ? data.results[0] : null;
    return first ? parseGeoapifyResult(first) : null;
  } catch (err) {
    console.warn('[googleMapsLoader] Geoapify reverse geocoding error:', err);
    return null;
  }
}

/**
 * Unified non-Google reverse geocode: tries Geoapify first, falls back to OSM Nominatim.
 */
export async function reverseGeocodeWithFallback(latitude, longitude) {
  if (getGeoapifyApiKey()) {
    const geoapifyParsed = await reverseGeocodeGeoapify(latitude, longitude);
    if (geoapifyParsed) return geoapifyParsed;
  }
  return reverseGeocodeOSM(latitude, longitude);
}

/**
 * Reverse Geocode coordinates using OpenStreetMap Nominatim as fallback
 */
export async function reverseGeocodeOSM(latitude, longitude) {
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${latitude}&lon=${longitude}&addressdetails=1`,
      {
        headers: {
          'Accept-Language': 'en',
        },
      }
    );
    if (!res.ok) throw new Error('OSM Reverse Geocode HTTP Error');
    const data = await res.json();
    const addr = data.address || {};

    const rawDivision = addr.state || addr.province || addr.region || '';
    const rawDistrict = addr.state_district || addr.district || addr.county || addr.city || '';

    const division = normalizeDivision(rawDivision);
    const district = normalizeDistrict(rawDistrict, division);

    // Candidates for Upazila/Thana in Nominatim
    const upazilaCandidates = [
      addr.subdistrict,
      addr.county,
      addr.city_district,
      addr.borough,
      addr.municipality,
      addr.town,
      addr.suburb,
      addr.village,
      addr.neighbourhood,
    ].filter(Boolean);

    const upazila = findUpazila(district, upazilaCandidates, data.display_name || '');

    const postalCode = addr.postcode || '';
    const streetAddress = [
      addr.building,
      addr.house_number,
      addr.road,
      addr.suburb || addr.neighbourhood || addr.village,
    ]
      .filter(Boolean)
      .join(', ') || data.display_name || '';

    return {
      address: data.display_name || streetAddress || '',
      street_address: streetAddress || '',
      district: district || '',
      division: division || '',
      upazila_thana: upazila || '',
      postal_code: postalCode || '',
      post_code: postalCode || '',
      country: addr.country || 'Bangladesh',
      latitude: Number(Number(latitude).toFixed(6)),
      longitude: Number(Number(longitude).toFixed(6)),
      map_place_id: data.place_id ? `osm_${data.place_id}` : '',
    };
  } catch (err) {
    console.warn('[googleMapsLoader] OSM reverse geocoding error:', err);
    return {
      address: '',
      street_address: '',
      district: '',
      division: '',
      upazila_thana: '',
      postal_code: '',
      post_code: '',
      latitude: Number(Number(latitude).toFixed(6)),
      longitude: Number(Number(longitude).toFixed(6)),
      map_place_id: '',
    };
  }
}

/**
 * Formats lat/lng for compact display in UI badge with max 4 decimals
 * e.g., 23.8103° N, 90.4125° E
 */
export function formatCoordinates(lat, lng) {
  if (lat == null || lng == null || isNaN(Number(lat)) || isNaN(Number(lng))) {
    return null;
  }
  const numLat = Number(lat);
  const numLng = Number(lng);
  const latDir = numLat >= 0 ? 'N' : 'S';
  const lngDir = numLng >= 0 ? 'E' : 'W';
  return `${Math.abs(numLat).toFixed(4)}° ${latDir}, ${Math.abs(numLng).toFixed(4)}° ${lngDir}`;
}
