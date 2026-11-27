import type { Metadata } from "next";
import Link from "next/link";

import InfoPageShell from "@/components/InfoPageShell";

export const metadata: Metadata = {
  title: "Privacy Policy | Teach Me Healthcare",
  description:
    "How Teach Me Healthcare handles de-identified medical images, ImgBB cloud image hosting, geolocation, AI processing, and supporter billing.",
};

const LAST_UPDATED = "27 November 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-2 p-4 sm:p-5 rounded-xl bg-[#0c121b] border border-[#1b2636]">
      <h2 className="text-base font-bold text-white">{title}</h2>
      <div className="space-y-2 text-[13px] text-gray-300">{children}</div>
    </section>
  );
}

export default function PrivacyPolicyPage() {
  return (
    <InfoPageShell title="Privacy Policy" subtitle={`Last updated ${LAST_UPDATED}`}>
      <nav aria-label="Contents" className="flex flex-wrap gap-2 text-[11px]">
        {[
          ["#health-data", "Health Data & De-Identification"],
          ["#image-hosting", "Image Storage & Hosting (ImgBB)"],
          ["#geolocation", "Geolocation & Research"],
          ["#accounts-billing", "Accounts & Payments"],
          ["#contact", "Contact & Written Requests"],
        ].map(([href, label]) => (
          <a
            key={href}
            href={href}
            className="px-2.5 py-1 rounded-full bg-[#131c2a] border border-[#223145] text-gray-300 hover:text-cyan-300 hover:border-cyan-600/60"
          >
            {label}
          </a>
        ))}
      </nav>

      <Section id="health-data" title="1. Australian Privacy Principles & Health Data De-Identification">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Teach Me Healthcare operates in accordance with the{" "}
            <strong className="text-white">Australian Privacy Act 1988 (APPs)</strong> and educational de-identification
            standards.
          </li>
          <li>
            Contributors must certify that uploaded medical scans contain{" "}
            <strong className="text-white">zero patient-identifying information</strong> (names, medical record numbers,
            dates of birth, or facility labels).
          </li>
          <li>
            Our server automatically strips EXIF, XMP, ICC, camera, date, and GPS metadata from uploaded JPEG, PNG, and
            WebP files before external hosting.
          </li>
        </ul>
      </Section>

      <Section id="image-hosting" title="2. Third-Party Image Storage & Hosting (ImgBB)">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            All medical images and diagnostic scans uploaded to Teach Me Healthcare are stored and served through{" "}
            <strong className="text-white">ImgBB</strong> cloud image hosting (<code className="text-cyan-300">https://api.imgbb.com/1/upload</code>)
            within our designated platform album repository:{" "}
            <a
              href="https://ibb.co/album/mr3tm6"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
            >
              https://ibb.co/album/mr3tm6
            </a>
            .
          </li>
          <li>
            Hosting de-identified educational scans via ImgBB ensures reliable, low-latency image rendering across remote
            and regional healthcare training terminals.
          </li>
          <li>
            Deleting a scan record removes it from our platform database; if you require removal of a hosted image file
            from the ImgBB repository, submit a written request via our SuperAdmin form.
          </li>
        </ul>
      </Section>

      <Section id="geolocation" title="3. Geolocation, Local Regional News & Worldwide Academic Research">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Your regional geotag (suburb, state, postcode, country, and timezone) is stored locally in your browser to
            power your synchronized clinic clock, local weather display, regional AUD/USD pricing estimates, and{" "}
            <strong className="text-white">Local Regional News</strong> bulletins closest to your location.
          </li>
          <li>
            Our <strong className="text-white">Academic Research Articles</strong> tool queries peer-reviewed worldwide
            biomedical literature (NCBI PubMed and Google Scholar) independently of your geolocation.
          </li>
        </ul>
      </Section>

      <Section id="accounts-billing" title="4. Account Authentication, AI Features & Payments">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Sign-in is handled via Firebase / Google OAuth. We store only the profile details you provide (such as name,
            email, profession, and optional contact notes).
          </li>
          <li>
            AI scan analysis, Q&amp;A, and classroom medical definition lookups are strictly educational training aids and
            never replace qualified clinical judgment.
          </li>
          <li>
            Supporter payments and token purchases are processed exclusively through{" "}
            <strong className="text-white">Stripe Hosted Checkout</strong> in Australian Dollars (AUD). Payment card
            numbers never touch or pass through Teach Me Healthcare servers.
          </li>
        </ul>
      </Section>

      <Section id="contact" title="5. Contact, Corrections & Deletion Requests">
        <p>
          To request access, correction, or deletion of your account data or hosted scan files, please submit a written
          message to the SuperAdmin via the{" "}
          <Link href="/terms#refunds" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
            written request form on our Terms page
          </Link>
          .
        </p>
      </Section>
    </InfoPageShell>
  );
}
