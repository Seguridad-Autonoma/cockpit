import { expect, it } from "vitest";
import { mobileView } from "../packages/nav2/modules/navigation/frontend/mobile/mobileRoutes";

it.each<[string, string | null]>([
  ["/movil", "progressive"],
  ["/movil/", "progressive"],
  ["/movil-original", "digital"],
  ["/movil-original/", "digital"],
  ["/", null],
  ["/movil/otra", null]
])("selects the mobile controls for %s", (path, expected) => {
  expect(mobileView(path)).toBe(expected);
});
