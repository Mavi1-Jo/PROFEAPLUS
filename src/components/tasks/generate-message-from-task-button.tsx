"use client";

import { generateMessageFromTask } from "@/app/actions/messages";
import { GenerateMessageButton } from "@/components/shared/generate-message-button";

interface GenerateMessageFromTaskButtonProps {
  taskId: string;
}

export function GenerateMessageFromTaskButton({ taskId }: GenerateMessageFromTaskButtonProps) {
  return (
    <GenerateMessageButton
      id={taskId}
      entityName="tarea"
      action={generateMessageFromTask}
    />
  );
}
