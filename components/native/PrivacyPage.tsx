import { LegalDoc } from "@/components/site/LegalDoc";
import type { PageContent } from "@/lib/content";
import type { SiteConfig } from "@/lib/site-config";

export function PrivacyPage({
  content,
  config,
}: {
  content: PageContent;
  config: SiteConfig;
}) {
  return <LegalDoc path="/privacy/" content={content} config={config} />;
}
