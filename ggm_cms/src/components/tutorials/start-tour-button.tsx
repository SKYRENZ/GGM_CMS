"use client";

import * as React from "react";
import { CheckCircle2, Compass } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useTutorial } from "@/components/tutorials/tutorial-provider";
import { CERTIFICATION_LABELS } from "@/lib/tutorials/tutorial-sandbox";
import type { TourId } from "@/lib/tutorials/tutorial-registry";

interface StartTourButtonProps {
  tourId: TourId;
  className?: string;
}

export function StartTourButton({ tourId, className }: StartTourButtonProps) {
  const { startTour, getTourProgress } = useTutorial();
  const progress = getTourProgress(tourId);

  return (
    <Button
      type="button"
      size="sm"
      variant="outline"
      className={className}
      onClick={() => startTour(tourId)}
    >
      <Compass className="h-3.5 w-3.5 text-primary" />
      <span>Start Tour</span>
      {progress.completed > 0 && (
        <Badge
          variant={progress.isComplete ? "success" : "secondary"}
          className="ml-0.5 h-4 px-1.5 text-[10px] tabular-nums"
        >
          {progress.isComplete ? (
            <>
              <CheckCircle2 className="mr-0.5 h-2.5 w-2.5" />
              {CERTIFICATION_LABELS[tourId]}
            </>
          ) : (
            `${progress.completed}/${progress.total}`
          )}
        </Badge>
      )}
    </Button>
  );
}
