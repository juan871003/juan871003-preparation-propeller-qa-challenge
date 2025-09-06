import { TileSet } from "./types";

export const compareTileSetsOptimised = (
  received: TileSet,
  expected: TileSet
): boolean => {
  // ------------------------------
  // Helper types
  // ------------------------------
  type NumericTile = { x: number; y: number; z: number };

  // ------------------------------
  // Basic parsing & validation
  // ------------------------------
  const parseTileSetToNumeric = (tiles: TileSet): NumericTile[] => {
    return tiles.map(([x, y, z]) => {
      const tile = { x: Number(x), y: Number(y), z: Number(z) };
      if (
        !Number.isInteger(tile.x) ||
        !Number.isInteger(tile.y) ||
        !Number.isInteger(tile.z) ||
        tile.x < 0 ||
        tile.y < 0 ||
        tile.z < 0
      ) {
        throw new Error(`Invalid tile coordinates: ${x},${y},${z}`);
      }
      return tile;
    });
  };

  // ------------------------------
  // Deepest zoom calculation
  // ------------------------------
  const computeDeepestZoom = (tiles: NumericTile[]): number => {
    let deepest = -Infinity;
    for (const t of tiles) if (t.z > deepest) deepest = t.z;
    return deepest;
  };

  // ------------------------------
  // Normalised area units (at deepest zoom)
  // ------------------------------
  const computeCoverageUnits = (tiles: NumericTile[], deepestZoom: number) =>
    tiles.reduce((sum, t) => sum + 4 ** (deepestZoom - t.z), 0);

  // ------------------------------
  // Group tiles by zoom level (preserving uniqueness per level)
  // ------------------------------
  const groupTilesByZoom = (tiles: NumericTile[]): Map<number, Set<string>> => {
    const map = new Map<number, Set<string>>();
    for (const { x, y, z } of tiles) {
      const level = map.get(z) ?? new Set<string>();
      level.add(`${x},${y}`);
      map.set(z, level);
    }
    return map;
  };

  // ------------------------------
  // Determine parent key and the relative position (0/1 for each axis)
  // ------------------------------
  interface ParentGroup {
    childrenRelative: Set<string>;
    childrenCoords: Set<string>;
  }
  const getParentKey = (x: number, y: number) =>
    `${Math.floor(x / 2)},${Math.floor(y / 2)}`;
  const getRelativeKey = (x: number, y: number) => `${x % 2},${y % 2}`; // four possible values

  // ------------------------------
  // Collapse one zoom level into its parents if all 4 children exist
  // ------------------------------
  const collapseLevel = (
    perZoom: Map<number, Set<string>>,
    currentZoom: number
  ) => {
    const current = perZoom.get(currentZoom);
    if (!current || current.size === 0) return; // nothing to do

    const parentZoom = currentZoom - 1;
    const parentSet = perZoom.get(parentZoom) ?? new Set<string>();
    const parentGroups = new Map<string, ParentGroup>();

    // Build parent groups
    for (const coord of current) {
      const [xStr, yStr] = coord.split(",");
      const x = Number(xStr);
      const y = Number(yStr);
      const parentKey = getParentKey(x, y);
      const group = parentGroups.get(parentKey) ?? {
        childrenRelative: new Set<string>(),
        childrenCoords: new Set<string>(),
      };
      group.childrenRelative.add(getRelativeKey(x, y));
      group.childrenCoords.add(coord);
      parentGroups.set(parentKey, group);
    }

    // Identify complete parents (all four relative positions present)
    const COMPLETION_SIZE = 4;
    const parentsToCollapse: Array<{
      parentKey: string;
      childCoords: Set<string>;
    }> = [];
    for (const [parentKey, group] of parentGroups) {
      if (group.childrenRelative.size === COMPLETION_SIZE) {
        // Additional safety: ensure the four expected relative keys exist
        if (
          ["0,0", "1,0", "0,1", "1,1"].every((k) =>
            group.childrenRelative.has(k)
          )
        ) {
          parentsToCollapse.push({
            parentKey,
            childCoords: group.childrenCoords,
          });
        }
      }
    }

    if (parentsToCollapse.length === 0) return; // no collapses this level

    // Perform collapse: remove children, add parent
    for (const { parentKey, childCoords } of parentsToCollapse) {
      for (const child of childCoords) current.delete(child);
      parentSet.add(parentKey);
    }
    perZoom.set(parentZoom, parentSet);
  };

  // ------------------------------
  // Compress all levels by repeatedly collapsing from deepest downward
  // ------------------------------
  const compressTileSet = (tiles: NumericTile[]): Set<string> => {
    if (tiles.length === 0) return new Set();
    const perZoom = groupTilesByZoom(tiles);
    const maxZoom = Math.max(...perZoom.keys());
    for (let z = maxZoom; z > 0; z--) collapseLevel(perZoom, z);
    // Build canonical set: represent each remaining tile uniformly as 'z/x/y'
    const canonical = new Set<string>();
    for (const [zoom, coords] of perZoom) {
      for (const coord of coords) canonical.add(`${zoom}/${coord}`);
    }
    return canonical;
  };

  // ------------------------------
  // MAIN FLOW
  // ------------------------------
  if (received.length === 0 && expected.length === 0) return true;
  const receivedNumeric = parseTileSetToNumeric(received);
  const expectedNumeric = parseTileSetToNumeric(expected);
  if (receivedNumeric.length === 0 && expectedNumeric.length === 0) return true;

  const deepestZoom = computeDeepestZoom([
    ...receivedNumeric,
    ...expectedNumeric,
  ]);
  if (deepestZoom === -Infinity) return true; // everything invalid → equal (empty)

  // Early area (normalized unit) check
  const receivedUnits = computeCoverageUnits(receivedNumeric, deepestZoom);
  const expectedUnits = computeCoverageUnits(expectedNumeric, deepestZoom);
  if (receivedUnits !== expectedUnits) return false; // different total area

  // Structural comparison after compression
  const receivedCanonical = compressTileSet(receivedNumeric);
  const expectedCanonical = compressTileSet(expectedNumeric);
  if (receivedCanonical.size !== expectedCanonical.size) return false;
  for (const key of receivedCanonical)
    if (!expectedCanonical.has(key)) return false;
  return true;
};
