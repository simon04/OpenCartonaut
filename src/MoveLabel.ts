import type Feature from "ol/Feature";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import Pointer from "ol/interaction/Pointer";
import type { Layer } from "ol/layer";
import type { Text } from "ol/style";
import { rotate } from "ol/coordinate";

/** Distance in pixels, to also hit the gaps between and inside letters. */
const hitTolerance = 5;

/**
 * Drag labels to move them, double-click to move them back.
 * Movements are kept in screen pixels, on top of text-offset-x/text-offset-y.
 */
export default class MoveLabel extends Pointer {
  private readonly moved = new WeakMap<Feature, { x: number; y: number }>();
  private dragging?: { feature: Feature; text: Text; pixel: number[] };

  constructor(
    private readonly layer: Layer,
    private readonly getText: (feature: Feature) => Text | undefined,
  ) {
    super();
  }

  /** Applies an earlier movement to a newly created text style. */
  restore(feature: Feature, text: Text) {
    const moved = this.moved.get(feature);
    if (moved) shift(text, moved.x, moved.y);
  }

  override handleEvent(event: MapBrowserEvent): boolean {
    if (event.type === "dblclick") {
      const label = this.findLabel(event);
      if (label) {
        const moved = this.moved.get(label.feature);
        if (moved) this.move(label.feature, label.text, -moved.x, -moved.y);
        this.moved.delete(label.feature);
        return false; // do not zoom
      }
    }
    return super.handleEvent(event);
  }

  override handleDownEvent(event: MapBrowserEvent): boolean {
    const label = this.findLabel(event);
    if (!label) return false;
    this.dragging = { ...label, pixel: event.pixel };
    this.setCursor("grabbing");
    return true;
  }

  override handleDragEvent(event: MapBrowserEvent) {
    if (!this.dragging) return;
    const { feature, text, pixel } = this.dragging;
    this.move(feature, text, event.pixel[0]! - pixel[0]!, event.pixel[1]! - pixel[1]!);
    this.dragging.pixel = event.pixel;
  }

  override handleUpEvent(): boolean {
    this.dragging = undefined;
    this.setCursor("grab");
    return false;
  }

  override handleMoveEvent(event: MapBrowserEvent) {
    if (event.dragging) return;
    this.setCursor(this.findLabel(event) ? "grab" : "");
  }

  private move(feature: Feature, text: Text, dx: number, dy: number) {
    const { x, y } = this.moved.get(feature) ?? { x: 0, y: 0 };
    this.moved.set(feature, { x: x + dx, y: y + dy });
    shift(text, dx, dy);
    this.layer.changed();
  }

  private findLabel(event: MapBrowserEvent): { feature: Feature; text: Text } | undefined {
    return event.map.forEachFeatureAtPixel(
      event.pixel,
      (f) => {
        const feature = f as Feature;
        const text = this.getText(feature);
        // offsets do not apply to text following a line
        return text && text.getPlacement() !== "line" ? { feature, text } : undefined;
      },
      { layerFilter: (layer) => layer === this.layer, hitTolerance },
    );
  }

  private setCursor(cursor: string) {
    const element = this.getMap()?.getViewport();
    if (element) element.style.cursor = cursor;
  }
}

function shift(text: Text, dx: number, dy: number) {
  // offsets are relative to the rotated text; screen y points down, thus rotate() turns it back
  const [x, y] = rotate([dx, dy], -(text.getRotation() ?? 0)) as [number, number];
  text.setOffsetX(text.getOffsetX() + x);
  text.setOffsetY(text.getOffsetY() + y);
}
