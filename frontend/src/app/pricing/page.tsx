import type { Metadata } from "next";

import InfoPageShell from "@/components/InfoPageShell";
import PricingView from "@/components/PricingView";

export const metadata: Metadata = {
  title: "Pricing | Teach Me Healthcare",
  description: "Token price and prices of services and products, in Australian Dollars.",
};

export default function PricingPage() {
  return (
    <InfoPageShell title="Pricing" subtitle="All prices are in whole Australian Dollars (AUD), and so are all invoices.">
      <PricingView />
    </InfoPageShell>
  );
}
