'use strict';

const EARTH_RADIUS_KM = 6371;
const DEFAULT_MAX_RADIUS_KM = 25;

function toFiniteCoord(val) {
  if (val === null || val === undefined || val === '' || typeof val === 'boolean') {
    return null;
  }
  const num = Number(val);
  return Number.isFinite(num) ? num : null;
}

function isValidLatLng(lat, lng) {
  const nLat = toFiniteCoord(lat);
  const nLng = toFiniteCoord(lng);
  if (nLat === null || nLng === null) return false;
  return nLat >= -90 && nLat <= 90 && nLng >= -180 && nLng <= 180;
}

function degToRad(deg) {
  return (deg * Math.PI) / 180;
}

/**
 * Compute great-circle Haversine distance in kilometers between two coordinates.
 * Returns null if any coordinate is missing/invalid.
 */
function haversineKm(lat1, lng1, lat2, lng2) {
  if (!isValidLatLng(lat1, lng1) || !isValidLatLng(lat2, lng2)) {
    return null;
  }
  const dLat = degToRad(Number(lat2) - Number(lat1));
  const dLng = degToRad(Number(lng2) - Number(lng1));
  const rLat1 = degToRad(Number(lat1));
  const rLat2 = degToRad(Number(lat2));

  const sinLat = Math.sin(dLat / 2);
  const sinLng = Math.sin(dLng / 2);
  const a =
    sinLat * sinLat + Math.cos(rLat1) * Math.cos(rLat2) * sinLng * sinLng;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return Number((EARTH_RADIUS_KM * c).toFixed(2));
}

function normalizePincode(val) {
  const digits = String(val || '').replace(/\D/g, '');
  return /^\d{6}$/.test(digits) ? digits : '';
}

function normalizeCity(val) {
  return String(val || '').trim().toLowerCase();
}

/**
 * Rank active medical stores near the patient using Haversine coordinates first,
 * falling back to exact/prefix pincode (or city) matching when coordinates are absent.
 *
 * Cleanly detects `hasNearbyShop: false` when no connected store serves the area.
 *
 * @param {Array<object>} stores
 * @param {object} location
 * @param {number|string} [location.lat]
 * @param {number|string} [location.lng]
 * @param {string} [location.pincode]
 * @param {string} [location.city]
 * @param {number} [location.maxRadiusKm=25]
 * @returns {{ nearby: Array<object>, rankedAll: Array<object>, hasNearbyShop: boolean, nearestDistanceKm: number|null, searchMode: string, maxRadiusKm: number }}
 */
function findNearbyStores(stores, location = {}) {
  const list = Array.isArray(stores) ? stores.filter((s) => s && s.active !== false) : [];
  const hasCoords = isValidLatLng(location.lat, location.lng);
  const patientLat = hasCoords ? Number(location.lat) : null;
  const patientLng = hasCoords ? Number(location.lng) : null;
  const qPin = normalizePincode(location.pincode);
  const qCity = normalizeCity(location.city);
  const maxRadiusKm =
    toFiniteCoord(location.maxRadiusKm) !== null && Number(location.maxRadiusKm) > 0
      ? Number(location.maxRadiusKm)
      : DEFAULT_MAX_RADIUS_KM;

  const evaluated = list.map((store) => {
    const storeRadius =
      toFiniteCoord(store.service_radius_km) !== null && Number(store.service_radius_km) > 0
        ? Number(store.service_radius_km)
        : maxRadiusKm;
    const effectiveRadius = Math.min(maxRadiusKm, storeRadius);
    const storePin = normalizePincode(store.pincode);
    const storeCity = normalizeCity(store.city);

    const dist =
      hasCoords && isValidLatLng(store.lat, store.lng)
        ? haversineKm(patientLat, patientLng, Number(store.lat), Number(store.lng))
        : null;

    let matchMode = 'none';
    let matchScore = 0;
    let isNearby = false;

    if (dist !== null) {
      matchMode = 'gps_haversine';
      if (dist <= effectiveRadius) {
        isNearby = true;
        matchScore = Math.max(1, Math.round(1000 - dist * 10));
      } else {
        matchScore = Math.max(0, Math.round(100 - Math.min(dist, 99)));
      }
    } else if (qPin && storePin) {
      if (storePin === qPin) {
        isNearby = true;
        matchMode = 'exact_pincode';
        matchScore = 900;
      } else if (storePin.slice(0, 3) === qPin.slice(0, 3)) {
        isNearby = true;
        matchMode = 'prefix3_pincode';
        matchScore = 700;
      } else if (storePin.slice(0, 2) === qPin.slice(0, 2)) {
        matchMode = 'region_pincode';
        matchScore = 200;
      }
    } else if (qCity && storeCity && (storeCity === qCity || storeCity.includes(qCity) || qCity.includes(storeCity))) {
      isNearby = true;
      matchMode = 'city_match';
      matchScore = 600;
    }

    // Secondary pincode/city tie-break when coords were missing for this specific store
    if (dist === null && hasCoords) {
      if (qPin && storePin && storePin === qPin) {
        isNearby = true;
        matchMode = 'exact_pincode';
        matchScore = 850;
      } else if (qPin && storePin && storePin.slice(0, 3) === qPin.slice(0, 3)) {
        isNearby = true;
        matchMode = 'prefix3_pincode';
        matchScore = 650;
      } else if (qCity && storeCity && (storeCity === qCity || storeCity.includes(qCity) || qCity.includes(storeCity))) {
        isNearby = true;
        matchMode = 'city_match';
        matchScore = 550;
      }
    }

    return {
      ...store,
      distanceKm: dist,
      distance_km: dist,
      serviceRadiusKm: effectiveRadius,
      isNearby,
      locationMatch: matchMode,
      distanceScore: matchScore
    };
  });

  const sorter = (a, b) => {
    if (a.isNearby !== b.isNearby) return a.isNearby ? -1 : 1;
    if (a.distanceKm !== null && b.distanceKm !== null && a.distanceKm !== b.distanceKm) {
      return a.distanceKm - b.distanceKm;
    }
    if (a.distanceKm !== null && b.distanceKm === null) return -1;
    if (a.distanceKm === null && b.distanceKm !== null) return 1;
    if (b.distanceScore !== a.distanceScore) return b.distanceScore - a.distanceScore;
    return String(a.name || '').localeCompare(String(b.name || ''));
  };

  const rankedAll = [...evaluated].sort(sorter);
  const nearby = rankedAll.filter((s) => s.isNearby);

  const distances = rankedAll
    .map((s) => s.distanceKm)
    .filter((d) => typeof d === 'number' && Number.isFinite(d));
  const nearestDistanceKm = distances.length > 0 ? Math.min(...distances) : null;

  const searchMode = hasCoords
    ? 'gps_haversine'
    : qPin
      ? 'pincode'
      : qCity
        ? 'city'
        : 'none';

  return {
    nearby,
    rankedAll,
    hasNearbyShop: nearby.length > 0,
    nearestDistanceKm,
    searchMode,
    maxRadiusKm
  };
}

module.exports = {
  EARTH_RADIUS_KM,
  DEFAULT_MAX_RADIUS_KM,
  isValidLatLng,
  normalizePincode,
  haversineKm,
  findNearbyStores
};
