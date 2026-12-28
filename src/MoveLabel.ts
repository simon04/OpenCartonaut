import type Feature from "ol/Feature";
import type MapBrowserEvent from "ol/MapBrowserEvent";
import Pointer from "ol/interaction/Pointer";
import type { Layer } from "ol/layer";
import type { Text } from "ol/style";
import { rotate } from "ol/coordinate";

/** Distance in pixels, to also hit the gaps between and inside letters. */
const hitTolerance = 5;

/** Half a degree per pixel dragged. */
const radiansPerPixel = Math.PI / 360;

/** Movement in screen pixels, and rotation in radians. */
type Change = { x: number; y: number; rotation: number };

/**
 * Drag labels to move them, Shift+drag left/right to rotate them, double-click to reset them.
 * Changes are kept on top of text-offset-x/text-offset-y/text-rotation.
 */
export default class MoveLabel extends Pointer {
  private readonly changes = new WeakMap<Feature, Change>();
  private dragging?: { feature: Feature; text: Text; pixel: number[]; rotate: boolean };

  constructor(
    private readonly layer: Layer,
    private readonly getText: (feature: Feature) => Text | undefined,
  ) {
    super();
  }

  /** Applies earlier changes to a newly created text style. */
  restore(feature: Feature, text: Text) {
    const change = this.changes.get(feature);
    if (change) adjust(text, change);
  }

  override handleEvent(event: MapBrowserEvent): boolean {
    if (event.type === "dblclick") {
      const label = this.findLabel(event);
      if (label) {
        const change = this.changes.get(label.feature);
        if (change) {
          adjust(label.text, { x: -change.x, y: -change.y, rotation: -change.rotation });
          this.changes.delete(label.feature);
          this.layer.changed();
        }
        return false; // do not zoom
      }
    }
    return super.handleEvent(event);
  }

  override handleDownEvent(event: MapBrowserEvent): boolean {
    const label = this.findLabel(event);
    if (!label) return false;
    const rotate = event.originalEvent.shiftKey;
    this.dragging = { ...label, pixel: event.pixel, rotate };
    this.setCursor(rotate ? "ew-resize" : "grabbing");
    return true;
  }

  override handleDragEvent(event: MapBrowserEvent) {
    if (!this.dragging) return;
    const { feature, text, pixel, rotate } = this.dragging;
    const x = event.pixel[0]! - pixel[0]!;
    const y = event.pixel[1]! - pixel[1]!;
    this.change(
      feature,
      text,
      rotate ? { x: 0, y: 0, rotation: x * radiansPerPixel } : { x, y, rotation: 0 },
    );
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

  private change(feature: Feature, text: Text, { x, y, rotation }: Change) {
    const previous = this.changes.get(feature) ?? { x: 0, y: 0, rotation: 0 };
    this.changes.set(feature, {
      x: previous.x + x,
      y: previous.y + y,
      rotation: previous.rotation + rotation,
    });
    adjust(text, { x, y, rotation });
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

function adjust(text: Text, { x, y, rotation }: Change) {
  // offsets are relative to the rotated text: convert to screen pixels and back, so that the label
  // turns around its own anchor instead of around the feature
  const before = text.getRotation() ?? 0;
  const after = before + rotation;
  const offset = rotate([text.getOffsetX(), text.getOffsetY()], before);
  const [offsetX, offsetY] = rotate([offset[0]! + x, offset[1]! + y], -after) as [number, number];
  text.setRotation(after);
  text.setOffsetX(offsetX);
  text.setOffsetY(offsetY);
}
