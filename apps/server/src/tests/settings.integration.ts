/*
 * Settings integration test: business settings, their effect on the public API, permissions, and an
 * administrator's own sessions. Runs only against a dedicated *_test database.
 */
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import pg from 'pg';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const port = 4840 + Math.floor(Math.random() * 30);
const api = `http://127.0.0.1:${port}/api`;
const origin = { origin: 'http://127.0.0.1:3010' };

async function main() {
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: TEST_DB,
    PORT: String(port),
    NODE_ENV: 'test',
    PAYSTACK_SECRET_KEY: '',
    CORS_ORIGINS: origin.origin,
    MEDIA_PROVIDER: 'local',
    HOTEL_RESERVATIONS_ENABLED: 'true',
    APARTMENT_RESERVATIONS_ENABLED: 'false',
    STORE_SHOW_DEMO_PRODUCTS: 'false'
  };
  const migration = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migration.status, 0, migration.stderr);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const reset = async () => {
    await db.query('DELETE FROM site_settings');
    await db.query('INSERT INTO site_settings DEFAULT VALUES');
    await db.query("DELETE FROM apartments WHERE slug = 'settings-test-apartment'");
  };
  await reset();
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const password = `Settings-${randomBytes(9).toString('hex')}!`;
  const provision = await runScript({ ...env, ADMIN_PROVISION_PASSWORD: password }, 'src/admin/provision.ts', ['--email', 'settings.super@urj.invalid', '--name', 'Settings Super', '--confirm']);
  assert.equal(provision.status, 0, provision.stderr);

  const server = await startServer(env, port);
  const { check, passed } = createChecks();
  const send = (who: Browser, method: string, path: string, body?: unknown) => who.call(method, path, body, origin);
  const signIn = (who: Browser, email: string) => send(who, 'POST', '/admin/auth/login', { email, password });

  try {
    const superAdmin = new Browser(api);
    const reader = new Browser(api);
    const guest = new Browser(api);
    assert.equal((await signIn(superAdmin, 'settings.super@urj.invalid')).status, 200);
    assert.equal((await send(superAdmin, 'POST', '/admin/users', { email: 'settings.reader@urj.invalid', fullName: 'Settings Reader', role: 'admin', password })).status, 201);
    assert.equal((await signIn(reader, 'settings.reader@urj.invalid')).status, 200);
    const patch = (body: unknown) => send(superAdmin, 'PATCH', '/admin/settings', body);

    console.log('Settings');
    await check('defaults: no contact details, GHS, 3 units, and switches that follow the server configuration', async () => {
      const { status, data } = await superAdmin.call('GET', '/admin/settings');
      assert.equal(status, 200);
      assert.deepEqual(data, {
        contactEmail: null, contactPhone: null, contactWhatsapp: null, contactAddress: null, staffAlertEmail: null,
        hotelReservationsOpen: true, apartmentReservationsOpen: false, primaryCurrency: 'GHS', lowStockThreshold: 3, canSave: true,
        deliveryCharge: null, taxPercent: null, canSetCharges: true, paystackReady: false, paystackTest: false, emailReady: false
      });
    });

    await check('visitors and ordinary administrators can neither read nor change settings', async () => {
      assert.equal((await guest.call('GET', '/admin/settings')).status, 401);
      assert.equal((await send(guest, 'PATCH', '/admin/settings', { lowStockThreshold: 9 })).status, 401);
      assert.equal((await reader.call('GET', '/admin/settings')).status, 403);
      assert.equal((await send(reader, 'PATCH', '/admin/settings', { lowStockThreshold: 9 })).status, 403);
      assert.equal((await superAdmin.call('PATCH', '/admin/settings', { lowStockThreshold: 9 }, { origin: 'https://evil.example' })).status, 403);
      assert.equal((await db.query('SELECT low_stock_threshold AS n FROM site_settings')).rows[0].n, 3);
    });

    await check('invalid values are refused by field and nothing is saved', async () => {
      for (const [key, value] of [
        ['contactEmail', 'not-an-email'], ['contactPhone', 'call me'], ['contactWhatsapp', '0240000000'], ['contactAddress', 'abc'], ['staffAlertEmail', 'a@b'],
        ['primaryCurrency', 'GHC'], ['lowStockThreshold', 0], ['lowStockThreshold', 2.5], ['lowStockThreshold', null], ['hotelReservationsOpen', 'yes']
      ] as const) {
        const res = await patch({ [key]: value });
        assert.equal(res.status, 400, `${key}=${value}`);
        assert.equal(res.json.error.details[0].path, key);
      }
      assert.equal((await patch({})).status, 400);
      assert.equal((await patch({ contactEmail: 'ok@urj.invalid', lowStockThreshold: 1000 })).status, 400);
      assert.equal((await superAdmin.call('GET', '/admin/settings')).data.contactEmail, null);
    });

    await check('contact details reach the public site; the staff address does not; an empty value clears a field', async () => {
      const saved = await patch({ contactEmail: ' hello@urj.invalid ', contactPhone: '+233 20 000 0000', contactWhatsapp: '+233 20 000 0000', contactAddress: 'Test Street 1\nTest Town', staffAlertEmail: 'staff@urj.invalid' });
      assert.equal(saved.status, 200);
      assert.equal(saved.data.contactEmail, 'hello@urj.invalid');
      const site = await guest.call('GET', '/site');
      assert.deepEqual(site.data.contact, { email: 'hello@urj.invalid', phone: '+233 20 000 0000', whatsapp: '+233 20 000 0000', address: 'Test Street 1\nTest Town' });
      assert.ok(!JSON.stringify(site.json).includes('staff@'));
      assert.equal((await patch({ contactPhone: '' })).data.contactPhone, null);
      assert.equal((await guest.call('GET', '/site')).data.contact.phone, null);
    });

    await check('the reservation switches open and close requests, over the server configuration', async () => {
      assert.equal((await guest.call('GET', '/hotels')).json.meta.reservationsOpen, true);
      assert.equal((await patch({ hotelReservationsOpen: false })).status, 200);
      assert.equal((await guest.call('GET', '/hotels')).json.meta.reservationsOpen, false);
      const refused = await send(guest, 'POST', '/hotel-reservations', {
        idempotencyKey: '3f0c1f0e-6b0f-4a53-9d0e-0d8f3c2f7a11', hotelSlug: 'none', checkIn: '2099-01-01', checkOut: '2099-01-02', guests: 1,
        contact: { name: 'Test Guest', email: 'guest@urj.invalid', phone: '+233200000000' }
      });
      assert.ok(refused.status >= 400 && refused.status < 500 && refused.status !== 400, String(refused.status));
      assert.equal((await patch({ apartmentReservationsOpen: true })).status, 200);
      assert.equal((await guest.call('GET', '/apartments')).json.meta.reservationsOpen, true);
    });

    await check('the site reports open apartments only while one is published', async () => {
      const published = (await db.query<{ n: number }>('SELECT count(*)::int AS n FROM apartments WHERE is_published')).rows[0].n;
      assert.equal((await guest.call('GET', '/site')).data.apartmentRequestsOpen, published > 0);
      await db.query(`INSERT INTO apartments (slug, name, location, summary, description, is_published) VALUES ('settings-test-apartment', 'Settings Test', 'Test', 'Test', 'Test', true)`);
      assert.equal((await guest.call('GET', '/site')).data.apartmentRequestsOpen, true);
      assert.equal((await patch({ apartmentReservationsOpen: false })).status, 200);
      assert.equal((await guest.call('GET', '/site')).data.apartmentRequestsOpen, false);
    });

    await check('the currency and low-stock level are saved and used', async () => {
      const saved = await patch({ primaryCurrency: 'usd', lowStockThreshold: 7 });
      assert.equal(saved.data.primaryCurrency, 'USD');
      assert.equal((await superAdmin.call('GET', '/admin/overview')).data.store.lowStockThreshold, 7);
      const { rows } = await db.query<{ stock: number }>('SELECT v.stock_quantity AS stock FROM product_variants v JOIN products p ON p.id = v.product_id WHERE p.archived_at IS NULL AND v.stock_quantity BETWEEN 1 AND 7');
      const listed = await superAdmin.call('GET', '/admin/store/inventory?stockStatus=low_stock&pageSize=1');
      assert.equal(listed.status, 200);
      assert.equal(listed.json.meta.total, rows.length);
    });

    await check('changes are audited without contact values, and saving the same value again records nothing', async () => {
      const logs = async () => (await db.query<{ metadata: Record<string, unknown> }>("SELECT metadata FROM admin_audit_logs WHERE action = 'settings.updated' ORDER BY id")).rows;
      const before = await logs();
      assert.deepEqual(before.at(-1)!.metadata, { changed: ['primaryCurrency', 'lowStockThreshold'], primaryCurrency: { from: 'GHS', to: 'USD' }, lowStockThreshold: { from: 3, to: 7 } });
      assert.ok(!/urj\.invalid|233/.test(JSON.stringify(before)));
      assert.equal((await patch({ lowStockThreshold: 7 })).status, 200);
      assert.equal((await logs()).length, before.length);
    });

    console.log('Own sessions');
    await check('administrators see only their own sessions, without tokens', async () => {
      const second = new Browser(api);
      assert.equal((await signIn(second, 'settings.super@urj.invalid')).status, 200);
      assert.equal((await guest.call('GET', '/admin/auth/sessions')).status, 401);
      const own = (await superAdmin.call('GET', '/admin/auth/sessions')).data;
      assert.equal(own.length, 2);
      assert.equal(own.filter((session: any) => session.current).length, 1);
      assert.deepEqual(Object.keys(own[0]).sort(), ['createdAt', 'current', 'lastSeenAt', 'userAgent']);
      assert.equal((await reader.call('GET', '/admin/auth/sessions')).data.length, 1);
    });

    await check('signing out everywhere ends every own session and nobody else’s', async () => {
      assert.equal((await superAdmin.call('POST', '/admin/auth/sign-out-everywhere', undefined, { origin: 'https://evil.example' })).status, 403);
      const other = new Browser(api);
      assert.equal((await signIn(other, 'settings.super@urj.invalid')).status, 200);
      const res = await send(superAdmin, 'POST', '/admin/auth/sign-out-everywhere');
      assert.equal(res.status, 200);
      assert.equal(res.data.sessionsEnded, 3);
      assert.equal((await superAdmin.call('GET', '/admin/auth/me')).status, 401);
      assert.equal((await other.call('GET', '/admin/auth/me')).status, 401);
      assert.equal((await reader.call('GET', '/admin/auth/me')).status, 200);
      assert.equal((await db.query("SELECT 1 FROM admin_audit_logs WHERE action = 'admin.logout_everywhere'")).rowCount, 1);
    });

    console.log(`\n${passed()} checks passed`);
  } finally {
    await server.stop();
    await reset();
    await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');
    await db.end();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
