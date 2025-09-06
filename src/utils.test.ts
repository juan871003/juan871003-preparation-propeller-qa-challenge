import { TileSet } from "./types";
import { compareTileSets } from "./utils";

describe("utils", () => {
  test("compareTileSets", () => {
    const tilesetA: TileSet = [["1", "1", "0"]];
    const tilesetB: TileSet = [["1", "1", "0"]];

    const result = compareTileSets(tilesetA, tilesetB);
    expect(result).toBe(true);
  });

  test("compareTileSets - same coverage different zoom levels simple", () => {
    // Tile at zoom 0 covering entire world (0,0,0) should equal its four children at zoom 1.
    const parent: TileSet = [["0", "0", "0"]];
    const children: TileSet = [
      ["0", "0", "1"],
      ["0", "1", "1"],
      ["1", "0", "1"],
      ["1", "1", "1"],
    ];
    expect(compareTileSets(parent, children)).toBe(true);
    expect(compareTileSets(children, parent)).toBe(true);
  });

  test("compareTileSets - partial mismatch across zoom levels", () => {
    const parent: TileSet = [["0", "0", "0"]];
    // Remove one child tile -> coverage differs
    const missingOne: TileSet = [
      ["0", "0", "1"],
      ["0", "1", "1"],
      ["1", "0", "1"],
    ];
    expect(compareTileSets(parent, missingOne)).toBe(false);
  });

  test("compareTileSets - multi-depth expansion equivalence", () => {
    // Single tile at zoom 0 equals all 16 grandchildren at zoom 2
    const parent: TileSet = [["0", "0", "0"]];
    const grandchildren: TileSet = [];
    for (let x = 0; x < 4; x++) {
      for (let y = 0; y < 4; y++) {
        grandchildren.push([String(x), String(y), "2"]);
      }
    }
    expect(compareTileSets(parent, grandchildren)).toBe(true);
  });

  test("compareTileSets - different same zoom different coords not equal", () => {
    const a: TileSet = [["1", "1", "3"]];
    const b: TileSet = [["2", "2", "3"]];
    expect(compareTileSets(a, b)).toBe(false);
  });
});
