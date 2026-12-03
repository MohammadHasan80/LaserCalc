import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // حالت عادی: standalone (سرور/پیش‌نمایش)
  // حالت APK: EXPORT_MODE=1 → خروجی کاملاً استاتیک برای WebView آفلاین
  output: process.env.EXPORT_MODE === "1" ? "export" : "standalone",
  // حالت gh-pages: NEXT_PUBLIC_BASE_PATH=/LaserCalc → پیشوند مسیر دارایی‌ها
  basePath: process.env.NEXT_PUBLIC_BASE_PATH || undefined,
  /* config options here */
  typescript: {
    ignoreBuildErrors: true,
  },
  reactStrictMode: false,
};

export default nextConfig;
