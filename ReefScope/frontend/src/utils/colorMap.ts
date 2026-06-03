export interface CoralClass {
  id: number;
  name: string;
  color: [number, number, number];
  category: "coral" | "substrate" | "organism" | "equipment" | "other";
}

export const CORAL_CLASSES: CoralClass[] = [
  { id: 0, name: "unlabeled", color: [0, 0, 0], category: "other" },
  { id: 1, name: "seagrass", color: [125, 222, 125], category: "substrate" },
  { id: 2, name: "trash", color: [255, 0, 134], category: "other" },
  { id: 3, name: "other coral dead", color: [114, 60, 61], category: "coral" },
  {
    id: 4,
    name: "other coral bleached",
    color: [250, 224, 225],
    category: "coral",
  },
  { id: 5, name: "sand", color: [194, 178, 128], category: "substrate" },
  {
    id: 6,
    name: "other coral alive",
    color: [224, 118, 119],
    category: "coral",
  },
  { id: 7, name: "human", color: [255, 0, 0], category: "other" },
  {
    id: 8,
    name: "transect tools",
    color: [8, 205, 12],
    category: "equipment",
  },
  { id: 9, name: "fish", color: [255, 255, 0], category: "organism" },
  {
    id: 10,
    name: "algae covered substrate",
    color: [125, 163, 125],
    category: "substrate",
  },
  {
    id: 11,
    name: "other animal",
    color: [0, 255, 255],
    category: "organism",
  },
  {
    id: 12,
    name: "unknown hard substrate",
    color: [125, 125, 125],
    category: "substrate",
  },
  {
    id: 13,
    name: "background water",
    color: [29, 162, 216],
    category: "other",
  },
  { id: 14, name: "dark", color: [31, 31, 31], category: "other" },
  {
    id: 15,
    name: "transect line",
    color: [0, 255, 0],
    category: "equipment",
  },
  {
    id: 16,
    name: "massive/meandering bleached",
    color: [255, 248, 228],
    category: "coral",
  },
  {
    id: 17,
    name: "massive/meandering alive",
    color: [236, 150, 21],
    category: "coral",
  },
  { id: 18, name: "rubble", color: [161, 153, 128], category: "substrate" },
  {
    id: 19,
    name: "branching bleached",
    color: [252, 231, 240],
    category: "coral",
  },
  {
    id: 20,
    name: "branching dead",
    color: [123, 50, 86],
    category: "coral",
  },
  { id: 21, name: "millepora", color: [244, 150, 115], category: "coral" },
  {
    id: 22,
    name: "branching alive",
    color: [226, 91, 157],
    category: "coral",
  },
  {
    id: 23,
    name: "massive/meandering dead",
    color: [134, 86, 18],
    category: "coral",
  },
  { id: 24, name: "clam", color: [189, 255, 234], category: "organism" },
  {
    id: 25,
    name: "acropora alive",
    color: [236, 128, 255],
    category: "coral",
  },
  {
    id: 26,
    name: "sea cucumber",
    color: [0, 231, 255],
    category: "organism",
  },
  { id: 27, name: "turbinaria", color: [228, 255, 119], category: "coral" },
  {
    id: 28,
    name: "table acropora alive",
    color: [189, 119, 255],
    category: "coral",
  },
  { id: 29, name: "sponge", color: [240, 80, 80], category: "organism" },
  { id: 30, name: "anemone", color: [0, 255, 189], category: "organism" },
  {
    id: 31,
    name: "pocillopora alive",
    color: [255, 146, 150],
    category: "coral",
  },
  {
    id: 32,
    name: "table acropora dead",
    color: [85, 53, 116],
    category: "coral",
  },
  {
    id: 33,
    name: "meandering bleached",
    color: [251, 243, 216],
    category: "coral",
  },
  {
    id: 34,
    name: "stylophora alive",
    color: [255, 111, 194],
    category: "coral",
  },
  { id: 35, name: "sea urchin", color: [0, 142, 255], category: "organism" },
  {
    id: 36,
    name: "meandering alive",
    color: [230, 193, 0],
    category: "coral",
  },
  {
    id: 37,
    name: "meandering dead",
    color: [119, 100, 14],
    category: "coral",
  },
  {
    id: 38,
    name: "crown of thorn",
    color: [179, 245, 234],
    category: "organism",
  },
  { id: 39, name: "dead clam", color: [89, 155, 134], category: "organism" },
];

export const classById: Record<number, CoralClass> = Object.fromEntries(
  CORAL_CLASSES.map((c) => [c.id, c])
);

export function rgbToHex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

export function rgbToCss([r, g, b]: [number, number, number]): string {
  return `rgb(${r}, ${g}, ${b})`;
}
