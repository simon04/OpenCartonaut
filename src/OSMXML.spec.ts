/// <reference types="node" />
import assert from "node:assert/strict";
import { test } from "node:test";
import { Point } from "ol/geom";
import { createFeature } from "./OSMXML.js";

test("tags do not replace the geometry", () => {
  const geometry = new Point([1, 2]);
  const feature = createFeature(geometry, "1", { geometry: "x", "@geometry": "y", name: "z" });
  assert.equal(feature.getGeometry(), geometry);
  assert.equal(feature.get("geometry"), "x");
  assert.equal(feature.get("name"), "z");
});
