import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@napi-rs/canvas", "pdfjs-dist"],
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb",
    },
  },
  async headers() {
    const isProduction = process.env.NODE_ENV === "production";

    // Dynamic Supabase origin extraction for safe CSP connect-src and img-src allowlists
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
    let supabaseOrigin = "";
    try {
      if (supabaseUrl) {
        const u = new URL(supabaseUrl);
        supabaseOrigin = `${u.protocol}//${u.host}`;
      }
    } catch {}

    const connectOrigins = [
      "'self'",
      supabaseOrigin,
      "https://*.supabase.co",
      "wss://*.supabase.co",
    ]
      .filter(Boolean)
      .join(" ");

    const imgOrigins = [
      "'self'",
      "data:",
      "blob:",
      supabaseOrigin,
      "https://*.supabase.co",
    ]
      .filter(Boolean)
      .join(" ");

    // Production disallows unsafe-eval; development permits eval only if required by bundler tooling
    const scriptSrc = isProduction
      ? "'self' 'unsafe-inline'"
      : "'self' 'unsafe-inline' 'unsafe-eval'";

    const cspDirectives = [
      "default-src 'self'",
      "base-uri 'self'",
      "object-src 'none'",
      "frame-ancestors 'none'",
      "form-action 'self'",
      `script-src ${scriptSrc}`,
      "style-src 'self' 'unsafe-inline'",
      `img-src ${imgOrigins}`,
      "font-src 'self' data:",
      `connect-src ${connectOrigins}`,
    ];

    if (isProduction) {
      cspDirectives.push("upgrade-insecure-requests");
    }

    const securityHeaders = [
      {
        key: "X-Content-Type-Options",
        value: "nosniff",
      },
      {
        key: "Referrer-Policy",
        value: "strict-origin-when-cross-origin",
      },
      {
        key: "Permissions-Policy",
        value: "camera=(), microphone=(), geolocation=()",
      },
      {
        key: "X-Frame-Options",
        value: "DENY",
      },
      {
        key: "Content-Security-Policy",
        value: cspDirectives.join("; "),
      },
    ];

    if (isProduction) {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      });
    }

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
