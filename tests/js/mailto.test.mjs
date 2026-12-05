import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mailtoHref } from '../../public/assets/js/components/contactCard.js';

test('mailto keeps a plain address readable', () => {
  assert.equal(mailtoHref('anna.kowalska@example.pl'), 'mailto:anna.kowalska@example.pl');
});

test('mailto percent-encodes characters that would add headers', () => {
  assert.equal(mailtoHref('x?bcc=evil@example.com'), 'mailto:x%3Fbcc%3Devil@example.com');
  assert.equal(mailtoHref('a&cc=b@c.pl'), 'mailto:a%26cc%3Db@c.pl');
});
