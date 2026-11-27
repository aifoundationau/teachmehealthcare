import type { Metadata } from "next";

import InfoPageShell from "@/components/InfoPageShell";
import SuperAdminInbox from "@/components/SuperAdminInbox";

export const metadata: Metadata = {
  title: "SuperAdmin inbox | Teach Me Healthcare",
  robots: { index: false },
};

export default function SuperAdminInboxPage() {
  return (
    <InfoPageShell
      title="Written requests to the SuperAdmin"
      subtitle="Refund requests must be made in writing through this channel (Terms of Service, section 6)."
    >
      <SuperAdminInbox />
    </InfoPageShell>
  );
}
