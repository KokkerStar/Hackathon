// Board card for one listing: vote buttons in [data-slot="votes"], take action in [data-slot="take"].
import { h } from '../lib/dom.js';
import { formatPrice, formatDistance, formatRelative, formatDateRange } from '../lib/format.js';
import { icon } from './icons.js';
import { voteButtons } from './voteButtons.js';
import { takeButton } from './takeSheet.js';
import { saveButton } from './saveButton.js';

export const TYPE_LABEL = { offer: 'Oferuję', need: 'Szukam' };
const PRICE_ICON = { free: 'gift', exchange: 'swap', fixed: 'tag', negotiable: 'tag' };

export function typeBadge(type) {
  return h('span', { class: `type-badge type-badge--${type}` }, TYPE_LABEL[type] ?? type);
}

export function categoryTag(category) {
  return h('span', { class: 'cat-tag' }, icon(category.icon, { size: 16 }), h('span', {}, category.name));
}

export function priceTag(item, className = '') {
  return h(
    'span',
    { class: `price price--${item.price_type} ${className}`.trim() },
    icon(PRICE_ICON[item.price_type] ?? 'tag', { size: 16 }),
    h('span', {}, formatPrice(item)),
  );
}

/** Read-only vote tally (used where voting is not possible). */
export function voteTally(item) {
  return h(
    'span',
    { class: 'vote-tally', title: 'Głosy sąsiadów', 'aria-label': `Głosy: ${item.upvotes} za, ${item.downvotes} przeciw` },
    h('span', { class: 'vote-tally__up' }, icon('thumbUp', { size: 16 }), String(item.upvotes)),
    h('span', { class: 'vote-tally__down' }, icon('thumbDown', { size: 16 }), String(item.downvotes)),
  );
}

export function listingUrl(id) {
  return `listing.html?id=${encodeURIComponent(id)}`;
}

/**
 * @param item listing from GET /api/listings
 * @param opts.onVote(item)           server-confirmed vote (item carries new upvotes/downvotes/score/my_vote)
 * @param opts.onSaveChange(item)     server-confirmed save/unsave (item.is_saved updated)
 * @param opts.headingLevel          title heading level (3 on the board, 2 under the page h1 on "Moje")
 * @param opts.onTake(item, outcome)  outcome 'taken' (we took it) | 'gone' (someone was faster / it disappeared –
 *                                    also when a vote finds it no longer active)
 */
export function listingCard(item, { onVote, onTake, onSaveChange, headingLevel = 3 } = {}) {
  const place = [item.city?.name, item.distance_km !== undefined ? formatDistance(item.distance_km) : null]
    .filter(Boolean)
    .join(' · ');
  const when = formatDateRange(item.available_from, item.available_to);

  const votes = h('div', { class: 'card__votes', 'data-slot': 'votes' }, voteButtons(item, { onChange: onVote, onGone: () => onTake?.(item, 'gone') }));
  const take = h(
    'div',
    { class: 'card__take', 'data-slot': 'take' },
    item.is_mine
      ? h('span', { class: 'mine-badge' }, icon('user', { size: 14 }), h('span', {}, 'Twoje'))
      : takeButton(item, { onTaken: () => onTake?.(item, 'taken'), onGone: () => onTake?.(item, 'gone') }),
  );

  const save = saveButton(item, { size: 'sm', onChange: onSaveChange, onGone: () => onTake?.(item, 'gone') });

  return h(
    'article',
    { class: `card card--${item.type}`, dataset: { id: item.id } },
    h(
      'div',
      { class: 'card__top' },
      h('div', { class: 'card__tags' }, typeBadge(item.type), categoryTag(item.category)),
      save ? h('div', { class: 'card__save', 'data-slot': 'save' }, save) : null,
    ),
    h(`h${headingLevel}`, { class: 'card__title' }, h('a', { href: listingUrl(item.id), class: 'card__link' }, item.title)),
    item.description_excerpt ? h('p', { class: 'card__excerpt' }, item.description_excerpt) : null,
    h(
      'ul',
      { class: 'card__meta' },
      h('li', {}, icon('pin', { size: 16 }), h('span', {}, place)),
      when ? h('li', {}, icon('calendar', { size: 16 }), h('span', {}, when)) : null,
    ),
    h('p', { class: 'card__byline' }, `${item.author?.display_name ?? ''} · ${formatRelative(item.created_at)}`),
    h(
      'div',
      { class: 'card__foot' },
      priceTag(item),
      votes,
      take,
    ),
  );
}

export function skeletonCard() {
  return h(
    'div',
    { class: 'card card--skeleton', 'aria-hidden': 'true' },
    h('div', { class: 'sk sk--badge' }),
    h('div', { class: 'sk sk--title' }),
    h('div', { class: 'sk sk--line' }),
    h('div', { class: 'sk sk--line sk--short' }),
    h('div', { class: 'sk sk--foot' }),
  );
}
