/**
 * Custom domains become the origin of preview links the extension opens, so only plain HTTPS
 * domains may come out of normalization.
 *
 * @packageDocumentation
 */
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeCustomDomain } from '../src/data-store/custom-domain.ts';

describe('normalizeCustomDomain', () => {
  it('turns typed or pasted domains into a bare https origin', () => {
    const cases: [string, string][] = [
      ['shop.example.com', 'https://shop.example.com'],
      ['  shop.example.com  ', 'https://shop.example.com'],
      ['Shop.Example.COM', 'https://shop.example.com'],
      ['https://shop.example.com/', 'https://shop.example.com'],
      ['http://shop.example.com/products/x?y=1#z', 'https://shop.example.com'],
      ['shop.example.com/collections/all', 'https://shop.example.com'],
      ['bücher.example', 'https://xn--bcher-kva.example'],
    ];
    for (const [input, expected] of cases) {
      assert.equal(normalizeCustomDomain(input), expected, input);
    }
  });

  it('rejects other schemes, credentials, ports, IPs and single-label hosts', () => {
    const rejected = [
      '', '   ',
      'javascript:alert(1)', 'ftp://shop.example.com', 'data:text/html,hi',
      'https://user:pass@shop.example.com', 'https://user@shop.example.com',
      'shop.example.com:8443',
      'localhost', 'https://localhost/',
      '127.0.0.1', 'https://192.168.0.10', 'https://[::1]',
      'https://',
    ];
    for (const input of rejected) {
      assert.equal(normalizeCustomDomain(input), null, JSON.stringify(input));
    }
  });
});
