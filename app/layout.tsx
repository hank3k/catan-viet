import type { Metadata, Viewport } from "next";
import { Be_Vietnam_Pro } from "next/font/google";
import "./globals.css";
import MusicPlayer from "@/components/MusicPlayer";

const beVietnam = Be_Vietnam_Pro({
  subsets: ["vietnamese", "latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-be-vietnam",
});

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export const metadata: Metadata = {
  title: "CATAN Việt — Khám phá vùng đất mới",
  description: "Chơi board game Catan bằng tiếng Việt: tạo phòng cùng bạn bè hoặc đấu với máy, đầy đủ luật chơi.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi" className={beVietnam.variable}>
      <body className="font-sans">
        {children}
        <MusicPlayer />
      </body>
    </html>
  );
}
