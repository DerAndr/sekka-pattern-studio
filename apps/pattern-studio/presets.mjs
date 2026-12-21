import { COMPOSER_VERSION } from '../../packages/pattern-composer/index.js';
import { artworkForStyle, checkCollectionReceipt, collectionAttribution, referenceForStyle } from './collection.mjs';

// Curated textile and paper studies using verified collection artwork.
export const PRESETS = [
  {
    id: "hero-and-sparks", title: "Hero and Sparks", family: "Ornamental",
    description: "Large golden crystal medallions surrounded by small, varied accents.",
    colors: { background: "#20343D", figures: ["#F7E5BC", "#C2D8D6", "#D6A75F"] },
    style: "historical", seed: 1712,
    motif_ids: ["sekka.page-110.row-2.column-1", "sekka.page-114.row-1.column-2", "sekka.page-120.row-1.column-2", "sekka.page-218.row-2.column-1"],
    pattern: { layout: "halfdrop", scale: 1.1, density: 1.35, spacing: 10, orientation_deg: 0,
      placement_jitter: 0.18, rotation_jitter_deg: 9, distribution: "balanced", scale_jitter: 0.12,
      template: "hero_sparks", template_intensity: 0.65 },
  },
  {
    id: "flurry", title: "Flurry", family: "Snowfall",
    description: "A drifting field of frost, with shifting scales and pockets of open space.",
    colors: { background: "#102F46", figures: ["#F7F9FA", "#BEE4F6", "#8BD0E2"] },
    style: "historical", seed: 1824,
    motif_ids: ["sekka.page-001.row-2.column-2", "sekka.page-209.row-2.column-1", "sekka.page-218.row-1.column-1", "sekka.page-117.row-1.column-1", "sekka.page-223.row-2.column-1"],
    pattern: { layout: "hex", scale: 1.20, density: 1.35, spacing: 9, orientation_deg: 0,
      placement_jitter: 0.5, rotation_jitter_deg: 28, distribution: "balanced", scale_jitter: 0.20,
      template: "flurry", template_intensity: 0.68 },
  },
  {
    id: "ice-garden", title: "Ice Garden", family: "Botanical",
    description: "Small constellations of winter blossoms and fern leaves on soft sage paper.",
    colors: { background: "#EFF1E6", figures: ["#1F5143", "#783B55", "#875719"] },
    style: "historical", seed: 342,
    motif_ids: ["sekka.page-001.row-4.column-1", "sekka.page-118.row-1.column-1", "sekka.page-113.row-1.column-1", "sekka.page-220.row-2.column-1", "sekka.page-209.row-2.column-1"],
    pattern: { layout: "halfdrop", scale: 1.22, density: 1.15, spacing: 12, orientation_deg: 7,
      placement_jitter: 0.25, rotation_jitter_deg: 12, distribution: "balanced", scale_jitter: 0.10,
      template: "ice_garden", template_intensity: 0.64 },
  },
  {
    id: "kaleidoscope-pairing", title: "Kaleidoscope Pairing", family: "Geometry",
    description: "Paired geometric outlines and smaller cores with alternating orientations.",
    colors: { background: "#F4E9D7", figures: ["#18364D", "#8B4529", "#315C59"] },
    style: "clean", seed: 1974,
    motif_ids: ["sekka.page-001.row-3.column-3", "sekka.page-114.row-1.column-1", "sekka.page-128.row-1.column-2", "sekka.page-218.row-2.column-2"],
    pattern: { layout: "square", scale: 1.20, density: 1.14, spacing: 10, orientation_deg: 0,
      placement_jitter: 0.04, rotation_jitter_deg: 3, distribution: "interleaved", scale_jitter: 0.04,
      template: "kaleidoscope", template_intensity: 0.55 },
  },
  {
    id: "winter-lace-2027", title: "Winter Lace 2027", family: "Aqua Splash",
    description: "Historical crystal medallions in navy, cream and teal on an Aqua Splash ground.",
    colors: { background: "#85CED1", figures: ["#153A53", "#F8F5EC", "#236D73"] },
    style: "historical", seed: 2027, canvas: { width: 1080, height: 1080 },
    motif_ids: [
      "sekka.page-120.row-1.column-1", "sekka.page-111.row-2.column-1",
      "sekka.page-116.row-3.column-1", "sekka.page-118.row-1.column-1",
      "sekka.page-114.row-2.column-1",
    ],
    pattern: { layout: "halfdrop", scale: 2, density: 0.81, spacing: 18, orientation_deg: 0,
      placement_jitter: 0.32, rotation_jitter_deg: 17, distribution: "balanced", scale_jitter: 0.14,
      template: "hero_sparks", template_intensity: 0.67 },
  },
  {
    id: "midnight-aqua-2027", title: "Midnight Aqua 2027", family: "Aqua Splash",
    description: "A loose flurry of ornate aqua and ivory snow crystals on deep midnight blue.",
    colors: { background: "#112A40", figures: ["#85CED1", "#F8F4E8", "#B8E9E8"] },
    style: "clean", seed: 2027, canvas: { width: 1080, height: 1080 },
    motif_ids: [
      "sekka.page-117.row-1.column-1", "sekka.page-121.row-2.column-1",
      "sekka.page-120.row-1.column-1", "sekka.page-111.row-2.column-1",
      "sekka.page-114.row-2.column-1", "sekka.page-128.row-2.column-2",
    ],
    pattern: { layout: "hex", scale: 2, density: 0.8, spacing: 10, orientation_deg: 0,
      placement_jitter: 0.63, rotation_jitter_deg: 40, distribution: "balanced", scale_jitter: 0.35,
      template: "flurry", template_intensity: 0.84 },
  },
  {
    id: "cedar-frost", title: "Cedar Frost", family: "Fern",
    description: "Fine branching forms in an evergreen and misty winter textile.",
    colors: { background: "#EEF3E8", figures: ["#184635", "#476D65", "#835B17"] },
    style: "historical", seed: 531,
    motif_ids: [
      "sekka.page-001.row-2.column-2",
      "sekka.page-113.row-2.column-2",
      "sekka.page-209.row-2.column-1",
      "sekka.page-218.row-1.column-1",
    ],
    pattern: {
      layout: "halfdrop", scale: 1.19, density: 1.35, spacing: 12,
      orientation_deg: 0, placement_jitter: 0.19, rotation_jitter_deg: 11,
      distribution: "balanced", scale_jitter: 0.16,
    },
  },
  {
    id: "snow-observatory", title: "Snow Observatory", family: "Geometry",
    description: "Architectural honeycomb and nested crystal facets on warm paper.",
    colors: { background: "#F5F1E7", figures: ["#1D3D51", "#6D4614", "#315C61"] },
    style: "clean", seed: 137,
    motif_ids: [
      "sekka.page-001.row-3.column-3",
      "sekka.page-114.row-1.column-1",
      "sekka.page-123.row-1.column-2",
      "sekka.page-218.row-2.column-2",
    ],
    pattern: {
      layout: "hex", scale: 1.2, density: 1.18, spacing: 8,
      orientation_deg: 0, placement_jitter: 0.06, rotation_jitter_deg: 4,
      distribution: "interleaved", scale_jitter: 0,
    },
  },
  {
    id: "plum-silk", title: "Plum Silk", family: "Botanical",
    description: "Soft scallops and radial petals in ink, plum and muted gold.",
    colors: { background: "#F8E8DE", figures: ["#76344F", "#344C6B", "#8A612B"] },
    style: "clean", seed: 218,
    motif_ids: [
      "sekka.page-001.row-4.column-1",
      "sekka.page-111.row-1.column-1",
      "sekka.page-113.row-1.column-1",
      "sekka.page-114.row-1.column-2",
      "sekka.page-119.row-3.column-1",
    ],
    pattern: {
      layout: "diagonal", scale: 1.2, density: 1.16, spacing: 10,
      orientation_deg: 12, placement_jitter: 0.15, rotation_jitter_deg: 9,
      distribution: "balanced", scale_jitter: 0.09,
    },
  },
  {
    id: "botanical-sketch", title: "Botanical Sketch", family: "Botanical",
    description: "Slender leaves and airy stems, like a pressed botanical folio.",
    colors: { background: "#EFF3E7", figures: ["#164234", "#3B6256", "#18394B"] },
    style: "historical", seed: 779,
    motif_ids: [
      "sekka.page-001.row-2.column-3",
      "sekka.page-118.row-1.column-1",
      "sekka.page-122.row-1.column-1",
      "sekka.page-220.row-2.column-1",
    ],
    pattern: {
      layout: "halfdrop", scale: 1.16, density: 1.25, spacing: 9,
      orientation_deg: 0, placement_jitter: 0.24, rotation_jitter_deg: 18,
      distribution: "balanced", scale_jitter: 0.17,
    },
  },
  {
    id: "midnight-lace", title: "Midnight Lace", family: "Dense frost",
    description: "Fine crystalline lace and frost on a midnight-blue field.",
    colors: { background: "#142838", figures: ["#F8F3DE", "#93C7D3", "#D7B97C"] },
    style: "historical", seed: 194,
    motif_ids: [
      "sekka.page-110.row-2.column-1",
      "sekka.page-117.row-1.column-1",
      "sekka.page-216.row-2.column-2",
      "sekka.page-218.row-2.column-1",
    ],
    pattern: {
      layout: "hex", scale: 1.13, density: 1.02, spacing: 14,
      orientation_deg: 0, placement_jitter: 0.12, rotation_jitter_deg: 8,
      distribution: "balanced", scale_jitter: 0.08,
    },
  },
  {
    id: "origami-stars", title: "Origami Stars", family: "Geometry",
    description: "Angular folded stars, a restrained ink-and-brass print.",
    colors: { background: "#F4EDDF", figures: ["#222B49", "#80501F", "#305B54"] },
    style: "clean", seed: 942,
    motif_ids: [
      "sekka.page-128.row-1.column-1",
      "sekka.page-128.row-1.column-2",
      "sekka.page-210.row-2.column-1",
      "sekka.page-221.row-1.column-1",
    ],
    pattern: {
      layout: "square", scale: 1.17, density: 1.24, spacing: 8,
      orientation_deg: 0, placement_jitter: 0.03, rotation_jitter_deg: 2,
      distribution: "interleaved", scale_jitter: 0,
    },
  },
  {
    id: "constellation-notes", title: "Constellation Notes", family: "Radial",
    description: "Spindly radial symbols with circular and leaf-shaped terminals.",
    colors: { background: "#ECE9DE", figures: ["#203A59", "#71372D", "#315C39"] },
    style: "clean", seed: 1129,
    motif_ids: [
      "sekka.page-002.row-3.column-3",
      "sekka.page-120.row-1.column-2",
      "sekka.page-220.row-1.column-2",
      "sekka.page-223.row-2.column-1",
    ],
    pattern: {
      layout: "diagonal", scale: 1.3, density: 1.25, spacing: 9,
      orientation_deg: 8, placement_jitter: 0.26, rotation_jitter_deg: 22,
      distribution: "balanced", scale_jitter: 0.2,
    },
  },
  {
    id: "tea-paper", title: "Tea Paper", family: "Outline",
    description: "Quiet sixfold silhouettes inspired by tea-shop wrapping paper.",
    colors: { background: "#F5EDD9", figures: ["#533521", "#806017", "#375846"] },
    style: "clean", seed: 911,
    motif_ids: [
      "sekka.page-001.row-5.column-2",
      "sekka.page-002.row-3.column-1",
      "sekka.page-114.row-3.column-1",
      "sekka.page-116.row-2.column-2",
      "sekka.page-222.row-2.column-2",
    ],
    pattern: {
      layout: "halfdrop", scale: 1.2, density: 1.38, spacing: 8,
      orientation_deg: 0, placement_jitter: 0.11, rotation_jitter_deg: 5,
      distribution: "interleaved", scale_jitter: 0.07,
    },
  },
  {
    id: "candy-windmills", title: "Candy Windmills", family: "Playful",
    description: "Curving windmill forms in geranium, cobalt and leaf green.",
    colors: { background: "#FFF2D8", figures: ["#A52360", "#16427F", "#376834", "#9C501E"] },
    style: "clean", seed: 447,
    motif_ids: [
      "sekka.page-001.row-3.column-2",
      "sekka.page-001.row-5.column-3",
      "sekka.page-002.row-4.column-4",
      "sekka.page-119.row-1.column-2",
      "sekka.page-223.row-3.column-1",
    ],
    pattern: {
      layout: "halfdrop", scale: 1.22, density: 1.31, spacing: 8,
      orientation_deg: 0, placement_jitter: 0.36, rotation_jitter_deg: 38,
      distribution: "balanced", scale_jitter: 0.24,
    },
  },
  {
    id: "electric-snow", title: "Electric Snow", family: "Playful",
    description: "Sharp-edged crystal bursts and saturated accents on deep violet.",
    colors: { background: "#2F2448", figures: ["#FFE28C", "#F7F1FF", "#BDF9BC", "#FFC4DD"] },
    style: "clean", seed: 1042,
    motif_ids: [
      "sekka.page-001.row-1.column-3",
      "sekka.page-110.row-1.column-2",
      "sekka.page-115.row-2.column-1",
      "sekka.page-210.row-3.column-2",
      "sekka.page-221.row-3.column-1",
    ],
    pattern: {
      layout: "diagonal", scale: 1.25, density: 1.22, spacing: 14,
      orientation_deg: 12, placement_jitter: 0.29, rotation_jitter_deg: 31,
      distribution: "balanced", scale_jitter: 0.22,
    },
  },
  {
    id: "golden-brocade", title: "Golden Brocade", family: "Ornamental",
    description: "Complex floral medallions in old gold and warm ivory.",
    colors: { background: "#312638", figures: ["#F5EBDD", "#DDBA65", "#D3A0AB"] },
    style: "historical", seed: 612,
    motif_ids: [
      "sekka.page-001.row-4.column-2",
      "sekka.page-111.row-1.column-2",
      "sekka.page-208.row-2.column-1",
      "sekka.page-214.row-2.column-1",
      "sekka.page-215.row-3.column-1",
    ],
    pattern: {
      layout: "hex", scale: 1.12, density: 0.94, spacing: 18,
      orientation_deg: 0, placement_jitter: 0.1, rotation_jitter_deg: 6,
      distribution: "balanced", scale_jitter: 0.06,
    },
  },
  {
    id: "winter-charms", title: "Winter Charms", family: "Festive",
    description: "Beaded crystal terminals and holiday reds, green and brass.",
    colors: { background: "#F9F4E6", figures: ["#9C2439", "#0E513A", "#825A18"] },
    style: "clean", seed: 1224,
    motif_ids: [
      "sekka.page-002.row-1.column-2",
      "sekka.page-124.row-3.column-2",
      "sekka.page-215.row-3.column-2",
      "sekka.page-219.row-3.column-1",
      "sekka.page-222.row-2.column-1",
    ],
    pattern: {
      layout: "hex", scale: 1.23, density: 1.22, spacing: 10,
      orientation_deg: 0, placement_jitter: 0.22, rotation_jitter_deg: 16,
      distribution: "balanced", scale_jitter: 0.16,
    },
  },
];

/** A curated preset is available only if every requested artwork style exists. */
export function availablePresets(byId) {
  return PRESETS.filter(preset => preset.motif_ids.every(id => {
    const motif = byId.get(id);
    return motif?.status === 'qa_pass' && (preset.style === 'historical' || motif.variants?.clean);
  }));
}

/** Bind a design to the current collection, including its exact source attribution. */
export function presetReceipt(preset, byId, collectionVersion, canvas = preset.canvas ?? { width: 1200, height: 900 }) {
  const selected = preset.motif_ids.map(id => artworkForStyle(byId.get(id), preset.style));
  const motifs = preset.motif_ids.map(id => referenceForStyle(byId.get(id), preset.style));
  const receipt = {
    schema_version: '1.0.0', composer_version: preset.pattern.template ? COMPOSER_VERSION : '1.1.0', collection_release: collectionVersion,
    motifs, canvas: structuredClone(canvas), pattern: structuredClone(preset.pattern),
    colors: structuredClone(preset.colors), seed: preset.seed,
    attribution: collectionAttribution(selected),
  };
  return checkCollectionReceipt(receipt, byId, collectionVersion);
}
