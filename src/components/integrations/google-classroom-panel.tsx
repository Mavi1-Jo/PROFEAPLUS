"use client";

import { useState } from "react";
import { TeacherIntegrationStatus } from "@/app/actions/google-classroom";
import { GoogleClassroomCard } from "./google-classroom-card";
import { GoogleClassroomImporter } from "./google-classroom-importer";

interface GoogleClassroomPanelProps {
  initialStatus: TeacherIntegrationStatus;
}

export function GoogleClassroomPanel({ initialStatus }: GoogleClassroomPanelProps) {
  const [status, setStatus] = useState<TeacherIntegrationStatus>(initialStatus);
  const isConnected = status.status === "connected" || status.status === "sandbox_mock";

  return (
    <div className="space-y-6" data-testid="google-classroom-panel">
      <GoogleClassroomCard
        initialStatus={status}
        onStatusChange={(newStatus) => setStatus(newStatus)}
      />

      <GoogleClassroomImporter isConnected={isConnected} />
    </div>
  );
}
