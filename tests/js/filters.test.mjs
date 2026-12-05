import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_FILTERS,
  filtersFromSearch,
  filtersToSearch,
  activeFilterCount,
  toApiParams,
} from '../../public/assets/js/lib/filters.js';

test('round-trips type, category list and sort through the URL', () => {
  assert.equal(
    filtersToSearch(filtersFromSearch('?type=need&category=1,4&sort=newest')),
    '?type=need&category=1,4&sort=newest',
  );
});

test('default filters produce an empty query string', () => {
  assert.equal(filtersToSearch(DEFAULT_FILTERS), '');
  assert.equal(filtersToSearch(filtersFromSearch('')), '');
});

test('counts active filters', () => {
  assert.equal(activeFilterCount({ ...DEFAULT_FILTERS, type: 'need', priceMax: 50 }), 2);
  assert.equal(activeFilterCount(DEFAULT_FILTERS), 0);
});

test('keeps a fixed parameter order regardless of input order', () => {
  const f = filtersFromSearch('?sort=price_asc&price_max=50&q=rower&city_id=3&radius_km=20&type=offer');
  assert.equal(filtersToSearch(f), '?q=rower&type=offer&city_id=3&radius_km=20&price_max=50&sort=price_asc');
});

test('encodes text values but keeps list commas literal', () => {
  const f = { ...DEFAULT_FILTERS, q: 'Źdźbło & co', priceTypes: ['free', 'exchange'] };
  const s = filtersToSearch(f);
  assert.equal(s, '?q=' + encodeURIComponent('Źdźbło & co') + '&price_type=free,exchange');
  assert.deepEqual(filtersFromSearch(s), f);
});

test('drops invalid values from the URL', () => {
  const f = filtersFromSearch('?type=hack&sort=password&category=1,x,4&price_type=free,gold&price_min=abc&available_from=2026-02-30');
  assert.deepEqual(f, { ...DEFAULT_FILTERS, categories: [1, 4], priceTypes: ['free'] });
});

test('builds API params without defaults and without a radius lacking a reference point', () => {
  assert.deepEqual(toApiParams(DEFAULT_FILTERS), {});
  assert.deepEqual(toApiParams({ ...DEFAULT_FILTERS, radiusKm: 10, categories: [2, 5], sort: 'distance' }), {
    category: '2,5',
    sort: 'distance',
  });
  assert.deepEqual(toApiParams({ ...DEFAULT_FILTERS, cityId: 3, radiusKm: 10, priceMin: 0 }), {
    city_id: 3,
    radius_km: 10,
    price_min: 0,
  });
});

test('URL drops a radius that has no reference point (city cleared)', () => {
  assert.equal(filtersToSearch({ ...DEFAULT_FILTERS, cityId: null, radiusKm: 20 }), '');
  assert.equal(filtersToSearch({ ...DEFAULT_FILTERS, cityId: 3, radiusKm: 20 }), '?city_id=3&radius_km=20');
});
