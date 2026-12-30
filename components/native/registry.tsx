import type { ComponentType } from "react";

import type { Route, SiteConfig } from "../../lib/site-config";

import type { PageContent } from "../../lib/content";

import { HomePage } from "./HomePage";
import { C2paMetadataRemoverPage } from "./C2paMetadataRemoverPage";
import { ContactPage } from "./ContactPage";
import { CookiesPage } from "./CookiesPage";
import { PricingPage } from "./PricingPage";
import { PrivacyPage } from "./PrivacyPage";
import { RefundPage } from "./RefundPage";
import { RemoveAiLabelFromFacebookPostPage } from "./RemoveAiLabelFromFacebookPostPage";
import { RemoveAiLabelFromInstagramPage } from "./RemoveAiLabelFromInstagramPage";
import { RemoveAiLabelFromVideoPage } from "./RemoveAiLabelFromVideoPage";
import { TermsPage } from "./TermsPage";

// AUTO-COMPOSED by the per-route native authoring pass — entries are
// merged per route from each accepted patch; hand edits are overwritten.
// An unregistered route renders the deterministic composition.

export type NativeRouteProps = {
  route: Route;
  content: PageContent;
  config: SiteConfig;
};

export const nativeRoutes: Record<string, ComponentType<NativeRouteProps>> = {
  "/": HomePage,
  "/c2pa-metadata-remover/": C2paMetadataRemoverPage,
  "/contact/": ContactPage,
  "/cookies/": CookiesPage,
  "/pricing/": PricingPage,
  "/privacy/": PrivacyPage,
  "/refund/": RefundPage,
  "/remove-ai-label-from-facebook-post/": RemoveAiLabelFromFacebookPostPage,
  "/remove-ai-label-from-instagram/": RemoveAiLabelFromInstagramPage,
  "/remove-ai-label-from-video/": RemoveAiLabelFromVideoPage,
  "/terms/": TermsPage,
};

