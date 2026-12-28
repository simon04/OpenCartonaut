/// <reference path="./env.d.ts" />
import defaultMapCSS from "./default.mapcss?raw";

export const defaultInterpreter = "https://overpass-api.de/api/interpreter";

const defaultQuery = `
/// @subpart foreground
relation(4740507);>;out geom;
/// @subpart background
//nwr[railway=rail]({{bbox}});out geom;
/// @subpart town
/// @type geojson
{
  "type": "FeatureCollection",
  "features": [
    {
      "type": "Feature",
      "properties": { "name": "Gars am Kamp", "place": "town" },
      "geometry": { "type": "Point", "coordinates": [15.6594592, 48.5951053] }
    }
  ]
}
`.trim();

export const STORE = new (class Store {
  get interpreter(): string {
    const key = "overpass-ol.interpreter";
    const value = localStorage.getItem(key) || defaultInterpreter;
    localStorage.setItem(key, value);
    return value;
  }
  get trustedOrigins(): string[] {
    return JSON.parse(localStorage.getItem("overpass-ol.trustedOrigins") || "[]");
  }
  set trustedOrigins(value: string[]) {
    localStorage.setItem("overpass-ol.trustedOrigins", JSON.stringify(value));
  }
  get query(): string {
    return localStorage.getItem("overpass-ol.query") || defaultQuery;
  }
  set query(value: string) {
    localStorage.setItem("overpass-ol.query", value);
  }
  get mapcss(): string {
    return localStorage.getItem("overpass-ol.mapcss") || defaultMapCSS;
  }
  set mapcss(value: string) {
    localStorage.setItem("overpass-ol.mapcss", value);
  }
})();
