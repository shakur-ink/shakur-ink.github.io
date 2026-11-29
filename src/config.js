// Edit shop details and artists here.
export const SHOP = {
  name: 'Shakur Ink',
  city: 'Nairobi',
  whatsapp: '', // Optional studio-wide inbox for "Any artist"; never borrow an artist's number.
  address: { building: 'Commonwealth House', street: 'Moi Avenue', suite: '4th floor, Room 403' },
  geo: { latitude: -1.2840726758751126, longitude: 36.82512036765532 },
  hours: 'Monday – Saturday\n8:00 am – 6:00 pm',
  hoursShort: 'Mon – Sat · 8:00 am – 6:00 pm',
  openingHours: ['Mo-Sa 08:00-18:00'],
  instagram: '',
  maps: 'https://maps.app.goo.gl/ArrUwUw9RJwJAqWaA',
  url: 'https://shakur-ink.github.io/', // Public https:// URL, used for canonical and social metadata.
};

// Optional Higgsfield film(s). The site falls back to the 360 view if missing.
export const FILM = {
  desktop: '/media/film.mp4',
  mobile: '/media/film-mobile.mp4',
};

export const AUDIO = '/media/ambience.mp3';
export const PANORAMA = {
  preview: '/media/studio-360-2k.jpg',
  medium: '/media/studio-360-4k.webp',
  high: '/media/studio-360-6k.webp',
  lightMedium: '/media/studio-360-light-4k.webp',
  lightHigh: '/media/studio-360-light-6k.webp',
  lightMap: '/media/studio-360-lightmap.webp',
  mobilePatch: '/media/studio-360-chandelier-mobile.webp',
  mobilePatchLight: '/media/studio-360-chandelier-mobile-light.webp',
  mobilePatchRect: [1052 / 4096, 48 / 2048, 1508 / 4096, 764 / 2048],
};

// Draft copy and specialities: confirm with each artist before publishing.
// Policies intentionally avoid promises about deposits, prices or free touch-ups.
export const FAQ = [
  ['Can I walk in?', 'The studio is open Monday to Saturday, 8:00 am – 6:00 pm. Message your artist first to check who is available. Larger or custom pieces may need a consultation before the session.'],
  ['How much will my tattoo cost?', 'Share your idea, approximate size and placement. Your artist will discuss the design and give you a quote before you commit.'],
  ['Does an enquiry confirm my appointment?', 'No. Your artist will confirm availability, the price and any deposit terms with you on WhatsApp.'],
  ['What should I ask before my session?', 'Discuss preparation, hygiene procedures and anything that may affect your session with your artist. You must be 18 or older and bring valid ID.'],
  ['What about aftercare?', 'Ask your artist for aftercare instructions specific to your tattoo, and confirm the follow-up and touch-up policy before your session.'],
  ['Can you work on a cover-up?', 'Send a clear photo of the existing tattoo, its size and your ideas. Your artist will assess the options with you.'],
];

// lon/lat are degrees on the 360 panorama: lon = x / width * 360, lat = 90 - y / height * 180.
// `work` holds selected public Instagram posts with local preview images.
export const ARTISTS = [
  {
    id: 'kabro',
    name: 'Kabro',
    whatsapp: '254708762746',
    instagram: 'kabro_ink',
    station: '01',
    style: 'Fine line & micro',
    tags: ['Fine line', 'Script', 'Minimal'],
    bio: 'Kabro works by the window light: delicate lines, small scripts and quiet details.',
    hot: { lon: 140, lat: -24 },
    work: [
      {
        src: '/media/work/kabro-2026-07-22.jpg',
        size: [1080, 1440],
        post: 'DbGiRH0CpMI',
        posted: 'Jul 22, 2026',
        alt: 'Black and grey eagle shoulder piece',
      },
      {
        src: '/media/work/kabro-2026-04-17.jpg',
        size: [1440, 1440],
        post: 'DXOVDJHDAlm',
        posted: 'Apr 17, 2026',
        alt: 'Small cartoon character tattoo on a chest',
      },
      {
        src: '/media/work/kabro-2025-12-29.jpg',
        size: [1080, 1440],
        post: 'DS4INbaCu_1',
        posted: 'Dec 29, 2025',
        alt: 'Fine-line lettering with a feather banner and open book on a forearm',
      },
      {
        src: '/media/work/kabro-2026-11-02.jpg',
        size: [1080, 1440],
        post: 'DfRNoMNEWR-',
        posted: 'Nov 2, 2026',
        alt: 'Fine-line lily tattoo on a forearm',
      },
      {
        src: '/media/work/kabro-2026-10-18.jpg',
        size: [1440, 1440],
        post: 'DeoLGoRqZQF',
        posted: 'Oct 18, 2026',
        alt: 'Flowing script lettering tattoo along a forearm',
      },
      {
        src: '/media/work/kabro-2026-10-18-2.jpg',
        size: [1080, 1440],
        post: 'DeoKym9ipBS',
        posted: 'Oct 18, 2026',
        alt: 'Fine-line shoulder tattoo seen from behind',
      },
    ],
  },
  {
    id: 'toon',
    name: 'Toon',
    whatsapp: '254743380800',
    instagram: 'Toon.Ink_Ke',
    station: '02',
    style: 'Illustrative & cartoon',
    tags: ['Colour', 'Anime', 'New school'],
    bio: 'Toon turns characters, pets and inside jokes into bold, bright pieces with a lot of personality.',
    hot: { lon: 196, lat: -27 },
    work: [
      {
        src: '/media/work/toon-2026-07-15.jpg',
        size: [1080, 1440],
        post: 'Da1_43jCCNy',
        posted: 'Jul 15, 2026',
        alt: 'Black and grey anime character leg sleeve',
      },
      {
        src: '/media/work/toon-2026-05-18.jpg',
        size: [1392, 1440],
        post: 'DYeas9TiBsm',
        posted: 'May 18, 2026',
        alt: 'Black and grey Spartan warrior forearm sleeve',
      },
      {
        src: '/media/work/toon-2025-06-22.jpg',
        size: [1080, 1440],
        post: 'DLMki8tIn2M',
        posted: 'Jun 22, 2025',
        alt: 'Playing card and top-hat figure arm piece',
      },
      {
        src: '/media/work/toon-2026-11-26.jpg',
        size: [1080, 1440],
        post: 'DgMya4PkT8q',
        posted: 'Nov 26, 2026',
        alt: 'Phoenix spine tattoo with a crescent moon and trailing florals',
      },
      {
        src: '/media/work/toon-2026-11-26-2.jpg',
        size: [338, 600],
        post: 'DgMo6dSxVKg',
        posted: 'Nov 26, 2026',
        alt: 'Abstract circular brushstroke tattoo on an upper back',
      },
      {
        src: '/media/work/toon-2026-11-18.jpg',
        size: [1080, 1440],
        post: 'Df6WhQKiOIJ',
        posted: 'Nov 18, 2026',
        alt: 'Black and grey phoenix spine tattoo on an upper back',
      },
    ],
  },
  {
    id: 'shakur',
    name: 'Shakur',
    whatsapp: '254113877883',
    instagram: 'shakur_ink',
    station: '03',
    style: 'Black & grey realism',
    tags: ['Portraits', 'Sacred art', 'Large scale'],
    bio: 'Shakur works from the platform under the mural: portraits, sacred art and large-scale pieces.',
    hot: { lon: 236, lat: -18 },
    work: [
      {
        src: '/media/work/shakur-2026-11-07.jpg',
        size: [1367, 1440],
        post: 'DfeKjt8o2rW',
        posted: 'Nov 7, 2026',
        alt: 'Ornate black and grey back piece with a sculpted face and filigree',
      },
      {
        src: '/media/work/shakur-2025-10-10.jpg',
        size: [1356, 1440],
        post: 'DPowq8njMcp',
        posted: 'Oct 10, 2025',
        alt: 'Eye and Roman numeral clock tattoo on a forearm',
      },
      {
        src: '/media/work/shakur-2025-07-03.jpg',
        size: [1313, 1440],
        post: 'DLpEf1mopY_',
        posted: 'Jul 3, 2025',
        alt: 'Black and grey dragon and samurai shoulder piece',
      },
      {
        src: '/media/work/shakur-2026-11-20.jpg',
        size: [1122, 1440],
        post: 'Df_ePCqIu5f',
        posted: 'Nov 20, 2026',
        alt: 'Black and grey curled-horn piece across the collarbone and chest',
      },
      {
        src: '/media/work/shakur-2026-11-16.jpg',
        size: [1339, 1440],
        post: 'DfzxXhlIeM4',
        posted: 'Nov 16, 2026',
        alt: 'Black and grey religious chest tattoo with detailed figures',
      },
      {
        src: '/media/work/shakur-2026-11-07-2.jpg',
        size: [1136, 1440],
        post: 'Dfbtkr6ocN8',
        posted: 'Nov 7, 2026',
        alt: 'Large black and grey chest and shoulder piece in progress',
      },
    ],
  },
  {
    id: 'braxy',
    name: 'Braxy',
    whatsapp: '254718841618',
    instagram: 'Braxxy_tattoos',
    station: '04',
    style: 'Blackwork & geometric',
    tags: ['Blackwork', 'Dotwork', 'Cover-ups'],
    bio: 'Braxy builds strong blackwork, geometry and cover-ups designed around the body.',
    hot: { lon: 283, lat: -20 },
    work: [
      {
        src: '/media/work/braxy-2026-11-27.jpg',
        size: [1440, 1440],
        post: 'DgPPwHLDINi',
        posted: 'Nov 27, 2026',
        alt: 'Three fine-line four-point stars along a leg',
      },
      {
        src: '/media/work/braxy-2026-11-27-2.jpg',
        size: [1440, 1440],
        post: 'DgPPp7cjEka',
        posted: 'Nov 27, 2026',
        alt: 'Fine-line meditating warrior with anatomical heart and brain',
      },
      {
        src: '/media/work/braxy-2026-11-27-3.jpg',
        size: [1440, 1440],
        post: 'DgPPjYODGCt',
        posted: 'Nov 27, 2026',
        alt: 'Fine-line samurai under a tree on the ribs',
      },
      {
        src: '/media/work/braxy-2026-11-27-4.jpg',
        size: [1440, 1440],
        post: 'DgPPXX3jJ4s',
        posted: 'Nov 27, 2026',
        alt: 'Script name lettering on a forearm',
      },
      {
        src: '/media/work/braxy-2026-11-18.jpg',
        size: [1440, 1440],
        post: 'Df6jz36jMiU',
        posted: 'Nov 18, 2026',
        alt: 'Geometric blackwork armband',
      },
      {
        src: '/media/work/braxy-2026-11-18-2.jpg',
        size: [1440, 1440],
        post: 'Df6jpdojDqX',
        posted: 'Nov 18, 2026',
        alt: 'Fine-line butterflies and a flowing ribbon on a shoulder',
      },
    ],
  },
];

// Studio supply store — add or reorder products here; enquiries route straight to Shakur.
export const STORE = {
  ownerId: 'shakur',
  hot: { lon: 335, lat: -8 },
  categories: [
    { id: 'all', label: 'All supplies' },
    { id: 'inks', label: 'Inks' },
    { id: 'cartridges', label: 'Cartridges' },
    { id: 'tips', label: 'Tips & tubes' },
    { id: 'piercing', label: 'Piercing' },
    { id: 'prep', label: 'Studio prep' },
  ],
  products: [
    {
      id: 'dynamic-tbk',
      category: 'inks',
      brand: 'Dynamic Color Co.',
      name: 'Triple Black (TBK)',
      pack: '8 fl oz · 240 ml',
      summary: 'High-pigment pro black ink for crisp lining, solid packing and deep blackwork.',
      variants: ['8 oz bottle', 'Bulk / studio pack'],
      src: '/media/store/dynamic-tbk.jpg',
      alt: 'Bottles of Dynamic Color Co. Triple Black tattoo ink with blue nozzle caps on the studio shelf',
    },
    {
      id: 'kuro-sumi-imperial',
      category: 'inks',
      brand: 'Kuro Sumi Imperial',
      name: 'Outlining & Shading Black',
      pack: '6 fl oz · 180 ml',
      summary: 'Japanese-heritage black pigment built for clean outlines and smooth grey-wash transitions.',
      variants: ['6 oz bottle', 'Bulk / studio pack'],
      src: '/media/store/kuro-sumi.jpg',
      alt: 'Sealed bottles of Kuro Sumi Imperial tattoo ink lined up on the studio supply shelf',
    },
    {
      id: 'membrane-cartridges',
      category: 'cartridges',
      brand: 'EN05X / Pro Membrane',
      name: 'Tattoo Cartridge Needles',
      pack: 'Box of 20 · EO Sterilised',
      summary: 'Safety-membrane cartridges in #10 (0.30 mm) and #12 (0.35 mm) gauges for lining and shading.',
      variants: ['1009RL', '1203RL', '1007RM', '1011RM', '1013RM', '1015RM', '1017RM', 'Assorted sizes'],
      src: '/media/store/cartridges.jpg',
      alt: 'Stacked boxes of 1007RM, 1013RM, 1015RM, 1017RM and 1009RL tattoo cartridge needles on shelves',
    },
    {
      id: 'blackbird-tips',
      category: 'tips',
      brand: 'Blackbird',
      name: 'Disposable Tattoo Tips',
      pack: 'Box of 50 · Sterilised',
      summary: 'Precision-moulded single-use round and magnum flat tips for steady ink flow and needle visibility.',
      variants: ['3RT', '11RT', '7MFT', 'Assorted sizes'],
      src: '/media/store/blackbird-tips.jpg',
      alt: 'Blackbird disposable tattoo tip boxes labelled 3RT, 11RT and 7MFT illuminated in the cabinet',
    },
    {
      id: 'piercing-jewellery',
      category: 'piercing',
      brand: 'Studio Cabinet',
      name: 'Body Piercing Jewellery',
      pack: 'Single pieces & studio sets',
      summary: 'Curated barbells, hoops, clickers and studs for ear, helix, tragus, industrial, nose and septum.',
      variants: ['Ear / Helix / Tragus', 'Industrial barbell', 'Septum / Nose ring', 'Assorted studio set'],
      src: '/media/store/piercing-jewellery.jpg',
      alt: 'Acrylic display models of gold and silver-tone ear, helix, industrial and septum piercing jewellery',
    },
    {
      id: 'studio-prep',
      category: 'prep',
      brand: 'Workstation Essentials',
      name: 'Hygiene & Prep Supplies',
      pack: 'Packs & bulk restocks',
      summary: 'Softcare wipes, surface barriers, stencil essentials and daily consumables stocked in-studio.',
      variants: ['Wipes pack', 'Full station restock', 'Custom item request'],
      src: '/media/store/studio-prep.jpg',
      alt: 'Studio shelves stocked with inks and Softcare hygiene wipes for tattoo workstation prep',
    },
  ],
};

// Private suite — the curtain beside Braxy draws closed around Shakur's and Braxy's stations.
// Requests open the chosen artist's WhatsApp with a pre-written message. Confirm what each artist offers before publishing:
// the copy only invites visitors to ask about privacy arrangements and promises nothing specific.
export const PRIVATE = {
  artists: ['shakur', 'braxy'],
  hot: { lon: 262, lat: -2 },
};

// Lounge TV — plays a muted Ink Master clip from a random point when the visitor reaches the TV chapter.
// `screen` holds the TV glass corners (TL, TR, BR, BL) as panorama lon/lat, matched to the 360 masters.
// Clips are embedded from the official Ink Master YouTube channel; swap ids/lengths (seconds) to change them.
export const TV = {
  hot: { lon: 41, lat: 12 },
  screen: [[26.163, 20.712], [55.611, 18.622], [54.981, 2.861], [25.862, 3.062]],
  channel: 'https://www.youtube.com/@inkmaster',
  videos: [
    { id: 'l5yRDHIAoCw', title: 'Ink Master Tattoos We\'re Still Not Over', length: 2206 },
    { id: '2RDZSP1V07k', title: 'Tensest Face-Off Tattoos — Super Compilation', length: 9641 },
    { id: '8SkI5HocUUg', title: 'Ink Master\'s Toughest Tattoo Requests', length: 1314 },
  ],
};
