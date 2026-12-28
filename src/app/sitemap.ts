import type { MetadataRoute } from "next";
import { APP_URL } from "@/lib/site";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["", "/architecture", "/sandbox", "/pricing", "/privacy", "/terms"].map((path) => ({ url: `${APP_URL}${path}` }));
}
