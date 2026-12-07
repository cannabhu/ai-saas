import Link from "next/link";
import { Panel, buttonClasses } from "../ui";
import { SIGN_UP_HREF } from "./links";
import { pricingRows } from "./pricing-rows";
import { CursorSpotlight, MagneticButton, Reveal, TiltCard } from "../motion";
import { Section } from "./section";

export function Pricing() {
  const rows = pricingRows();
  return (
    <Section
      id="pricing"
      eyebrow="Pricing"
      title="Start free. Upgrade when you grow."
      intro="Every plan gets the same answers. Pro adds room and lets you make the widget your own."
    >
      <CursorSpotlight intensity="strong" className="-mx-4 px-4 py-6 sm:-mx-6 sm:px-6">
        <Reveal>
          <TiltCard maxAngle={3}>
            <Panel className="overflow-hidden">
              <table className="w-full table-fixed border-collapse text-left text-sm">
                <caption className="sr-only">Free and Pro plans compared</caption>
                <colgroup>
                  <col className="w-[46%]" />
                  <col />
                  <col />
                </colgroup>
                <thead>
                  <tr className="border-b border-border">
                    <th scope="col" className="p-4 font-medium text-muted sm:p-5">
                      <span className="sr-only">Feature</span>
                    </th>
                    <th scope="col" className="p-4 text-base font-semibold sm:p-5">
                      Free
                    </th>
                    <th scope="col" className="bg-surface p-4 text-base font-semibold sm:p-5">
                      Pro
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.label} className="border-b border-border last:border-b-0">
                      <th scope="row" className="p-4 font-normal break-words text-muted sm:px-5">
                        {row.label}
                      </th>
                      <td className="p-4 break-words sm:px-5">{row.free}</td>
                      <td className="bg-surface p-4 font-medium break-words sm:px-5">{row.pro}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
          </TiltCard>
        </Reveal>
        <Reveal className="mt-8 text-center">
          <MagneticButton>
            <Link href={SIGN_UP_HREF} className={buttonClasses("primary", "md", "h-11 px-6")}>
              Start free
            </Link>
          </MagneticButton>
          <p className="mt-3 text-xs text-muted">Upgrade to Pro any time from your dashboard.</p>
        </Reveal>
      </CursorSpotlight>
    </Section>
  );
}
