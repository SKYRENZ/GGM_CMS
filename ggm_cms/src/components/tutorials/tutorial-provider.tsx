"use client";

import * as React from "react";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Award,
  CheckCircle2,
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
  children: React.ReactNode;
}

export function TutorialProvider({ userId, children }: TutorialProviderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const storageKey = `ggm:tutorials:${userId}`;

  const [storageState, setStorageState] = React.useState<TutorialStorageState>(
    DEFAULT_STORAGE_STATE
  );
  const [hydrated, setHydrated] = React.useState(false);
  const [activeTourId, setActiveTourId] = React.useState<TourId | null>(null);
  const [activeStepIndex, setActiveStepIndex] = React.useState(0);
  const [targetRect, setTargetRect] = React.useState<SpotlightRect | null>(
    null
  );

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
    setActiveTourId(null);
    setActiveStepIndex(0);
    setTargetRect(null);
  }, [activeTourId, persistState]);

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
    if (!currentStep?.targetId) {
      void Promise.resolve().then(() => setTargetRect(null));
      return;
    }

    const selector = `[data-tour="${currentStep.targetId}"]`;
    let scrolledThisStep = false;

    const measure = () => {
      setViewport({ w: window.innerWidth, h: window.innerHeight });
      const el = document.querySelector(selector) as HTMLElement | null;
      if (!el) {
        setTargetRect(null);
        return;
      }
      if (!scrolledThisStep) {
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
  }, [currentStep?.id, currentStep?.targetId, pathname]);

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
          if (activeTourId === "onboarding") {
            persistState((prev) => ({ ...prev, onboardingDismissed: true }));
          }
          setActiveTourId(null);
          setActiveStepIndex(0);
          setTargetRect(null);
        }
      }
    };

    window.addEventListener(TUTORIAL_ACTION_EVENT, handler);
    return () => window.removeEventListener(TUTORIAL_ACTION_EVENT, handler);
  }, [activeTourId, activeStepIndex, markStepCompleted, persistState]);

  const activeProgress = activeTourId ? getTourProgress(activeTourId) : null;
  const onboardingProgress = getTourProgress("onboarding");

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
      if (activeTourId === "onboarding") {
        persistState((prev) => ({ ...prev, onboardingDismissed: true }));
      }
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

  // Compute smart anchored position for the tooltip card relative to targetRect
  const popoverStyle = React.useMemo<
    React.CSSProperties & { arrowSide?: "top" | "bottom" | "left" | "right" }
  >(() => {
    if (!targetRect || isMobileViewport) {
      return {};
    }

    const margin = 16;
    const gap = 14;
    const cardW = Math.min(400, viewport.w - margin * 2);
    const maxCardH = Math.min(
      Math.round(viewport.h * 0.7),
      viewport.h - margin * 2
    );
    const effectiveH = Math.min(popoverHeight, maxCardH);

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

    let rawLeft = 0;
    let rawTop = 0;
    let arrowSide: "top" | "bottom" | "left" | "right" = "top";

    if (placement === "right") {
      rawLeft = targetRect.left + targetRect.width + gap;
      rawTop = targetRect.top + targetRect.height / 2 - effectiveH / 2;
      arrowSide = "left";
    } else if (placement === "left") {
      rawLeft = targetRect.left - cardW - gap;
      rawTop = targetRect.top + targetRect.height / 2 - effectiveH / 2;
      arrowSide = "right";
    } else if (placement === "bottom") {
      rawLeft = targetRect.left + targetRect.width / 2 - cardW / 2;
      rawTop = targetRect.top + targetRect.height + gap;
      arrowSide = "top";
    } else {
      rawLeft = targetRect.left + targetRect.width / 2 - cardW / 2;
      rawTop = targetRect.top - effectiveH - gap;
      arrowSide = "bottom";
    }

    const clampedLeft = Math.max(
      margin,
      Math.min(viewport.w - cardW - margin, rawLeft)
    );
    const clampedTop = Math.max(
      margin,
      Math.min(viewport.h - effectiveH - margin, rawTop)
    );

    return {
      position: "fixed",
      top: clampedTop,
      left: clampedLeft,
      width: cardW,
      maxHeight: maxCardH,
      arrowSide,
    };
  }, [targetRect, viewport, popoverHeight, isMobileViewport]);

  const isSandboxMode = Boolean(activeTourId);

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
          className="sticky top-0 z-[1040] flex flex-wrap items-center justify-between gap-2 border-b border-amber-500/40 bg-amber-500/15 px-4 py-2 text-xs text-amber-900 backdrop-blur-sm dark:bg-amber-950/80 dark:text-amber-200"
        >
          <div className="flex items-center gap-2 font-semibold">
            <FlaskConical className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            <span>Tutorial Mode - Changes are not saved to production.</span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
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
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-amber-500/40 bg-background/70 px-2.5 text-[11px]"
              onClick={stopTour}
            >
              Exit Tutorial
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

      {/* Spotlight Dimmed Backdrop (4-panel cutout leaving target unobstructed & clickable) */}
      {activeTour && currentStep && targetRect && (
        <>
          <div
            className="fixed left-0 right-0 top-0 z-[1050] bg-slate-950/65 backdrop-blur-[1px] transition-all duration-200"
            style={{ height: targetRect.top }}
          />
          <div
            className="fixed bottom-0 left-0 right-0 z-[1050] bg-slate-950/65 backdrop-blur-[1px] transition-all duration-200"
            style={{ top: targetRect.top + targetRect.height }}
          />
          <div
            className="fixed left-0 z-[1050] bg-slate-950/65 backdrop-blur-[1px] transition-all duration-200"
            style={{
              top: targetRect.top,
              height: targetRect.height,
              width: targetRect.left,
            }}
          />
          <div
            className="fixed right-0 z-[1050] bg-slate-950/65 backdrop-blur-[1px] transition-all duration-200"
            style={{
              top: targetRect.top,
              height: targetRect.height,
              left: targetRect.left + targetRect.width,
            }}
          />

          {/* Pulsing Glow Spotlight Ring around Target */}
          <div
            className="pointer-events-none fixed z-[1060] rounded-lg ring-2 ring-blue-400 shadow-[0_0_24px_rgba(59,130,246,0.7)] animate-pulse transition-all duration-200"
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
      {activeTour && currentStep && !targetRect && !currentStep.requiredAction && (
        <div className="fixed inset-0 z-[1050] bg-slate-950/55 backdrop-blur-[1px]" />
      )}

      {/* Guided Tutorial Tooltip / Card */}
      {activeTour && currentStep && activeProgress && (
        <div
          ref={popoverRef}
          className={
            isMobileViewport
              ? "fixed inset-x-0 bottom-0 z-[1100] max-h-[75vh] overflow-y-auto rounded-t-2xl border-t border-primary/50 bg-card p-4 pb-6 shadow-2xl animate-in fade-in slide-in-from-bottom-4 duration-200"
              : targetRect
                ? "z-[1100] max-h-[70vh] overflow-y-auto rounded-xl border border-primary/50 bg-card p-4 shadow-2xl animate-in fade-in duration-200"
                : "fixed bottom-4 right-4 z-[1100] max-h-[70vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-xl border border-primary/50 bg-card p-4 shadow-2xl animate-in fade-in slide-in-from-bottom-4"
          }
          style={
            !isMobileViewport && targetRect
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

          <div className="mt-2.5 rounded-md bg-muted/40 px-2.5 py-1.5 text-xs leading-relaxed text-foreground/90">
            <span className="text-[11px] font-semibold text-foreground">
              What is this?{" "}
            </span>
            <span>{currentStep.description}</span>
          </div>

          {(currentStep.why ||
            currentStep.when ||
            currentStep.example ||
            currentStep.bestPractice ||
            currentStep.commonMistake) && (
            <div className="mt-2 space-y-1.5 text-[11px] leading-relaxed">
              {currentStep.why && (
                <div className="rounded-md bg-muted/50 px-2.5 py-1.5">
                  <span className="font-semibold text-foreground">
                    Why does it matter?{" "}
                  </span>
                  <span className="text-muted-foreground">{currentStep.why}</span>
                </div>
              )}
              {currentStep.when && (
                <div className="rounded-md bg-muted/50 px-2.5 py-1.5">
                  <span className="font-semibold text-foreground">When: </span>
                  <span className="text-muted-foreground">{currentStep.when}</span>
                </div>
              )}
              {currentStep.example && (
                <div className="rounded-md border border-blue-500/20 bg-blue-500/5 px-2.5 py-1.5">
                  <span className="font-semibold text-blue-600 dark:text-blue-400">
                    Example:{" "}
                  </span>
                  <span className="text-foreground/85">{currentStep.example}</span>
                </div>
              )}
              {currentStep.bestPractice && (
                <div className="rounded-md border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1.5">
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                    Best Practice:{" "}
                  </span>
                  <span className="text-foreground/85">
                    {currentStep.bestPractice}
                  </span>
                </div>
              )}
              {currentStep.commonMistake && (
                <div className="rounded-md border border-rose-500/20 bg-rose-500/5 px-2.5 py-1.5">
                  <span className="font-semibold text-rose-600 dark:text-rose-400">
                    Common Mistake:{" "}
                  </span>
                  <span className="text-foreground/85">
                    {currentStep.commonMistake}
                  </span>
                </div>
              )}
            </div>
          )}

          {currentStep.callout && (
            <div className="mt-2 rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-1.5 text-xs font-semibold text-amber-700 dark:text-amber-300">
              {currentStep.callout}
            </div>
          )}

          {currentStep.requiredAction ? (
            <div className="mt-3 flex items-center gap-2 rounded-lg border border-blue-500/35 bg-blue-500/10 px-2.5 py-2 text-[11px] font-medium text-blue-700 dark:text-blue-300">
              <MousePointerClick className="h-4 w-4 shrink-0 animate-pulse" />
              <span>
                {currentStep.actionHint ??
                  "Perform the highlighted action to continue."}
              </span>
            </div>
          ) : (
            <div className="mt-3 flex items-center justify-between gap-2 border-t border-border pt-2.5">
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

              <div className="flex items-center gap-1.5">
                {currentStep.route && pathname !== currentStep.route && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    className="h-8 text-xs"
                    onClick={() => router.push(currentStep.route!)}
                  >
                    Open Module
                  </Button>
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
                      Finish
                    </>
                  ) : (
                    <>
                      Continue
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
    </TutorialContext.Provider>
  );
}
