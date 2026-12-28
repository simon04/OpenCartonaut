import { Vector as VectorLayer } from "ol/layer";
import { Vector as VectorSource } from "ol/source";
import { type Rule, evaluateStyle, parseMapCSS } from "./mapcss";
import { Geometry } from "ol/geom";
import type Feature from "ol/Feature";
import GeoJSON from "ol/format/GeoJSON";
import OSMXML from "./OSMXML";
import { splitQuerySubpart } from "./overpass";
import { STORE } from "./store";
import { ensureTrusted } from "./trust";
import MoveLabel from "./MoveLabel";
import { Style } from "ol/style";
import { createDefaultStyle } from "ol/style/Style";
import { homepage } from "../package.json";

export default class OverpassVectorLayer extends VectorLayer<VectorSource<Feature<Geometry>>> {
  private styles = new WeakMap<object, { shape: Style; label?: Style }>();

  /** Labels are drawn in their own layer to tell them apart from shapes when moving them. */
  readonly labelLayer = new VectorLayer<VectorSource<Feature<Geometry>>>({
    style: (feature) => this.styles.get(feature)?.label,
    renderBuffer: 500, // moved labels may be far from their feature
  });

  readonly moveLabel = new MoveLabel(
    this.labelLayer,
    (feature) => this.styles.get(feature)?.label?.getText() ?? undefined,
  );

  constructor() {
    super();
    this.setStyle(
      (feature, resolution) =>
        this.styles.get(feature)?.shape ?? createDefaultStyle(feature, resolution),
    );
  }

  async executeQuery(query: string) {
    const map = this.getMapInternal();
    const features = [];
    for (const { query: q, subpart } of splitQuerySubpart(query)) {
      features.push(
        ...(/\/\/\/\s*@type geojson/dg.test(q)
          ? this.readGeoJSON(q.replace(/\/\/\/.*/dg, ""), subpart)
          : await this.executeQuery0(q, subpart)),
      );
    }
    const vectorSource = new VectorSource({ features });
    this.setSource(vectorSource);
    this.labelLayer.setSource(vectorSource);
    map?.getView().fit(vectorSource.getExtent()!, { padding: [24, 24, 24, 24] });
  }

  private readGeoJSON(query: string, subpart = "") {
    const features = new GeoJSON({ geometryName: "@geometry" }).readFeatures(query);
    features.forEach((feature) => feature.set("@subpart", subpart));
    return features;
  }

  private async executeQuery0(query: string, subpart = "") {
    const map = this.getMapInternal();
    if (map) {
      const [minx, miny, maxx, maxy] = map.getView().calculateExtent();
      query = query.replaceAll("{{bbox}}", [miny, minx, maxy, maxx].join(","));
    }
    const interpreter = query.match(/\/\/\/\s*@interpreter\s+(\S+)/)?.[1];
    if (interpreter) ensureTrusted(interpreter, "Overpass queries");
    const xml = await queryOverpass(query, interpreter);
    const features = new OSMXML().readFeatures(xml);
    features.forEach((feature) => feature.set("@subpart", subpart));
    return features;
  }

  executeStyle(mapcss: string): Rule[] {
    const rules = parseMapCSS(mapcss);
    console.info("Parsed MapCSS", rules);
    const vectorSource = this.getSource();
    this.styles = new WeakMap();
    vectorSource?.forEachFeature((feature) => {
      const shape = evaluateStyle(rules, feature);
      if (!shape) return;
      const text = shape.getText();
      if (!text) {
        this.styles.set(feature, { shape });
        return;
      }
      shape.setText(undefined!);
      this.moveLabel.restore(feature, text);
      this.styles.set(feature, { shape, label: new Style({ text, zIndex: shape.getZIndex() }) });
    });
    this.changed();
    this.labelLayer.changed();
    return rules;
  }
}

export async function queryOverpass(ql: string, interpreter = STORE.interpreter): Promise<string> {
  const key = `overpass-ol.cache.${ql}`;
  const cached = sessionStorage.getItem(key);
  if (cached !== null) return cached;
  const text = await fetchOverpass(ql, interpreter);
  try {
    sessionStorage.setItem(key, text);
  } catch (e) {
    console.warn("Failed to cache Overpass result", e);
  }
  return text;
}

async function fetchOverpass(ql: string, interpreter: string): Promise<string> {
  // Overpass aborts after [timeout:n] seconds, 180 by default; allow for queueing and transfer
  const timeout = Number(ql.match(/\[\s*timeout\s*:\s*(\d+)\s*\]/)?.[1] ?? 180);
  const res = await fetch(interpreter, {
    signal: AbortSignal.timeout(Math.min(timeout + 60, 3600) * 1000),
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
      "X-User-Agent": homepage,
    },
    body: "data=" + encodeURIComponent(ql),
  });
  if (!res.ok) {
    const lines = (await res.text()).split("\n");
    throw new Error(
      lines.find((line) => line.includes("Error")) ??
        `Overpass request failed: ${res.status} ${res.statusText}`,
    );
  }
  return await res.text();
}
