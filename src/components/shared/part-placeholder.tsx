"use client";

import * as React from "react";
import { Breadcrumbs, type BreadcrumbItem } from "@/components/shared/breadcrumbs";
import { InfoTip } from "@/components/shared/info-tip";
import { StatusPill } from "@/components/shared/status-pill";
import {
  NoAccessState,
  SkeletonTable,
  useInitialSkeleton,
} from "@/components/shared/states";

export function PartPlaceholder({
  breadcrumbs,
  title,
  description,
  phaseLabel,
  infoId,
  restricted,
  restrictedMessage,
  children,
}: {
  breadcrumbs: BreadcrumbItem[];
  title: string;
  description: string;
  phaseLabel: "Part 2" | "Part 3";
  infoId?: string;
  restricted?: boolean;
  restrictedMessage?: string;
  children?: React.ReactNode;
}) {
  const loading = useInitialSkeleton(400);

  if (restricted) {
    return (
      <div className="space-y-4">
        <Breadcrumbs items={breadcrumbs} />
        <NoAccessState
          title="You do not have access"
          description={
            restrictedMessage ??
            "Your current role does not have permission to view this page."
          }
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div>
        <Breadcrumbs items={breadcrumbs} />
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-heading text-2xl font-bold tracking-tight text-foreground md:text-3xl">
            {title}
          </h1>
          {infoId && <InfoTip id={infoId} />}
          <StatusPill label={`Scheduled for ${phaseLabel}`} tone="accent" showDot={false} />
        </div>
        <p className="mt-1.5 max-w-2xl text-sm text-muted-foreground">
          {description}
        </p>
      </div>

      {loading ? (
        <SkeletonTable rows={4} />
      ) : (
        children ?? (
          <div className="surface-raised p-6">
            <p className="text-sm text-muted-foreground">
              Shell route wired and protected for Part 1 verification. Full{" "}
              <span className="font-medium text-foreground">{title}</span>{" "}
              workspace will be built in{" "}
              <span className="font-medium text-foreground">{phaseLabel}</span>.
            </p>
          </div>
        )
      )}
    </div>
  );
}
