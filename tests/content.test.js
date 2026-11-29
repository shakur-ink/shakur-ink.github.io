import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingConfigured, bookingMessage, bookingNumber, esc, localDate, privateMessage, privateNumber, renderContent, storeMessage, storeNumber, validateBooking, validatePrivate, validateStoreEnquiry, waLink } from '../src/content.js';

const valid = { name: ' Wanjiru ', artist: 'toon', idea: 'A cat & a moon #1', style: 'Illustrative / cartoon', size: 'Small (5–10 cm)', adult: 'on' };

test('validation focuses the first missing field, rejects stale/impossible dates, and requires adult consent', () => {
  assert.equal(validateBooking({}).field, 'name');
  assert.equal(validateBooking({ name: 'A' }).field, 'idea');
  for (const date of ['2026-11-27', '2026-02-31', 'invalid']) {
    assert.equal(validateBooking({ ...valid, date }, '2026-11-28').field, 'date');
  }
  assert.equal(validateBooking({ ...valid, adult: false }, '2026-11-28').field, 'adult');
  assert.equal(validateBooking({ ...valid, date: '2026-11-28' }, '2026-11-28'), null);
});
test('the minimum booking date uses local calendar components, not UTC', () => {
  const previous = process.env.TZ;
  process.env.TZ = 'Africa/Nairobi';
  try {
    assert.equal(localDate(new Date('2026-11-27T22:30:00Z')), '2026-11-28');
  } finally {
    if (previous === undefined) delete process.env.TZ;
    else process.env.TZ = previous;
  }
});
test('WhatsApp message preserves details and special characters without empty optional fields', () => {
  const text = bookingMessage(valid);
  assert.match(text, /Name: Wanjiru\nArtist: Toon/);
  assert.ok(text.includes('Idea: A cat & a moon #1'));
  assert.ok(!text.includes('undefined'));
  assert.ok(!text.includes('Placement:'));
  assert.ok(bookingMessage({ ...valid, first: true, placement: ' Forearm ' }).includes('Placement: Forearm\nFirst tattoo: yes'));
});
test('unconfigured and dummy contacts cannot generate a WhatsApp destination', () => {
  for (const number of ['', '254700000000', '+254123', 'not a number']) {
    assert.equal(bookingConfigured(number), false);
    assert.equal(waLink('test', number), '#contact');
  }
});
test('server-rendered artist content is complete and HTML data is escaped', () => {
  assert.equal(esc('<script>"&\''), '&lt;script&gt;&quot;&amp;&#39;');
  const rendered = renderContent();
  assert.equal((rendered.stations.match(/data-shot="station"/g) || []).length, 4);
  assert.ok(!rendered.stations.includes('Portfolio soon'));
  assert.ok(!rendered.footer.includes('254700000000'));
  assert.ok(rendered.head.includes('application/ld+json'));
});
test('each station links to its own portfolio and phone, and its no-JS booking matches the form destination', () => {
  const { stations, portfolios } = renderContent();
  for (const [id, number, handle] of [
    ['toon', '254743380800', 'Toon.Ink_Ke'], ['kabro', '254708762746', 'kabro_ink'],
    ['braxy', '254718841618', 'Braxxy_tattoos'], ['shakur', '254113877883', 'shakur_ink'],
  ]) {
    const section = stations.split(`id="station-${id}"`)[1].split('</section>')[0];
    assert.ok(section.includes(`href="https://wa.me/${number}?text=`));
    assert.ok(section.includes(`href="tel:+${number}"`));
    assert.ok(section.includes(`href="https://www.instagram.com/${handle}/"`));
    assert.ok(portfolios.includes(`href="https://www.instagram.com/${handle}/"`));
    assert.equal(bookingNumber(id), number);
  }
  assert.equal(bookingNumber('unknown'), '');
});
test('artist portfolios show the first six grid posts with local images and source links', () => {
  const { portfolios, workTabs, stations } = renderContent();
  const panel = (id) => portfolios.split(`id="work-${id}"`)[1].split('</article>')[0];
  const shakur = panel('shakur');
  for (const [post, image, date] of [
    ['DfeKjt8o2rW', '/media/work/shakur-2026-11-07.jpg', 'Nov 7, 2026'],
    ['DPowq8njMcp', '/media/work/shakur-2025-10-10.jpg', 'Oct 10, 2025'],
    ['DLpEf1mopY_', '/media/work/shakur-2025-07-03.jpg', 'Jul 3, 2025'],
    ['Df_ePCqIu5f', '/media/work/shakur-2026-11-20.jpg', 'Nov 20, 2026'],
    ['DfzxXhlIeM4', '/media/work/shakur-2026-11-16.jpg', 'Nov 16, 2026'],
    ['Dfbtkr6ocN8', '/media/work/shakur-2026-11-07-2.jpg', 'Nov 7, 2026'],
  ]) {
    assert.ok(shakur.includes(`href="https://www.instagram.com/shakur_ink/p/${post}/"`));
    assert.ok(shakur.includes(`src="${image}"`));
    assert.ok(shakur.includes(`<span>${date}</span>`));
  }
  assert.equal((shakur.match(/<figure class="work__tile">/g) || []).length, 6);
  for (const [id, handle] of [
    ['kabro', 'kabro_ink'], ['toon', 'Toon.Ink_Ke'], ['braxy', 'Braxxy_tattoos'],
  ]) {
    const section = panel(id);
    assert.equal((section.match(/<figure class="work__tile">/g) || []).length, 6);
    assert.ok(section.includes(`href="https://www.instagram.com/${handle}/p/`));
  }
  for (const id of ['kabro', 'toon', 'shakur', 'braxy']) {
    assert.ok(workTabs.includes(`data-work-tab="${id}" aria-controls="work-${id}"`));
    const station = stations.split(`id="station-${id}"`)[1].split('</section>')[0];
    assert.ok(station.includes(`href="#work-${id}" data-work-link="${id}"`));
  }
  assert.ok(!portfolios.includes('<iframe'));
});
test('studio store validates enquiries, formats itemized supply lists, and routes straight to Shakur', () => {
  assert.equal(storeNumber(), '254113877883');
  assert.equal(validateStoreEnquiry({}, []).field, 'name');
  assert.equal(validateStoreEnquiry({ name: 'Amina' }, []).field, 'notes');
  assert.equal(validateStoreEnquiry({ name: 'Amina', notes: 'Need 5 boxes of 1005RL' }, []), null);
  assert.equal(validateStoreEnquiry({ name: 'Amina' }, [{ id: 'dynamic-tbk', variant: '8 oz bottle', qty: 2 }]), null);

  const msg = storeMessage(
    { name: ' Amina ', studio: 'Nairobi Ink', fulfilment: 'delivery', notes: 'Also price 1005RL' },
    [
      { id: 'dynamic-tbk', variant: '8 oz bottle', qty: 2 },
      { id: 'membrane-cartridges', variant: '1009RL', qty: 1 },
    ],
  );
  assert.match(msg, /Hi Shakur!/);
  assert.ok(msg.includes('• 2× Dynamic Color Co. — Triple Black (TBK) (8 oz bottle)'));
  assert.ok(msg.includes('• 1× EN05X / Pro Membrane — Tattoo Cartridge Needles (1009RL)'));
  assert.ok(msg.includes('Studio / Artist: Nairobi Ink'));
  assert.ok(msg.includes('Fulfilment: Nairobi delivery'));
  assert.ok(msg.includes('Notes: Also price 1005RL'));

  const rendered = renderContent();
  assert.ok(rendered.storeStop.includes('id="store-stop"'));
  assert.ok(rendered.chips.includes('>Supplies<'));
  assert.ok(rendered.hotspots.includes('data-store-hot'));
  assert.ok(rendered.storeCards.includes('https://wa.me/254113877883?text='));
  assert.equal((rendered.storeCards.match(/data-product="/g) || []).length, 6);
});
test('private-suite requests go only to Shakur or Braxy and never promise specific arrangements', () => {
  assert.equal(privateNumber('shakur'), '254113877883');
  assert.equal(privateNumber('braxy'), '254718841618');
  assert.equal(privateNumber('kabro'), '');
  const ok = { artist: 'braxy', name: ' Amina ', adult: 'on' };
  assert.equal(validatePrivate({ ...ok, artist: 'toon' }).field, 'artist');
  assert.equal(validatePrivate({ ...ok, name: ' ' }).field, 'name');
  assert.equal(validatePrivate({ ...ok, date: '2026-11-27' }, '2026-11-28').field, 'date');
  assert.equal(validatePrivate({ ...ok, adult: undefined }).field, 'adult');
  assert.equal(validatePrivate(ok, '2026-11-28'), null);

  const msg = privateMessage({ ...ok, notes: ' Ribs, small piece ' }, ['Quiet hours', 'Not a listed need', 'Intimate placement']);
  assert.match(msg, /^Hi Braxy! I'd like to ask about a private session at Shakur Ink\./);
  assert.ok(msg.includes('Name: Amina'));
  assert.ok(msg.includes('Privacy needs: Quiet hours, Intimate placement'));
  assert.ok(!msg.includes('Not a listed need'));
  assert.ok(msg.includes('Notes: Ribs, small piece'));
  assert.ok(!privateMessage(ok).includes('Privacy needs:'));
  assert.ok(!msg.includes('undefined'));

  const { privateStop, privateArtists, rail, chips, hotspots, storeStop } = renderContent();
  assert.ok(privateStop.includes('id="private-stop" data-shot="private"'));
  assert.ok(privateStop.includes('Ask your artist about privacy arrangements'));
  assert.ok(privateStop.includes('href="https://wa.me/254113877883?text='));
  assert.ok(privateStop.includes('href="https://wa.me/254718841618?text='));
  assert.deepEqual([...privateArtists.matchAll(/value="(\w+)"/g)].map((m) => m[1]), ['shakur', 'braxy']);
  assert.ok(rail.indexOf('#private-stop') < rail.indexOf('#store-stop'));
  assert.ok(rail.includes('<span>06</span><em>Supplies</em>'));
  assert.ok(storeStop.includes('aria-hidden="true">06</div>'));
  assert.ok(chips.includes('>Private suite<'));
  assert.ok(hotspots.includes('data-private-hot'));
});
