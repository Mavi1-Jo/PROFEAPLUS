import type { TestPrepDocumentSummary } from "@/app/actions/test-prep";
import { TestPrepDocumentCard } from "./test-prep-document-card";
import { TestPrepEmptyState } from "./test-prep-empty-state";

interface TestPrepDocumentListProps {
  documents: TestPrepDocumentSummary[];
}

export function TestPrepDocumentList({ documents }: TestPrepDocumentListProps) {
  if (documents.length === 0) {
    return <TestPrepEmptyState />;
  }

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {documents.map((doc) => (
        <TestPrepDocumentCard key={doc.id} doc={doc} />
      ))}
    </div>
  );
}
