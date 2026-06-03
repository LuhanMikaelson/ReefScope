from dataclasses import dataclass
from typing import Dict, List, Tuple

NUM_CLASSES = 40


@dataclass
class CoralClass:
    id: int
    name: str
    color_rgb: Tuple[int, int, int]
    category: str  # coral, substrate, organism, equipment, other


CLASSES: List[CoralClass] = [
    CoralClass(0, "unlabeled", (0, 0, 0), "other"),
    CoralClass(1, "seagrass", (125, 222, 125), "substrate"),
    CoralClass(2, "trash", (255, 0, 134), "other"),
    CoralClass(3, "other coral dead", (114, 60, 61), "coral"),
    CoralClass(4, "other coral bleached", (250, 224, 225), "coral"),
    CoralClass(5, "sand", (194, 178, 128), "substrate"),
    CoralClass(6, "other coral alive", (224, 118, 119), "coral"),
    CoralClass(7, "human", (255, 0, 0), "other"),
    CoralClass(8, "transect tools", (8, 205, 12), "equipment"),
    CoralClass(9, "fish", (255, 255, 0), "organism"),
    CoralClass(10, "algae covered substrate", (125, 163, 125), "substrate"),
    CoralClass(11, "other animal", (0, 255, 255), "organism"),
    CoralClass(12, "unknown hard substrate", (125, 125, 125), "substrate"),
    CoralClass(13, "background water", (29, 162, 216), "other"),
    CoralClass(14, "dark", (31, 31, 31), "other"),
    CoralClass(15, "transect line", (0, 255, 0), "equipment"),
    CoralClass(16, "massive/meandering bleached", (255, 248, 228), "coral"),
    CoralClass(17, "massive/meandering alive", (236, 150, 21), "coral"),
    CoralClass(18, "rubble", (161, 153, 128), "substrate"),
    CoralClass(19, "branching bleached", (252, 231, 240), "coral"),
    CoralClass(20, "branching dead", (123, 50, 86), "coral"),
    CoralClass(21, "millepora", (244, 150, 115), "coral"),
    CoralClass(22, "branching alive", (226, 91, 157), "coral"),
    CoralClass(23, "massive/meandering dead", (134, 86, 18), "coral"),
    CoralClass(24, "clam", (189, 255, 234), "organism"),
    CoralClass(25, "acropora alive", (236, 128, 255), "coral"),
    CoralClass(26, "sea cucumber", (0, 231, 255), "organism"),
    CoralClass(27, "turbinaria", (228, 255, 119), "coral"),
    CoralClass(28, "table acropora alive", (189, 119, 255), "coral"),
    CoralClass(29, "sponge", (240, 80, 80), "organism"),
    CoralClass(30, "anemone", (0, 255, 189), "organism"),
    CoralClass(31, "pocillopora alive", (255, 146, 150), "coral"),
    CoralClass(32, "table acropora dead", (85, 53, 116), "coral"),
    CoralClass(33, "meandering bleached", (251, 243, 216), "coral"),
    CoralClass(34, "stylophora alive", (255, 111, 194), "coral"),
    CoralClass(35, "sea urchin", (0, 142, 255), "organism"),
    CoralClass(36, "meandering alive", (230, 193, 0), "coral"),
    CoralClass(37, "meandering dead", (119, 100, 14), "coral"),
    CoralClass(38, "crown of thorn", (179, 245, 234), "organism"),
    CoralClass(39, "dead clam", (89, 155, 134), "organism"),
]

ID_TO_CLASS: Dict[int, CoralClass] = {c.id: c for c in CLASSES}
ID_TO_LABEL: Dict[int, str] = {c.id: c.name for c in CLASSES}
ID_TO_COLOR: Dict[int, Tuple[int, int, int]] = {c.id: c.color_rgb for c in CLASSES}
LABEL_TO_ID: Dict[str, int] = {c.name: c.id for c in CLASSES}


def get_color_map_array():
    """Returns a numpy array of shape (40, 3) for vectorized label-to-color mapping."""
    import numpy as np

    cmap = np.zeros((NUM_CLASSES, 3), dtype=np.uint8)
    for c in CLASSES:
        cmap[c.id] = c.color_rgb
    return cmap
