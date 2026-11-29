// Generates src/ui/icons-data.ts from the Iconify JSON packages (dev dependencies).
// Only the icons listed below end up in the app bundle.
//
//   node scripts/build-icons.mjs
//
// Sources:
//   fl:<name>  Fluent Emoji Flat (Microsoft, MIT) — colored illustrations, used for most icons
//   ph:<name>  Phosphor (MIT) — UI glyphs missing from Fluent (+, −, chevrons, trash…)
//              Duotone icons get their light layer recolored at runtime (theme `colors.duo`).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sets = {
  fl: require('@iconify-json/fluent-emoji-flat/icons.json'),
  ph: require('@iconify-json/ph/icons.json'),
};

/** App icon key → source icon. Keys are what the code uses (`<Icon name="…" />`). */
const ICONS = {
  // ---- UI glyphs (Phosphor) ----
  add: 'ph:plus-bold',
  remove: 'ph:minus-bold',
  close: 'ph:x-bold',
  check: 'ph:check-bold',
  'chevron-forward': 'ph:caret-right-bold',
  more: 'ph:dots-three-outline-fill',
  trash: 'ph:trash-duotone',
  share: 'ph:share-network-duotone',
  download: 'ph:download-simple-duotone',
  upload: 'ph:upload-simple-duotone',
  barcode: 'ph:barcode-duotone',
  location: 'ph:map-pin-duotone',
  history: 'ph:clock-counter-clockwise-duotone',
  eraser: 'ph:eraser-duotone',
  bell: 'ph:bell-ringing-duotone',
  shield: 'ph:shield-check-duotone',
  'cart-add': 'ph:shopping-cart-simple-bold',
  sort: 'ph:sort-ascending-bold',

  // ---- Tabs & illustrations (Fluent) ----
  home: 'fl:house',
  search: 'fl:magnifying-glass-tilted-left',
  cart: 'fl:shopping-cart',
  hourglass: 'fl:hourglass-not-done',
  settings: 'fl:gear',
  sparkles: 'fl:sparkles',
  'thinking-face': 'fl:thinking-face',
  'check-mark': 'fl:check-mark-button',
  'floppy-disk': 'fl:floppy-disk',
  warning: 'fl:warning',

  // ---- Rooms ----
  kitchen: 'fl:pot-of-food',
  couch: 'fl:couch-and-lamp',
  dining: 'fl:fork-and-knife-with-plate',
  bed: 'fl:bed',
  bathtub: 'fl:bathtub',
  toilet: 'fl:toilet',
  car: 'fl:automobile',
  wine: 'fl:wine-glass',
  desk: 'fl:desktop-computer',
  door: 'fl:door',
  laundry: 'fl:bubbles',
  plant: 'fl:potted-plant',
  seedling: 'fl:seedling',
  box: 'fl:package',
  'file-box': 'fl:card-file-box',
  'teddy-bear': 'fl:teddy-bear',
  baby: 'fl:baby-bottle',

  // ---- Furniture ----
  snowflake: 'fl:snowflake',
  ice: 'fl:ice',
  pill: 'fl:pill',
  coat: 'fl:coat',
  'file-cabinet': 'fl:file-cabinet',
  books: 'fl:books',
  toolbox: 'fl:toolbox',
  basket: 'fl:basket',
  shoe: 'fl:running-shoe',
  salt: 'fl:salt',
  'canned-food': 'fl:canned-food',
  tv: 'fl:television',
  mirror: 'fl:mirror',
  bottle: 'fl:bottle-with-popping-cork',
  locker: 'fl:locked',

  // ---- Item categories ----
  meat: 'fl:cut-of-meat',
  fish: 'fl:fish',
  apple: 'fl:red-apple',
  carrot: 'fl:carrot',
  cheese: 'fl:cheese-wedge',
  pasta: 'fl:spaghetti',
  croissant: 'fl:croissant',
  cookie: 'fl:cookie',
  bread: 'fl:bread',
  'shallow-pan': 'fl:shallow-pan-of-food',
  droplet: 'fl:droplet',
  juice: 'fl:cup-with-straw',
  milk: 'fl:glass-of-milk',
  coffee: 'fl:hot-beverage',
  'ice-cream': 'fl:soft-ice-cream',
  soap: 'fl:soap',
  toothbrush: 'fl:toothbrush',
  lotion: 'fl:lotion-bottle',
  'toilet-paper': 'fl:roll-of-paper',
  sponge: 'fl:sponge',
  broom: 'fl:broom',
  wastebasket: 'fl:wastebasket',
  bandage: 'fl:adhesive-bandage',
  thermometer: 'fl:thermometer',
  hammer: 'fl:hammer-and-wrench',
  bolt: 'fl:nut-and-bolt',
  plug: 'fl:electric-plug',
  battery: 'fl:battery',
  paintbrush: 'fl:paintbrush',
  shirt: 'fl:t-shirt',
  cooking: 'fl:cooking',
  spoon: 'fl:spoon',
  headphone: 'fl:headphone',
  laptop: 'fl:laptop',
  phone: 'fl:mobile-phone',
  memo: 'fl:memo',
  pencil: 'fl:pencil',
  envelope: 'fl:envelope',
  paperclip: 'fl:paperclip',
  printer: 'fl:printer',
  die: 'fl:game-die',
  puzzle: 'fl:puzzle-piece',
  ball: 'fl:soccer-ball',
  palette: 'fl:artist-palette',
  guitar: 'fl:guitar',
  paw: 'fl:paw-prints',
  frame: 'fl:framed-picture',
  'pot-of-food': 'fl:pot-of-food',

  // ---- Extra choices for the custom icon grid (see src/ui/icon-choices.ts) ----
  'old-woman': 'fl:old-woman',
  'old-man': 'fl:old-man',
  woman: 'fl:woman',
  man: 'fl:man',
  child: 'fl:child',
  dog: 'fl:dog-face',
  cat: 'fl:cat-face',
  rabbit: 'fl:rabbit-face',
  bird: 'fl:bird',
  heart: 'fl:red-heart',
  star: 'fl:star',
  gift: 'fl:wrapped-gift',
  'christmas-tree': 'fl:christmas-tree',
  balloon: 'fl:balloon',
  key: 'fl:key',
  'light-bulb': 'fl:light-bulb',
  candle: 'fl:candle',
  flashlight: 'fl:flashlight',
  umbrella: 'fl:umbrella',
  backpack: 'fl:backpack',
  luggage: 'fl:luggage',
  'shopping-bags': 'fl:shopping-bags',
  camera: 'fl:camera',
  gamepad: 'fl:video-game',
  bicycle: 'fl:bicycle',
  tent: 'fl:tent',
  rocket: 'fl:rocket',
  'garden-house': 'fl:house-with-garden',
  chair: 'fl:chair',
  window: 'fl:window',
  shower: 'fl:shower',
  jar: 'fl:jar',
  teapot: 'fl:teapot',
  'kitchen-knife': 'fl:kitchen-knife',
  egg: 'fl:egg',
  honey: 'fl:honey-pot',
  broccoli: 'fl:broccoli',
  tomato: 'fl:tomato',
  potato: 'fl:potato',
  onion: 'fl:onion',
  lemon: 'fl:lemon',
  banana: 'fl:banana',
  strawberry: 'fl:strawberry',
  pizza: 'fl:pizza',
  hamburger: 'fl:hamburger',
  sushi: 'fl:sushi',
  cupcake: 'fl:cupcake',
  candy: 'fl:candy',
  chocolate: 'fl:chocolate-bar',
  beer: 'fl:beer-mug',
  lipstick: 'fl:lipstick',
  scissors: 'fl:scissors',
  yarn: 'fl:yarn',
  crayon: 'fl:crayon',
  notebook: 'fl:notebook',
  clipboard: 'fl:clipboard',
  calendar: 'fl:calendar',
  pushpin: 'fl:pushpin',
  wrench: 'fl:wrench',
  ladder: 'fl:ladder',
  bucket: 'fl:bucket',
  'fire-extinguisher': 'fl:fire-extinguisher',
  dress: 'fl:dress',
  socks: 'fl:socks',
  gloves: 'fl:gloves',
  scarf: 'fl:scarf',
  cap: 'fl:billed-cap',
  handbag: 'fl:handbag',
  briefcase: 'fl:briefcase',
  gem: 'fl:gem-stone',
  crown: 'fl:crown',
  'magic-wand': 'fl:magic-wand',
};

const out = {};
const missing = [];
for (const [key, src] of Object.entries(ICONS)) {
  const [set, name] = src.split(':');
  const data = sets[set];
  const icon = data.icons[name] ?? data.icons[data.aliases?.[name]?.parent];
  if (!icon) {
    missing.push(src);
    continue;
  }
  const w = icon.width ?? data.width ?? 16;
  const h = icon.height ?? data.height ?? 16;
  // Phosphor duotone: the light layer is drawn at 20% opacity → placeholder recolored at runtime.
  const body = icon.body.replaceAll('opacity=".2"', 'fill="__DUO__"');
  out[key] = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}
if (missing.length) {
  console.error('Missing icons:', missing.join(', '));
  process.exit(1);
}

const header = `// GENERATED by scripts/build-icons.mjs — do not edit by hand.
// Fluent Emoji (c) Microsoft, MIT · Phosphor Icons, MIT.
`;
const file = new URL('../src/ui/icons-data.ts', import.meta.url);
writeFileSync(
  file,
  `${header}\nexport const ICON_SVGS = ${JSON.stringify(out, null, 1)} as const;\n\nexport type IconName = keyof typeof ICON_SVGS;\n`,
);
const size = readFileSync(file).length;
console.log(`${Object.keys(out).length} icons → src/ui/icons-data.ts (${Math.round(size / 1024)} KB)`);
