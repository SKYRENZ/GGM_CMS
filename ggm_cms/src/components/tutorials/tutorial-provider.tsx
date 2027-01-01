"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  CheckCircle2,
  ClipboardCheck,
  Compass,
  FlaskConical,
  MousePointerClick,
  RotateCcw,
  Sparkles,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  TUTORIAL_ACTION_EVENT,
  TUTORIAL_REGISTRY,
  type TourId,
} from "@/lib/tutorials/tutorial-registry";
import type {
  TutorialQaReport,
  TutorialQaStepResult,
} from "@/components/tutorials/tutorial-qa-modal";

const TutorialQaModal = dynamic(
  () =>
    import("@/components/tutorials/tutorial-qa-modal").then(
      (m) => m.TutorialQaModal
    ),
  { ssr: false }
);
import {
  applyTrainingScrollLock,
  validateTrainingStepDom,
} from "@/lib/tutorials/training-guard";
import {
  CERTIFICATION_LABELS,
  buildSandboxActionStepRecord,
  buildSandboxAttendanceRecord,
  buildSandboxMonthlySummary,
  buildSandboxPerson,
  createSandboxActionSteps,
  createSandboxAttendanceEvents,
  createSandboxAttendanceSubjects,
  createSandboxGatheringPeople,
  createSandboxPeople,
} from "@/lib/tutorials/tutorial-sandbox";
import type {
  AttendanceEvent,
  AttendanceRecord,
  CheckInMethod,
  UnifiedAttendanceSubject,
} from "@/types/attendance";
import type {
  ActionStep,
  CreatePersonInput,
  CrossZone,
  CrossZoneMonthlySummary,
  GatheringPersonRow,
  Person,
  PersonActionStep,
  SaveMonthlySummaryInput,
  UpdatePersonInput,
} from "@/types/people";

interface TutorialStorageState {
  completedSteps: Partial<Record<TourId, string[]>>;
  onboardingDismissed: boolean;
}

const DEFAULT_STORAGE_STATE: TutorialStorageState = {
  completedSteps: {},
  onboardingDismissed: false,
};

interface SpotlightRect {
  top: number;
  left: number;
  width: number;
  height: number;
}

interface TutorialContextValue {
  activeTourId: TourId | null;
  activeStepIndex: number;
  isSandboxMode: boolean;
  startTour: (tourId: TourId) => void;
  stopTour: () => void;
  resetTour: (tourId: TourId) => void;
  getTourProgress: (tourId: TourId) => {
    completed: number;
    total: number;
    isComplete: boolean;
    label: string;
  };
  certifications: Array<{ tourId: TourId; label: string }>;
  sandboxPeople: Person[];
  addSandboxPerson: (input: CreatePersonInput, fallbackZone?: CrossZone) => Person;
  updateSandboxPerson: (id: string, input: UpdatePersonInput) => Person | null;
  sandboxActionSteps: Record<string, PersonActionStep[]>;
  addSandboxActionStep: (
    personId: string,
    step: ActionStep,
    date: string,
    remarks?: string
  ) => PersonActionStep;
  sandboxMonthlySummaries: CrossZoneMonthlySummary[];
  saveSandboxMonthlySummary: (
    input: SaveMonthlySummaryInput
  ) => CrossZoneMonthlySummary;
  sandboxEvents: AttendanceEvent[];
  sandboxSubjects: UnifiedAttendanceSubject[];
  sandboxRecords: Record<string, AttendanceRecord[]>;
  markSandboxPresent: (
    eventId: string,
    subject: UnifiedAttendanceSubject,
    method?: CheckInMethod,
    qrToken?: string | null
  ) => AttendanceRecord;
  removeSandboxCheckIn: (eventId: string, recordId: string) => void;
  finishSandboxEvent: (eventId: string) => void;
  addSandboxSpecialEvent: (event: AttendanceEvent) => void;
  sandboxGatheringPeople: GatheringPersonRow[];
  addSandboxGatheringPerson: (person: Person) => void;
}

const TutorialContext = React.createContext<TutorialContextValue | null>(null);

export function useTutorial(): TutorialContextValue {
  const ctx = React.useContext(TutorialContext);
  if (!ctx) {
    return {
      activeTourId: null,
      activeStepIndex: 0,
      isSandboxMode: false,
      startTour: () => {},
      stopTour: () => {},
      resetTour: () => {},
      getTourProgress: (tourId) => {
        const total = TUTORIAL_REGISTRY[tourId].steps.length;
        return {
          completed: 0,
          total,
          isComplete: false,
          label: `0/${total} Completed`,
        };
      },
      certifications: [],
      sandboxPeople: [],
      addSandboxPerson: (input, fallbackZone) =>
        buildSandboxPerson(input, fallbackZone),
      updateSandboxPerson: () => null,
      sandboxActionSteps: {},
      addSandboxActionStep: (personId, step, date, remarks) =>
        buildSandboxActionStepRecord(personId, step, date, remarks),
      sandboxMonthlySummaries: [],
      saveSandboxMonthlySummary: (input) => buildSandboxMonthlySummary(input),
      sandboxEvents: [],
      sandboxSubjects: [],
      sandboxRecords: {},
      markSandboxPresent: (eventId, subject, method, qrToken) =>
        buildSandboxAttendanceRecord(eventId, subject, method, qrToken),
      removeSandboxCheckIn: () => {},
      finishSandboxEvent: () => {},
      addSandboxSpecialEvent: () => {},
      sandboxGatheringPeople: [],
      addSandboxGatheringPerson: () => {},
    };
  }
  return ctx;
}

interface TutorialProviderProps {
  userId: string;
  userRole?: string | null;
  children: React.ReactNode;
}

export function TutorialProvider({
  userId,
  userRole,
  children,
}: TutorialProviderProps) {
  const isAdmin = userRole === "admin";
  const router = useRouter();
  const pathname = usePathname();
  const storageKey = `ggm:tutorials:${userId}`;

  const [storageState, setStorageState] = React.useState<TutorialStorageState>(
    DEFAULT_STORAGE_STATE
  );
  const [hydrated, setHydrated] = React.useState(false);
  const [activeTourId, setActiveTourId] = React.useState<TourId | null>(null);
  const [activeStepIndex, setActiveStepIndex] = React.useState(0);
  const [returnTarget, setReturnTarget] = React.useState<{
    tourId: TourId;
    stepIndex: number;
  } | null>(null);
  const [targetRect, setTargetRect] = React.useState<SpotlightRect | null>(
    null
  );
  const [openOverlayRect, setOpenOverlayRect] =
    React.useState<SpotlightRect | null>(null);
  const [hasOpenOverlay, setHasOpenOverlay] = React.useState(false);
  const [activeTabLabel, setActiveTabLabel] = React.useState<string | null>(
    null
  );
  const [hintStage, setHintStage] = React.useState<0 | 1 | 2>(0);
  const [completedModuleId, setCompletedModuleId] =
    React.useState<TourId | null>(null);
  const [pendingExitRoute, setPendingExitRoute] = React.useState<string | null>(
    null
  );

  // Tutorial QA Mode state
  const [qaModalOpen, setQaModalOpen] = React.useState(false);
  const [isRunningQa, setIsRunningQa] = React.useState(false);
  const [qaProgressLabel, setQaProgressLabel] = React.useState("");
  const [qaReport, setQaReport] = React.useState<TutorialQaReport | null>(null);

  // Sandbox session state (never touches production database)
  const [sandboxPeople, setSandboxPeople] = React.useState<Person[]>(() =>
    createSandboxPeople()
  );
  const [sandboxActionSteps, setSandboxActionSteps] = React.useState<
    Record<string, PersonActionStep[]>
  >(() => createSandboxActionSteps());
  const [sandboxMonthlySummaries, setSandboxMonthlySummaries] = React.useState<
    CrossZoneMonthlySummary[]
  >([]);
  const [sandboxEvents, setSandboxEvents] = React.useState<AttendanceEvent[]>(
    () => createSandboxAttendanceEvents()
  );
  const [sandboxRecords, setSandboxRecords] = React.useState<
    Record<string, AttendanceRecord[]>
  >({});
  const [sandboxGatheringPeople, setSandboxGatheringPeople] = React.useState<
    GatheringPersonRow[]
  >(() => createSandboxGatheringPeople());

  const resetSandboxState = React.useCallback(() => {
    setSandboxPeople(createSandboxPeople());
    setSandboxActionSteps(createSandboxActionSteps());
    setSandboxMonthlySummaries([]);
    setSandboxEvents(createSandboxAttendanceEvents());
    setSandboxRecords({});
    setSandboxGatheringPeople(createSandboxGatheringPeople());
  }, []);
  const [viewport, setViewport] = React.useState<{ w: number; h: number }>({
    w: 1280,
    h: 800,
  });
  const popoverRef = React.useRef<HTMLDivElement | null>(null);
  const [popoverHeight, setPopoverHeight] = React.useState(340);

  // Measure actual rendered tooltip height so clamping never clips the card
  React.useEffect(() => {
    const el = popoverRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const h = entries[0]?.contentRect.height;
      if (h && h > 0) {
        setPopoverHeight(Math.ceil(h) + 32);
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [activeTourId, activeStepIndex, targetRect]);

  // Hydrate progress from localStorage asynchronously
  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = window.localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<TutorialStorageState>;
          setStorageState({
            completedSteps: parsed.completedSteps ?? {},
            onboardingDismissed: Boolean(parsed.onboardingDismissed),
          });
        }
      } catch {
        // Ignore malformed localStorage
      } finally {
        setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const persistState = React.useCallback(
    (updater: (prev: TutorialStorageState) => TutorialStorageState) => {
      setStorageState((prev) => {
        const next = updater(prev);
        try {
          window.localStorage.setItem(storageKey, JSON.stringify(next));
        } catch {
          // Ignore storage quota errors
        }
        return next;
      });
    },
    [storageKey]
  );

  const getTourProgress = React.useCallback(
    (tourId: TourId) => {
      const total = TUTORIAL_REGISTRY[tourId].steps.length;
      const done = (storageState.completedSteps[tourId] ?? []).length;
      const completed = Math.min(done, total);
      return {
        completed,
        total,
        isComplete: completed >= total,
        label: `${completed}/${total} Completed`,
      };
    },
    [storageState.completedSteps]
  );

  const markStepCompleted = React.useCallback(
    (tourId: TourId, stepId: string) => {
      persistState((prev) => {
        const current = prev.completedSteps[tourId] ?? [];
        if (current.includes(stepId)) return prev;
        return {
          ...prev,
          completedSteps: {
            ...prev.completedSteps,
            [tourId]: [...current, stepId],
          },
        };
      });
    },
    [persistState]
  );

  const startTour = React.useCallback(
    (tourId: TourId) => {
      const tour = TUTORIAL_REGISTRY[tourId];
      resetSandboxState();
      setReturnTarget(null);
      setActiveTourId(tourId);
      setActiveStepIndex(0);
      const firstRoute = tour.steps[0]?.route;
      if (firstRoute && pathname !== firstRoute) {
        router.push(firstRoute);
      }
    },
    [pathname, resetSandboxState, router]
  );

  const stopTour = React.useCallback(() => {
    if (activeTourId === "onboarding") {
      persistState((prev) => ({ ...prev, onboardingDismissed: true }));
    }
    resetSandboxState();
    setReturnTarget(null);
    setActiveTourId(null);
    setActiveStepIndex(0);
    setTargetRect(null);
  }, [activeTourId, persistState, resetSandboxState]);

  const branchToModule = React.useCallback(
    (moduleTourId: TourId, stepIndex = 0) => {
      if (activeTourId === "onboarding") {
        setReturnTarget({ tourId: "onboarding", stepIndex: activeStepIndex });
      }
      const modTour = TUTORIAL_REGISTRY[moduleTourId];
      const clampedIdx = Math.max(
        0,
        Math.min(stepIndex, modTour.steps.length - 1)
      );
      setActiveTourId(moduleTourId);
      setActiveStepIndex(clampedIdx);
      const targetRoute = modTour.steps[clampedIdx]?.route ?? modTour.steps[0]?.route;
      if (targetRoute && pathname !== targetRoute) {
        router.push(targetRoute);
      }
    },
    [activeStepIndex, activeTourId, pathname, router]
  );

  const returnFromModule = React.useCallback(
    (advanceMainTour = false) => {
      if (!returnTarget) {
        setActiveTourId(null);
        setActiveStepIndex(0);
        setTargetRect(null);
        return;
      }
      const parentTour = TUTORIAL_REGISTRY[returnTarget.tourId];
      const nextIdx = advanceMainTour
        ? returnTarget.stepIndex + 1
        : returnTarget.stepIndex;

      if (advanceMainTour) {
        const prevStep = parentTour.steps[returnTarget.stepIndex];
        if (prevStep) {
          markStepCompleted(returnTarget.tourId, prevStep.id);
        }
      }

      if (nextIdx >= parentTour.steps.length) {
        if (returnTarget.tourId === "onboarding") {
          persistState((prev) => ({ ...prev, onboardingDismissed: true }));
        }
        toast.success(
          `${parentTour.title}: ${parentTour.steps.length}/${parentTour.steps.length} Completed!`
        );
        setReturnTarget(null);
        setActiveTourId(null);
        setActiveStepIndex(0);
        setTargetRect(null);
        resetSandboxState();
        return;
      }

      const targetStep = parentTour.steps[nextIdx];
      setActiveTourId(returnTarget.tourId);
      setActiveStepIndex(nextIdx);
      setReturnTarget(null);
      if (targetStep?.route && pathname !== targetStep.route) {
        router.push(targetStep.route);
      }
    },
    [markStepCompleted, pathname, persistState, returnTarget, router]
  );

  const resetTour = React.useCallback(
    (tourId: TourId) => {
      persistState((prev) => ({
        ...prev,
        completedSteps: {
          ...prev.completedSteps,
          [tourId]: [],
        },
      }));
      resetSandboxState();
      setActiveTourId(tourId);
      setActiveStepIndex(0);
    },
    [persistState, resetSandboxState]
  );

  const activeTour = activeTourId ? TUTORIAL_REGISTRY[activeTourId] : null;
  const currentStep = activeTour?.steps[activeStepIndex] ?? null;

  // Spotlight tracking: auto-scroll target into view and lock dimmed backdrop around it
  React.useEffect(() => {
    if (!activeTourId || !currentStep) {
      void Promise.resolve().then(() => {
        setTargetRect(null);
        setOpenOverlayRect(null);
        setHasOpenOverlay(false);
      });
      return;
    }

    const selector = currentStep.targetId
      ? `[data-tour="${currentStep.targetId}"]`
      : null;
    let scrolledThisStep = false;

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });

      const selectedTab = document.querySelector(
        '[role="tab"][aria-selected="true"]'
      );
      setActiveTabLabel(selectedTab?.textContent?.trim() ?? null);

      // Detect any open app dialog or Radix dropdown/popover so tutorial never blocks or dims it
      const appDialog = document.querySelector(
        '[role="dialog"]:not([data-tutorial-card])'
      ) as HTMLElement | null;
      const appPopper = document.querySelector(
        "[data-radix-popper-content-wrapper]"
      ) as HTMLElement | null;
      const activeOverlay = appDialog ?? appPopper;

      if (activeOverlay) {
        const dRect = activeOverlay.getBoundingClientRect();
        setHasOpenOverlay(true);
        setOpenOverlayRect(
          dRect.width > 0 && dRect.height > 0
            ? {
                top: dRect.top,
                left: dRect.left,
                width: dRect.width,
                height: dRect.height,
              }
            : null
        );
      } else {
        setHasOpenOverlay(false);
        setOpenOverlayRect(null);
      }

      if (!selector) {
        setTargetRect(null);
        return;
      }

      const primaryEl = document.querySelector(selector) as HTMLElement | null;
      const fallbackEl = currentStep.fallbackTargetId
        ? (document.querySelector(
            `[data-tour="${currentStep.fallbackTargetId}"]`
          ) as HTMLElement | null)
        : null;
      const el = primaryEl ?? fallbackEl;
      if (!el) {
        setTargetRect(null);
        return;
      }
      if (!scrolledThisStep && !activeOverlay) {
        scrolledThisStep = true;
        el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
      }
      const rect = el.getBoundingClientRect();
      if (rect.width === 0 && rect.height === 0) {
        setTargetRect(null);
        return;
      }
      const pad = 6;
      const top = Math.max(0, rect.top - pad);
      const left = Math.max(0, rect.left - pad);
      const right = Math.min(window.innerWidth, rect.right + pad);
      const bottom = Math.min(window.innerHeight, rect.bottom + pad);
      setTargetRect({
        top,
        left,
        width: Math.max(0, right - left),
        height: Math.max(0, bottom - top),
      });
    };

    const raf = requestAnimationFrame(measure);
    const timer = window.setTimeout(measure, 250);
    const smoothScrollTimer = window.setTimeout(measure, 480);

    const observer = new MutationObserver(measure);
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
    });

    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);

    return () => {
      cancelAnimationFrame(raf);
      window.clearTimeout(timer);
      window.clearTimeout(smoothScrollTimer);
      observer.disconnect();
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [activeTourId, currentStep, pathname]);

  // Progressive hints: gentle nudge after 4.5s, stronger highlight after 9.5s
  React.useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (active) setHintStage(0);
    });
    if (!activeTourId) {
      return () => {
        active = false;
      };
    }
    const t1 = window.setTimeout(() => {
      if (active) setHintStage(1);
    }, 4500);
    const t2 = window.setTimeout(() => {
      if (active) setHintStage(2);
    }, 9500);
    return () => {
      active = false;
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, [activeTourId, activeStepIndex]);

  // Listen for real user actions inside modules to advance interactive steps
  React.useEffect(() => {
    const handler = (e: Event) => {
      const custom = e as CustomEvent<{ action: string }>;
      const action = custom.detail?.action;
      if (!action || !activeTourId) return;

      const tour = TUTORIAL_REGISTRY[activeTourId];
      const step = tour.steps[activeStepIndex];
      if (!step) return;

      if (step.requiredAction === action) {
        markStepCompleted(activeTourId, step.id);
        if (activeStepIndex + 1 < tour.steps.length) {
          setActiveStepIndex((idx) => idx + 1);
          toast.success(`Completed: ${step.title}`);
        } else {
          toast.success(
            `${tour.title}: ${tour.steps.length}/${tour.steps.length} Completed!`
          );
          if (activeTourId !== "onboarding") {
            setCompletedModuleId(activeTourId);
            return;
          }
          persistState((prev) => ({ ...prev, onboardingDismissed: true }));
          resetSandboxState();
          setActiveTourId(null);
          setActiveStepIndex(0);
          setTargetRect(null);
        }
      }
    };

    window.addEventListener(TUTORIAL_ACTION_EVENT, handler);
    return () => window.removeEventListener(TUTORIAL_ACTION_EVENT, handler);
  }, [
    activeTourId,
    activeStepIndex,
    markStepCompleted,
    persistState,
    returnFromModule,
    returnTarget,
  ]);

  const activeProgress = activeTourId ? getTourProgress(activeTourId) : null;
  const onboardingProgress = getTourProgress("onboarding");
  const moduleTrainingProgress = React.useMemo(() => {
    const moduleIds: Array<Exclude<TourId, "onboarding">> = [
      "cross_zones",
      "church_levels",
      "attendance",
      "reports",
    ];
    let completed = 0;
    let total = 0;
    for (const id of moduleIds) {
      const p = getTourProgress(id);
      completed += p.completed;
      total += p.total;
    }
    return {
      completed,
      total,
      label: `${completed}/${total}`,
    };
  }, [getTourProgress]);

  const showFirstLoginPrompt =
    hydrated &&
    !activeTourId &&
    !storageState.onboardingDismissed &&
    onboardingProgress.completed === 0;

  const handleContinueIntro = () => {
    if (!activeTour || !currentStep || !activeTourId) return;
    if (currentStep.requiredAction) return; // Action-gated steps cannot be skipped with Next
    markStepCompleted(activeTourId, currentStep.id);
    if (activeStepIndex + 1 < activeTour.steps.length) {
      const nextStep = activeTour.steps[activeStepIndex + 1]!;
      setActiveStepIndex(activeStepIndex + 1);
      if (nextStep.route && pathname !== nextStep.route) {
        router.push(nextStep.route);
      }
    } else {
      toast.success(
        `${activeTour.title}: ${activeTour.steps.length}/${activeTour.steps.length} Completed!`
      );
      if (activeTourId !== "onboarding") {
        setCompletedModuleId(activeTourId);
        return;
      }
      persistState((prev) => ({ ...prev, onboardingDismissed: true }));
      resetSandboxState();
      setActiveTourId(null);
      setActiveStepIndex(0);
      setTargetRect(null);
    }
  };

  const handlePrevStep = () => {
    if (!activeTour || activeStepIndex <= 0) return;
    const prevStep = activeTour.steps[activeStepIndex - 1]!;
    setActiveStepIndex(activeStepIndex - 1);
    if (prevStep.route && pathname !== prevStep.route) {
      router.push(prevStep.route);
    }
  };

  const isMobileViewport = viewport.w < 768;

  // Compute smart anchored position for the tooltip card relative to targetRect (or non-overlapping corner when a modal is open)
  const popoverStyle = React.useMemo<
    React.CSSProperties & { arrowSide?: "top" | "bottom" | "left" | "right" }
  >(() => {
    if (isMobileViewport) {
      return {};
    }

    const margin = 16;
    const cardW = Math.min(360, viewport.w - margin * 2);
    const maxCardH = Math.min(
      Math.round(viewport.h * 0.7),
      viewport.h - margin * 2
    );
    const effectiveH = Math.min(popoverHeight, maxCardH);

    // If an app modal/dropdown is open, dock the tutorial card to the corner with least overlap
    if (openOverlayRect) {
      const candidates = [
        { top: viewport.h - effectiveH - margin, left: viewport.w - cardW - margin },
        { top: viewport.h - effectiveH - margin, left: margin },
        { top: 56, left: viewport.w - cardW - margin },
        { top: 56, left: margin },
      ];
      let best = candidates[0]!;
      let minOverlap = Infinity;
      for (const cand of candidates) {
        const xOverlap = Math.max(
          0,
          Math.min(cand.left + cardW, openOverlayRect.left + openOverlayRect.width) -
            Math.max(cand.left, openOverlayRect.left)
        );
        const yOverlap = Math.max(
          0,
          Math.min(cand.top + effectiveH, openOverlayRect.top + openOverlayRect.height) -
            Math.max(cand.top, openOverlayRect.top)
        );
        const area = xOverlap * yOverlap;
        if (area < minOverlap) {
          minOverlap = area;
          best = cand;
        }
      }
      return {
        position: "fixed",
        top: Math.max(margin, best.top),
        left: Math.max(margin, best.left),
        width: cardW,
        maxHeight: maxCardH,
      };
    }

    if (!targetRect) {
      return {};
    }

    const gap = 14;

    const spaceRight = viewport.w - (targetRect.left + targetRect.width) - margin - gap;
    const spaceLeft = targetRect.left - margin - gap;
    const spaceBelow = viewport.h - (targetRect.top + targetRect.height) - margin - gap;
    const spaceAbove = targetRect.top - margin - gap;

    const isSidebarTarget = targetRect.left < 280 && targetRect.width < 320;
    const isTopTarget = targetRect.top < 140;
    const isBottomTarget = targetRect.top + targetRect.height > viewport.h - 180;

    type Placement = "right" | "left" | "bottom" | "top";
    let placement: Placement;

    if (isSidebarTarget && spaceRight >= cardW) {
      placement = "right";
    } else if (isTopTarget && spaceBelow >= effectiveH) {
      placement = "bottom";
    } else if (isBottomTarget && spaceAbove >= effectiveH) {
      placement = "top";
    } else if (spaceBelow >= effectiveH) {
      placement = "bottom";
    } else if (spaceAbove >= effectiveH) {
      placement = "top";
    } else if (spaceRight >= cardW) {
      placement = "right";
    } else if (spaceLeft >= cardW) {
      placement = "left";
    } else {
      const scores: Array<{ side: Placement; ratio: number }> = [
        { side: "right", ratio: spaceRight / cardW },
        { side: "left", ratio: spaceLeft / cardW },
        { side: "bottom", ratio: spaceBelow / Math.max(effectiveH, 1) },
        { side: "top", ratio: spaceAbove / Math.max(effectiveH, 1) },
      ];
      scores.sort((a, b) => b.ratio - a.ratio);
      placement = scores[0]!.side;
    }

    let effectiveCardW = cardW;
    if (placement === "left" && spaceLeft < cardW && spaceLeft >= 240) {
      effectiveCardW = Math.max(240, Math.floor(spaceLeft));
    } else if (placement === "right" && spaceRight < cardW && spaceRight >= 240) {
      effectiveCardW = Math.max(240, Math.floor(spaceRight));
    }

    let rawLeft = 0;
    let rawTop = 0;
    let arrowSide: "top" | "bottom" | "left" | "right" = "top";

    if (placement === "right") {
      rawLeft = targetRect.left + targetRect.width + gap;
      rawTop = targetRect.top + targetRect.height / 2 - effectiveH / 2;
      arrowSide = "left";
    } else if (placement === "left") {
      rawLeft = targetRect.left - effectiveCardW - gap;
      rawTop = targetRect.top + targetRect.height / 2 - effectiveH / 2;
      arrowSide = "right";
    } else if (placement === "bottom") {
      rawLeft = targetRect.left + targetRect.width / 2 - effectiveCardW / 2;
      rawTop = targetRect.top + targetRect.height + gap;
      arrowSide = "top";
    } else {
      rawLeft = targetRect.left + targetRect.width / 2 - effectiveCardW / 2;
      rawTop = targetRect.top - effectiveH - gap;
      arrowSide = "bottom";
    }

    const clampedLeft = Math.max(
      margin,
      Math.min(viewport.w - effectiveCardW - margin, rawLeft)
    );
    const clampedTop = Math.max(
      margin,
      Math.min(viewport.h - effectiveH - margin, rawTop)
    );

    return {
      position: "fixed",
      top: clampedTop,
      left: clampedLeft,
      width: effectiveCardW,
      maxHeight: maxCardH,
      arrowSide,
    };
  }, [targetRect, openOverlayRect, viewport, popoverHeight, isMobileViewport]);

  const runQaAudit = React.useCallback(async () => {
    setQaModalOpen(false);
    setIsRunningQa(true);
    const results: TutorialQaStepResult[] = [];
    const tourOrder: TourId[] = [
      "onboarding",
      "cross_zones",
      "church_levels",
      "attendance",
      "reports",
    ];
    const prevTour = activeTourId;
    const prevStep = activeStepIndex;

    const wait = (ms: number) =>
      new Promise<void>((resolve) => window.setTimeout(resolve, ms));

    const waitForRouteAndTarget = async (
      route?: string,
      targetId?: string
    ) => {
      const deadline = Date.now() + 2400;
      while (Date.now() < deadline) {
        const routeOk = !route || window.location.pathname === route;
        const targetOk =
          !targetId || Boolean(document.querySelector(`[data-tour="${targetId}"]`));
        if (routeOk && targetOk) break;
        await wait(120);
      }
      await wait(160);
    };

    try {
      for (const tId of tourOrder) {
        const tour = TUTORIAL_REGISTRY[tId];
        for (let idx = 0; idx < tour.steps.length; idx++) {
          const step = tour.steps[idx]!;
          setQaProgressLabel(`Checking ${tour.title} · ${step.title}...`);
          setActiveTourId(tId);
          setActiveStepIndex(idx);
          if (step.route && window.location.pathname !== step.route) {
            router.push(step.route);
          }
          await waitForRouteAndTarget(step.route, step.targetId);

          // Cross Zones QA sub-state navigation (open Action Steps / Monthly Summary tabs & select a demo person)
          if (
            tId === "cross_zones" &&
            (step.targetId === "cz-action-steps-list" ||
              step.targetId === "cz-action-steps-save") &&
            !document.querySelector('[data-tour="cz-action-steps-list"]')
          ) {
            const tabBtn = document.querySelector(
              '[data-tour="cz-tab-action-steps"]'
            ) as HTMLElement | null;
            if (tabBtn) {
              tabBtn.click();
              await waitForRouteAndTarget(step.route, "cz-action-steps-list");
            }
          }
          if (
            tId === "cross_zones" &&
            step.targetId === "cz-action-steps-save" &&
            !document.querySelector('[data-tour="cz-action-steps-save"]')
          ) {
            const checkbox = document.querySelector(
              '[data-tour="cz-action-steps-list"] input[type="checkbox"]'
            ) as HTMLElement | null;
            if (checkbox) {
              checkbox.click();
              await waitForRouteAndTarget(step.route, "cz-action-steps-save");
            }
          }
          if (
            tId === "cross_zones" &&
            step.targetId === "cz-new-summary-btn" &&
            !document.querySelector('[data-tour="cz-new-summary-btn"]')
          ) {
            const summaryTab = document.querySelector(
              '[data-tour="cz-tab-monthly-summary"]'
            ) as HTMLElement | null;
            if (summaryTab) {
              summaryTab.click();
              await waitForRouteAndTarget(step.route, "cz-new-summary-btn");
            }
          }

          // If checking Attendance session controls, wait for Open Attendance then click 'Sunday Service Demo'
          if (
            tId === "attendance" &&
            step.targetId &&
            step.targetId !== "att-event-cards" &&
            !document.querySelector(`[data-tour="${step.targetId}"]`)
          ) {
            await waitForRouteAndTarget(step.route, "att-event-cards");
            const openDemoBtn = Array.from(
              document.querySelectorAll("main button")
            ).find((b) =>
              b.textContent?.includes("Sunday Service Demo")
            ) as HTMLElement | undefined;
            if (openDemoBtn) {
              openDemoBtn.click();
              await waitForRouteAndTarget(step.route, "att-search-btn");
            }
          }

          let openedExistingDialog = false;

          // If checking Attendance Search Input inside Search Person dialog, open Search Person momentarily
          if (
            tId === "attendance" &&
            step.targetId === "att-search-input" &&
            !document.querySelector('[data-tour="att-search-input"]')
          ) {
            const searchBtn = document.querySelector(
              '[data-tour="att-search-btn"]'
            ) as HTMLElement | null;
            if (searchBtn) {
              searchBtn.click();
              openedExistingDialog = true;
              await waitForRouteAndTarget(step.route, "att-search-input");
            }
          }

          if (step.targetId) {
            const el = document.querySelector(
              `[data-tour="${step.targetId}"]`
            ) as HTMLElement | null;
            if (el) {
              el.scrollIntoView({ block: "center", inline: "nearest" });
              window.dispatchEvent(new Event("scroll"));
              await wait(160);
            }
          }

          // If checking Church Levels "Add Existing" search, open Add Person dialog momentarily
          if (
            step.targetId === "cl-existing-search" &&
            !document.querySelector('[data-tour="cl-existing-search"]')
          ) {
            const addBtn = document.querySelector(
              '[data-tour="cl-add-person"]'
            ) as HTMLElement | null;
            if (addBtn) {
              addBtn.click();
              openedExistingDialog = true;
              await waitForRouteAndTarget(step.route, step.targetId);
            }
          }

          const issues = validateTrainingStepDom({
            tourId: tId,
            tourTitle: tour.title,
            step,
            openedDialogForQa: openedExistingDialog,
          });

          if (openedExistingDialog) {
            const closeBtn = document.querySelector(
              '[role="dialog"]:not([data-tutorial-card]) button[aria-label="Close"], [role="dialog"]:not([data-tutorial-card]) button:has(svg.lucide-x)'
            ) as HTMLElement | null;
            if (closeBtn) {
              closeBtn.click();
            } else {
              document.dispatchEvent(
                new KeyboardEvent("keydown", { key: "Escape", bubbles: true })
              );
            }
            await wait(150);
          }

          const status: TutorialQaStepResult["status"] = issues.some(
            (i) => i.severity === "fail"
          )
            ? "fail"
            : issues.length > 0
              ? "warn"
              : "pass";

          results.push({
            tourId: tId,
            tourTitle: tour.title,
            stepId: step.id,
            stepTitle: step.title,
            route: step.route ?? window.location.pathname,
            targetId: step.targetId,
            status,
            issues,
          });
        }
      }

      setQaReport({
        ranAt: new Date().toLocaleTimeString(),
        viewport: {
          width: window.innerWidth,
          height: window.innerHeight,
          isMobile: window.innerWidth < 768,
        },
        totalSteps: results.length,
        passed: results.filter((r) => r.status === "pass").length,
        warnings: results.filter((r) => r.status === "warn").length,
        failed: results.filter((r) => r.status === "fail").length,
        results,
      });
    } finally {
      setIsRunningQa(false);
      setActiveTourId(prevTour);
      setActiveStepIndex(prevStep);
      setQaModalOpen(true);
    }
  }, [activeStepIndex, activeTourId, router]);

  const isSandboxMode = Boolean(activeTourId);
  const isStrictTrainingMode = Boolean(
    activeTourId &&
      activeTourId !== "onboarding" &&
      !completedModuleId
  );

  // Centralized Training Guard: Scroll Lock (Strict Training) + Sidebar Lock (All Tutorials)
  React.useEffect(() => {
    if (!activeTourId || completedModuleId) {
      document.body.dataset.trainingMode = "false";
      return;
    }
    if (!isStrictTrainingMode) {
      document.body.dataset.trainingMode = "true";
      return () => {
        document.body.dataset.trainingMode = "false";
      };
    }
    return applyTrainingScrollLock();
  }, [activeTourId, isStrictTrainingMode, completedModuleId]);

  // Centralized Training Guard: Route Lock & Focus Lock (blocks unrelated buttons/links outside target)
  React.useEffect(() => {
    if (!activeTourId || completedModuleId) return;

    const handleCaptureClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (
        target.closest("[data-tutorial-card]") ||
        target.closest("[data-tutorial-banner]")
      ) {
        return;
      }

      // Always lock sidebar navigation while any tutorial (including Dashboard tour) is active
      if (target.closest("aside nav")) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }

      if (!isStrictTrainingMode) return;

      // Allow interaction inside open app modals/dropdowns
      if (
        target.closest('[role="dialog"]:not([data-tutorial-card])') ||
        target.closest("[data-radix-popper-content-wrapper]")
      ) {
        return;
      }

      // Route Lock on unrelated links
      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute("href");
        if (href && !href.startsWith("#")) {
          const targetPath = href.split("?")[0];
          if (currentStep?.route && targetPath !== currentStep.route) {
            e.preventDefault();
            e.stopPropagation();
            setPendingExitRoute(href);
            return;
          }
        }
      }

      // Focus Lock: block clicks outside the active lesson target
      if (currentStep?.targetId) {
        const activeTarget = document.querySelector(
          `[data-tour="${currentStep.targetId}"]`
        );
        if (activeTarget && !activeTarget.contains(target) && activeTarget !== target) {
          e.preventDefault();
          e.stopPropagation();
        }
      }
    };

    document.addEventListener("click", handleCaptureClick, true);
    return () => document.removeEventListener("click", handleCaptureClick, true);
  }, [
    activeTourId,
    completedModuleId,
    isStrictTrainingMode,
    currentStep?.route,
    currentStep?.targetId,
  ]);

  const sandboxSubjects = React.useMemo(
    () => createSandboxAttendanceSubjects(sandboxPeople),
    [sandboxPeople]
  );

  const addSandboxPerson = React.useCallback(
    (input: CreatePersonInput, fallbackZone: CrossZone = "Bethel") => {
      const person = buildSandboxPerson(input, fallbackZone);
      setSandboxPeople((prev) => [person, ...prev]);
      return person;
    },
    []
  );

  const updateSandboxPerson = React.useCallback(
    (id: string, input: UpdatePersonInput) => {
      let updated: Person | null = null;
      setSandboxPeople((prev) =>
        prev.map((p) => {
          if (p.id !== id) return p;
          updated = {
            ...p,
            ...input,
            updated_at: new Date().toISOString(),
          };
          return updated;
        })
      );
      return updated;
    },
    []
  );

  const addSandboxActionStep = React.useCallback(
    (personId: string, step: ActionStep, date: string, remarks?: string) => {
      const rec = buildSandboxActionStepRecord(personId, step, date, remarks);
      setSandboxActionSteps((prev) => ({
        ...prev,
        [personId]: [rec, ...(prev[personId] ?? [])],
      }));
      setSandboxPeople((prev) =>
        prev.map((p) =>
          p.id === personId
            ? {
                ...p,
                current_action_step: step,
                updated_at: new Date().toISOString(),
              }
            : p
        )
      );
      return rec;
    },
    []
  );

  const saveSandboxMonthlySummary = React.useCallback(
    (input: SaveMonthlySummaryInput) => {
      const summary = buildSandboxMonthlySummary(input);
      setSandboxMonthlySummaries((prev) => [
        summary,
        ...prev.filter(
          (s) =>
            !(
              s.cross_zone === input.cross_zone &&
              s.year === input.year &&
              s.month === input.month
            )
        ),
      ]);
      return summary;
    },
    []
  );

  const markSandboxPresent = React.useCallback(
    (
      eventId: string,
      subject: UnifiedAttendanceSubject,
      method: CheckInMethod = "manual",
      qrToken: string | null = null
    ) => {
      const record = buildSandboxAttendanceRecord(
        eventId,
        subject,
        method,
        qrToken
      );
      setSandboxRecords((prev) => {
        const existing = prev[eventId] ?? [];
        if (
          existing.some(
            (r) =>
              (r.person_id && r.person_id === subject.person_id) ||
              r.person_name === subject.name
          )
        ) {
          return prev;
        }
        return {
          ...prev,
          [eventId]: [record, ...existing],
        };
      });
      return record;
    },
    []
  );

  const removeSandboxCheckIn = React.useCallback(
    (eventId: string, recordId: string) => {
      setSandboxRecords((prev) => ({
        ...prev,
        [eventId]: (prev[eventId] ?? []).filter((r) => r.id !== recordId),
      }));
    },
    []
  );

  const finishSandboxEvent = React.useCallback((eventId: string) => {
    const now = new Date().toISOString();
    setSandboxEvents((prev) =>
      prev.map((ev) =>
        ev.id === eventId
          ? { ...ev, status: "Closed", closed_at: now, updated_at: now }
          : ev
      )
    );
  }, []);

  const addSandboxSpecialEvent = React.useCallback((event: AttendanceEvent) => {
    setSandboxEvents((prev) => [event, ...prev]);
  }, []);

  const addSandboxGatheringPerson = React.useCallback((person: Person) => {
    setSandboxGatheringPeople((prev) => {
      if (prev.some((p) => p.id === person.id)) return prev;
      return [
        {
          ...person,
          attendance_count: 1,
          follow_up_flagged: false,
        },
        ...prev,
      ];
    });
  }, []);

  const certifications = React.useMemo(() => {
    const tourIds: TourId[] = [
      "cross_zones",
      "attendance",
      "church_levels",
      "reports",
    ];
    return tourIds
      .filter((id) => getTourProgress(id).isComplete)
      .map((id) => ({ tourId: id, label: CERTIFICATION_LABELS[id] }));
  }, [getTourProgress]);

  const contextValue = React.useMemo(
    () => ({
      activeTourId,
      activeStepIndex,
      isSandboxMode,
      startTour,
      stopTour,
      resetTour,
      getTourProgress,
      certifications,
      sandboxPeople,
      addSandboxPerson,
      updateSandboxPerson,
      sandboxActionSteps,
      addSandboxActionStep,
      sandboxMonthlySummaries,
      saveSandboxMonthlySummary,
      sandboxEvents,
      sandboxSubjects,
      sandboxRecords,
      markSandboxPresent,
      removeSandboxCheckIn,
      finishSandboxEvent,
      addSandboxSpecialEvent,
      sandboxGatheringPeople,
      addSandboxGatheringPerson,
    }),
    [
      activeTourId,
      activeStepIndex,
      isSandboxMode,
      startTour,
      stopTour,
      resetTour,
      getTourProgress,
      certifications,
      sandboxPeople,
      addSandboxPerson,
      updateSandboxPerson,
      sandboxActionSteps,
      addSandboxActionStep,
      sandboxMonthlySummaries,
      saveSandboxMonthlySummary,
      sandboxEvents,
      sandboxSubjects,
      sandboxRecords,
      markSandboxPresent,
      removeSandboxCheckIn,
      finishSandboxEvent,
      addSandboxSpecialEvent,
      sandboxGatheringPeople,
      addSandboxGatheringPerson,
    ]
  );

  return (
    <TutorialContext.Provider value={contextValue}>
      {isSandboxMode && (
        <div
          role="status"
          data-tutorial-banner="true"
          className="sticky top-0 z-[1040] flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs text-amber-900 backdrop-blur-sm dark:bg-amber-950/80 dark:text-amber-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <FlaskConical className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Tutorial Mode - Changes are not saved to production.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="border-amber-500/40 bg-background/70 text-[10px]">
              Church Tour: {onboardingProgress.completed}/{onboardingProgress.total}
            </Badge>
            <Badge variant="outline" className="border-amber-500/40 bg-background/70 text-[10px]">
              Ministry Lessons: {moduleTrainingProgress.label}
            </Badge>
            {certifications.map((cert) => (
              <Badge
                key={cert.tourId}
                variant="outline"
                className="gap-1 border-emerald-500/40 bg-emerald-500/10 text-[10px] text-emerald-700 dark:text-emerald-300"
              >
                <Award className="h-3 w-3" />
                {cert.label}
              </Badge>
            ))}
            {isAdmin && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-7 gap-1 border-amber-500/40 bg-background/70 px-2.5 text-[11px]"
                onClick={() => void runQaAudit()}
              >
                <ClipboardCheck className="h-3 w-3" />
                Run QA
              </Button>
            )}
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-amber-500/40 bg-background/70 px-2.5 text-[11px]"
              onClick={stopTour}
            >
              {isStrictTrainingMode ? "Exit Training" : "Exit Tutorial"}
            </Button>
          </div>
        </div>
      )}

      {children}

      {/* First Login Onboarding Prompt */}
      {showFirstLoginPrompt && (
        <div className="fixed bottom-4 right-4 z-[1100] w-[calc(100%-2rem)] max-w-sm rounded-xl border border-primary/40 bg-card p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary/15 text-primary">
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold">Welcome to GGM CMS</h3>
                <p className="text-[11px] text-muted-foreground">
                  Interactive guided walkthrough
                </p>
              </div>
            </div>
            <Button
              type="button"
              size="icon"
              variant="ghost"
              className="h-7 w-7 shrink-0"
              onClick={() =>
                persistState((prev) => ({ ...prev, onboardingDismissed: true }))
              }
              aria-label="Dismiss welcome tour"
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
          <p className="mt-2.5 text-xs text-muted-foreground">
            Learn Dashboard, Cross Zones, Church Levels, Attendance, and Reports
            by interacting directly with the app.
          </p>
          <div className="mt-3 flex items-center justify-end gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-8 text-xs"
              onClick={() =>
                persistState((prev) => ({ ...prev, onboardingDismissed: true }))
              }
            >
              Maybe Later
            </Button>
            <Button
              type="button"
              size="sm"
              className="h-8 gap-1.5 text-xs"
              onClick={() => startTour("onboarding")}
            >
              <Compass className="h-3.5 w-3.5" />
              Start Tour
            </Button>
          </div>
        </div>
      )}

      {/* Spotlight Dimmed Backdrop + Ring (blocks unrelated clicks in Strict Training Mode) */}
      {activeTour &&
        currentStep &&
        targetRect &&
        !completedModuleId && (
          <>
            {/* Dimming 4-panel backdrop (hidden when an app modal/dropdown is open) */}
            {!hasOpenOverlay && (
              <>
                <div
                  onClick={(e) => {
                    if (isStrictTrainingMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`fixed left-0 right-0 top-0 z-[40] transition-all duration-200 ${
                    isStrictTrainingMode
                      ? "pointer-events-auto bg-slate-950/60"
                      : "pointer-events-none bg-slate-950/35"
                  }`}
                  style={{ height: targetRect.top }}
                />
                <div
                  onClick={(e) => {
                    if (isStrictTrainingMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`fixed bottom-0 left-0 right-0 z-[40] transition-all duration-200 ${
                    isStrictTrainingMode
                      ? "pointer-events-auto bg-slate-950/60"
                      : "pointer-events-none bg-slate-950/35"
                  }`}
                  style={{ top: targetRect.top + targetRect.height }}
                />
                <div
                  onClick={(e) => {
                    if (isStrictTrainingMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`fixed left-0 z-[40] transition-all duration-200 ${
                    isStrictTrainingMode
                      ? "pointer-events-auto bg-slate-950/60"
                      : "pointer-events-none bg-slate-950/35"
                  }`}
                  style={{
                    top: targetRect.top,
                    height: targetRect.height,
                    width: targetRect.left,
                  }}
                />
                <div
                  onClick={(e) => {
                    if (isStrictTrainingMode) {
                      e.preventDefault();
                      e.stopPropagation();
                    }
                  }}
                  className={`fixed right-0 z-[40] transition-all duration-200 ${
                    isStrictTrainingMode
                      ? "pointer-events-auto bg-slate-950/60"
                      : "pointer-events-none bg-slate-950/35"
                  }`}
                  style={{
                    top: targetRect.top,
                    height: targetRect.height,
                    left: targetRect.left + targetRect.width,
                  }}
                />
              </>
            )}

            {/* Pulsing Glow Spotlight Ring around Target (always visible, even inside modals) */}
            <div
              className={`pointer-events-none fixed z-[75] rounded-lg transition-all duration-300 ${
                hintStage >= 2
                  ? "ring-4 ring-blue-400 shadow-[0_0_32px_rgba(59,130,246,0.95)] animate-pulse"
                  : "ring-2 ring-blue-400/80 shadow-[0_0_18px_rgba(59,130,246,0.55)]"
              }`}
              style={{
                top: targetRect.top,
                left: targetRect.left,
                width: targetRect.width,
                height: targetRect.height,
              }}
            />
          </>
        )}

      {/* Non-target Intro Backdrop */}
      {activeTour &&
        currentStep &&
        !targetRect &&
        !currentStep.requiredAction &&
        !hasOpenOverlay &&
        !completedModuleId && (
          <div className="pointer-events-none fixed inset-0 z-[40] bg-slate-950/25" />
        )}

      {/* Module Completion Celebration Screen */}
      {completedModuleId && !isRunningQa && (() => {
        const doneTour = TUTORIAL_REGISTRY[completedModuleId];
        const nextModuleMap: Partial<Record<TourId, { label: string; route: string }>> = {
          cross_zones: { label: "Church Levels", route: "/church-levels" },
          church_levels: { label: "Attendance", route: "/attendance" },
          attendance: { label: "Reports", route: "/reports/attendance" },
        };
        const nextMod = nextModuleMap[completedModuleId];
        return (
          <div
            role="dialog"
            aria-label={`${doneTour.title} Complete`}
            className="fixed bottom-4 right-4 z-[70] w-[calc(100%-2rem)] max-w-md rounded-xl border border-emerald-500/40 bg-card p-5 shadow-2xl animate-in fade-in slide-in-from-bottom-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
                  <Award className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold">
                    {doneTour.title} Complete!
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Great job practicing with sample data.
                  </p>
                </div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => {
                  setCompletedModuleId(null);
                  stopTour();
                }}
                aria-label="Close completion screen"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>

            {doneTour.lessons && (
              <div className="mt-3 space-y-1.5 rounded-lg border border-border bg-muted/30 p-3">
                <p className="text-[11px] font-semibold text-foreground">
                  What you practiced:
                </p>
                <ul className="grid grid-cols-2 gap-1.5">
                  {doneTour.lessons.map((l) => (
                    <li
                      key={l.id}
                      className="flex items-center gap-1.5 text-xs text-foreground/90"
                    >
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-500" />
                      <span className="truncate">{l.label}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
              {doneTour.subtitle}
              {nextMod ? ` Next up in the tour: ${nextMod.label}.` : ""}
            </p>

            <div className="mt-4 flex flex-col gap-2">
              <Button
                type="button"
                size="default"
                className="w-full gap-2 font-semibold shadow-md"
                onClick={() => {
                  setCompletedModuleId(null);
                  if (returnTarget) {
                    returnFromModule(true);
                  } else {
                    startTour("onboarding");
                  }
                }}
              >
                <Compass className="h-4 w-4" />
                Return to Main Tour
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="w-full text-xs text-muted-foreground"
                onClick={() => {
                  setCompletedModuleId(null);
                  stopTour();
                }}
              >
                Stay Here &amp; Finish
              </Button>
            </div>
          </div>
        );
      })()}

      {/* Guided Tutorial Tooltip / Card */}
      {activeTour && currentStep && activeProgress && !isRunningQa && !completedModuleId && (
        <div
          ref={popoverRef}
          data-tutorial-card="true"
          className={
            isMobileViewport
              ? "fixed inset-x-0 bottom-0 z-[85] max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-primary/50 bg-card p-4 pb-6 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200"
              : targetRect || openOverlayRect
                ? "z-[85] max-h-[70vh] overflow-y-auto rounded-xl border border-primary/50 bg-card p-4 shadow-2xl animate-in fade-in duration-200"
                : "fixed bottom-4 right-4 z-[85] max-h-[70vh] w-[calc(100%-2rem)] max-w-sm overflow-y-auto rounded-xl border border-primary/50 bg-card p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4"
          }
          style={
            !isMobileViewport && (targetRect || openOverlayRect)
              ? {
                  position: popoverStyle.position,
                  top: popoverStyle.top,
                  left: popoverStyle.left,
                  width: popoverStyle.width,
                  maxHeight: popoverStyle.maxHeight,
                }
              : undefined
          }
          role="dialog"
          aria-label={activeTour.title}
        >
          {/* Directional Arrow Indicator (Desktop) */}
          {!isMobileViewport && targetRect && popoverStyle.arrowSide && (
            <div className="mb-1.5 flex items-center gap-1 text-[11px] font-semibold text-primary">
              {popoverStyle.arrowSide === "top" && (
                <ArrowUp className="h-3.5 w-3.5 animate-bounce" />
              )}
              {popoverStyle.arrowSide === "bottom" && (
                <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
              )}
              {popoverStyle.arrowSide === "left" && (
                <ArrowLeft className="h-3.5 w-3.5 animate-pulse" />
              )}
              {popoverStyle.arrowSide === "right" && (
                <ArrowRight className="h-3.5 w-3.5 animate-pulse" />
              )}
              <span>Highlighted target</span>
            </div>
          )}

          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <Badge variant="secondary" className="text-[10px]">
                  {activeTour.title}
                </Badge>
                <span className="text-[11px] font-medium text-muted-foreground tabular-nums">
                  Step {activeStepIndex + 1}/{activeTour.steps.length} ·{" "}
                  {activeProgress.label}
                </span>
              </div>
              <h3 className="mt-1.5 text-sm font-bold">{currentStep.title}</h3>
            </div>
            <div className="flex shrink-0 items-center gap-1">
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={() => resetTour(activeTour.id)}
                title="Restart tour"
                aria-label="Restart tour"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                className="h-7 w-7"
                onClick={stopTour}
                title="Exit tour"
                aria-label="Exit tour"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300"
              style={{
                width: `${((activeStepIndex + 1) / activeTour.steps.length) * 100}%`,
              }}
            />
          </div>

          <p className="mt-2.5 text-xs leading-relaxed text-foreground/95">
            {currentStep.description}
          </p>

          {currentStep.why && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted-foreground">
              {currentStep.why}
            </p>
          )}

          {currentStep.callout && (
            <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              {currentStep.callout}
            </div>
          )}

          {currentStep.route && pathname !== currentStep.route && (
            <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-2.5 py-1.5 text-[11px] text-blue-700 dark:text-blue-300">
              <span>
                You&apos;re exploring another page. Head back when you&apos;re ready to continue.
              </span>
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-6 shrink-0 px-2 text-[10px]"
                onClick={() => router.push(currentStep.route!)}
              >
                Go Back
              </Button>
            </div>
          )}

          {(!currentStep.route || pathname === currentStep.route) &&
            currentStep.targetId &&
            !targetRect &&
            activeTabLabel && (
              <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-800 dark:text-amber-300">
                You&apos;re currently viewing <span className="font-semibold">{activeTabLabel}</span>. When you&apos;re ready, open <span className="font-semibold">{currentStep.title}</span> to continue.
              </div>
            )}

          {hintStage >= 1 && (
            <div className="mt-2 rounded-md border border-border bg-muted/40 px-2.5 py-1.5 text-[11px] text-muted-foreground">
              <span className="font-semibold text-foreground">Hint: </span>
              {currentStep.actionHint ?? "Take your time—click the highlighted area whenever you're ready."}
            </div>
          )}

          {activeTour.lessons && activeTour.lessons.length > 0 && (
            <div className="mt-2.5 space-y-1.5 rounded-lg border border-border bg-muted/30 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Lessons (Any Order)
                </span>
                {returnTarget && (
                  <button
                    type="button"
                    onClick={() => returnFromModule(false)}
                    className="cursor-pointer text-[11px] font-semibold text-primary hover:underline"
                  >
                    ← Back to Main Tour
                  </button>
                )}
              </div>
              <div className="flex flex-wrap gap-1">
                {activeTour.lessons.map((lesson) => {
                  const isCurrentLesson = activeStepIndex === lesson.stepIndex;
                  const lessonStepId = activeTour.steps[lesson.stepIndex]?.id ?? "";
                  const isDone = (
                    storageState.completedSteps[activeTour.id] ?? []
                  ).includes(lessonStepId);
                  return (
                    <button
                      key={lesson.id}
                      type="button"
                      onClick={() => {
                        setActiveStepIndex(lesson.stepIndex);
                        const stepRoute =
                          activeTour.steps[lesson.stepIndex]?.route;
                        if (stepRoute && pathname !== stepRoute) {
                          router.push(stepRoute);
                        }
                      }}
                      className={`inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
                        isCurrentLesson
                          ? "bg-primary text-primary-foreground"
                          : isDone
                            ? "bg-emerald-500/15 text-emerald-700 hover:bg-emerald-500/25 dark:text-emerald-300"
                            : "bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                      }`}
                    >
                      {isDone && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                      {lesson.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {currentStep.requiredAction ? (
            <div className="mt-3 space-y-2.5">
              <div className="flex items-center gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-2 text-[11px] font-medium text-blue-700 dark:text-blue-300">
                <MousePointerClick className="h-4 w-4 shrink-0 animate-pulse" />
                <span>
                  {currentStep.actionHint ??
                    "Perform the highlighted action to continue."}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-border pt-2">
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 gap-1 text-[11px]"
                  disabled={activeStepIndex === 0}
                  onClick={handlePrevStep}
                >
                  <ArrowLeft className="h-3 w-3" />
                  Back
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 text-[11px] text-muted-foreground"
                  onClick={stopTour}
                >
                  Exit Training
                </Button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
              <Button
                type="button"
                size="sm"
                variant="outline"
                className="h-8 gap-1 text-xs"
                disabled={activeStepIndex === 0}
                onClick={handlePrevStep}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Back
              </Button>

              <div className="flex flex-wrap items-center gap-1.5">
                {currentStep.branchTourId ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 gap-1 text-xs font-semibold"
                    onClick={() => branchToModule(currentStep.branchTourId!)}
                  >
                    <Compass className="h-3.5 w-3.5 text-primary" />
                    {currentStep.branchLabel ?? "Learn This Module"}
                  </Button>
                ) : (
                  currentStep.route &&
                  pathname !== currentStep.route && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      className="h-8 text-xs"
                      onClick={() => router.push(currentStep.route!)}
                    >
                      Open Module
                    </Button>
                  )
                )}
                <Button
                  type="button"
                  size="sm"
                  className="h-8 gap-1 text-xs"
                  onClick={handleContinueIntro}
                >
                  {activeStepIndex + 1 >= activeTour.steps.length ? (
                    <>
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {returnTarget ? "Return to Main Tour" : "Finish"}
                    </>
                  ) : (
                    <>
                      {currentStep.branchTourId ? "Continue Tour" : "Continue"}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}

          {targetRect && popoverStyle.arrowSide === "bottom" && (
            <div className="mt-1.5 flex items-center gap-1 text-[11px] font-semibold text-primary">
              <ArrowDown className="h-3.5 w-3.5 animate-bounce" />
              <span>Look below</span>
            </div>
          )}
        </div>
      )}

      {isRunningQa && (
        <div className="fixed bottom-4 right-4 z-[70] flex items-center gap-2 rounded-lg border border-primary/40 bg-card px-3 py-2 text-xs font-medium shadow-xl">
          <ClipboardCheck className="h-4 w-4 animate-pulse text-primary" />
          <span>{qaProgressLabel || "Running Tutorial QA..."}</span>
        </div>
      )}

      {/* Route Protection Prompt when leaving Training Mode */}
      {!isRunningQa &&
        (pendingExitRoute ||
          (isStrictTrainingMode &&
            currentStep?.route &&
            pathname !== currentStep.route)) && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-xs">
          <div
            role="dialog"
            aria-label="Training Route Protection"
            className="w-full max-w-sm rounded-xl border border-amber-500/40 bg-card p-5 shadow-2xl"
          >
            <h3 className="text-sm font-bold">Training in Progress</h3>
            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
              You are currently in training. Would you like to continue
              training or exit?
            </p>
            <div className="mt-4 flex items-center justify-end gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                  const dest = pendingExitRoute;
                  setPendingExitRoute(null);
                  stopTour();
                  if (dest && pathname !== dest) {
                    router.push(dest);
                  }
                }}
              >
                Exit Training
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={() => {
                  setPendingExitRoute(null);
                  if (currentStep?.route && pathname !== currentStep.route) {
                    router.push(currentStep.route);
                  }
                }}
              >
                Continue Training
              </Button>
            </div>
          </div>
        </div>
      )}

      {qaModalOpen && (
        <TutorialQaModal
          open={qaModalOpen}
          isRunning={isRunningQa}
          progressLabel={qaProgressLabel}
          report={qaReport}
          onOpenChange={setQaModalOpen}
          onRerun={() => void runQaAudit()}
        />
      )}
    </TutorialContext.Provider>
  );
}
