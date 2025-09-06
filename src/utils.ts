import { TileDescriptor, TileSet } from "./types";

// e.g url https://maps.hereapi.com/v3/base/mc/11/1885/1226/png
export const extractTileCoordinate = (url: string): TileDescriptor => {
  const a = url.split("mc/");
  const b = a[1].split("/");

  const z = b[0];
  const x = b[1];
  const y = b[2];

  return [x, y, z];
};

/**
 * Compare two tile sets for geometric equivalence, allowing tiles to appear
 * at different zoom levels. Two sets are considered equal if, when both are
 * expanded down to the same (deepest) zoom level, they cover the exact same
 * collection of child tiles.
 *
 * Concept recap:
 * A tile [x, y, z] represents an area that can be subdivided into 2^(d) by 2^(d)
 * tiles at a deeper zoom level z + d. For example one zoom-0 tile becomes 4 tiles
 * at zoom 1, 16 at zoom 2, etc. We normalize both inputs to the deepest zoom
 * appearing in either set and then compare coverage.
 */
/** Determine the deepest (maximum) zoom level across all provided tile sets. */
const getDeepestZoomLevel = (tileSets: TileSet[]): number => {
  let maxZoom = -Infinity;
  for (const tileSet of tileSets) {
    for (const [, , zoomStr] of tileSet) {
      const numericZoom = Number(zoomStr);
      if (!Number.isNaN(numericZoom) && numericZoom > maxZoom) {
        maxZoom = numericZoom;
      }
    }
  }
  return maxZoom;
};

/** Expand a single tile (x,y,z) to every child tile at a deeper target zoom level. */
const expandTileToZoom = (
  [tileXStr, tileYStr, tileZoomStr]: TileDescriptor,
  targetZoom: number
): string[] => {
  const tileX = Number(tileXStr);
  const tileY = Number(tileYStr);
  const tileZoom = Number(tileZoomStr);
  if ([tileX, tileY, tileZoom].some(Number.isNaN)) {
    throw new Error(
      `Invalid tile coordinates: ${tileXStr},${tileYStr},${tileZoomStr}`
    );
  }

  const zoomDelta = targetZoom - tileZoom;
  if (zoomDelta < 0) {
    // Target zoom should be >= all tile zooms.
    throw new Error(
      `Cannot expand tile to shallower zoom: ${tileXStr},${tileYStr},${tileZoomStr} to ${targetZoom}`
    );
  }
  if (zoomDelta === 0) return [`${tileX}:${tileY}`];

  const expansionFactor = 2 ** zoomDelta;
  const startChildX = tileX * expansionFactor;
  const startChildY = tileY * expansionFactor;
  const expandedKeys: string[] = [];
  for (let childOffsetX = 0; childOffsetX < expansionFactor; childOffsetX++) {
    const childBaseX = startChildX + childOffsetX;
    for (let childOffsetY = 0; childOffsetY < expansionFactor; childOffsetY++) {
      expandedKeys.push(`${childBaseX}:${startChildY + childOffsetY}`);
    }
  }
  return expandedKeys;
};

/** Build a canonical coverage set (at targetZoom) from an input tile set. */
const buildCanonicalCoverageSet = (
  tiles: TileSet,
  targetZoom: number
): Set<string> => {
  const coverage = new Set<string>();
  for (const tile of tiles) {
    for (const key of expandTileToZoom(tile, targetZoom)) coverage.add(key);
  }
  return coverage;
};

/** Shallow equality for two coverage sets. */
const areCoverageSetsEqual = (a: Set<string>, b: Set<string>): boolean => {
  if (a.size !== b.size) return false;
  for (const key of a) if (!b.has(key)) return false;
  return true;
};

export const compareTileSets = (
  received: TileSet,
  expected: TileSet
): boolean => {
  if (received.length === 0 && expected.length === 0) return true;

  const deepestZoom = getDeepestZoomLevel([received, expected]);
  if (deepestZoom === -Infinity) return true; // Treat invalid zoom data as empty.

  const receivedCoverage = buildCanonicalCoverageSet(received, deepestZoom);
  const expectedCoverage = buildCanonicalCoverageSet(expected, deepestZoom);

  return areCoverageSetsEqual(receivedCoverage, expectedCoverage);
};
