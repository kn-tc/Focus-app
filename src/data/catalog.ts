import type {
  AccessoryDef,
  AccessorySlot,
  FurnitureDef,
  Placement,
  RoomDef,
  RoomSlotDef,
  SkinDef,
} from '../core/types';

// ============================================================================
// Cozy Focus — Complete Room, Furniture, Skin & Accessory Catalog
// ============================================================================
// All slot coordinates live in the RoomCanvas 1000 x 560 virtual SVG space:
//   - Back wall:   y = 0..375
//   - Floor/patio: y = 375..560
//   - Bean seat:   centered around (500, 405), zIndex = 24
// ============================================================================

export const ROOMS: RoomDef[] = [
  {
    id: 'office',
    name: 'Cozy Study Office',
    description:
      'A sunlit wooden study with warm oak shelves, soft plants, and quiet corners for deep work.',
    unlockCostSocks: 0,
    completionBonusScarves: 5,
    themeColors: {
      wall: '#FAF6F0',
      floor: '#E6D5B8',
      accent: '#A3B18A',
      windowSky: '#C8DFF0',
    },
    slots: [
      {
        slotId: 'office_rug',
        label: 'Floor Rug',
        x: 300,
        y: 428,
        width: 400,
        height: 104,
        zIndex: 4,
        category: 'rug',
      },
      {
        slotId: 'office_bookshelf',
        label: 'Bookshelf',
        x: 56,
        y: 122,
        width: 162,
        height: 262,
        zIndex: 10,
        category: 'shelf',
      },
      {
        slotId: 'office_wall_art',
        label: 'Wall Board',
        x: 242,
        y: 88,
        width: 112,
        height: 100,
        zIndex: 12,
        category: 'wall',
      },
      {
        slotId: 'office_desk',
        label: 'Writing Desk',
        x: 668,
        y: 242,
        width: 256,
        height: 162,
        zIndex: 15,
        category: 'desk',
      },
      {
        slotId: 'office_lamp',
        label: 'Desk Lamp',
        x: 828,
        y: 166,
        width: 82,
        height: 104,
        zIndex: 18,
        category: 'lighting',
      },
      {
        slotId: 'office_plant',
        label: 'Corner Plant',
        x: 222,
        y: 262,
        width: 96,
        height: 138,
        zIndex: 20,
        category: 'plant',
      },
      {
        slotId: 'office_mug',
        label: 'Tea Stool',
        x: 600,
        y: 374,
        width: 92,
        height: 88,
        zIndex: 28,
        category: 'table',
      },
      {
        slotId: 'office_cat_bed',
        label: 'Cozy Corner',
        x: 104,
        y: 404,
        width: 150,
        height: 98,
        zIndex: 30,
        category: 'companion',
      },
    ],
  },
  {
    id: 'living_room',
    name: 'Hearthside Living Room',
    description:
      'A crackling brick hearth, warm vinyl records, and soft sage upholstery made for slow evenings.',
    unlockCostSocks: 600,
    completionBonusScarves: 5,
    themeColors: {
      wall: '#F4EDE2',
      floor: '#DFC6A0',
      accent: '#E07A5F',
      windowSky: '#D5E2EC',
    },
    slots: [
      {
        slotId: 'living_rug',
        label: 'Hearth Rug',
        x: 280,
        y: 422,
        width: 440,
        height: 112,
        zIndex: 4,
        category: 'rug',
      },
      {
        slotId: 'living_fireplace',
        label: 'Fireplace',
        x: 58,
        y: 146,
        width: 208,
        height: 242,
        zIndex: 10,
        category: 'hearth',
      },
      {
        slotId: 'living_clock',
        label: 'Wall Clock',
        x: 754,
        y: 78,
        width: 96,
        height: 102,
        zIndex: 12,
        category: 'wall',
      },
      {
        slotId: 'living_sofa',
        label: 'Loveseat',
        x: 644,
        y: 234,
        width: 282,
        height: 168,
        zIndex: 14,
        category: 'seating',
      },
      {
        slotId: 'living_floor_lamp',
        label: 'Floor Lamp',
        x: 278,
        y: 150,
        width: 86,
        height: 238,
        zIndex: 16,
        category: 'lighting',
      },
      {
        slotId: 'living_vinyl',
        label: 'Record Console',
        x: 42,
        y: 392,
        width: 158,
        height: 116,
        zIndex: 28,
        category: 'music',
      },
      {
        slotId: 'living_coffee_table',
        label: 'Tea Table',
        x: 616,
        y: 394,
        width: 184,
        height: 98,
        zIndex: 29,
        category: 'table',
      },
      {
        slotId: 'living_yarn_basket',
        label: 'Yarn Basket',
        x: 218,
        y: 414,
        width: 106,
        height: 92,
        zIndex: 30,
        category: 'craft',
      },
    ],
  },
  {
    id: 'garden',
    name: 'Sunlit Conservatory Garden',
    description:
      'A glasshouse patio filled with climbing jasmine, mossy stones, and gentle garden breeze.',
    unlockCostSocks: 1500,
    completionBonusScarves: 5,
    themeColors: {
      wall: '#EEF2E6',
      floor: '#DDD2BF',
      accent: '#8EA274',
      windowSky: '#C7E2EA',
    },
    slots: [
      {
        slotId: 'garden_stones',
        label: 'Patio Stones',
        x: 285,
        y: 426,
        width: 430,
        height: 108,
        zIndex: 4,
        category: 'floor',
      },
      {
        slotId: 'garden_trellis',
        label: 'Vine Trellis',
        x: 52,
        y: 94,
        width: 184,
        height: 292,
        zIndex: 10,
        category: 'plant',
      },
      {
        slotId: 'garden_string_lights',
        label: 'Fairy Lights',
        x: 185,
        y: 22,
        width: 630,
        height: 82,
        zIndex: 11,
        category: 'lighting',
      },
      {
        slotId: 'garden_bench',
        label: 'Garden Bench',
        x: 668,
        y: 252,
        width: 258,
        height: 152,
        zIndex: 14,
        category: 'seating',
      },
      {
        slotId: 'garden_planter',
        label: 'Herb Ladder',
        x: 244,
        y: 244,
        width: 110,
        height: 150,
        zIndex: 18,
        category: 'plant',
      },
      {
        slotId: 'garden_birdhouse',
        label: 'Birdhouse',
        x: 742,
        y: 88,
        width: 104,
        height: 136,
        zIndex: 19,
        category: 'wall',
      },
      {
        slotId: 'garden_pond',
        label: 'Water Basin',
        x: 68,
        y: 396,
        width: 212,
        height: 116,
        zIndex: 28,
        category: 'water',
      },
      {
        slotId: 'garden_lantern',
        label: 'Stone Lantern',
        x: 842,
        y: 348,
        width: 92,
        height: 132,
        zIndex: 30,
        category: 'lighting',
      },
    ],
  },
  {
    id: 'cafe_corner',
    name: 'Café Corner',
    description:
      'A hushed neighborhood coffee nook with warm brass espresso steam, fresh pastries, and amber pendants.',
    unlockCostSocks: 3000,
    completionBonusScarves: 5,
    themeColors: {
      wall: '#F3E7D7',
      floor: '#D8C3A5',
      accent: '#C98A5B',
      windowSky: '#D9DFEA',
    },
    slots: [
      {
        slotId: 'cafe_rug',
        label: 'Bistro Mat',
        x: 290,
        y: 426,
        width: 420,
        height: 106,
        zIndex: 4,
        category: 'rug',
      },
      {
        slotId: 'cafe_espresso_bar',
        label: 'Espresso Bar',
        x: 42,
        y: 204,
        width: 258,
        height: 190,
        zIndex: 10,
        category: 'counter',
      },
      {
        slotId: 'cafe_chalkboard',
        label: 'Menu Board',
        x: 82,
        y: 66,
        width: 174,
        height: 116,
        zIndex: 12,
        category: 'wall',
      },
      {
        slotId: 'cafe_pendant_lights',
        label: 'Pendant Lamps',
        x: 280,
        y: 14,
        width: 440,
        height: 96,
        zIndex: 13,
        category: 'lighting',
      },
      {
        slotId: 'cafe_pastry_case',
        label: 'Pastry Case',
        x: 704,
        y: 224,
        width: 226,
        height: 176,
        zIndex: 16,
        category: 'counter',
      },
      {
        slotId: 'cafe_hanging_plant',
        label: 'Wall Pothos',
        x: 774,
        y: 76,
        width: 126,
        height: 130,
        zIndex: 18,
        category: 'plant',
      },
      {
        slotId: 'cafe_bistro_table',
        label: 'Bistro Table',
        x: 614,
        y: 374,
        width: 158,
        height: 126,
        zIndex: 28,
        category: 'table',
      },
      {
        slotId: 'cafe_gramophone',
        label: 'Gramophone',
        x: 98,
        y: 388,
        width: 128,
        height: 122,
        zIndex: 30,
        category: 'music',
      },
    ],
  },
];

// ----------------------------------------------------------------------------
// 32 Furniture Items (8 per Room)
// ----------------------------------------------------------------------------

export const FURNITURE: FurnitureDef[] = [
  // ---- OFFICE (8 items) ----
  {
    id: 'furn_office_rug',
    name: 'Woven Oat Rug',
    roomId: 'office',
    slotId: 'office_rug',
    description: 'Hand-loomed cream and sage rug that softens every step.',
    cost: 45,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'woven_rug',
    accentColor: '#A3B18A',
  },
  {
    id: 'furn_office_bookshelf',
    name: 'Oak Study Bookshelf',
    roomId: 'office',
    slotId: 'office_bookshelf',
    description: 'Warm timber shelves stacked with notebooks, classics, and trinkets.',
    cost: 80,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'oak_bookshelf',
    accentColor: '#C89E72',
  },
  {
    id: 'furn_office_wall_art',
    name: 'Botanical Corkboard',
    roomId: 'office',
    slotId: 'office_wall_art',
    description: 'Pinned leaf sketches, focus checklists, and warm postcards.',
    cost: 60,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'corkboard',
    accentColor: '#D4A574',
  },
  {
    id: 'furn_office_desk',
    name: 'Warm Oak Writing Desk',
    roomId: 'office',
    slotId: 'office_desk',
    description: 'Spacious wooden desk with an open journal and fountain pen.',
    cost: 110,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'writing_desk',
    accentColor: '#C9A276',
  },
  {
    id: 'furn_office_lamp',
    name: 'Brass Goose-Neck Lamp',
    roomId: 'office',
    slotId: 'office_lamp',
    description: 'Casts a calm honey pool of light during evening focus blocks.',
    cost: 75,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'desk_lamp',
    accentColor: '#F2CC8F',
  },
  {
    id: 'furn_office_plant',
    name: 'Terracotta Monstera',
    roomId: 'office',
    slotId: 'office_plant',
    description: 'Lush potted foliage bringing gentle greenery to the desk corner.',
    cost: 65,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'monstera_pot',
    accentColor: '#E07A5F',
  },
  {
    id: 'furn_office_mug',
    name: 'Steaming Matcha Stool',
    roomId: 'office',
    slotId: 'office_mug',
    description: 'A tiny oak side stool holding a freshly whisked mug of matcha.',
    cost: 50,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'tea_stool',
    accentColor: '#A3B18A',
  },
  {
    id: 'furn_office_cat_bed',
    name: 'Napping Ginger Cat Cushion',
    roomId: 'office',
    slotId: 'office_cat_bed',
    description: 'A curled-up ginger tabby purring quietly beside your sessions.',
    cost: 2,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'cat_cushion',
    accentColor: '#E07A5F',
  },

  // ---- LIVING ROOM (8 items) ----
  {
    id: 'furn_living_rug',
    name: 'Braided Terracotta Rug',
    roomId: 'living_room',
    slotId: 'living_rug',
    description: 'Thick oval braided rug woven in terracotta, oat, and honey tones.',
    cost: 90,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'braided_rug',
    accentColor: '#E07A5F',
  },
  {
    id: 'furn_living_fireplace',
    name: 'Warm Brick Hearth',
    roomId: 'living_room',
    slotId: 'living_fireplace',
    description: 'Crackling logs beneath an oak mantle lined with little candles.',
    cost: 180,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'brick_fireplace',
    accentColor: '#D67154',
  },
  {
    id: 'furn_living_clock',
    name: 'Pendulum Oak Clock',
    roomId: 'living_room',
    slotId: 'living_clock',
    description: 'Quiet brass-faced wall clock marking steady, unhurried hours.',
    cost: 95,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'wall_clock',
    accentColor: '#F2CC8F',
  },
  {
    id: 'furn_living_sofa',
    name: 'Sage Linen Loveseat',
    roomId: 'living_room',
    slotId: 'living_sofa',
    description: 'Plump sage cushions with a folded knitted throw blanket.',
    cost: 160,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'sage_sofa',
    accentColor: '#A3B18A',
  },
  {
    id: 'furn_living_floor_lamp',
    name: 'Pleated Paper Floor Lamp',
    roomId: 'living_room',
    slotId: 'living_floor_lamp',
    description: 'Tall walnut stand with a warm diffused pleated lantern shade.',
    cost: 110,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'floor_lamp',
    accentColor: '#F2CC8F',
  },
  {
    id: 'furn_living_vinyl',
    name: 'Walnut Vinyl Turntable',
    roomId: 'living_room',
    slotId: 'living_vinyl',
    description: 'Mid-century record cabinet spinning calm instrumental LPs.',
    cost: 2,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'vinyl_player',
    accentColor: '#8B6246',
  },
  {
    id: 'furn_living_coffee_table',
    name: 'Low Tea Table & Teapot',
    roomId: 'living_room',
    slotId: 'living_coffee_table',
    description: 'Rounded oak table set with a stoneware chamomile teapot.',
    cost: 120,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'coffee_table',
    accentColor: '#C99E72',
  },
  {
    id: 'furn_living_yarn_basket',
    name: 'Overflowing Yarn Basket',
    roomId: 'living_room',
    slotId: 'living_yarn_basket',
    description: 'Wicker basket brimming with soft sage, honey, and coral skeins.',
    cost: 3,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'yarn_basket',
    accentColor: '#E07A5F',
  },

  // ---- GARDEN (8 items) ----
  {
    id: 'furn_garden_stones',
    name: 'Mossy Stepping Stones',
    roomId: 'garden',
    slotId: 'garden_stones',
    description: 'Smooth river flagstones nestled among soft clover and moss.',
    cost: 130,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'stepping_stones',
    accentColor: '#A3B18A',
  },
  {
    id: 'furn_garden_trellis',
    name: 'Climbing Jasmine Trellis',
    roomId: 'garden',
    slotId: 'garden_trellis',
    description: 'Lattice cedar frame draped in fragrant cream jasmine blossoms.',
    cost: 190,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'jasmine_trellis',
    accentColor: '#8EA274',
  },
  {
    id: 'furn_garden_string_lights',
    name: 'Warm Firefly Fairy Lights',
    roomId: 'garden',
    slotId: 'garden_string_lights',
    description: 'Delicate festoon bulbs glowing softly across the glasshouse.',
    cost: 2,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'fairy_lights',
    accentColor: '#F2CC8F',
  },
  {
    id: 'furn_garden_bench',
    name: 'Cedar Slatted Bench',
    roomId: 'garden',
    slotId: 'garden_bench',
    description: 'Weather-smoothed garden bench topped with a striped seat pad.',
    cost: 210,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'cedar_bench',
    accentColor: '#C49566',
  },
  {
    id: 'furn_garden_planter',
    name: 'Tiered Herb Ladder',
    roomId: 'garden',
    slotId: 'garden_planter',
    description: 'Three wooden shelves of potted rosemary, mint, and lavender.',
    cost: 150,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'herb_ladder',
    accentColor: '#A3B18A',
  },
  {
    id: 'furn_garden_birdhouse',
    name: 'Woven Wren Birdhouse',
    roomId: 'garden',
    slotId: 'garden_birdhouse',
    description: 'Hanging wooden sanctuary with a tiny perched songbird.',
    cost: 140,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'birdhouse',
    accentColor: '#D6A876',
  },
  {
    id: 'furn_garden_pond',
    name: 'Lotus Stone Water Basin',
    roomId: 'garden',
    slotId: 'garden_pond',
    description: 'Tranquil stone basin with floating lily pads and a pink lotus.',
    cost: 4,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'lotus_pond',
    accentColor: '#7EA8B2',
  },
  {
    id: 'furn_garden_lantern',
    name: 'Carved Stone Lantern',
    roomId: 'garden',
    slotId: 'garden_lantern',
    description: 'Traditional moss-kissed garden lantern with a steady flame.',
    cost: 170,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'stone_lantern',
    accentColor: '#F2CC8F',
  },

  // ---- CAFÉ CORNER (8 items) ----
  {
    id: 'furn_cafe_rug',
    name: 'Woven Bistro Mat',
    roomId: 'cafe_corner',
    slotId: 'cafe_rug',
    description: 'Warm espresso-bordered woven runner welcoming weary minds.',
    cost: 180,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'bistro_mat',
    accentColor: '#B5845D',
  },
  {
    id: 'furn_cafe_espresso_bar',
    name: 'Brass Espresso Counter',
    roomId: 'cafe_corner',
    slotId: 'cafe_espresso_bar',
    description: 'Polished brass espresso machine and stacked ceramic latte cups.',
    cost: 340,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'espresso_bar',
    accentColor: '#D4A455',
  },
  {
    id: 'furn_cafe_chalkboard',
    name: 'Chalkboard Brew Menu',
    roomId: 'cafe_corner',
    slotId: 'cafe_chalkboard',
    description: 'Hand-lettered slate menu listing pour-over, oat latte, and hojicha.',
    cost: 160,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'chalkboard_menu',
    accentColor: '#4A433E',
  },
  {
    id: 'furn_cafe_pendant_lights',
    name: 'Amber Glass Pendants',
    roomId: 'cafe_corner',
    slotId: 'cafe_pendant_lights',
    description: 'Trio of hand-blown honey glass lamps casting a golden sheen.',
    cost: 3,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'pendant_lights',
    accentColor: '#F2CC8F',
  },
  {
    id: 'furn_cafe_pastry_case',
    name: 'Croissant Glass Showcase',
    roomId: 'cafe_corner',
    slotId: 'cafe_pastry_case',
    description: 'Oak display counter filled with flaky croissants and cinnamon rolls.',
    cost: 280,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'pastry_case',
    accentColor: '#DDA666',
  },
  {
    id: 'furn_cafe_hanging_plant',
    name: 'Trailing Pothos Shelf',
    roomId: 'cafe_corner',
    slotId: 'cafe_hanging_plant',
    description: 'Floating wood shelf with cascading golden pothos vines.',
    cost: 190,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'pothos_shelf',
    accentColor: '#8CA371',
  },
  {
    id: 'furn_cafe_bistro_table',
    name: 'Pour-Over Bistro Table',
    roomId: 'cafe_corner',
    slotId: 'cafe_bistro_table',
    description: 'Round marble-top café table with a glass carafe and warm mug.',
    cost: 240,
    currency: 'socks',
    isStandardSet: true,
    svgVariant: 'bistro_table',
    accentColor: '#E6D5B8',
  },
  {
    id: 'furn_cafe_gramophone',
    name: 'Brass Café Gramophone',
    roomId: 'cafe_corner',
    slotId: 'cafe_gramophone',
    description: 'Vintage mahogany and brass gramophone humming mellow jazz notes.',
    cost: 5,
    currency: 'scarves',
    isStandardSet: true,
    svgVariant: 'gramophone',
    accentColor: '#D9A75A',
  },
];

// ----------------------------------------------------------------------------
// 6 Bean Skins
// ----------------------------------------------------------------------------

export const SKINS: SkinDef[] = [
  {
    id: 'skin_pinto',
    name: 'Pinto Bean',
    description: 'Your classic cozy speckled pinto companion, warm and steady.',
    cost: 0,
    currency: 'socks',
    primaryColor: '#D8B794',
    secondaryColor: '#9C7352',
    pattern: 'spotted',
  },
  {
    id: 'skin_matcha',
    name: 'Matcha Bean',
    description: 'Soft ceremonial green tea coat dusted with fine matcha leaf flecks.',
    cost: 120,
    currency: 'socks',
    primaryColor: '#A3B18A',
    secondaryColor: '#73855A',
    pattern: 'speckled',
  },
  {
    id: 'skin_butter',
    name: 'Honey Butter Bean',
    description: 'Creamy sunlit honey coat with a gentle warm glow.',
    cost: 150,
    currency: 'socks',
    primaryColor: '#F2CC8F',
    secondaryColor: '#D8A257',
    pattern: 'solid',
  },
  {
    id: 'skin_espresso',
    name: 'Roasted Espresso',
    description: 'Rich medium-dark coffee roast fade for late-night deep work.',
    cost: 180,
    currency: 'socks',
    primaryColor: '#85624D',
    secondaryColor: '#523A2D',
    pattern: 'gradient',
  },
  {
    id: 'skin_sakura',
    name: 'Sakura Mochi',
    description: 'Delicate blossom pink stripes inspired by spring tea sweets.',
    cost: 2,
    currency: 'scarves',
    primaryColor: '#EBB7B7',
    secondaryColor: '#D38B8B',
    pattern: 'striped',
  },
  {
    id: 'skin_midnight',
    name: 'Starry Midnight',
    description: 'Calm twilight indigo speckled with tiny honey-gold stardust.',
    cost: 4,
    currency: 'scarves',
    primaryColor: '#4E576E',
    secondaryColor: '#F2CC8F',
    pattern: 'speckled',
  },
];

// ----------------------------------------------------------------------------
// 9 Accessories (3 Head, 3 Face, 3 Body)
// ----------------------------------------------------------------------------

export const ACCESSORIES: AccessoryDef[] = [
  // ---- HEAD (3) ----
  {
    id: 'acc_head_beanie',
    name: 'Terracotta Knit Beanie',
    slot: 'head',
    description: 'Chunky ribbed beanie topped with a soft cream pom-pom.',
    cost: 70,
    currency: 'socks',
    svgVariant: 'knit_beanie',
    primaryColor: '#E07A5F',
    accentColor: '#FAF6F0',
  },
  {
    id: 'acc_head_sprout',
    name: 'Lucky Leaf Sprout',
    slot: 'head',
    description: 'Two fresh little garden leaves that bob as Bean knits.',
    cost: 90,
    currency: 'socks',
    svgVariant: 'sprout_leaf',
    primaryColor: '#8CA36E',
    accentColor: '#C6D7AA',
  },
  {
    id: 'acc_head_beret',
    name: 'Artist Honey Beret',
    slot: 'head',
    description: 'Soft wool beret tilted at a thoughtful studio angle.',
    cost: 2,
    currency: 'scarves',
    svgVariant: 'artist_beret',
    primaryColor: '#DDA861',
    accentColor: '#6D5D53',
  },

  // ---- FACE (3) ----
  {
    id: 'acc_face_glasses',
    name: 'Round Reading Glasses',
    slot: 'face',
    description: 'Featherweight espresso wire frames built for long reading blocks.',
    cost: 65,
    currency: 'socks',
    svgVariant: 'round_glasses',
    primaryColor: '#4A3B32',
    accentColor: '#F2CC8F',
  },
  {
    id: 'acc_face_blush',
    name: 'Warm Peach Cheeks',
    slot: 'face',
    description: 'Extra-cozy rosy cheek glow after a warm cup of tea.',
    cost: 50,
    currency: 'socks',
    svgVariant: 'rosy_blush',
    primaryColor: '#E8907C',
    accentColor: '#F6B8A8',
  },
  {
    id: 'acc_face_monocle',
    name: "Scholar's Brass Monocle",
    slot: 'face',
    description: 'Distinguished antique brass lens with a delicate gold chain.',
    cost: 2,
    currency: 'scarves',
    svgVariant: 'brass_monocle',
    primaryColor: '#D4A455',
    accentColor: '#FAF6F0',
  },

  // ---- BODY (3) ----
  {
    id: 'acc_body_scarf',
    name: 'Cozy Striped Scarf',
    slot: 'body',
    description: 'Hand-knitted terracotta and honey scarf wrapped snug and warm.',
    cost: 85,
    currency: 'socks',
    svgVariant: 'cozy_scarf',
    primaryColor: '#E07A5F',
    accentColor: '#F2CC8F',
  },
  {
    id: 'acc_body_cardigan',
    name: 'Sage Knit Cardigan',
    slot: 'body',
    description: 'Soft open-front cardigan fastened with tiny wooden buttons.',
    cost: 140,
    currency: 'socks',
    svgVariant: 'knit_cardigan',
    primaryColor: '#8E9F79',
    accentColor: '#E6D5B8',
  },
  {
    id: 'acc_body_bowtie',
    name: 'Espresso Bow Tie',
    slot: 'body',
    description: 'Neat little tailored bow tie for dignified deep-focus mornings.',
    cost: 2,
    currency: 'scarves',
    svgVariant: 'bow_tie',
    primaryColor: '#6D5D53',
    accentColor: '#F2CC8F',
  },
];

// ----------------------------------------------------------------------------
// Lookup Maps & Helper Functions
// ----------------------------------------------------------------------------

export type CatalogEntry =
  | { itemType: 'furniture'; item: FurnitureDef }
  | { itemType: 'skin'; item: SkinDef }
  | { itemType: 'accessory'; item: AccessoryDef };

const ROOM_MAP = new Map<string, RoomDef>(ROOMS.map((r) => [r.id, r]));
const FURNITURE_MAP = new Map<string, FurnitureDef>(
  FURNITURE.map((f) => [f.id, f])
);
const SKIN_MAP = new Map<string, SkinDef>(SKINS.map((s) => [s.id, s]));
const ACCESSORY_MAP = new Map<string, AccessoryDef>(
  ACCESSORIES.map((a) => [a.id, a])
);

export function getRoomById(roomId: string): RoomDef | undefined {
  return ROOM_MAP.get(roomId);
}

export function getSlotById(
  roomId: string,
  slotId: string
): RoomSlotDef | undefined {
  const room = ROOM_MAP.get(roomId);
  return room?.slots.find((slot) => slot.slotId === slotId);
}

export function getFurnitureById(itemId: string): FurnitureDef | undefined {
  return FURNITURE_MAP.get(itemId);
}

export function getSkinById(skinId: string): SkinDef | undefined {
  return SKIN_MAP.get(skinId);
}

export function getAccessoryById(
  accessoryId: string
): AccessoryDef | undefined {
  return ACCESSORY_MAP.get(accessoryId);
}

export function getItemById(
  itemId: string
): FurnitureDef | SkinDef | AccessoryDef | undefined {
  return (
    FURNITURE_MAP.get(itemId) ??
    SKIN_MAP.get(itemId) ??
    ACCESSORY_MAP.get(itemId)
  );
}

export function getCatalogEntryById(itemId: string): CatalogEntry | undefined {
  const furniture = FURNITURE_MAP.get(itemId);
  if (furniture) return { itemType: 'furniture', item: furniture };
  const skin = SKIN_MAP.get(itemId);
  if (skin) return { itemType: 'skin', item: skin };
  const accessory = ACCESSORY_MAP.get(itemId);
  if (accessory) return { itemType: 'accessory', item: accessory };
  return undefined;
}

export function getFurnitureForRoom(roomId: string): FurnitureDef[] {
  return FURNITURE.filter((item) => item.roomId === roomId);
}

export function getFurnitureForSlot(
  roomId: string,
  slotId: string
): FurnitureDef[] {
  return FURNITURE.filter(
    (item) => item.roomId === roomId && item.slotId === slotId
  );
}

export function getAccessoriesBySlot(slot: AccessorySlot): AccessoryDef[] {
  return ACCESSORIES.filter((acc) => acc.slot === slot);
}

function extractItemIdSet(
  roomId: string,
  source: Iterable<string> | Placement[]
): Set<string> {
  const ids = new Set<string>();
  if (Array.isArray(source)) {
    for (const entry of source) {
      if (typeof entry === 'string') {
        ids.add(entry);
      } else if (entry && entry.roomId === roomId && entry.itemId) {
        ids.add(entry.itemId);
      }
    }
    return ids;
  }
  for (const id of source) {
    ids.add(id);
  }
  return ids;
}

export function getRoomStandardSetProgress(
  roomId: string,
  ownedOrPlaced: Iterable<string> | Placement[]
): { completed: number; total: number; isComplete: boolean } {
  const standardItems = FURNITURE.filter(
    (item) => item.roomId === roomId && item.isStandardSet
  );
  const ownedSet = extractItemIdSet(roomId, ownedOrPlaced);
  const completed = standardItems.filter((item) => ownedSet.has(item.id)).length;
  const total = standardItems.length;
  return {
    completed,
    total,
    isComplete: total > 0 && completed >= total,
  };
}

export function isRoomStandardSetComplete(
  roomId: string,
  ownedOrPlaced: Iterable<string> | Placement[]
): boolean {
  return getRoomStandardSetProgress(roomId, ownedOrPlaced).isComplete;
}
