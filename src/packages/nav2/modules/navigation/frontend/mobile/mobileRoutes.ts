export const MOBILE_PATH = "/movil";
export const ORIGINAL_MOBILE_PATH = "/movil-original";

export function mobileView(pathname: string): "progressive" | "digital" | null {
  const path = pathname.replace(/\/$/, "");
  if (path === MOBILE_PATH) return "progressive";
  if (path === ORIGINAL_MOBILE_PATH) return "digital";
  return null;
}
