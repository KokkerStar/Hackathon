// Filter form (categories, location, price, availability). Same element is a bottom sheet on mobile
// and a sticky sidebar on ≥1024 px – layout is CSS; open/close is driven by the board page.
import { h, debounce } from '../lib/dom.js';
import { RADII, hasOrigin } from '../lib/filters.js';
import { pluralPl } from '../lib/format.js';
import { icon } from './icons.js';
import { toast } from './toast.js';

export const PRICE_TYPE_LABEL = { free: 'Za darmo', exchange: 'Wymiana', fixed: 'Stała cena', negotiable: 'Do negocjacji' };
const PRICE_TYPE_ICON = { free: 'gift', exchange: 'swap', fixed: 'tag', negotiable: 'tag' };

function section(title, ...body) {
  return h('fieldset', { class: 'filters__group' }, h('legend', { class: 'filters__legend' }, title), ...body);
}

function chipCheckbox({ name, value, label, iconName, onToggle }) {
  const input = h('input', { type: 'checkbox', name, value, class: 'chip-check__input', onChange: () => onToggle(input.checked) });
  return {
    input,
    el: h('label', { class: 'chip-check' }, input, h('span', { class: 'chip-check__box' }, iconName ? icon(iconName, { size: 16 }) : null, h('span', {}, label))),
  };
}

/**
 * @param {{categories: Array, cities: Array, onChange: (patch: object) => void, onReset: () => void, onClose: () => void}} opts
 * @returns {{ el: HTMLElement, update: (filters: object, total: ?number) => void }}
 */
export function filterPanel({ categories, cities, onChange, onReset, onClose }) {
  const catInputs = new Map();
  const priceInputs = new Map();
  let current = null;

  // Categories
  const catList = h('div', { class: 'chip-grid' });
  for (const c of categories) {
    const chip = chipCheckbox({
      name: 'category',
      value: c.id,
      label: c.name,
      iconName: c.icon,
      onToggle: (on) => {
        const set = new Set(current.categories);
        on ? set.add(c.id) : set.delete(c.id);
        onChange({ categories: categories.map((x) => x.id).filter((id) => set.has(id)) });
      },
    });
    catInputs.set(c.id, chip.input);
    catList.append(chip.el);
  }

  // Location
  const citySelect = h(
    'select',
    { id: 'f-city', class: 'input', onChange: () =>
        onChange(
          citySelect.value
            ? { cityId: Number(citySelect.value), lat: null, lng: null }
            : { cityId: null, lat: null, lng: null, radiusKm: null }, // "Cała Polska" – a radius no longer applies
        ),
    },
    h('option', { value: '' }, 'Cała Polska'),
    ...cities.map((c) => h('option', { value: c.id }, c.name)),
  );
  const radiusSelect = h('select', {
    id: 'f-radius',
    class: 'input',
    onChange: () => onChange({ radiusKm: radiusSelect.value ? Number(radiusSelect.value) : null }),
  });
  const gpsPill = h(
    'span',
    { class: 'gps-pill', hidden: true },
    icon('locate', { size: 16 }),
    h('span', {}, 'Twoja lokalizacja'),
    h('button', { type: 'button', class: 'gps-pill__clear', 'aria-label': 'Usuń moją lokalizację', onClick: () => onChange({ lat: null, lng: null, radiusKm: null }) }, '×'),
  );
  const gpsButton = h('button', { type: 'button', class: 'btn btn--soft btn--sm btn--block', onClick: locate }, icon('locate', { size: 18 }), h('span', {}, 'Użyj mojej lokalizacji'));

  function locate() {
    if (!('geolocation' in navigator)) {
      toast('Twoja przeglądarka nie udostępnia lokalizacji – wybierz miasto z listy.', { type: 'error' });
      return;
    }
    gpsButton.disabled = true;
    gpsButton.setAttribute('aria-busy', 'true');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        gpsButton.disabled = false;
        gpsButton.removeAttribute('aria-busy');
        // ~100 m precision is plenty for "near me" and keeps the URL from carrying an exact address.
        const round = (n) => Math.round(n * 1000) / 1000;
        onChange({ lat: round(pos.coords.latitude), lng: round(pos.coords.longitude), cityId: null, radiusKm: current.radiusKm ?? 20 });
      },
      () => {
        gpsButton.disabled = false;
        gpsButton.removeAttribute('aria-busy');
        toast('Nie udało się ustalić lokalizacji – wybierz miasto z listy.', { type: 'error' });
      },
      { timeout: 10000, maximumAge: 600000 },
    );
  }

  // Price
  const priceList = h('div', { class: 'chip-grid chip-grid--2' });
  for (const [value, label] of Object.entries(PRICE_TYPE_LABEL)) {
    const chip = chipCheckbox({
      name: 'price_type',
      value,
      label,
      iconName: PRICE_TYPE_ICON[value],
      onToggle: (on) => {
        const set = new Set(current.priceTypes);
        on ? set.add(value) : set.delete(value);
        onChange({ priceTypes: Object.keys(PRICE_TYPE_LABEL).filter((t) => set.has(t)) });
      },
    });
    priceInputs.set(value, chip.input);
    priceList.append(chip.el);
  }
  const numberPatch = (input) => {
    const v = input.value.trim().replace(',', '.');
    const n = v === '' ? null : Number(v);
    return n === null || (Number.isFinite(n) && n >= 0 && n <= 100000) ? n : undefined;
  };
  const priceChanged = debounce(() => {
    const min = numberPatch(priceMin);
    const max = numberPatch(priceMax);
    if (min === undefined || max === undefined) return;
    onChange({ priceMin: min, priceMax: max });
  }, 400);
  const priceMin = h('input', { id: 'f-price-min', class: 'input', type: 'number', inputmode: 'numeric', min: 0, max: 1300000, step: 1, placeholder: '0', onInput: priceChanged });
  const priceMax = h('input', { id: 'f-price-max', class: 'input', type: 'number', inputmode: 'numeric', min: 0, max: 1300000, step: 1, placeholder: 'bez limitu', onInput: priceChanged });
  const priceError = h('p', { class: 'field-error', hidden: true, role: 'alert' }, 'Cena „od” jest większa niż „do”.');

  // Availability
  const dateFrom = h('input', { id: 'f-from', class: 'input', type: 'date', onChange: () => onChange({ availableFrom: dateFrom.value || '' }) });
  const dateTo = h('input', { id: 'f-to', class: 'input', type: 'date', onChange: () => onChange({ availableTo: dateTo.value || '' }) });

  const showResults = h('button', { type: 'button', class: 'btn btn--primary filters__show', onClick: () => onClose() }, 'Pokaż wyniki');

  const el = h(
    'div',
    // complementary on desktop (sidebar); the board page switches it to a modal dialog for the mobile sheet
    { class: 'filters', id: 'filters', role: 'complementary', 'aria-labelledby': 'filters-title' },
    h(
      'div',
      { class: 'filters__head' },
      h('span', { class: 'filters__grip', 'aria-hidden': 'true' }),
      h('h2', { class: 'filters__title', id: 'filters-title' }, icon('sliders', { size: 20 }), 'Filtry'),
      h('button', { type: 'button', class: 'icon-btn filters__close', 'aria-label': 'Zamknij filtry', onClick: () => onClose() }, icon('x')),
    ),
    h(
      'form',
      { class: 'filters__body', onSubmit: (e) => { e.preventDefault(); onClose(); } },
      section('Kategoria', catList),
      section(
        'Lokalizacja',
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Miasto'), h('span', { class: 'select-wrap' }, citySelect, icon('chevronDown', { size: 18 }))),
        h('div', { class: 'filters__or' }, h('span', {}, 'albo')),
        gpsPill,
        gpsButton,
        h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Odległość'), h('span', { class: 'select-wrap' }, radiusSelect, icon('chevronDown', { size: 18 }))),
      ),
      section(
        'Cena',
        priceList,
        h(
          'div',
          { class: 'field-row' },
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Od (SC)'), priceMin),
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Do (SC)'), priceMax),
        ),
        priceError,
      ),
      section(
        'Dostępność',
        h(
          'div',
          { class: 'field-row' },
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Od dnia'), dateFrom),
          h('label', { class: 'field' }, h('span', { class: 'field__label' }, 'Do dnia'), dateTo),
        ),
      ),
    ),
    h(
      'div',
      { class: 'filters__foot' },
      h('button', { type: 'button', class: 'btn btn--ghost', onClick: () => onReset() }, 'Wyczyść'),
      showResults,
    ),
  );

  const setIfIdle = (input, value) => {
    if (document.activeElement !== input) input.value = value;
  };

  function update(f, total) {
    current = f;
    for (const [id, input] of catInputs) input.checked = f.categories.includes(id);
    for (const [t, input] of priceInputs) input.checked = f.priceTypes.includes(t);

    citySelect.value = f.cityId ? String(f.cityId) : '';
    const gps = f.lat !== null && f.lng !== null;
    gpsPill.hidden = !gps;
    gpsButton.hidden = gps;

    const anyLabel = gps ? 'Dowolna odległość' : 'Tylko to miasto';
    radiusSelect.replaceChildren(
      h('option', { value: '' }, hasOrigin(f) ? anyLabel : 'Najpierw wybierz miasto'),
      ...RADII.map((r) => h('option', { value: r }, `do ${r} km`)),
    );
    if (f.radiusKm && !RADII.includes(f.radiusKm)) radiusSelect.append(h('option', { value: f.radiusKm }, `do ${f.radiusKm} km`));
    radiusSelect.value = f.radiusKm ? String(f.radiusKm) : '';
    radiusSelect.disabled = !hasOrigin(f);

    setIfIdle(priceMin, f.priceMin ?? '');
    setIfIdle(priceMax, f.priceMax ?? '');
    priceError.hidden = !(f.priceMin !== null && f.priceMax !== null && f.priceMin > f.priceMax);
    dateFrom.value = f.availableFrom;
    dateTo.value = f.availableTo;
    dateTo.min = f.availableFrom || '';
    dateFrom.max = f.availableTo || '';

    showResults.textContent = Number.isInteger(total) ? `Pokaż ${total} ${pluralPl(total, 'wynik', 'wyniki', 'wyników')}` : 'Pokaż wyniki';
  }

  return { el, update };
}
