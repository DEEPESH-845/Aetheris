import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Pricing",
  description: "Aetheris plans by number of sensors, daily events and session history. The first sensor is free.",
};

export default function PricingLayout({ children }: { children: React.ReactNode }) {
  return children;
}
