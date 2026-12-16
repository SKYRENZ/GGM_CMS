"use client";

import * as React from "react";
import { Toaster } from "sonner";

const DESKTOP_MEDIA_QUERY = "(min-width: 768px)";

function subscribeDesktop(onStoreChange: () => void) {
  const mql = window.matchMedia(DESKTOP_MEDIA_QUERY);
  mql.addEventListener("change", onStoreChange);
  return () => mql.removeEventListener("change", onStoreChange);
}

function getDesktopSnapshot() {
  return window.matchMedia(DESKTOP_MEDIA_QUERY).matches;
}

function getDesktopServerSnapshot() {
  return true;
}

/**
 * Renders the Sonner Toaster at bottom-right on desktop/laptop (>= 768px)
 * so notifications do not overlap top-right Tutorial/Preview banners or drawers,
 * while keeping top-right on mobile screens.
 */
export function ResponsiveToaster() {
  const isDesktop = React.useSyncExternalStore(
    subscribeDesktop,
    getDesktopSnapshot,
    getDesktopServerSnapshot
  );

  return (
    <Toaster
      richColors
      position={isDesktop ? "bottom-right" : "top-right"}
      closeButton
    />
  );
}
