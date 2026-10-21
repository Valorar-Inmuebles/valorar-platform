import { guardPropertyPublication } from "./lib/property-publication";
export const proxy = guardPropertyPublication;
export const config = {
  matcher: ["/", "/propiedades/:path*", "/explorar/:path*", "/sitemap.xml"],
};
