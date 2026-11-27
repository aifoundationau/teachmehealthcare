import type { Metadata } from "next";
import Link from "next/link";

import InfoPageShell from "@/components/InfoPageShell";
import RefundRequestForm from "@/components/RefundRequestForm";
import { CONVERSION_DECIMALS, DEFAULT_AUD_PER_TOKEN, formatAud } from "@/lib/money";

export const metadata: Metadata = {
  title: "Terms of Service | Teach Me Healthcare",
  description: "How payments, tokens, invoices in Australian Dollars and refunds work at Teach Me Healthcare.",
};

const LAST_UPDATED = "2 November 2026";

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 space-y-2 p-4 sm:p-5 rounded-xl bg-[#0c121b] border border-[#1b2636]">
      <h2 className="text-base font-bold text-white">{title}</h2>
      <div className="space-y-2 text-[13px] text-gray-300">{children}</div>
    </section>
  );
}

export default function TermsPage() {
  return (
    <InfoPageShell title="Terms of Service" subtitle={`Last updated ${LAST_UPDATED}`}>
      <nav aria-label="Contents" className="flex flex-wrap gap-2 text-[11px]">
        {[
          ["#currency", "Australian Dollars"],
          ["#region", "Region and currency conversion"],
          ["#tokens", "Tokens"],
          ["#invoices", "Invoices"],
          ["#refunds", "Refunds"],
          ["#privacy", "Privacy Policy & Image Hosting"],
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

      <Section id="about" title="1. About these terms">
        <p>
          These terms apply when you use Teach Me Healthcare (&quot;we&quot;, &quot;us&quot;) and whenever you pay us,
          including for tokens, services, products and supporter contributions.
        </p>
      </Section>

      <Section id="currency" title="2. Australian Dollars and whole numbers">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            We use <strong className="text-white">Australian Dollars (AUD)</strong> for everything.
          </li>
          <li>
            <strong className="text-white">All invoices are in Australian Dollars.</strong> Every price, quote, invoice
            and receipt is issued in AUD, and every payment is charged in AUD, wherever you are and whatever currency
            your card or bank account uses.
          </li>
          <li>
            We only use whole numbers. Prices, token amounts and charges never include cents or fractions. If a
            calculation produces a fraction, it is <strong className="text-white">rounded up</strong> to the next whole
            number (for example, AUD$12.10 becomes AUD$13).
          </li>
        </ul>
      </Section>

      <Section id="region" title="3. Your region and currency conversion">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            Your default region is set by geolocation: the country in the location (geotag) you save on the site, or,
            until you save one, the country your internet connection is in. You can change your geotag at any time with
            the Geotag button at the bottom of the home page.
          </li>
          <li>
            If you are in Australia or New Zealand, prices are shown in AUD. If you are anywhere else, we also show an
            estimated conversion of each AUD price into US Dollars (USD), to no more than {CONVERSION_DECIMALS} decimal
            places.
          </li>
          <li>
            Conversions use the most recent reference rate published by the European Central Bank, obtained through
            the Frankfurter exchange-rate service. They are estimates for information only, not a price or an offer.
            You are always charged in AUD; your bank or card issuer converts the charge at its own rate and may add
            fees.
          </li>
        </ul>
      </Section>

      <Section id="tokens" title="4. Tokens">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-white">What a token is.</strong> You exchange money for tokens. Tokens are the unit
            we use to price services and products on this platform.
          </li>
          <li>
            <strong className="text-white">Why we use tokens.</strong> Tokens give you more flexible payment options,
            because a single payment may be distributed to multiple service providers.
          </li>
          <li>
            <strong className="text-white">What a token costs.</strong> One token costs{" "}
            {formatAud(DEFAULT_AUD_PER_TOKEN)} unless a different whole-dollar price is published on our{" "}
            <Link href="/pricing" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
              Pricing page
            </Link>
            .
          </li>
          <li>
            <strong className="text-white">Prices in tokens.</strong> Our SuperAdmin sets the number of tokens for each
            service and product we sell. Token amounts are always whole numbers, and the current prices are on the
            Pricing page.
          </li>
          <li>Money you exchange for tokens is invoiced in AUD, like every other payment.</li>
        </ul>
      </Section>

      <Section id="invoices" title="5. Invoices and payments">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>All invoices and receipts are issued in Australian Dollars (AUD).</li>
          <li>
            Card payments are processed by Stripe. You enter your card details on Stripe&apos;s secure checkout page; we
            never see or store them.
          </li>
        </ul>
      </Section>

      <Section id="refunds" title="6. Refunds">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            <strong className="text-white">
              Refund requests must be made in writing, by sending a message to the SuperAdmin.
            </strong>{" "}
            Use the form below. Please include what you paid for, the date, the amount in AUD and the reason for your
            request.
          </li>
          <li>Your requests and their status are listed below the form, so you keep a written record.</li>
          <li>
            Nothing in these terms excludes, restricts or modifies any right or remedy you have under the Australian
            Consumer Law.
          </li>
        </ul>
        <div className="pt-3 mt-2 border-t border-[#1b2636]">
          <h3 className="text-sm font-semibold text-white mb-2">Send a written message to the SuperAdmin</h3>
          <RefundRequestForm />
        </div>
      </Section>

      <Section id="privacy" title="7. Privacy Policy and image hosting">
        <ul className="list-disc pl-5 space-y-1.5">
          <li>
            All medical images uploaded to the platform are automatically stripped of EXIF, GPS, camera, and embedded
            metadata prior to storage and must be de-identified by the contributor.
          </li>
          <li>
            Uploaded diagnostic images are hosted via{" "}
            <strong className="text-white">ImgBB</strong> (upload endpoint{" "}
            <code className="text-cyan-300">https://api.imgbb.com/1/upload</code>, platform repository album{" "}
            <a
              href="https://ibb.co/album/mr3tm6"
              target="_blank"
              rel="noopener noreferrer"
              className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2"
            >
              https://ibb.co/album/mr3tm6
            </a>
            ).
          </li>
          <li>
            Read our full{" "}
            <Link href="/privacy" className="text-cyan-400 hover:text-cyan-300 underline underline-offset-2">
              Privacy Policy
            </Link>{" "}
            for complete details on image hosting, geolocation, AI educational processing, and data rights.
          </li>
        </ul>
      </Section>

      <Section id="changes" title="8. Changes to these terms">
        <p>We may update these terms. The date at the top of this page shows when they last changed.</p>
      </Section>
    </InfoPageShell>
  );
}
