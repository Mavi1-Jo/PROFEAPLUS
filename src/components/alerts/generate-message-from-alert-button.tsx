"use client";

import { generateMessageFromAlert } from "@/app/actions/messages";
import { GenerateMessageButton } from "@/components/shared/generate-message-button";

interface GenerateMessageFromAlertButtonProps {
  alertId: string;
}

export function GenerateMessageFromAlertButton({ alertId }: GenerateMessageFromAlertButtonProps) {
  return (
    <GenerateMessageButton
      id={alertId}
      entityName="alerta"
      action={generateMessageFromAlert}
    />
  );
}
