import type { TutorialStep, TourId } from "@/lib/tutorials/tutorial-registry";
import type { QaCheckCategory } from "@/components/tutorials/tutorial-qa-modal";

export interface TrainingGuardIssue {
  category: QaCheckCategory;
  severity: "warn" | "fail";
  message: string;
}

/**
 * Applies centralized Training Mode lockdown:
 * - Locks body & documentElement scrolling
 * - Marks sidebar navigation items as disabled/non-interactive
 */
export function applyTrainingScrollLock(): () => void {
  if (typeof document === "undefined") return () => {};
  const prevBodyOverflow = document.body.style.overflow;
  const prevHtmlOverflow = document.documentElement.style.overflow;
  document.body.style.overflow = "hidden";
  document.documentElement.style.overflow = "hidden";
  document.body.dataset.trainingMode = "true";

  return () => {
    document.body.dataset.trainingMode = "false";
    document.body.style.overflow = prevBodyOverflow;
    document.documentElement.style.overflow = prevHtmlOverflow;
  };
}

/**
 * Validates all Training Guard invariants for a given tutorial step in the live DOM:
 * - Navigation blocked
 * - Scroll locked
 * - Target mounted, visible, not covered, and clickable
 * - Wrong actions disabled outside spotlight
 * - Mobile / viewport bounds safe
 */
export function validateTrainingStepDom(params: {
  tourId: TourId;
  tourTitle: string;
  step: TutorialStep;
  openedDialogForQa?: boolean;
}): TrainingGuardIssue[] {
  const { tourId, tourTitle, step, openedDialogForQa = false } = params;
  const issues: TrainingGuardIssue[] = [];
  const isStrict = tourId !== "onboarding";

  const cardEl = document.querySelector(
    "[data-tutorial-card]"
  ) as HTMLElement | null;
  const cardRect = cardEl?.getBoundingClientRect() ?? null;

  // 1. Viewport bounds & mobile layout checks
  if (cardRect) {
    if (
      cardRect.left < 0 ||
      cardRect.top < 0 ||
      cardRect.right > window.innerWidth + 2 ||
      cardRect.bottom > window.innerHeight + 2
    ) {
      issues.push({
        category: "off_screen",
        severity: "fail",
        message: "Tutorial card extends outside the viewport bounds.",
      });
    }
    if (
      window.innerWidth < 768 &&
      cardRect.height > window.innerHeight * 0.82
    ) {
      issues.push({
        category: "mobile_layout",
        severity: "warn",
        message: "Mobile tutorial sheet exceeds 80vh height.",
      });
    }
  }

  if (document.documentElement.scrollWidth > window.innerWidth + 2) {
    issues.push({
      category: "mobile_layout",
      severity: "fail",
      message: "Horizontal page overflow detected during tutorial step.",
    });
  }

  // 2. Scroll lock check in Strict Training Mode
  if (isStrict) {
    const bodyOverflow = window.getComputedStyle(document.body).overflow;
    if (bodyOverflow !== "hidden") {
      issues.push({
        category: "scroll_locked",
        severity: "fail",
        message: `Body scroll is not locked (overflow: "${bodyOverflow}") during ${tourTitle}.`,
      });
    }

    // 3. App Sidebar Navigation lock check
    const navItems = Array.from(
      document.querySelectorAll(
        'aside nav[aria-label="Main Navigation"] a[href], aside nav[aria-label="Main Navigation"] button'
      )
    ) as HTMLElement[];
    const unlockedNav = navItems.filter((navEl) => {
      const style = window.getComputedStyle(navEl);
      const isDisabledAttr =
        navEl.getAttribute("aria-disabled") === "true" ||
        (navEl as HTMLButtonElement).disabled;
      return !isDisabledAttr && style.pointerEvents !== "none";
    });
    if (unlockedNav.length > 0) {
      const names = unlockedNav
        .map((el) => el.textContent?.trim() || el.tagName.toLowerCase())
        .slice(0, 4)
        .join(", ");
      issues.push({
        category: "navigation_locked",
        severity: "fail",
        message: `${unlockedNav.length} sidebar navigation button(s) remained unlocked (${names}).`,
      });
    }
  }

  // 4. Target validation (mounted, visible, not covered, clickable)
  if (step.targetId) {
    const targetEl = document.querySelector(
      `[data-tour="${step.targetId}"]`
    ) as HTMLElement | null;

    if (!targetEl) {
      const isDynamicMarkBtn =
        step.targetId === "att-mark-present" &&
        Boolean(document.querySelector('[data-tour="att-search-input"]'));
      if (!isDynamicMarkBtn) {
        issues.push({
          category: "hidden_control",
          severity: "fail",
          message: `Target [data-tour="${step.targetId}"] not mounted on screen.`,
        });
      }
    } else {
      const tRect = targetEl.getBoundingClientRect();
      const style = window.getComputedStyle(targetEl);
      if (
        tRect.width === 0 ||
        tRect.height === 0 ||
        style.display === "none" ||
        style.visibility === "hidden"
      ) {
        issues.push({
          category: "hidden_control",
          severity: "fail",
          message: `Target [data-tour="${step.targetId}"] is hidden or has zero size.`,
        });
      } else {
        const cx = Math.min(
          window.innerWidth - 2,
          Math.max(2, tRect.left + tRect.width / 2)
        );
        const cy = Math.min(
          window.innerHeight - 2,
          Math.max(2, tRect.top + tRect.height / 2)
        );
        const topHit = document.elementFromPoint(cx, cy);
        if (topHit && topHit.closest("[data-tutorial-card]") && cardRect) {
          issues.push({
            category: "overlapping_ui",
            severity: "fail",
            message: "Tutorial card overlaps the highlighted target.",
          });
        } else if (
          topHit &&
          topHit !== targetEl &&
          !targetEl.contains(topHit) &&
          !topHit.contains(targetEl)
        ) {
          issues.push({
            category: "blocked_action",
            severity: "warn",
            message: `Target center hit by ${topHit.tagName.toLowerCase()} instead of target.`,
          });
        }

        // 5. Wrong actions disabled check (controls outside spotlight in Strict Training Mode)
        if (isStrict && !openedDialogForQa) {
          const pageButtons = Array.from(
            document.querySelectorAll("main button, main a[href]")
          ) as HTMLElement[];
          const exposedRestricted: string[] = [];
          for (const btn of pageButtons) {
            if (
              btn.closest("[data-tutorial-card]") ||
              targetEl === btn ||
              targetEl.contains(btn)
            ) {
              continue;
            }
            const r = btn.getBoundingClientRect();
            if (
              r.width === 0 ||
              r.height === 0 ||
              r.bottom < 0 ||
              r.top > window.innerHeight ||
              r.right < 0 ||
              r.left > window.innerWidth
            ) {
              continue;
            }
            const bx = Math.min(
              window.innerWidth - 2,
              Math.max(2, r.left + r.width / 2)
            );
            const by = Math.min(
              window.innerHeight - 2,
              Math.max(2, r.top + r.height / 2)
            );
            const hit = document.elementFromPoint(bx, by);
            if (hit && (hit === btn || btn.contains(hit))) {
              const label =
                btn.getAttribute("aria-label") ||
                btn.textContent?.trim() ||
                btn.tagName.toLowerCase();
              exposedRestricted.push(label.slice(0, 28));
              if (exposedRestricted.length >= 3) break;
            }
          }
          if (exposedRestricted.length > 0) {
            issues.push({
              category: "restricted_buttons",
              severity: "warn",
              message: `Unrelated module controls clickable outside spotlight: ${exposedRestricted.join(", ")}.`,
            });
          }
        }
      }
    }
  }

  return issues;
}
