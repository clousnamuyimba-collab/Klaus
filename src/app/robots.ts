import type { MetadataRoute } from "next";
import { absoluteUrl } from "@/lib/utils";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: ["/api/", "/dashboard", "/learn", "/studio", "/admin", "/checkout", "/verify/"],
      },
    ],
    sitemap: absoluteUrl("/sitemap.xml"),
  };
}
