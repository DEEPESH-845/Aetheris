import { Hero } from "@/components/marketing/Hero";
import { HowItWorks } from "@/components/marketing/HowItWorks";
import { Capabilities } from "@/components/marketing/Capabilities";
import { SandboxCta } from "@/components/marketing/SandboxCta";

export default function LandingPage() {
  return (
    <>
      <Hero />
      <HowItWorks />
      <Capabilities />
      <SandboxCta />
    </>
  );
}
