// Visual facets for the 230 released historical motifs. A motif can belong to several
// groups based on its visible structure. These are descriptive browsing labels.
export const MORPHOLOGY_FACETS = Object.freeze([
  Object.freeze({ id: "branching", label: "Branching / fern", ja: "枝状", reading: "shijō", searchAliases: Object.freeze(["edajō"]), description: "Fern-like arms with smaller branches." }),
  Object.freeze({ id: "floral", label: "Floral / petals", ja: "花形", reading: "hanagata", description: "Rounded petals, lobes or flower-like structures." }),
  Object.freeze({ id: "star", label: "Star / pointed", ja: "星形", reading: "hoshigata", description: "Pointed or star-shaped silhouettes." }),
  Object.freeze({ id: "geometric", label: "Geometric / polygon", ja: "幾何学的", reading: "kikagakuteki", description: "Polygonal or regularly constructed forms." }),
  Object.freeze({ id: "rings", label: "Rings / circular", ja: "輪状", reading: "rinjō", description: "Circular outlines, rings or looped details." }),
  Object.freeze({ id: "ornamental", label: "Ornamental / complex", ja: "装飾的", reading: "sōshokuteki", description: "Intricate, decorated or layered structures." }),
  Object.freeze({ id: "outline", label: "Simple outlines", ja: "輪郭", reading: "rinkaku", description: "A clear, relatively simple outer contour." }),
  Object.freeze({ id: "spokes", label: "Spokes / open", ja: "放射状", reading: "hōshajō", description: "Open arms radiating from a central point." }),
]);

export const MOTIF_MORPHOLOGY = Object.freeze({
  "sekka.page-001.row-1.column-1": Object.freeze(["geometric", "ornamental"]),
  "sekka.page-001.row-1.column-2": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-001.row-1.column-3": Object.freeze(["star", "outline"]),
  "sekka.page-001.row-2.column-1": Object.freeze(["floral", "rings", "ornamental", "spokes"]),
  "sekka.page-001.row-2.column-2": Object.freeze(["branching", "spokes"]),
  "sekka.page-001.row-2.column-3": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-001.row-3.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-001.row-3.column-2": Object.freeze(["outline", "spokes"]),
  "sekka.page-001.row-3.column-3": Object.freeze(["geometric", "outline"]),
  "sekka.page-001.row-4.column-1": Object.freeze(["floral", "rings"]),
  "sekka.page-001.row-4.column-2": Object.freeze(["floral", "ornamental"]),
  "sekka.page-001.row-4.column-3": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-001.row-5.column-1": Object.freeze(["geometric", "rings", "ornamental"]),
  "sekka.page-001.row-5.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-001.row-5.column-3": Object.freeze(["floral", "outline"]),
  "sekka.page-002.row-1.column-1": Object.freeze(["star", "outline", "spokes"]),
  "sekka.page-002.row-1.column-2": Object.freeze(["geometric", "rings", "ornamental"]),
  "sekka.page-002.row-1.column-3": Object.freeze(["branching", "spokes"]),
  "sekka.page-002.row-1.column-4": Object.freeze(["star", "geometric", "spokes"]),
  "sekka.page-002.row-2.column-1": Object.freeze(["branching", "star", "ornamental", "spokes"]),
  "sekka.page-002.row-2.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-002.row-2.column-3": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-002.row-2.column-4": Object.freeze(["floral", "outline"]),
  "sekka.page-002.row-3.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-002.row-3.column-2": Object.freeze(["branching", "floral", "ornamental"]),
  "sekka.page-002.row-3.column-3": Object.freeze(["star", "rings", "spokes"]),
  "sekka.page-002.row-3.column-4": Object.freeze(["floral", "outline"]),
  "sekka.page-002.row-4.column-1": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-002.row-4.column-2": Object.freeze(["branching", "floral", "ornamental", "spokes"]),
  "sekka.page-002.row-4.column-3": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-002.row-4.column-4": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-002.row-5.column-1": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-002.row-5.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-002.row-5.column-3": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-002.row-5.column-4": Object.freeze(["geometric", "rings", "ornamental"]),
  "sekka.page-110.row-1.column-1": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-110.row-1.column-2": Object.freeze(["star", "outline"]),
  "sekka.page-110.row-2.column-1": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-110.row-2.column-2": Object.freeze(["geometric", "ornamental", "spokes"]),
  "sekka.page-110.row-3.column-1": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-110.row-3.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-111.row-1.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-111.row-1.column-2": Object.freeze(["floral", "ornamental"]),
  "sekka.page-111.row-2.column-1": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-111.row-2.column-2": Object.freeze(["floral", "rings", "outline"]),
  "sekka.page-111.row-3.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-111.row-3.column-2": Object.freeze(["branching", "star", "outline", "spokes"]),
  "sekka.page-112.row-1.column-1": Object.freeze(["floral", "ornamental"]),
  "sekka.page-112.row-1.column-2": Object.freeze(["floral", "ornamental", "spokes"]),
  "sekka.page-112.row-2.column-1": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-112.row-2.column-2": Object.freeze(["geometric", "outline"]),
  "sekka.page-112.row-3.column-1": Object.freeze(["floral", "rings", "outline"]),
  "sekka.page-112.row-3.column-2": Object.freeze(["branching", "floral", "ornamental", "spokes"]),
  "sekka.page-113.row-1.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-113.row-1.column-2": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-113.row-2.column-1": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-113.row-2.column-2": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-113.row-3.column-1": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-113.row-3.column-2": Object.freeze(["branching", "star", "rings", "ornamental", "spokes"]),
  "sekka.page-114.row-1.column-1": Object.freeze(["geometric", "outline"]),
  "sekka.page-114.row-1.column-2": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-114.row-2.column-1": Object.freeze(["branching", "floral", "rings", "ornamental", "spokes"]),
  "sekka.page-114.row-2.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-114.row-3.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-114.row-3.column-2": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-115.row-1.column-1": Object.freeze(["branching", "star", "ornamental", "spokes"]),
  "sekka.page-115.row-1.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-115.row-2.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-115.row-2.column-2": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-115.row-3.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-115.row-3.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-116.row-1.column-1": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-116.row-1.column-2": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-116.row-2.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-116.row-2.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-116.row-3.column-1": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-116.row-3.column-2": Object.freeze(["outline", "spokes"]),
  "sekka.page-117.row-1.column-1": Object.freeze(["branching", "ornamental"]),
  "sekka.page-117.row-1.column-2": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-117.row-2.column-1": Object.freeze(["rings", "outline", "spokes"]),
  "sekka.page-117.row-2.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-117.row-3.column-1": Object.freeze(["ornamental", "spokes"]),
  "sekka.page-117.row-3.column-2": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-118.row-1.column-1": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-118.row-1.column-2": Object.freeze(["floral", "ornamental"]),
  "sekka.page-118.row-2.column-1": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-118.row-2.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-118.row-3.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-118.row-3.column-2": Object.freeze(["geometric", "outline", "spokes"]),
  "sekka.page-119.row-1.column-1": Object.freeze(["branching", "floral", "geometric", "spokes"]),
  "sekka.page-119.row-1.column-2": Object.freeze(["outline", "spokes"]),
  "sekka.page-119.row-2.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-119.row-3.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-119.row-3.column-2": Object.freeze(["geometric", "ornamental"]),
  "sekka.page-120.row-1.column-1": Object.freeze(["branching", "floral", "geometric", "ornamental"]),
  "sekka.page-120.row-1.column-2": Object.freeze(["floral", "rings", "outline", "spokes"]),
  "sekka.page-120.row-2.column-1": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-120.row-2.column-2": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-120.row-3.column-1": Object.freeze(["floral", "star", "ornamental"]),
  "sekka.page-120.row-3.column-2": Object.freeze(["branching", "rings", "outline", "spokes"]),
  "sekka.page-121.row-1.column-1": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-121.row-1.column-2": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-121.row-2.column-1": Object.freeze(["branching", "geometric", "ornamental", "spokes"]),
  "sekka.page-121.row-2.column-2": Object.freeze(["geometric", "rings", "ornamental"]),
  "sekka.page-121.row-3.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-121.row-3.column-2": Object.freeze(["star", "geometric", "ornamental"]),
  "sekka.page-122.row-1.column-1": Object.freeze(["floral", "geometric", "spokes"]),
  "sekka.page-122.row-1.column-2": Object.freeze(["floral", "star", "outline", "spokes"]),
  "sekka.page-122.row-2.column-1": Object.freeze(["branching", "star", "geometric", "ornamental"]),
  "sekka.page-122.row-2.column-2": Object.freeze(["branching", "floral", "geometric", "spokes"]),
  "sekka.page-122.row-3.column-1": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-122.row-3.column-2": Object.freeze(["geometric", "outline"]),
  "sekka.page-123.row-1.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-123.row-1.column-2": Object.freeze(["geometric", "outline"]),
  "sekka.page-123.row-2.column-1": Object.freeze(["geometric", "outline"]),
  "sekka.page-123.row-2.column-2": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-123.row-3.column-1": Object.freeze(["floral", "geometric", "outline", "spokes"]),
  "sekka.page-123.row-3.column-2": Object.freeze(["floral", "geometric", "ornamental", "spokes"]),
  "sekka.page-124.row-1.column-2": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-124.row-2.column-2": Object.freeze(["floral", "rings", "ornamental"]),
  "sekka.page-124.row-3.column-2": Object.freeze(["geometric", "rings", "ornamental", "spokes"]),
  "sekka.page-127.row-1.column-1": Object.freeze(["star", "geometric", "outline", "spokes"]),
  "sekka.page-127.row-1.column-2": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-127.row-2.column-1": Object.freeze(["star", "geometric"]),
  "sekka.page-127.row-2.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-127.row-3.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-127.row-3.column-2": Object.freeze(["floral", "star", "outline"]),
  "sekka.page-128.row-1.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-128.row-1.column-2": Object.freeze(["star", "geometric"]),
  "sekka.page-128.row-2.column-1": Object.freeze(["star", "outline", "spokes"]),
  "sekka.page-128.row-2.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-128.row-3.column-1": Object.freeze(["geometric", "ornamental"]),
  "sekka.page-128.row-3.column-2": Object.freeze(["branching", "outline", "spokes"]),
  "sekka.page-208.row-1.column-1": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-208.row-1.column-2": Object.freeze(["branching", "geometric", "ornamental", "spokes"]),
  "sekka.page-208.row-2.column-1": Object.freeze(["floral", "ornamental"]),
  "sekka.page-208.row-2.column-2": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-208.row-3.column-1": Object.freeze(["rings", "ornamental", "spokes"]),
  "sekka.page-208.row-3.column-2": Object.freeze(["branching", "star", "ornamental"]),
  "sekka.page-209.row-1.column-1": Object.freeze(["floral", "spokes"]),
  "sekka.page-209.row-1.column-2": Object.freeze(["branching", "floral", "rings", "ornamental"]),
  "sekka.page-209.row-2.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-209.row-2.column-2": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-209.row-3.column-1": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-209.row-3.column-2": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-210.row-1.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-210.row-1.column-2": Object.freeze(["geometric", "spokes"]),
  "sekka.page-210.row-2.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-210.row-2.column-2": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-210.row-3.column-1": Object.freeze(["star", "outline", "spokes"]),
  "sekka.page-210.row-3.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-211.row-1.column-1": Object.freeze(["branching", "ornamental"]),
  "sekka.page-211.row-1.column-2": Object.freeze(["star", "ornamental"]),
  "sekka.page-211.row-2.column-1": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-211.row-2.column-2": Object.freeze(["branching", "star", "geometric", "ornamental"]),
  "sekka.page-211.row-3.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-211.row-3.column-2": Object.freeze(["branching", "ornamental", "spokes"]),
  "sekka.page-212.row-1.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-212.row-2.column-1": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-212.row-2.column-2": Object.freeze(["branching", "star", "geometric", "spokes"]),
  "sekka.page-212.row-3.column-1": Object.freeze(["branching", "star", "geometric"]),
  "sekka.page-212.row-3.column-2": Object.freeze(["branching", "floral", "geometric", "ornamental"]),
  "sekka.page-213.row-1.column-1": Object.freeze(["branching", "star", "geometric", "ornamental"]),
  "sekka.page-213.row-1.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-213.row-2.column-1": Object.freeze(["branching", "geometric", "ornamental"]),
  "sekka.page-213.row-2.column-2": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-213.row-3.column-1": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-213.row-3.column-2": Object.freeze(["branching", "floral", "geometric", "spokes"]),
  "sekka.page-214.row-1.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-214.row-1.column-2": Object.freeze(["star", "geometric", "ornamental"]),
  "sekka.page-214.row-2.column-1": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-214.row-2.column-2": Object.freeze(["branching", "geometric", "rings", "ornamental"]),
  "sekka.page-214.row-3.column-1": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-214.row-3.column-2": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-215.row-1.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-215.row-1.column-2": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-215.row-2.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-215.row-2.column-2": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-215.row-3.column-1": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-215.row-3.column-2": Object.freeze(["branching", "rings", "spokes"]),
  "sekka.page-216.row-1.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-216.row-1.column-2": Object.freeze(["branching", "geometric", "ornamental"]),
  "sekka.page-216.row-2.column-1": Object.freeze(["branching", "geometric", "ornamental", "spokes"]),
  "sekka.page-216.row-2.column-2": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-216.row-3.column-1": Object.freeze(["branching", "geometric", "ornamental"]),
  "sekka.page-216.row-3.column-2": Object.freeze(["branching", "star", "geometric", "ornamental"]),
  "sekka.page-217.row-1.column-1": Object.freeze(["branching", "floral", "geometric", "ornamental"]),
  "sekka.page-217.row-1.column-2": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-217.row-2.column-1": Object.freeze(["branching", "floral", "geometric", "ornamental", "spokes"]),
  "sekka.page-217.row-2.column-2": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-217.row-3.column-1": Object.freeze(["branching", "star", "spokes"]),
  "sekka.page-217.row-3.column-2": Object.freeze(["floral", "geometric", "ornamental"]),
  "sekka.page-218.row-1.column-1": Object.freeze(["branching", "rings", "spokes"]),
  "sekka.page-218.row-2.column-1": Object.freeze(["branching", "rings", "ornamental", "spokes"]),
  "sekka.page-218.row-2.column-2": Object.freeze(["geometric", "rings", "ornamental"]),
  "sekka.page-218.row-3.column-1": Object.freeze(["branching", "geometric", "ornamental"]),
  "sekka.page-218.row-3.column-2": Object.freeze(["branching", "spokes"]),
  "sekka.page-219.row-1.column-1": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-219.row-1.column-2": Object.freeze(["branching", "floral", "geometric", "spokes"]),
  "sekka.page-219.row-2.column-1": Object.freeze(["branching", "geometric", "ornamental", "spokes"]),
  "sekka.page-219.row-2.column-2": Object.freeze(["floral", "geometric", "spokes"]),
  "sekka.page-219.row-3.column-1": Object.freeze(["branching", "rings", "spokes"]),
  "sekka.page-219.row-3.column-2": Object.freeze(["branching", "floral", "ornamental"]),
  "sekka.page-220.row-1.column-2": Object.freeze(["branching", "floral", "spokes"]),
  "sekka.page-220.row-2.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-220.row-2.column-2": Object.freeze(["branching", "geometric", "rings", "ornamental"]),
  "sekka.page-220.row-3.column-1": Object.freeze(["branching", "floral", "geometric", "ornamental"]),
  "sekka.page-220.row-3.column-2": Object.freeze(["branching", "geometric", "rings", "spokes"]),
  "sekka.page-221.row-1.column-1": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-221.row-1.column-2": Object.freeze(["branching", "floral", "ornamental"]),
  "sekka.page-221.row-2.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-221.row-2.column-2": Object.freeze(["floral", "star", "geometric", "ornamental"]),
  "sekka.page-221.row-3.column-1": Object.freeze(["branching", "star", "geometric", "spokes"]),
  "sekka.page-221.row-3.column-2": Object.freeze(["branching", "outline", "spokes"]),
  "sekka.page-222.row-1.column-1": Object.freeze(["geometric", "outline", "spokes"]),
  "sekka.page-222.row-1.column-2": Object.freeze(["branching", "geometric", "ornamental"]),
  "sekka.page-222.row-2.column-1": Object.freeze(["rings", "outline", "spokes"]),
  "sekka.page-222.row-2.column-2": Object.freeze(["star", "geometric", "outline"]),
  "sekka.page-222.row-3.column-1": Object.freeze(["branching", "spokes"]),
  "sekka.page-222.row-3.column-2": Object.freeze(["floral", "outline", "spokes"]),
  "sekka.page-223.row-1.column-1": Object.freeze(["branching", "geometric", "spokes"]),
  "sekka.page-223.row-1.column-2": Object.freeze(["floral", "star", "outline"]),
  "sekka.page-223.row-2.column-1": Object.freeze(["rings", "outline", "spokes"]),
  "sekka.page-223.row-2.column-2": Object.freeze(["geometric", "outline", "spokes"]),
  "sekka.page-223.row-3.column-1": Object.freeze(["floral", "outline"]),
  "sekka.page-223.row-3.column-2": Object.freeze(["star", "geometric", "outline", "spokes"]),
  "sekka.page-224.row-1.column-1": Object.freeze(["branching", "outline", "spokes"]),
  "sekka.page-224.row-1.column-2": Object.freeze(["floral", "outline"]),
  "sekka.page-224.row-2.column-2": Object.freeze(["star", "geometric", "outline", "spokes"]),
  "sekka.page-224.row-3.column-2": Object.freeze(["floral", "star", "geometric", "outline"]),
});

const NO_FACETS = Object.freeze([]);

export function motifFacets(motifId) {
  return Object.hasOwn(MOTIF_MORPHOLOGY, motifId) ? MOTIF_MORPHOLOGY[motifId] : NO_FACETS;
}

// A lightweight keyword hint for faceted browsing. It recognizes explicit shape
// vocabulary; the match does not infer a motif's historical meaning or imagery.
const FACET_TERMS = {
  branching: /\b(?:branch(?:es|ed|ing)?|ferns?|fernlike|dendrit(?:e|es|ic)|feather(?:ed|s)?)\b/i,
  floral: /\b(?:floral|flowers?|flowered|petals?|blossoms?|rosettes?)\b/i,
  star: /\b(?:stars?|starburst|pointed|spikes?|spiky)\b/i,
  geometric: /\b(?:geometry|geometric(?:al)?|polygons?|polygonal|hexagons?|hexagonal|triangles?|triangular|honeycomb)\b/i,
  rings: /\b(?:rings?|circles?|circular|concentric(?!\s+(?:(?:nested|regular|simple)\s+)?(?:hexagons?|hexagonal|polygons?|polygonal|triangles?|triangular|squares?))|beaded|beads?)\b/i,
  ornamental: /\b(?:ornamental|ornate|intricate|complex|lace|lacy|filigree|lacework)\b/i,
  outline: /\b(?:outlines?|silhouettes?|hollow|simple contours?)\b/i,
  spokes: /\b(?:spokes?|spoked|rays?|radiating|open arms?)\b/i,
};

// Fold Latin macrons for search while preserving Japanese voicing marks.
function searchText(value) {
  return String(value ?? '').normalize('NFD')
    .replace(/(\p{Script=Latin}\p{M}*)\u0304/gu, '$1')
    .normalize('NFC').toLowerCase().trim();
}

export function motifMatchesSearch(motif, query) {
  const q = searchText(query);
  if (!q) return true;
  const facets = motifFacets(motif.id);
  const terms = [motif.id, motif.group, ...facets,
    ...MORPHOLOGY_FACETS.filter(item => facets.includes(item.id))
      .flatMap(item => [item.label, item.ja, item.reading, ...(item.searchAliases || [])]),
    ...(Array.isArray(motif.labels) ? motif.labels : Object.values(motif.labels || {}))];
  return searchText(terms.join(' ')).includes(q) || facets.includes(facetForPrompt(q));
}

export function facetForPrompt(prompt) {
  if (typeof prompt !== 'string') return null;
  return MORPHOLOGY_FACETS.find(({ id }) => FACET_TERMS[id].test(prompt))?.id ?? null;
}

export function facetsForBrief(prompt) {
  const wanted = new Set(), excluded = new Set();
  const matches = MORPHOLOGY_FACETS.flatMap(({ id }) =>
    [...prompt.matchAll(new RegExp(FACET_TERMS[id].source, 'gi'))].map(match =>
      ({ id, start: match.index, end: match.index + match[0].length })))
    .sort((a, b) => a.start - b.start);
  const conjunction = /^\s*,?\s*(?:and|or|nor)\s+$/i;
  const adjoining = /^\s+$/;
  const comma = /^\s*,\s*$/;
  const gap = index => prompt.slice(matches[index - 1].end, matches[index].start);
  const continuesList = index => {
    const text = gap(index);
    if (conjunction.test(text) || adjoining.test(text)) return true;
    if (!comma.test(text)) return false;
    // A comma alone may begin a new independent instruction. Treat it as a
    // coordinated exclusion only if the list goes on to an and/or/nor.
    for (let next = index + 1; next < matches.length; next++) {
      const following = gap(next);
      if (conjunction.test(following)) return true;
      if (!comma.test(following) && !adjoining.test(following)) break;
    }
    return false;
  };
  let negative = false;
  for (let index = 0; index < matches.length; index++) {
    const { id, start } = matches[index];
    const prefix = prompt.slice(0, start);
    const direct = /\b(?:no|without|avoid|exclude|omit|not|neither)\s+(?:(?:any|the|all|very|other|both)\s+){0,3}$/i.test(prefix);
    negative = direct || (negative && index > 0 && continuesList(index));
    (negative ? excluded : wanted).add(id);
  }
  return {
    wanted: MORPHOLOGY_FACETS.map(({ id }) => id).filter(id => wanted.has(id) && !excluded.has(id)),
    excluded: MORPHOLOGY_FACETS.map(({ id }) => id).filter(id => excluded.has(id)),
  };
}
