import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FREE_SCANS, FREE_RECORDS } from '../../src/lib/pricing.js';

// The free tier's two limits, as /api/scan enforces them. Barcodes were once
// exempt from the scan count, and one free account catalogued over 300
// records with them; a search pick is not a scan, so the collection limit is
// what stops the same thing being done by name. Each case below stops at the
// limit, before Discogs or the model is touched.

const db = { profile: null, records: 0, increments: 0 };

vi.mock('@supabase/supabase-js', () => ({
  createClient: () => ({
    from: (table) => ({
      select: () => ({
        eq: () => (table === 'records'
          ? Promise.resolve({ count: db.records, error: null })
          : { single: () => Promise.resolve({ data: db.profile, error: null }) }),
      }),
    }),
    rpc: () => { db.increments++; return Promise.resolve({ data: null, error: null }); },
  }),
}));
vi.mock('../lib/auth.js', () => ({ requireAuth: async () => ({ id: 'u1' }) }));
vi.mock('../lib/tier.js', () => ({ refreshFeatureOverrides: async () => {} }));

const { default: handler } = await import('../scan.js');

function mockRes() {
  const res = {
    statusCode: null, body: null,
    status(code) { res.statusCode = code; return res; },
    json(payload) { res.body = payload; return res; },
    setHeader() {}, end() { return res; },
  };
  return res;
}
const call = async (body) => {
  const res = mockRes();
  await handler({ method: 'POST', headers: { authorization: 'Bearer x' }, body }, res);
  return res;
};

const future = new Date(Date.now() + 864e5 * 10).toISOString();
const digger = (scans) => ({ subscription_tier: 'digger', subscription_status: 'active', scans_this_period: scans, scans_period_end: future });

beforeEach(() => {
  process.env.SUPABASE_URL = 'http://db.test';
  process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
  delete process.env.DISCOGS_PERSONAL_ACCESS_TOKEN;   // a request that gets past the limits stops at 503, not at Discogs
  db.profile = digger(0); db.records = 0; db.increments = 0;
});

describe('free tier scan limit', () => {
  it('counts a barcode scan as a scan', async () => {
    db.profile = digger(FREE_SCANS);
    const res = await call({ barcode: '5021392123455' });
    expect(res.statusCode).toBe(402);
    expect(res.body.error).toBe('scan_limit_reached');
  });

  it('counts a photo scan', async () => {
    db.profile = digger(FREE_SCANS);
    const res = await call({ image: 'abc' });
    expect(res.statusCode).toBe(402);
    expect(res.body.error).toBe('scan_limit_reached');
  });

  it('increments the count for a barcode under the limit', async () => {
    db.profile = digger(FREE_SCANS - 1);
    await call({ barcode: '5021392123455' });
    expect(db.increments).toBe(1);
  });

  it('does not count a pick from results as a scan', async () => {
    db.profile = digger(FREE_SCANS);
    const res = await call({ discogsId: 123 });
    expect(res.statusCode).not.toBe(402);
    expect(db.increments).toBe(0);
  });
});

describe('free tier collection limit', () => {
  it('refuses a search pick once the collection is full', async () => {
    db.records = FREE_RECORDS;
    const res = await call({ discogsId: 123 });
    expect(res.statusCode).toBe(402);
    expect(res.body.error).toBe('collection_limit_reached');
  });

  it('refuses a barcode scan once the collection is full, without spending a scan', async () => {
    db.records = FREE_RECORDS;
    const res = await call({ barcode: '5021392123455' });
    expect(res.body.error).toBe('collection_limit_reached');
    expect(db.increments).toBe(0);
  });

  it('lets a paid account past both', async () => {
    db.profile = { ...digger(FREE_SCANS * 10), subscription_tier: 'resident' };
    db.records = FREE_RECORDS * 10;
    const res = await call({ barcode: '5021392123455' });
    expect(res.statusCode).not.toBe(402);
  });

  it('treats a lapsed subscriber as free', async () => {
    db.profile = { ...digger(0), subscription_tier: 'selector', subscription_status: 'canceled' };
    db.records = FREE_RECORDS;
    const res = await call({ barcode: '5021392123455' });
    expect(res.body.error).toBe('collection_limit_reached');
  });
});
