import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { LaunchScreen } from "@/components/launch-screen";
import { DappApprovals } from "@/components/dapp-approvals";
import { OfflineBanner, TestnetBanner } from "@/components/pwa-status";
import { WalletStorageGate } from "@/components/wallet-storage-gate";
import { LockGate } from "@/components/lock-gate";
import { INSTALLED_WEB_ICONS } from "@/lib/themed-icon";
import { Toaster } from "@/components/ui/sonner";
import { GeneralPreferences } from "@/components/general-preferences";
import { handleHapticClick } from "@/lib/haptics";
import { LAUNCH_POSTER_SRC, LAUNCH_VIDEO_SRC } from "@/lib/launch-timing";
import { useAccount } from "@/lib/account";
import { prefetchWalletQueries } from "@/lib/wallet-prefetch";

const PUBLIC_INFO_PATHS = new Set(["/security", "/company", "/privacy", "/terms", "/about", "/changelog"]);

function NotFoundComponent() {
  return (
    <div className="app-safe-screen flex min-h-dvh w-full max-w-full items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="app-safe-screen flex min-h-dvh w-full max-w-full items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          This page didn't load
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Something went wrong on our end. You can try refreshing or head back home.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Try again
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { title: "Orion — Self-Custody HBAR Wallet" },
      { name: "description", content: "Store, send, swap and stake HBAR with keys that stay on your device." },
      { property: "og:title", content: "Orion — Self-Custody HBAR Wallet" },
      { property: "og:description", content: "Store, send, swap and stake HBAR with keys that stay on your device." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:image", content: "https://orion-hedera.app/theme-icons/v74/splash-1024.png" },
      { name: "twitter:image", content: "https://orion-hedera.app/theme-icons/v74/splash-1024.png" },
      { name: "viewport", content: "width=device-width, initial-scale=1, viewport-fit=cover" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "black-translucent" },
      { name: "apple-mobile-web-app-title", content: "Orion" },
      { name: "theme-color", content: "#000000" },
    ],
    links: [
      { rel: "preload", as: "image", href: LAUNCH_POSTER_SRC, fetchPriority: "high" },
      { rel: "preload", as: "video", href: LAUNCH_VIDEO_SRC, type: "video/mp4" },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      { rel: "stylesheet", href: "https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=JetBrains+Mono:wght@400;500&family=Montserrat:wght@400;500;600;700&family=Roboto:wght@100;200;300;400;500&family=Sora:wght@400;500;600&display=swap" },
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: INSTALLED_WEB_ICONS.favicon, type: "image/png" },
      { rel: "apple-touch-icon", href: INSTALLED_WEB_ICONS.apple },
      { rel: "manifest", href: INSTALLED_WEB_ICONS.manifest },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en" style={{ backgroundColor: "#000000" }}>
      <head>
        <style dangerouslySetInnerHTML={{ __html: "html,body{background:#000;color-scheme:dark}" }} />
        <HeadContent />
      </head>
      <body className="min-h-dvh w-full max-w-full bg-background" style={{ backgroundColor: "#000000" }}>
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){var reduce=window.matchMedia("(prefers-reduced-motion: reduce)").matches;var hold=reduce?450:2600;var fade=reduce?150:600;function arm(){document.documentElement.classList.remove("launch-complete");window.clearTimeout(window.__orionLaunchTimer);window.clearTimeout(window.__orionLaunchFade);window.__orionLaunchTimer=window.setTimeout(function(){var splash=document.querySelector(".launch-screen");if(splash)splash.classList.add("launch-leaving");window.__orionLaunchFade=window.setTimeout(function(){document.documentElement.classList.add("launch-complete");},fade);},hold);}arm();window.addEventListener("pageshow",function(e){if(e.persisted)arm();});})();`,
          }}
        />
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  useEffect(() => {
    document.addEventListener("click", handleHapticClick, true);
    return () => document.removeEventListener("click", handleHapticClick, true);
  }, []);
  // Ask the browser never to clear this device's saved account and key on its own.
  useEffect(() => { navigator.storage?.persist?.().catch(() => {}); }, []);
  const { queryClient } = Route.useRouteContext();

  return (
    <QueryClientProvider client={queryClient}>
      <WalletStorageGate>
      <WalletPrefetch />
      <GeneralPreferences />
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <LockGate pathname={pathname}>
        <Outlet />
      </LockGate>

      <Toaster theme="dark" position="top-center" />
      <DappApprovals />
      <TestnetBanner />
      <OfflineBanner />
      </WalletStorageGate>
      {/* Outside the storage gate so the splash never waits for it, in the native app too. */}
      {!PUBLIC_INFO_PATHS.has(pathname) && <LaunchScreen />}
    </QueryClientProvider>
  );
}

function WalletPrefetch() {
  const { id, ready } = useAccount();
  const { queryClient } = Route.useRouteContext();
  useEffect(() => {
    if (!ready || !id) return;
    void prefetchWalletQueries(queryClient, id);
  }, [id, ready, queryClient]);
  return null;
}
