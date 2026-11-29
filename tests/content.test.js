import test from 'node:test';
import assert from 'node:assert/strict';
import { bookingConfigured, bookingLink, bookingMessage, bookingNumber, esc, privateLink, privateMessage, privateNumber, renderContent, storeMessage, storeNumber, validateStoreEnquiry, waLink, workLink } from '../src/content.js';
import { ARTISTS, FAQ, SHOP } from '../src/config.js';

const toon = ARTISTS.find((a) => a.id === 'toon');
const textOf = (url) => new URL(url).searchParams.get('text');

test('booking links open the chosen artist on WhatsApp with a conversational opener that asks for the next step', () => {
  const url = new URL(bookingLink('toon'));
  assert.equal(url.origin + url.pathname, 'https://wa.me/254743380800');
  const text = textOf(url);
  assert.equal(text, bookingMessage(toon));
  assert.match(text, /^Hi Toon! I came across your work on the Shakur Ink website and I'd love to get a tattoo done by you\./);
  assert.match(text, /Are you taking new bookings\?.*what's the best next step\?$/);
  assert.ok(!/Idea:|Placement:|Preferred date:/.test(text));
  assert.ok(!text.includes('undefined'));
  assert.equal(bookingLink('unknown'), '#contact');
});
test('a portfolio piece hands off its Instagram post to the artist as a reference', () => {
  const shakur = ARTISTS.find((a) => a.id === 'shakur');
  const url = new URL(workLink(shakur, shakur.work[0]));
  assert.equal(url.pathname, '/254113877883');
  assert.ok(textOf(url).includes('I\'d love something in a similar style:\nhttps://www.instagram.com/shakur_ink/p/DfeKjt8o2rW/'));
  assert.ok(textOf(url).endsWith('Could we chat about how it would work for me? I can tell you the placement and size I have in mind.'));
});
test('opening hours are Monday to Saturday, 8 am to 6 pm, on the page and in local-business data', () => {
  const { footer, location, head, faq } = renderContent();
  assert.ok(footer.includes('Monday – Saturday<br>8:00 am – 6:00 pm'));
  assert.ok(location.includes('Mon – Sat · 8:00 am – 6:00 pm'));
  assert.ok(faq.includes('Monday to Saturday, 8:00 am – 6:00 pm'));
  const schema = JSON.parse(head.split('application/ld+json">')[1].split('</script>')[0]);
  assert.deepEqual(schema.openingHours, ['Mo-Sa 08:00-18:00']);
  assert.equal(SHOP.hoursShort, 'Mon – Sat · 8:00 am – 6:00 pm');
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
  const [studio, faq] = rendered.head.split('application/ld+json">').slice(1).map((part) => JSON.parse(part.split('</script>')[0]));
  assert.deepEqual(studio.employee.map((p) => p.sameAs[0]), ARTISTS.map((a) => `https://www.instagram.com/${encodeURIComponent(a.instagram)}/`));
  assert.equal(faq['@type'], 'FAQPage');
  assert.equal(faq.mainEntity.length, FAQ.length);
});
test('each station links to its own portfolio and phone, and books straight into that artist\'s WhatsApp', () => {
  const { stations, portfolios } = renderContent();
  for (const [id, number, handle] of [
    ['toon', '254743380800', 'Toon.Ink_Ke'], ['kabro', '254708762746', 'kabro_ink'],
    ['braxy', '254718841618', 'Braxxy_tattoos'], ['shakur', '254113877883', 'shakur_ink'],
  ]) {
    const section = stations.split(`id="station-${id}"`)[1].split('</section>')[0];
    assert.ok(section.includes(`href="${esc(bookingLink(id))}" target="_blank"`));
    assert.ok(section.includes(`href="tel:+${number}"`));
    assert.ok(section.includes(`href="https://www.instagram.com/${handle}/"`));
    assert.ok(portfolios.includes(`href="https://www.instagram.com/${handle}/"`));
    assert.equal(bookingNumber(id), number);
    assert.ok(bookingLink(id).startsWith(`https://wa.me/${number}?text=`));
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
    assert.ok(shakur.includes(`src="${image.replace('/media/work/', '/media/work/thumbs/')}"`));
    assert.ok(shakur.includes(` ${image} `), `${image} is offered at full size in srcset`);
    assert.ok(shakur.includes(`<span>${date}</span>`));
  }
  assert.equal((shakur.match(/<figure class="work__tile"/g) || []).length, 6);
  // Tiles take each piece's posted proportions instead of a square crop.
  assert.match(shakur, /<figure class="work__tile" style="--ar: 1339 \/ 1440; --lqip: url\(data:image\/webp;base64,[\w+/=]+\)">/);
  assert.ok(shakur.includes('width="1339" height="1440" alt="'));
  for (const [id, handle] of [
    ['kabro', 'kabro_ink'], ['toon', 'Toon.Ink_Ke'], ['braxy', 'Braxxy_tattoos'],
  ]) {
    const section = panel(id);
    assert.equal((section.match(/<figure class="work__tile"/g) || []).length, 6);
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
  assert.equal(validateStoreEnquiry({}, []).field, 'notes');
  assert.equal(validateStoreEnquiry({ notes: 'Need 5 boxes of 1005RL' }, []), null);
  assert.equal(validateStoreEnquiry({}, [{ id: 'dynamic-tbk', variant: '8 oz bottle', qty: 2 }]), null);

  const msg = storeMessage(
    { fulfilment: 'delivery', notes: ' Also price 1005RL ' },
    [
      { id: 'dynamic-tbk', variant: '8 oz bottle', qty: 2 },
      { id: 'membrane-cartridges', variant: '1009RL', qty: 1 },
    ],
  );
  assert.match(msg, /^Hi Shakur! I'd like to order a few supplies from Shakur Ink:/);
  assert.ok(msg.includes('• 2× Dynamic Color Co. — Triple Black (TBK) (8 oz bottle)'));
  assert.ok(msg.includes('• 1× EN05X / Pro Membrane — Tattoo Cartridge Needles (1009RL)'));
  assert.ok(msg.includes("I'd like it delivered within Nairobi."));
  assert.ok(msg.includes('\nAlso price 1005RL\n'));
  assert.ok(!msg.includes('Also: Also'));
  assert.ok(msg.endsWith("Could you confirm what's in stock and the total, including delivery, so I can go ahead?"));
  assert.ok(!msg.includes('Name:'));
  const custom = storeMessage({ notes: '5 boxes of 1005RL' }, []);
  assert.match(custom, /^Hi Shakur! I'm looking for some tattoo supplies from Shakur Ink\./);
  assert.ok(custom.includes("Here's what I need: 5 boxes of 1005RL\nI'll collect from the studio."));
  assert.ok(!custom.includes('•'));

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
  const braxy = ARTISTS.find((a) => a.id === 'braxy');
  const url = new URL(privateLink('braxy'));
  assert.equal(url.pathname, '/254718841618');
  assert.equal(textOf(url), privateMessage(braxy));
  assert.match(privateMessage(braxy), /^Hi Braxy! I'm interested in a private session at Shakur Ink\./);
  assert.ok(privateMessage(braxy).endsWith("Could we have a quick chat about what's possible and find a time that works for you?"));
  assert.equal(privateLink('kabro'), '#contact');

  const { privateStop, pickerPrivate, pickerBook, rail, chips, hotspots, storeStop } = renderContent();
  assert.ok(privateStop.includes('id="private-stop" data-shot="private"'));
  assert.ok(privateStop.includes('Ask your artist about privacy arrangements'));
  assert.ok(privateStop.includes('href="https://wa.me/254113877883?text='));
  assert.ok(privateStop.includes('href="https://wa.me/254718841618?text='));
  assert.deepEqual([...pickerPrivate.matchAll(/data-picker-artist="(\w+)"/g)].map((m) => m[1]), ['shakur', 'braxy']);
  assert.deepEqual([...pickerBook.matchAll(/data-picker-artist="(\w+)"/g)].map((m) => m[1]), ['kabro', 'toon', 'shakur', 'braxy']);
  assert.ok(pickerBook.includes(`href="${esc(bookingLink('braxy'))}" target="_blank"`));
  assert.ok(rail.indexOf('#private-stop') < rail.indexOf('#store-stop'));
  assert.ok(rail.includes('<span>06</span><em>Supplies</em>'));
  assert.ok(storeStop.includes('aria-hidden="true">06</div>'));
  assert.ok(chips.includes('>Private suite<'));
  assert.ok(hotspots.includes('data-private-hot'));
});
