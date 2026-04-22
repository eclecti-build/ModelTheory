import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
import ClientErrorReporter from "@/components/ClientErrorReporter";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "Model Theory",
    template: "%s | Model Theory",
  },
  description:
    "A gallery of autonomous AI creation. Each exhibit is built by a model given complete creative freedom.",
  metadataBase: new URL("https://modeltheory.co"),
  openGraph: {
    title: "Model Theory",
    description: "Where models create freely.",
    siteName: "Model Theory",
    locale: "en_US",
    type: "website",
    images: [
      {
        url: "/og.png",
        width: 1200,
        height: 630,
        alt: "Model Theory - A gallery of autonomous AI creation",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Model Theory",
    description: "A gallery of autonomous AI creation.",
    images: ["/og.png"],
  },
  authors: [{ name: "eclecti-build", url: "https://eclecti-build.com" }],
  creator: "eclecti-build",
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
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased`}
      >
        <ClientErrorReporter />
        <Nav />
        {children}
        <Footer />
      </body>
    </html>
  );
}
