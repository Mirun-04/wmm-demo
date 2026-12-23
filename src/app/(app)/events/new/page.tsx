"use client";

import { Breadcrumbs } from "@/components/shared/breadcrumbs";
import { NoAccessState } from "@/components/shared/states";
import { EventFormatForm } from "@/components/events/event-format-form";
import { canEditEvents } from "@/lib/rbac";
import { selectEffectiveRole, useWmmStore } from "@/mock/store";

export default function NewEventPage() {
  const role = useWmmStore(selectEffectiveRole);
  const allowed = canEditEvents(role);

  return (
    <div className="space-y-4">
      <Breadcrumbs
        items={[
          { label: "Home", href: "/home" },
          { label: "Events", href: "/events" },
          { label: "New event" },
        ]}
      />
      {allowed ? (
        <EventFormatForm mode="create" />
      ) : (
        <NoAccessState
          title="You do not have access"
          description="Only Event Owner / CS Lead and Super Admin can create new events."
        />
      )}
    </div>
  );
}
