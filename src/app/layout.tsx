import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://risingfoundationacademy.com"),

  title: {
    default: "RISING FOUNDATION ACADEMY",
    template: "%s | RISING FOUNDATION ACADEMY",
  },

  description:
    "Rising Foundation Academy — Academy for Excellence. Nursery, Primary, Junior Secondary and Senior Secondary education in Suleja, Niger State, Nigeria.",

  icons: {
    icon: [
      {
        url: "/school-logo.png",
        type: "image/png",
      },
    ],
    shortcut: "/school-logo.png",
    apple: "/school-logo.png",
  },

  applicationName: "RISING FOUNDATION ACADEMY",

  keywords: [
    "Rising Foundation Academy",
    "rising",
    "rfa school suleja",
    "school with the best website in suleja",
    "jamb accredited centre",
    "School in Suleja",
    "School Results",
    "Nursery School",
    "Primary School",
    "Secondary School",
  ],

  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}