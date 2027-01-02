/*
 * Phase 4A Hotels integration test: listings, administration, reservation requests and permissions.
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
const port = 4960 + Math.floor(Math.random() * 30);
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
  const mediaDir = await mkdtemp(join(tmpdir(), 'urj-hotels-'));
  const env: NodeJS.ProcessEnv = {
    ...process.env,
    DATABASE_URL: TEST_DB,
    PORT: String(port),
    NODE_ENV: 'test',
    CORS_ORIGINS: origin.origin,
    MEDIA_PROVIDER: 'local',
    MEDIA_STORAGE_DIR: mediaDir,
    HOTEL_RESERVATIONS_ENABLED: 'true'
  };
  const migration = await runScript(env, 'src/db/migrate.ts');
  assert.equal(migration.status, 0, migration.stderr);

  const db = new pg.Client({ connectionString: TEST_DB });
  await db.connect();
  const clear = async () => {
    await db.query('TRUNCATE hotel_reservation_status_history, hotel_reservations, hotel_images, hotel_room_types, hotels RESTART IDENTITY');
    await db.query("DELETE FROM notification_outbox WHERE notification_type LIKE '%HOTEL_%'");
  };
  await clear();
  await db.query('TRUNCATE admin_audit_logs, admin_sessions, admin_users RESTART IDENTITY CASCADE');

  const password = `Hotel-${randomBytes(9).toString('hex')}!`;
  const provision = await runScript({ ...env, ADMIN_PROVISION_PASSWORD: password }, 'src/admin/provision.ts', ['--email', 'hotels.super@urj.invalid', '--name', 'Hotels Super', '--confirm']);
  assert.equal(provision.status, 0, provision.stderr);

  let server = await startServer(env, port);
  const { check, passed } = createChecks();
  const count = async (sql: string, params: unknown[] = []) => (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM ${sql}`, params)).rows[0].n;

  try {
    const superAdmin = new Browser(api);
    const reader = new Browser(api);
    const guest = new Browser(api);
    const send = (who: Browser, method: string, path: string, body?: unknown) => who.call(method, path, body, origin);
    assert.equal((await send(superAdmin, 'POST', '/admin/auth/login', { email: 'hotels.super@urj.invalid', password })).status, 200);
    assert.equal((await send(superAdmin, 'POST', '/admin/users', { email: 'hotels.reader@urj.invalid', fullName: 'Hotels Reader', role: 'admin', password })).status, 201);
    assert.equal((await send(reader, 'POST', '/admin/auth/login', { email: 'hotels.reader@urj.invalid', password })).status, 200);

    let hotelId = '';
    let otherHotelId = '';
    let roomId = '';
    let otherRoomId = '';

    console.log('Listings and administration');
    await check('a new hotel is a draft that the public cannot see', async () => {
      const res = await send(superAdmin, 'POST', '/admin/hotels', { name: 'Test Hotel', slug: 'test-hotel' });
      assert.equal(res.status, 201);
      hotelId = res.data.id;
      assert.equal(res.data.isPublished, false);
      assert.deepEqual((await guest.call('GET', '/hotels')).data, []);
      assert.equal((await guest.call('GET', '/hotels/test-hotel')).status, 404);
    });

    await check('the overview says a hotel is in draft until it is published', async () => {
      const { data } = await superAdmin.call('GET', '/admin/overview');
      const division = data.divisions.find((d: any) => d.key === 'hotels');
      assert.equal(division.operationalStatus, 'drafts_only');
      assert.equal(division.label, 'Draft, not published');
    });

    await check('publishing is refused until location, summary and description are recorded', async () => {
      const res = await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}`, { isPublished: true });
      assert.equal(res.status, 400);
      assert.deepEqual(res.json.error.details.map((d: any) => d.path), ['location', 'summary', 'description']);
      await assert.rejects(db.query('UPDATE hotels SET is_published = true WHERE id = $1', [hotelId]), /hotels_published_complete_check/);
    });

    await check('accommodation categories can be created, edited, hidden and deleted', async () => {
      const created = await send(superAdmin, 'POST', `/admin/hotels/${hotelId}/room-types`, { name: 'Category A', maxGuests: 2, features: ['Desk'] });
      assert.equal(created.status, 201);
      roomId = created.data.roomTypes[0].id;
      assert.equal((await send(superAdmin, 'POST', `/admin/hotels/${hotelId}/room-types`, { name: 'category a' })).status, 409);
      const second = await send(superAdmin, 'POST', `/admin/hotels/${hotelId}/room-types`, { name: 'Category B' });
      const secondId = second.data.roomTypes.find((r: any) => r.name === 'Category B').id;
      const hidden = await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}/room-types/${secondId}`, { isActive: false, description: 'Hidden for now' });
      assert.equal(hidden.data.roomTypes.find((r: any) => r.id === secondId).isActive, false);
      assert.equal((await send(superAdmin, 'DELETE', `/admin/hotels/${hotelId}/room-types/${secondId}`)).data.roomTypes.length, 1);
      const extra = await send(superAdmin, 'POST', `/admin/hotels/${hotelId}/room-types`, { name: 'Category C', isActive: false });
      assert.equal(extra.status, 201);
      assert.deepEqual(extra.data.roomTypes.map((r: any) => r.sortOrder), [0, 1], 'new categories go last');
    });

    await check('a published hotel appears with its details, and hidden categories do not', async () => {
      const res = await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}`, {
        location: 'Test location',
        summary: 'A test summary.',
        description: 'A test description.',
        facilities: ['Facility one'],
        isPublished: true
      });
      assert.equal(res.status, 200, JSON.stringify(res.json));
      const list = await guest.call('GET', '/hotels');
      assert.equal(list.json.meta.reservationsOpen, true);
      assert.deepEqual(list.data, [{ slug: 'test-hotel', name: 'Test Hotel', location: 'Test location', summary: 'A test summary.', image: null }]);
      const detail = (await guest.call('GET', '/hotels/test-hotel')).data;
      assert.deepEqual(detail.facilities, ['Facility one']);
      assert.deepEqual(detail.roomTypes, [{ id: roomId, name: 'Category A', description: null, maxGuests: 2, features: ['Desk'] }]);
      assert.ok(!/price|rate|available|deposit/i.test(JSON.stringify(detail)), 'no price or availability is returned');
    });

    await check('a published hotel cannot lose a required detail', async () => {
      assert.equal((await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}`, { location: '' })).status, 400);
    });

    await check('unpublishing hides the hotel and publishing shows it again', async () => {
      assert.equal((await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}`, { isPublished: false })).status, 200);
      assert.equal((await guest.call('GET', '/hotels/test-hotel')).status, 404);
      assert.equal((await guest.call('GET', '/hotels')).data.length, 0);
      assert.equal((await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}`, { isPublished: true })).status, 200);
      assert.equal((await guest.call('GET', '/hotels/test-hotel')).status, 200);
    });

    await check('duplicate, reserved and malformed hotel addresses are refused', async () => {
      assert.equal((await send(superAdmin, 'POST', '/admin/hotels', { name: 'Again', slug: 'test-hotel' })).status, 409);
      assert.equal((await send(superAdmin, 'POST', '/admin/hotels', { name: 'Reserved', slug: 'reservations' })).status, 400);
      assert.equal((await send(superAdmin, 'POST', '/admin/hotels', { name: 'Bad', slug: 'Not A Slug' })).status, 400);
      assert.equal((await guest.call('GET', '/hotels/NOT_A_SLUG')).status, 400);
    });

    await check('photographs are illustrative unless stated, can be ordered, and their files are cleaned up', async () => {
      const upload = async (qs: string, body = png(), type = 'image/png') => {
        const res = await fetch(`${api}/admin/hotels/${hotelId}/images/upload?${qs}`, {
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

      const [a, b] = second.data.images;
      const ordered = await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}/images/order`, { imageIds: [b.id, a.id] });
      assert.deepEqual(ordered.data.images.map((i: any) => i.id), [b.id, a.id]);
      const cover = (await guest.call('GET', '/hotels')).data[0].image;
      assert.equal(cover.alt, 'Second');
      assert.equal(cover.isIllustrative, false);
      assert.equal((await fetch(api.replace('/api', '') + cover.src)).status, 200);
      const marked = await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}/images/${b.id}`, { isIllustrative: true });
      assert.equal(marked.data.images[0].isIllustrative, true);

      const cleanup = await runScript(env, 'src/admin/mediaCleanup.ts');
      assert.match(cleanup.stdout, /Orphans older than 1 hour: 0\. Unreferenced but recent \(skipped\): 0/);
      assert.equal((await send(superAdmin, 'DELETE', `/admin/hotels/${hotelId}/images/${b.id}`)).status, 200);
      assert.equal((await readdir(join(mediaDir, 'products'))).length, 1, 'only the remaining photograph is stored');
    });

    const other = await send(superAdmin, 'POST', '/admin/hotels', { name: 'Draft Hotel', slug: 'draft-hotel', location: 'x', summary: 'x', description: 'x' });
    otherHotelId = other.data.id;
    otherRoomId = (await send(superAdmin, 'POST', `/admin/hotels/${otherHotelId}/room-types`, { name: 'Other room' })).data.roomTypes[0].id;

    console.log('Reservation requests');
    const request = (over: Record<string, unknown> = {}) => ({
      idempotencyKey: randomUUID(),
      hotelSlug: 'test-hotel',
      roomTypeId: roomId,
      checkIn: day(10),
      checkOut: day(12),
      guests: 2,
      contact: { name: 'Test Guest', email: 'Guest@urj.invalid', phone: '+00 000 000 000' },
      specialRequests: 'Quiet room',
      website: '',
      ...over
    });
    const submit = (body: unknown, who = guest) => send(who, 'POST', '/hotel-reservations', body);
    const first = request();
    let reference = '';
    let reservationId = '';

    await check('a request is recorded as REQUESTED with a reference, history and an unsent notification', async () => {
      const res = await submit(first);
      assert.equal(res.status, 201, JSON.stringify(res.json));
      assert.equal(res.data.status, 'REQUESTED');
      reference = res.data.reference;
      assert.match(reference, /^URJ-HR-[A-Z0-9]{8}$/);
      const { rows } = await db.query('SELECT id, status, check_in::text, check_out::text, guest_email, access_token_hash FROM hotel_reservations WHERE reference = $1', [reference]);
      reservationId = rows[0].id;
      assert.deepEqual([rows[0].status, rows[0].check_in, rows[0].check_out, rows[0].guest_email], ['REQUESTED', day(10), day(12), 'guest@urj.invalid']);
      assert.ok(![...guest.cookies.values()].includes(rows[0].access_token_hash), 'only a hash of the access token is stored');
      assert.equal(await count('hotel_reservation_status_history WHERE reservation_id = $1', [reservationId]), 1);
      const outbox = await db.query('SELECT delivery_status FROM notification_outbox WHERE event_reference = $1', [reference]);
      assert.deepEqual(outbox.rows, [{ delivery_status: 'NOT_CONFIGURED' }, { delivery_status: 'NOT_CONFIGURED' }]);
    });

    await check('only the browser that made the request can read it', async () => {
      const own = await guest.call('GET', `/hotel-reservations/${reference}`);
      assert.equal(own.status, 200);
      assert.equal(own.data.checkIn, day(10));
      assert.equal(own.data.roomType, 'Category A');
      assert.ok(!('internalNotes' in own.data));
      assert.equal((await new Browser(api).call('GET', `/hotel-reservations/${reference}`)).status, 404);
      const forged = new Browser(api);
      forged.cookies.set(`urj_stay_${reference}`, 'forged');
      assert.equal((await forged.call('GET', `/hotel-reservations/${reference}`)).status, 404);
    });

    await check('sending the same submission again returns the first request', async () => {
      const again = await submit(first);
      assert.equal(again.status, 200);
      assert.equal(again.data.reference, reference);
      assert.equal(await count('hotel_reservations'), 1);
    });

    await check('a second open request for the same stay is refused', async () => {
      const res = await submit(request({ contact: { name: 'Again', email: 'guest@URJ.invalid', phone: '000000000' } }));
      assert.equal(res.status, 409);
      assert.ok(!JSON.stringify(res.json).includes(reference), 'the earlier reference is not revealed');
      assert.equal(await count('hotel_reservations'), 1);
    });

    await check('simultaneous submissions create one request', async () => {
      const visitor = new Browser(api);
      const same = request({ checkIn: day(20), checkOut: day(21) });
      const results = await Promise.all([submit(same, visitor), submit(same, visitor), submit(same, visitor)]);
      assert.equal(new Set(results.map((r) => r.data?.reference)).size, 1, JSON.stringify(results.map((r) => r.json)));
      const rival = { checkIn: day(30), checkOut: day(31) };
      const statuses = (await Promise.all([submit(request(rival), visitor), submit(request(rival), visitor)])).map((r) => r.status).sort();
      assert.deepEqual(statuses, [201, 409]);
      assert.equal(await count('hotel_reservations'), 3);
    });

    await check('invalid dates are refused', async () => {
      const visitor = new Browser(api);
      const cases: [string, Record<string, unknown>, string][] = [
        ['past check-in', { checkIn: day(-2), checkOut: day(3) }, 'checkIn'],
        ['same day', { checkOut: day(10) }, 'checkOut'],
        ['reversed', { checkOut: day(9) }, 'checkOut'],
        ['impossible date', { checkIn: '2027-02-30' }, 'checkIn'],
        ['timestamp', { checkIn: `${day(10)}T00:00:00Z` }, 'checkIn'],
        ['too far ahead', { checkIn: day(900), checkOut: day(901) }, 'checkIn'],
        ['too long', { checkOut: day(500) }, 'checkOut']
      ];
      for (const [name, over, path] of cases) {
        const res = await submit(request(over), visitor);
        assert.equal(res.status, 400, name);
        assert.ok(res.json.error.details.some((d: any) => d.path === path), `${name} names ${path}`);
      }
      assert.equal(await count('hotel_reservations'), 3);
    });

    await check('invalid guest details are refused', async () => {
      const visitor = new Browser(api);
      const contact = { name: 'Test Guest', email: 'other@urj.invalid', phone: '000000000' };
      const cases: Record<string, unknown>[] = [
        { guests: 0 },
        { guests: 1.5 },
        { guests: 51 },
        { guests: '2' },
        { guests: 3, contact }, // Category A takes two
        { contact: { ...contact, name: '  ' } },
        { contact: { ...contact, email: 'nope' } },
        { contact: { ...contact, phone: '-----' } },
        { specialRequests: 'x'.repeat(2001) },
        { website: 'bot' }
      ];
      for (const over of cases) assert.equal((await submit(request(over), visitor)).status, 400, JSON.stringify(over).slice(0, 80));
      assert.equal(await count('hotel_reservations'), 3);
    });

    await check('drafts, unknown hotels and categories of another hotel cannot be requested', async () => {
      const visitor = new Browser(api);
      assert.equal((await submit(request({ hotelSlug: 'draft-hotel', roomTypeId: undefined }), visitor)).status, 404);
      assert.equal((await submit(request({ hotelSlug: 'no-such-hotel', roomTypeId: undefined }), visitor)).status, 404);
      assert.equal((await submit(request({ roomTypeId: otherRoomId }), visitor)).status, 400);
      const cross = await send(visitor, 'POST', '/hotel-reservations', request());
      assert.equal(cross.status, 409);
      assert.equal((await visitor.call('POST', '/hotel-reservations', request(), { origin: 'https://evil.example' })).status, 403);
    });

    await check('the database refuses inconsistent records', async () => {
      const insert = (over: Record<string, unknown>) => {
        const row: Record<string, unknown> = {
          reference: 'URJ-HR-TESTTEST', access_token_hash: 'x', idempotency_key: randomUUID(), hotel_id: hotelId, hotel_name: 'x',
          check_in: day(40), check_out: day(41), guests: 1, guest_name: 'x', guest_email: 'x@x', guest_phone: '00000', ...over
        };
        const keys = Object.keys(row);
        return db.query(`INSERT INTO hotel_reservations (${keys.join(', ')}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')})`, Object.values(row));
      };
      await assert.rejects(insert({ check_out: day(40) }), /dates_check/);
      await assert.rejects(insert({ room_type_id: otherRoomId, room_type_name: 'x' }), /room_type_fk/);
      await assert.rejects(insert({ hotel_id: randomUUID() }), /hotel_id_fkey/);
      await assert.rejects(insert({ status: 'PAID' }), /status_check/);
      await assert.rejects(db.query('DELETE FROM hotels WHERE id = $1', [hotelId]), /violates foreign key|violates RESTRICT/);
    });

    console.log('Administrator workflow and permissions');
    await check('administrators see new requests, and can search and filter them', async () => {
      assert.equal((await reader.call('GET', '/admin/notifications')).data.newReservationRequests, 3);
      const list = await reader.call('GET', '/admin/hotel-reservations');
      assert.equal(list.status, 200);
      assert.equal(list.json.meta.total, 3);
      const total = async (qs: string) => (await reader.call('GET', `/admin/hotel-reservations?${qs}`)).json.meta.total;
      assert.equal(await total(`q=${reference}`), 1);
      assert.equal(await total('q=guest@urj'), 3);
      assert.equal(await total('q=%25'), 0, 'wildcards are searched for literally');
      assert.equal(await total('status=CONFIRMED'), 0);
      assert.equal(await total('status=open'), 3);
      assert.equal(await total(`from=${day(29)}&to=${day(35)}`), 1);
      assert.equal(await total(`hotelId=${otherHotelId}`), 0);
      const paged = await reader.call('GET', '/admin/hotel-reservations?pageSize=2&page=2');
      assert.equal(paged.data.length, 1);
      assert.equal((await reader.call('GET', `/admin/hotel-reservations?from=${day(5)}&to=${day(1)}`)).status, 400);
      const overview = await reader.call('GET', '/admin/overview');
      assert.equal(overview.data.divisions.find((d: any) => d.key === 'hotels').operationalStatus, 'listings_live');
    });

    await check('ordinary administrators can read but change nothing', async () => {
      assert.equal((await reader.call('GET', '/admin/hotels')).status, 200);
      assert.equal((await reader.call('GET', `/admin/hotels/${hotelId}`)).status, 200);
      assert.equal((await reader.call('GET', `/admin/hotel-reservations/${reservationId}`)).status, 200);
      const image = (await reader.call('GET', `/admin/hotels/${hotelId}`)).data.images[0].id;
      const attempts: [string, string, unknown?][] = [
        ['POST', '/admin/hotels', { name: 'No', slug: 'no' }],
        ['PATCH', `/admin/hotels/${hotelId}`, { isPublished: false }],
        ['POST', `/admin/hotels/${hotelId}/room-types`, { name: 'No' }],
        ['PATCH', `/admin/hotels/${hotelId}/room-types/${roomId}`, { name: 'No' }],
        ['DELETE', `/admin/hotels/${hotelId}/room-types/${roomId}`],
        ['POST', `/admin/hotels/${hotelId}/images`, { src: '/images/x.jpg', alt: 'x' }],
        ['POST', `/admin/hotels/${hotelId}/images/upload?alt=x`],
        ['PATCH', `/admin/hotels/${hotelId}/images/order`, { imageIds: [image] }],
        ['PATCH', `/admin/hotels/${hotelId}/images/${image}`, { alt: 'No' }],
        ['DELETE', `/admin/hotels/${hotelId}/images/${image}`],
        ['PATCH', `/admin/hotel-reservations/${reservationId}`, { status: 'CONFIRMED' }]
      ];
      for (const [method, path, body] of attempts) {
        assert.equal((await send(reader, method, path, body)).status, 403, `${method} ${path} as admin`);
        assert.equal((await send(new Browser(api), method, path, body)).status, 401, `${method} ${path} signed out`);
      }
      for (const path of ['/admin/hotels', '/admin/hotel-reservations', '/admin/notifications', `/admin/hotel-reservations/${reservationId}`]) {
        assert.equal((await guest.call('GET', path)).status, 401, path);
      }
    });

    await check('status changes follow the workflow and the guest sees them', async () => {
      const path = `/admin/hotel-reservations/${reservationId}`;
      const review = await send(superAdmin, 'PATCH', path, { status: 'IN_REVIEW', note: 'Checking', internalNotes: 'Private note' });
      assert.equal(review.status, 200, JSON.stringify(review.json));
      assert.deepEqual(review.data.allowedStatuses, ['CONFIRMED', 'DECLINED', 'CANCELLED']);
      assert.equal((await send(superAdmin, 'PATCH', path, { status: 'REQUESTED' })).status, 409);
      const both = await Promise.all([send(superAdmin, 'PATCH', path, { status: 'CONFIRMED' }), send(superAdmin, 'PATCH', path, { status: 'DECLINED' })]);
      const winners = both.filter((r) => r.status === 200);
      // CONFIRMED cannot become DECLINED and DECLINED is final, so exactly one of the two applies.
      assert.equal(winners.length, 1);
      const seen = await guest.call('GET', `/hotel-reservations/${reference}`);
      assert.equal(seen.data.status, winners[0].data.status);
      assert.ok(!/Private note|Checking/.test(JSON.stringify(seen.data)), 'internal text stays internal');
      const detail = (await superAdmin.call('GET', path)).data;
      assert.equal(detail.history.length, 3);
      assert.ok(detail.outbox.every((event: any) => event.deliveryStatus === 'NOT_CONFIGURED'));
      if (detail.status === 'CONFIRMED') assert.equal((await send(superAdmin, 'PATCH', path, { status: 'CANCELLED' })).status, 200);
      assert.equal((await send(superAdmin, 'PATCH', path, { status: 'CONFIRMED' })).status, 409, 'closed requests stay closed');
    });

    await check('a category with requests cannot be deleted, and requests keep what the guest saw', async () => {
      assert.equal((await send(superAdmin, 'DELETE', `/admin/hotels/${hotelId}/room-types/${roomId}`)).status, 409);
      await send(superAdmin, 'PATCH', `/admin/hotels/${hotelId}/room-types/${roomId}`, { name: 'Renamed' });
      assert.equal((await guest.call('GET', `/hotel-reservations/${reference}`)).data.roomType, 'Category A');
    });

    await check('changes are audited without guest details', async () => {
      const { rows } = await db.query<{ action: string; metadata: unknown }>("SELECT action, metadata FROM admin_audit_logs WHERE action LIKE 'hotel.%' OR action LIKE 'reservation.%'");
      const actions = new Set(rows.map((row) => row.action));
      for (const action of ['hotel.created', 'hotel.updated', 'hotel.published', 'hotel.unpublished', 'hotel.room_type_created', 'hotel.room_type_updated', 'hotel.room_type_deleted', 'hotel.image_uploaded', 'hotel.image_updated', 'hotel.images_reordered', 'hotel.image_removed', 'reservation.status_changed', 'reservation.notes_updated']) {
        assert.ok(actions.has(action), action);
      }
      assert.ok(!/guest@urj|Test Guest|Private note|000 000/i.test(JSON.stringify(rows)));
    });

    await server.stop();
    server = await startServer({ ...env, HOTEL_RESERVATIONS_ENABLED: 'false' }, port);
    await check('requests are closed by default while listings stay readable', async () => {
      const visitor = new Browser(api);
      const res = await submit(request({ checkIn: day(50), checkOut: day(51) }), visitor);
      assert.equal(res.status, 403);
      assert.equal(res.json.error.code, 'RESERVATIONS_CLOSED');
      assert.equal((await visitor.call('GET', '/hotels/test-hotel')).data.reservationsOpen, false);
      assert.equal(await count('hotel_reservations'), 3);
    });

    console.log(`Hotels: ${passed()} checks passed`);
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
