/*
 * Phase 4B Apartments integration test: listings, administration, reservation requests and permissions.
 * Runs only against a dedicated *_test database.
 */
import assert from 'node:assert/strict';
import { randomBytes, randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import pg from 'pg';
import { Browser, createChecks, requireTestDatabase, runScript, startServer } from './support.js';

const TEST_DB = requireTestDatabase();
const port = 4990 + Math.floor(Math.random() * 30);
const api = `http://127.0.0.1:${port}/api`;
const origin = { origin: 'http://127.0.0.1:3010' };
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);

/** Smallest header the image checks accept: a PNG signature and an IHDR chunk of 1200 x 800. */
const png = () => {
  const buf = Buffer.alloc(64);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(buf);
  buf.write('IHDR', 12, 'ascii');
  buf.writeUInt32BE(1200, 16);
  buf.writeUInt32BE(800, 20);
  return buf;
};

async function main() {
  const mediaDir = await mkdtemp(join(tmpdir(), 'urj-apartments-'));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: TEST_DB,
    PORT: String(port),
    NODE_ENV: 'test',
    CORS_ORIGINS: origin.origin,
    MEDIA_PROVIDER: 'local',
    MEDIA_STORAGE_DIR: mediaDir,
    APARTMENT_RESERVATIONS_ENABLED: 'true',
    HOTEL_RESERVATIONS_ENABLED: 'false'
  };
  const migration = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migration.status, 0, migration.stderr);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const clear = async () => {
    await db.query('TRUNCATE apartment_reservation_status_history, apartment_reservations, apartment_images, apartments RESTART IDENTITY');
    await db.query("DELETE FROM notification_outbox WHERE notification_type LIKE '%APARTMENT_%'");
  };
  await clear();
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const password = `Apartment-${randomBytes(9).toString('hex')}!`;
  const provision = await runScript({ ...env, ADMIN_PROVISION_PASSWORD: password }, 'src/admin/provision.ts', ['--email', 'apartments.super@urj.invalid', '--name', 'Apartments Super', '--confirm']);
  assert.equal(provision.status, 0, provision.stderr);

  let server = await startServer(env, port);
  const { check, passed } = createChecks();
  const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, params)).rows[0].n;

  try {
    const superAdmin = new Browser(api);
    const reader = new Browser(api);
    const guest = new Browser(api);
    const send = (who: Browser, method: string, path: string, body?: unknown) => who.call(method, path, body, origin);
    assert.equal((await send(superAdmin, 'POST', '/admin/auth/login', { email: 'apartments.super@urj.invalid', password })).status, 200);
    assert.equal((await send(superAdmin, 'POST', '/admin/users', { email: 'apartments.reader@urj.invalid', fullName: 'Apartments Reader', role: 'admin', password })).status, 201);
    assert.equal((await send(reader, 'POST', '/admin/auth/login', { email: 'apartments.reader@urj.invalid', password })).status, 200);

    let apartmentId = '';

    console.log('Listings and administration');
    await check('a new apartment is a draft that the public cannot see, whatever the request says', async () => {
      const res = await send(superAdmin, 'POST', '/admin/apartments', {
        name: 'Test Apartment', slug: 'test-apartment', isPublished: true, is_published: true, id: randomUUID(), price: 100
      });
      assert.equal(res.status, 201, JSON.stringify(res.json));
      apartmentId = res.data.id;
      assert.equal(res.data.isPublished, false);
      assert.ok(!('price' in res.data));
      assert.deepEqual((await guest.call('GET', '/apartments')).data, []);
      assert.equal((await guest.call('GET', '/apartments/test-apartment')).status, 404);
    });

    await check('the overview says an apartment is in draft until it is published', async () => {
      const { data } = await superAdmin.call('GET', '/admin/overview');
      const division = data.divisions.find((d: any) => d.key === 'apartments');
      assert.equal(division.operationalStatus, 'drafts_only');
      assert.equal(division.label, 'Draft, not published');
    });

    await check('publishing is refused until location, summary and description are recorded', async () => {
      const res = await send(superAdmin, 'PATCH', `/admin/apartments/${apartmentId}`, { isPublished: true });
      assert.equal(res.status, 400);
      assert.deepEqual(res.json.error.details.map((d: any) => d.path), ['location', 'summary', 'description']);
      await assert.rejects(db.query('UPDATE apartments SET is_published = true WHERE id = $1', [apartmentId]), /apartments_published_complete_check/);
    });

    await check('a published apartment appears, and details nobody recorded stay null', async () => {
      const res = await send(superAdmin, 'PATCH', `/admin/apartments/${apartmentId}`, {
        location: 'Test location', summary: 'A test summary.', description: 'A test description.', isPublished: true
      });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      const list = await guest.call('GET', '/apartments');
      assert.equal(list.json.meta.reservationsOpen, true);
      assert.deepEqual(list.data, [
        { slug: 'test-apartment', name: 'Test Apartment', location: 'Test location', summary: 'A test summary.', apartmentType: null, bedrooms: null, bathrooms: null, maxGuests: null, image: null }
      ]);
      const detail = (await guest.call('GET', '/apartments/test-apartment')).data;
      assert.deepEqual([detail.facilities, detail.otherDetails, detail.images], [[], null, []]);
      assert.ok(!/price|rate|available|deposit|"id"/i.test(JSON.stringify(detail)), 'no price, availability or internal id is returned');
    });

    await check('property details can be recorded, corrected and cleared', async () => {
      const path = `/admin/apartments/${apartmentId}`;
      const saved = await send(superAdmin, 'PATCH', path, { apartmentType: 'Test type', bedrooms: 0, bathrooms: 1, maxGuests: 2, facilities: ['Facility one'], otherDetails: 'Other fact' });
      assert.equal(saved.status, 200, JSON.stringify(saved.json));
      const detail = (await guest.call('GET', '/apartments/test-apartment')).data;
      assert.deepEqual(
        [detail.apartmentType, detail.bedrooms, detail.bathrooms, detail.maxGuests, detail.facilities, detail.otherDetails],
        ['Test type', 0, 1, 2, ['Facility one'], 'Other fact']
      );
      assert.equal((await send(superAdmin, 'PATCH', path, { apartmentType: '', bathrooms: null })).status, 200);
      const cleared = (await guest.call('GET', '/apartments/test-apartment')).data;
      assert.deepEqual([cleared.apartmentType, cleared.bathrooms, cleared.bedrooms], [null, null, 0]);
      for (const bad of [{ bedrooms: -1 }, { bedrooms: 1.5 }, { bathrooms: 51 }, { maxGuests: 0 }, { maxGuests: '2' }, { facilities: ['a', 'A'] }, { location: '' }, {}]) {
        assert.equal((await send(superAdmin, 'PATCH', path, bad)).status, 400, JSON.stringify(bad));
      }
    });

    await check('unpublishing hides the apartment and publishing shows it again', async () => {
      const path = `/admin/apartments/${apartmentId}`;
      assert.equal((await send(superAdmin, 'PATCH', path, { isPublished: false })).status, 200);
      assert.equal((await guest.call('GET', '/apartments/test-apartment')).status, 404);
      assert.equal((await guest.call('GET', '/apartments')).data.length, 0);
      assert.equal((await send(superAdmin, 'PATCH', path, { isPublished: true })).status, 200);
      assert.equal((await guest.call('GET', '/apartments/test-apartment')).status, 200);
    });

    await check('duplicate, reserved, malformed and unknown addresses and ids are refused', async () => {
      assert.equal((await send(superAdmin, 'POST', '/admin/apartments', { name: 'Again', slug: 'test-apartment' })).status, 409);
      assert.equal((await send(superAdmin, 'POST', '/admin/apartments', { name: 'Reserved', slug: 'reservations' })).status, 400);
      assert.equal((await send(superAdmin, 'POST', '/admin/apartments', { name: 'Bad', slug: 'Not A Slug' })).status, 400);
      assert.equal((await guest.call('GET', '/apartments/NOT_A_SLUG')).status, 400);
      assert.equal((await guest.call('GET', '/apartments/no-such-apartment')).status, 404);
      assert.equal((await superAdmin.call('GET', '/admin/apartments/not-a-uuid')).status, 400);
      assert.equal((await superAdmin.call('GET', `/admin/apartments/${randomUUID()}`)).status, 404);
      assert.equal((await send(superAdmin, 'PATCH', `/admin/apartments/${randomUUID()}`, { name: 'Nobody' })).status, 404);
    });

    await check('photographs are illustrative unless stated, can be ordered, and their files are cleaned up', async () => {
      const upload = async (qs: string, body = png(), type = 'image/png') => {
        const res = await fetch(`${api}/admin/apartments/${apartmentId}/images/upload?${qs}`, {
          method: 'POST',
          headers: { ...origin, 'content-type': type, cookie: superAdmin.cookieHeader() },
          body: new Uint8Array(body)
        });
        return { status: res.status, data: ((await res.json()) as any).data };
      };
      const first = await upload('alt=First');
      assert.equal(first.status, 201);
      assert.equal(first.data.images[0].isIllustrative, true);
      const second = await upload('alt=Second&isIllustrative=false');
      assert.equal(second.data.images[1].isIllustrative, false);
      assert.deepEqual(second.data.images.map((i: any) => i.sortOrder), [0, 1], 'new photographs go last');
      assert.equal((await upload('alt=Bad', Buffer.from('<svg/>'), 'image/svg+xml')).status, 415);
      assert.equal((await upload('')).status, 400);

      const base = `/admin/apartments/${apartmentId}/images`;
      const [a, b] = second.data.images;
      const ordered = await send(superAdmin, 'PATCH', `${base}/order`, { imageIds: [b.id, a.id] });
      assert.deepEqual(ordered.data.images.map((i: any) => i.id), [b.id, a.id]);
      assert.equal((await send(superAdmin, 'PATCH', `${base}/order`, { imageIds: [b.id] })).status, 409);
      const cover = (await guest.call('GET', '/apartments')).data[0].image;
      assert.deepEqual([cover.alt, cover.isIllustrative], ['Second', false]);
      assert.equal((await fetch(api.replace('/api', '') + cover.src)).status, 200);
      const marked = await send(superAdmin, 'PATCH', `${base}/${b.id}`, { isIllustrative: true, alt: 'Renamed' });
      assert.deepEqual([marked.data.images[0].isIllustrative, marked.data.images[0].alt], [true, 'Renamed']);

      const cleanup = await runScript(env, 'src/admin/mediaCleanup.ts');
      assert.match(cleanup.stdout, /Orphans older than 1 hour: 0\. Unreferenced but recent \(skipped\): 0/);
      assert.equal((await send(superAdmin, 'DELETE', `${base}/${b.id}`)).status, 200);
      assert.equal((await send(superAdmin, 'DELETE', `${base}/${b.id}`)).status, 404);
      assert.equal((await readdir(join(mediaDir, 'products'))).length, 1, 'only the remaining photograph is stored');
      const site = await send(superAdmin, 'POST', base, { src: '/images/urj/apartment-loft.jpg', alt: 'Site image' });
      assert.equal(site.data.images[1].isIllustrative, true);
    });

    const otherId = (await send(superAdmin, 'POST', '/admin/apartments', { name: 'Draft Apartment', slug: 'draft-apartment', location: 'x', summary: 'x', description: 'x' })).data.id;

    console.log('Reservation requests');
    const request = (over: Record<string, unknown> = {}) => ({
      idempotencyKey: randomUUID(),
      apartmentSlug: 'test-apartment',
      checkIn: day(10),
      checkOut: day(12),
      guests: 2,
      contact: { name: 'Test Guest', email: 'Guest@urj.invalid', phone: '+00 000 000 000' },
      specialRequests: 'Quiet floor',
      website: '',
      ...over
    });
    const submit = (body: unknown, who = guest) => send(who, 'POST', '/apartment-reservations', body);
    const first = request({ status: 'CONFIRMED', price: 1, internalNotes: 'Injected', reference: 'URJ-AR-AAAAAAAA' });
    let reference = '';
    let reservationId = '';

    await check('a request is recorded as REQUESTED; status, price and notes sent by a visitor are ignored', async () => {
      const res = await submit(first);
      assert.equal(res.status, 201, JSON.stringify(res.json));
      assert.deepEqual(Object.keys(res.data).sort(), ['reference', 'status']);
      assert.equal(res.data.status, 'REQUESTED');
      reference = res.data.reference;
      assert.match(reference, /^URJ-AR-[A-Z0-9]{8}$/);
      assert.notEqual(reference, 'URJ-AR-AAAAAAAA');
      const { rows } = await db.query('SELECT id, status, internal_notes, check_in::text, check_out::text, guest_email, access_token_hash FROM apartment_reservations WHERE reference = $1', [reference]);
      reservationId = rows[0].id;
      assert.deepEqual([rows[0].status, rows[0].internal_notes, rows[0].check_in, rows[0].check_out, rows[0].guest_email], ['REQUESTED', null, day(10), day(12), 'guest@urj.invalid']);
      assert.ok(![...guest.cookies.values()].includes(rows[0].access_token_hash), 'only a hash of the access token is stored');
      assert.equal(await count('apartment_reservation_status_history WHERE reservation_id = $1', [reservationId]), 1);
      const outbox = await db.query('SELECT notification_type, delivery_status FROM notification_outbox WHERE event_reference = $1 ORDER BY id', [reference]);
      assert.deepEqual(outbox.rows, [
        { notification_type: 'APARTMENT_RESERVATION_RECEIVED', delivery_status: 'NOT_CONFIGURED' },
        { notification_type: 'STAFF_APARTMENT_RESERVATION_RECEIVED', delivery_status: 'NOT_CONFIGURED' }
      ]);
    });

    await check('only the browser that made the request can read it', async () => {
      const own = await guest.call('GET', `/apartment-reservations/${reference}`);
      assert.equal(own.status, 200);
      assert.deepEqual([own.data.checkIn, own.data.apartment], [day(10), { name: 'Test Apartment', slug: 'test-apartment' }]);
      assert.ok(!('internalNotes' in own.data));
      assert.equal((await new Browser(api).call('GET', `/apartment-reservations/${reference}`)).status, 404);
      const forged = new Browser(api);
      forged.cookies.set(`urj_stay_${reference}`, 'forged');
      assert.equal((await forged.call('GET', `/apartment-reservations/${reference}`)).status, 404);
      assert.equal((await guest.call('GET', '/apartment-reservations/URJ-HR-AAAAAAAA')).status, 400, 'a hotel reference is not accepted');
    });

    await check('sending the same submission again returns the first request', async () => {
      const again = await submit(first);
      assert.equal(again.status, 200);
      assert.equal(again.data.reference, reference);
      assert.equal(await count('apartment_reservations'), 1);
    });

    await check('a second open request for the same stay is refused', async () => {
      const res = await submit(request({ contact: { name: 'Again', email: 'guest@URJ.invalid', phone: '000000000' } }));
      assert.equal(res.status, 409);
      assert.ok(!JSON.stringify(res.json).includes(reference), 'the earlier reference is not revealed');
      assert.equal(await count('apartment_reservations'), 1);
    });

    await check('simultaneous submissions create one request', async () => {
      const visitor = new Browser(api);
      const same = request({ checkIn: day(20), checkOut: day(21) });
      const results = await Promise.all([submit(same, visitor), submit(same, visitor), submit(same, visitor)]);
      assert.equal(new Set(results.map((r) => r.data?.reference)).size, 1, JSON.stringify(results.map((r) => r.json)));
      const rival = { checkIn: day(30), checkOut: day(31) };
      const statuses = (await Promise.all([submit(request(rival), visitor), submit(request(rival), visitor)])).map((r) => r.status).sort();
      assert.deepEqual(statuses, [201, 409]);
      assert.equal(await count('apartment_reservations'), 3);
    });

    await check('invalid dates, guest numbers and contact details are refused', async () => {
      const visitor = new Browser(api);
      const contact = { name: 'Test Guest', email: 'other@urj.invalid', phone: '000000000' };
      const cases: [string, Record<string, unknown>, string][] = [
        ['past check-in', { checkIn: day(-2), checkOut: day(3) }, 'checkIn'],
        ['same day', { checkOut: day(10) }, 'checkOut'],
        ['reversed', { checkOut: day(9) }, 'checkOut'],
        ['impossible date', { checkIn: '2027-02-30' }, 'checkIn'],
        ['timestamp', { checkIn: `${day(10)}T00:00:00Z` }, 'checkIn'],
        ['too far ahead', { checkIn: day(900), checkOut: day(901) }, 'checkIn'],
        ['too long', { checkOut: day(500) }, 'checkOut'],
        ['no guests', { guests: 0 }, 'guests'],
        ['part of a guest', { guests: 1.5 }, 'guests'],
        ['too many guests', { guests: 51 }, 'guests'],
        ['guests as text', { guests: '2' }, 'guests'],
        ['over the recorded capacity', { guests: 3, contact }, 'guests'],
        ['blank name', { contact: { ...contact, name: '  ' } }, 'contact.name'],
        ['bad email', { contact: { ...contact, email: 'nope' } }, 'contact.email'],
        ['bad phone', { contact: { ...contact, phone: '-----' } }, 'contact.phone'],
        ['long text', { specialRequests: 'x'.repeat(2001) }, 'specialRequests'],
        ['hidden field filled', { website: 'bot' }, 'website']
      ];
      for (const [name, over, path] of cases) {
        const res = await submit(request(over), visitor);
        assert.equal(res.status, 400, name);
        assert.ok(res.json.error.details.some((d: any) => d.path === path), `${name} names ${path}`);
      }
      assert.equal(await count('apartment_reservations'), 3);
    });

    await check('drafts and unknown apartments cannot be requested, nor from another website', async () => {
      const visitor = new Browser(api);
      const refused = await submit(request({ apartmentSlug: 'draft-apartment' }), visitor);
      const unknown = await submit(request({ apartmentSlug: 'no-such-apartment' }), visitor);
      assert.deepEqual([refused.status, unknown.status], [404, 404]);
      assert.equal(refused.json.error.message, unknown.json.error.message, 'a draft looks the same as nothing');
      assert.equal((await visitor.call('POST', '/apartment-reservations', request(), { origin: 'https://evil.example' })).status, 403);
    });

    await check('the database refuses inconsistent records', async () => {
      const insert = (over: Record<string, unknown>) => {
        const row: Record<string, unknown> = {
          reference: 'URJ-AR-TESTTEST', access_token_hash: 'x', idempotency_key: randomUUID(), apartment_id: apartmentId, apartment_name: 'x',
          check_in: day(40), check_out: day(41), guests: 1, guest_name: 'x', guest_email: 'x@x', guest_phone: '00000', ...over
        };
        const keys = Object.keys(row);
        return db.query(`INSERT INTO apartment_reservations (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
      };
      await assert.rejects(insert({ check_out: day(40) }), /dates_check/);
      await assert.rejects(insert({ apartment_id: randomUUID() }), /apartment_id_fkey/);
      await assert.rejects(insert({ status: 'PAID' }), /status_check/);
      await assert.rejects(insert({ reference: 'URJ-HR-TESTTEST' }), /reference_check/);
      await assert.rejects(db.query('DELETE FROM apartments WHERE id = $1', [apartmentId]), /violates foreign key|violates RESTRICT/);
    });

    console.log('Administrator workflow and permissions');
    await check('apartment requests are counted apart from hotel requests, without guest details', async () => {
      const { data } = await reader.call('GET', '/admin/notifications');
      assert.equal(data.newApartmentRequests, 3);
      assert.deepEqual(Object.keys(data).sort(), ['events', 'newApartmentRequests', 'newEnquiries', 'newOrders', 'newReservationRequests']);
      const received = data.events.filter((event: any) => event.type === 'APARTMENT_RESERVATION_RECEIVED');
      assert.equal(received.length, 3);
      for (const event of received) {
        assert.deepEqual(Object.keys(event).sort(), ['createdAt', 'emailFailed', 'href', 'id', 'reference', 'type']);
        assert.equal((await reader.call('GET', event.href.replace('/admin/apartments/reservations/', '/admin/apartment-reservations/'))).data.reference, event.reference);
      }
      assert.equal(data.newReservationRequests, await count("hotel_reservations WHERE status = 'REQUESTED'"));
      const overview = await reader.call('GET', '/admin/overview');
      assert.equal(overview.data.divisions.find((d: any) => d.key === 'apartments').operationalStatus, 'listings_live');
    });

    await check('administrators can search and filter requests', async () => {
      const list = await reader.call('GET', '/admin/apartment-reservations');
      assert.equal(list.status, 200);
      assert.equal(list.json.meta.total, 3);
      const total = async (qs: string) => (await reader.call('GET', `/admin/apartment-reservations?${qs}`)).json.meta.total;
      assert.equal(await total(`q=${reference}`), 1);
      assert.equal(await total('q=guest@urj'), 3);
      assert.equal(await total('q=%25'), 0, 'wildcards are searched for literally');
      assert.equal(await total('status=CONFIRMED'), 0);
      assert.equal(await total('status=open'), 3);
      assert.equal(await total(`from=${day(29)}&to=${day(35)}`), 1);
      assert.equal(await total(`apartmentId=${apartmentId}`), 3);
      assert.equal(await total(`apartmentId=${otherId}`), 0);
      assert.equal((await reader.call('GET', '/admin/apartment-reservations?pageSize=2&page=2')).data.length, 1);
      assert.equal((await reader.call('GET', `/admin/apartment-reservations?from=${day(5)}&to=${day(1)}`)).status, 400);
    });

    await check('ordinary administrators can read but change nothing, and visitors reach nothing', async () => {
      const own = `/admin/apartments/${apartmentId}`;
      const detail = await reader.call('GET', own);
      assert.equal(detail.status, 200);
      assert.equal((await reader.call('GET', '/admin/apartments')).status, 200);
      assert.equal((await reader.call('GET', `/admin/apartment-reservations/${reservationId}`)).status, 200);
      const image = detail.data.images[0].id;
      const attempts: [string, string, unknown?][] = [
        ['POST', '/admin/apartments', { name: 'No', slug: 'no' }],
        ['PATCH', own, { isPublished: false }],
        ['POST', `${own}/images`, { src: '/images/x.jpg', alt: 'x' }],
        ['POST', `${own}/images/upload?alt=x`],
        ['PATCH', `${own}/images/order`, { imageIds: [image] }],
        ['PATCH', `${own}/images/${image}`, { alt: 'No' }],
        ['DELETE', `${own}/images/${image}`],
        ['PATCH', `/admin/apartment-reservations/${reservationId}`, { status: 'CONFIRMED' }],
        ['PATCH', `/admin/apartment-reservations/${reservationId}`, { internalNotes: 'No' }]
      ];
      for (const [method, path, body] of attempts) {
        assert.equal((await send(reader, method, path, body)).status, 403, `${method} ${path} as admin`);
        assert.equal((await send(new Browser(api), method, path, body)).status, 401, `${method} ${path} signed out`);
        assert.equal((await superAdmin.call(method, path, body, { origin: 'https://evil.example' })).status, 403, `${method} ${path} from another website`);
      }
      for (const path of ['/admin/apartments', own, '/admin/apartment-reservations', `/admin/apartment-reservations/${reservationId}`]) {
        assert.equal((await guest.call('GET', path)).status, 401, path);
      }
      const { rows } = await db.query('SELECT a.is_published, r.status FROM apartments a JOIN apartment_reservations r ON r.apartment_id = a.id WHERE r.id = $1', [reservationId]);
      assert.deepEqual(rows, [{ is_published: true, status: 'REQUESTED' }]);
    });

    await check('a request follows the workflow and the guest sees its status only', async () => {
      const path = `/admin/apartment-reservations/${reservationId}`;
      const review = await send(superAdmin, 'PATCH', path, { status: 'IN_REVIEW', note: 'Checking', internalNotes: 'Private note' });
      assert.equal(review.status, 200, JSON.stringify(review.json));
      assert.deepEqual(review.data.allowedStatuses, ['CONFIRMED', 'DECLINED', 'CANCELLED']);
      assert.equal((await send(superAdmin, 'PATCH', path, { status: 'REQUESTED' })).status, 409);
      assert.equal((await send(superAdmin, 'PATCH', path, { status: 'PAID' })).status, 400);
      const both = await Promise.all([send(superAdmin, 'PATCH', path, { status: 'CONFIRMED' }), send(superAdmin, 'PATCH', path, { status: 'DECLINED' })]);
      const winners = both.filter((r) => r.status === 200);
      // CONFIRMED cannot become DECLINED and DECLINED is final, so exactly one of the two applies.
      assert.equal(winners.length, 1);
      const seen = await guest.call('GET', `/apartment-reservations/${reference}`);
      assert.equal(seen.data.status, winners[0].data.status);
      assert.ok(!/Private note|Checking/.test(JSON.stringify(seen.data)), 'internal text stays internal');
      const detail = (await superAdmin.call('GET', path)).data;
      assert.equal(detail.history.length, 3);
      assert.ok(detail.outbox.every((event: any) => event.deliveryStatus === 'NOT_CONFIGURED'));
      if (detail.status === 'CONFIRMED') assert.equal((await send(superAdmin, 'PATCH', path, { status: 'CANCELLED' })).status, 200);
      assert.equal((await send(superAdmin, 'PATCH', path, { status: 'CONFIRMED' })).status, 409, 'closed requests stay closed');
      assert.equal((await reader.call('GET', '/admin/notifications')).data.newApartmentRequests, 2, 'an answered request no longer waits');
    });

    await check('requests keep the name the guest saw, and an unpublished apartment is not linked', async () => {
      const path = `/admin/apartments/${apartmentId}`;
      assert.equal((await send(superAdmin, 'PATCH', path, { name: 'Renamed Apartment', isPublished: false })).status, 200);
      assert.deepEqual((await guest.call('GET', `/apartment-reservations/${reference}`)).data.apartment, { name: 'Test Apartment', slug: null });
      assert.equal((await send(superAdmin, 'PATCH', path, { isPublished: true })).status, 200);
    });

    await check('changes are audited without guest details', async () => {
      const { rows } = await db.query<{ action: string; metadata: unknown }>("SELECT action, metadata FROM admin_audit_logs WHERE action LIKE 'apartment%'");
      const actions = new Set(rows.map((row) => row.action));
      for (const action of ['apartment.created', 'apartment.updated', 'apartment.published', 'apartment.unpublished', 'apartment.image_added', 'apartment.image_uploaded', 'apartment.image_updated', 'apartment.images_reordered', 'apartment.image_removed', 'apartment_reservation.status_changed', 'apartment_reservation.notes_updated']) {
        assert.ok(actions.has(action), action);
      }
      assert.ok(!/guest@urj|Test Guest|Private note|Quiet floor|000 000/i.test(JSON.stringify(rows)));
    });

    await server.stop();
    server = await startServer(env, port);
    await check('the eleventh submission in 15 minutes is refused, and invalid ones do not count', async () => {
      const visitor = new Browser(api);
      const statuses: number[] = [];
      for (let i = 0; i < 3; i += 1) assert.equal((await submit(request({ guests: 0 }), visitor)).status, 400);
      for (let i = 0; i < 11; i += 1) statuses.push((await submit(request({ checkIn: day(100 + i), checkOut: day(101 + i) }), visitor)).status);
      assert.deepEqual(statuses, [...Array(10).fill(201), 429]);
    });

    await server.stop();
    server = await startServer({ ...env, APARTMENT_RESERVATIONS_ENABLED: 'false', HOTEL_RESERVATIONS_ENABLED: 'true' }, port);
    await check('requests can be closed separately from Hotels, while listings stay readable', async () => {
      const visitor = new Browser(api);
      const before = await count('apartment_reservations');
      const res = await submit(request({ checkIn: day(50), checkOut: day(51) }), visitor);
      assert.equal(res.status, 403);
      assert.equal(res.json.error.code, 'RESERVATIONS_CLOSED');
      assert.equal((await visitor.call('GET', '/apartments/test-apartment')).data.reservationsOpen, false);
      assert.equal((await visitor.call('GET', '/hotels')).json.meta.reservationsOpen, true);
      assert.equal(await count('apartment_reservations'), before);
    });

    console.log(`Apartments: ${passed()} checks passed`);
  } finally {
    await server.stop();
    await clear();
    await db.end();
    await rm(mediaDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
