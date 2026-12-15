import { Component, type ErrorInfo, type ReactNode } from "react";

import { initAnalytics, track } from "@/lib/analytics";
import { cn } from "@/lib/cn";
import { crashArea } from "@/lib/crash-area";
import { t } from "@/lib/i18n";
import { SETUP_BODY, SETUP_BUTTON, SETUP_TITLE, SetupPage } from "./onboarding/setup-look";

// React unmounts everything below a root that has no error boundary when a render or an effect throws (react.dev,
// "Catching rendering errors with an error boundary"), which left a page showing only the body's background.
export class PageBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: unknown) {
    return { error: error instanceof Error ? error : new Error(String(error)) };
  }

  componentDidCatch(_error: unknown, info: ErrorInfo) {
    void initAnalytics();
    // The area the failing component came from, from a fixed list (crash-area.ts); never the error's text.
    track("app_load", { stage: "error", component: crashArea(info.componentStack) });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <SetupPage role="alert">
        <h1 className={SETUP_TITLE}>{t("page.broken.title")}</h1>
        <p className={cn(SETUP_BODY, "mt-2")}>{t("page.broken.body")}</p>
        <p className="mt-3 max-w-full break-words text-[12px] text-ink-tertiary">{this.state.error.message}</p>
        <button type="button" className={cn(SETUP_BUTTON, "mt-6")} onClick={() => location.reload()}>
          {t("page.broken.reload")}
        </button>
      </SetupPage>
    );
  }
}
