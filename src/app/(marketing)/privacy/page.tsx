import type { Metadata } from "next";
import { LegalPage } from "@/components/marketing/LegalPage";
import { PLAN_LIMITS } from "@/lib/plan-limits";
import { CONTACT_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: "Privacy",
  description: "What Aetheris stores about its users and about the people who connect to a decoy, and for how long.",
};

export default function PrivacyPage() {
  return (
    <LegalPage
      title="Privacy"
      intro="Aetheris handles two kinds of data: details about the people who use the dashboard, and records of the sessions their decoys capture."
      sections={[
        {
          heading: "Account data",
          body: (
            <p>
              We store your name, email address, organization, role and a log of administrative actions with the IP address they came from. Clerk handles sign-in. If you buy a plan, Stripe handles the payment and we never see your card number.
            </p>
          ),
        },
        {
          heading: "Decoy sessions",
          body: (
            <>
              <p>
                A sensor sends us the source IP address, the times, the usernames and passwords that were tried, the commands that were typed, the addresses and hashes of downloaded files, and the paths and user agents of web requests. The files themselves stay on your host.
              </p>
              <p>
                An IP address can be personal data. The customer who runs a sensor decides where it runs and why, and we process its sessions on their behalf. Do not point real users at a decoy: whatever they type is recorded.
              </p>
            </>
          ),
        },
        {
          heading: "How long we keep it",
          body: (
            <p>
              Sessions are deleted {PLAN_LIMITS.FREE.retentionDays} days after they start on the Free plan, {PLAN_LIMITS.STARTER.retentionDays} on Starter, {PLAN_LIMITS.PRO.retentionDays} on Pro and {PLAN_LIMITS.BUSINESS.retentionDays} on Business. Removing a sensor deletes its sessions immediately. Enterprise retention is agreed per customer.
            </p>
          ),
        },
        {
          heading: "Who else handles it",
          body: <p>Vercel hosts the application, Neon hosts the database, Clerk runs sign-in, Resend delivers email and Stripe takes payments. If you add a Slack webhook, alerts with the source IP address and sensor name go to your Slack workspace. We do not sell data or use it for advertising.</p>,
        },
        {
          heading: "Cookies",
          body: <p>We only set the cookies that sign-in needs. There is no analytics or advertising tracking.</p>,
        },
        {
          heading: "Your choices",
          body: (
            <p>
              To see, correct or delete your data, <a href={CONTACT_URL} rel="noreferrer" target="_blank">contact us</a>.
            </p>
          ),
        },
      ]}
    />
  );
}
