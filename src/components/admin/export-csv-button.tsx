"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ExportCsvButtonProps {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  data: any[];
}

export function ExportCsvButton({ data }: ExportCsvButtonProps) {
  const handleExport = () => {
    if (!data || data.length === 0) return;

    // Campos permitidos:
    // created_at,operation,task_class,requested_tier,applied_tier,task_weight,was_blocked,was_degraded,block_reason,masked_user
    const headers = [
      "created_at",
      "operation",
      "task_class",
      "requested_tier",
      "applied_tier",
      "task_weight",
      "was_blocked",
      "was_degraded",
      "block_reason",
      "masked_user"
    ];

    const csvRows = [];
    csvRows.push(headers.join(","));

    for (const row of data) {
      const values = headers.map(header => {
        const val = row[header];
        if (val === null || val === undefined) return "";
        // Escape quotes
        const strVal = String(val).replace(/"/g, '""');
        // Wrap in quotes if it contains comma, newline or quotes
        if (strVal.search(/("|,|\n)/g) >= 0) {
          return `"${strVal}"`;
        }
        return strVal;
      });
      csvRows.push(values.join(","));
    }

    const csvString = csvRows.join("\n");
    const blob = new Blob([csvString], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    
    const link = document.createElement("a");
    link.href = url;
    
    const dateStr = new Date().toISOString().split("T")[0];
    link.setAttribute("download", `profea_usage_sanitized_${dateStr}.csv`);
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <Button onClick={handleExport} variant="outline" className="flex items-center gap-2">
      <Download className="w-4 h-4" />
      Exportar CSV Sanitizado
    </Button>
  );
}
