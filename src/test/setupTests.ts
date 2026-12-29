import "@testing-library/jest-dom";

// Leaflet probes this method to detect SVG before mounting vector layers in jsdom.
if (typeof SVGSVGElement !== "undefined" && !SVGSVGElement.prototype.createSVGRect) {
  Object.defineProperty(SVGSVGElement.prototype, "createSVGRect", { value: () => new DOMRect() });
}
