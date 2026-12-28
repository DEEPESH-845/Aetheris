import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { CONTACT_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Terms",
  description: "The rules for using Aetheris and running its decoy sensors.",
};

export default function TermsPage() {
  return (
    <LegalPage
      title="Terms"
      intro="By using Aetheris you agree to these terms. If you use it for a company, you confirm that you may accept them on its behalf."
      sections={[
        {
          heading: "Running a sensor",
          body: (
            <>
              <p>Only run a sensor on hosts and networks you own or have written permission to use. You are responsible for following the laws that apply to you, including those on monitoring and personal data.</p>
              <p>A decoy attracts attackers on purpose. Keep it on a host that holds nothing you care about, separate from your production network, and keep it up to date.</p>
            </>
          ),
        },
        {
          heading: "Acceptable use",
          body: <p>Do not use Aetheris to attack others, to collect credentials from people who believe they are using a real service, or to disrupt the service for other customers.</p>,
        },
        {
          heading: "What Aetheris does not do",
          body: <p>Aetheris records and reports activity on your decoys. It does not block attacks and does not replace your other security controls. A quiet decoy does not prove that your network is safe.</p>,
        },
        {
          heading: "Plans and payment",
          body: <p>Paid plans renew each billing period until you cancel. You can cancel at any time in the billing portal, and the plan then runs to the end of the period you paid for. When a sensor reaches its daily event limit, further events that day are not stored.</p>,
        },
        {
          heading: "Warranty and liability",
          body: <p>The service is provided as is, without warranties. To the extent the law allows, our total liability is limited to what you paid for the service in the twelve months before the claim.</p>,
        },
        {
          heading: "Changes and contact",
          body: (
            <p>
              We may update these terms and will change the date above when we do. For questions, <a href={CONTACT_URL} rel="noreferrer" target="_blank">contact us</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
