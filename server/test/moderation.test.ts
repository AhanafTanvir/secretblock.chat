import assert from 'node:assert/strict';
import { test } from 'node:test';
import { checkContent } from '../src/moderation/contentFilter';
import { RateLimiter } from '../src/moderation/RateLimiter';
import { ReportStore } from '../src/moderation/ReportStore';
import { resolveClientIp } from '../src/utils/clientIp';

test('allows ordinary conversation', () => {
  for (const text of [
    'hey, which block are you in?',
    'class at 8.30 tomorrow, assignment is due',
    'I passed my assessment in Scunthorpe',
    'check https://www.aiub.edu/notices and youtube.com/watch?v=abc',
    'ki koro? bashay jabo',
    'তুমি কোথায় থাকো?',
    'polka dot dress',
    'mail me at someone@gmail.com',
    'See you at t.com. ok',
    'dickens is a great author',
    'ok . lyrics are nice',
    'at the top. click it',
    'the 5 0 1 bus',
  ]) {
    assert.deepEqual(checkContent(text), { ok: true }, text);
  }
});

test('blocks spam and phishing links', () => {
  for (const text of [
    'join https://bit.ly/abc',
    'BIT.LY/abc',
    'bit . ly/abc',
    'bit[.]ly/abc',
    'bit (dot) ly/abc',
    'b\u200Bit.ly/x',
    't.me/group',
    'http://192.168.4.4/login',
    'https://facebook.com@evil.com',
    'free-stuff.xyz',
    'https://example.com/verify-account',
    'hxxps://bkash-offer.com',
  ]) {
    assert.deepEqual(checkContent(text), { ok: false, reason: 'BLOCKED_LINK' }, text);
  }
});

test('blocks basic profanity and simple evasions', () => {
  for (const text of ['fuck!', 'FUUUCK', 'f u c k', 'sh1t', 'b!tch', 'madarchod', 'kuttar baccha', 'মাদারচোদ']) {
    assert.deepEqual(checkContent(text), { ok: false, reason: 'PROFANITY' }, text);
  }
});

test('rate limiter allows two per rolling second', () => {
  const limiter = new RateLimiter(2, 1000);
  assert.deepEqual(
    [0, 100, 200, 999, 1000, 1050, 1100].map((t) => limiter.tryConsume(t)),
    [true, true, false, false, true, false, true],
  );
});

test('blocks a session after three distinct reporters', () => {
  const store = new ReportStore({ reportThreshold: 3, ipReportThreshold: 10, blockDurationMs: 1000 });
  const target = { sessionId: 'bad', ip: '1.1.1.1' };
  const by = (sessionId: string) => store.report({ sessionId, ip: '2.2.2.2' }, target);
  by('r1');
  by('r1');
  by('r1');
  by('r2');
  assert.equal(store.blockedUntil(target), null);
  assert.deepEqual(by('r3'), { sessionBlocked: true, ipBlocked: false });
  assert.ok(store.blockedUntil(target));
  assert.equal(store.blockedUntil({ sessionId: 'classmate', ip: '1.1.1.1' }), null);
  assert.equal(store.arePairable('bad', 'r1'), false);
  assert.equal(store.arePairable('bad', 'other'), true);
  store.dispose();
});

test('X-Forwarded-For is ignored unless proxies are declared', () => {
  const headers = { 'x-forwarded-for': 'forged, 9.9.9.9' };
  assert.equal(resolveClientIp(headers, '::ffff:5.5.5.5', 0), '5.5.5.5');
  assert.equal(resolveClientIp(headers, '5.5.5.5', 1), '9.9.9.9');
});
