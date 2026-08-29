// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

// Mocks
const mockPush = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

let mockSupabaseUser: { id: string } | null = { id: "teacher_123" };
let mockReportRow: unknown = null;

vi.mock('@/lib/supabase/server', () => ({
  createClient: vi.fn(async () => ({
    auth: {
      getUser: vi.fn(async () => ({ data: { user: mockSupabaseUser }, error: null })),
    },
    from: vi.fn(() => ({
      select: vi.fn(() => ({
        eq: vi.fn(() => ({
          eq: vi.fn(() => ({
            single: vi.fn(async () => ({
              data: mockReportRow,
              error: mockReportRow ? null : { message: "Report not found" },
            })),
          })),
        })),
      })),
    })),
  })),
}));

vi.mock('@/lib/supabase/service', () => ({
  createServiceClient: vi.fn(() => ({
    from: vi.fn(() => ({
      insert: vi.fn(async () => ({ data: null, error: null })),
    })),
  })),
}));

vi.mock('@/lib/entitlement-service', () => ({
  checkResourceLimit: vi.fn(async () => ({ allowed: true })),
}));

vi.mock('@/lib/export/document-export', () => ({
  generateDocxBuffer: vi.fn(async () => Buffer.from("mock-docx-bytes")),
  sanitizeFilename: vi.fn((s: string) => s.replace(/[^a-zA-Z0-9_-]/g, "_")),
}));

vi.mock('@/lib/report-pdf', () => ({
  buildReportPdfBuffer: vi.fn(async () => Buffer.from("mock-pdf-bytes")),
}));

vi.mock('@/app/actions/reports-persistence', () => ({
  updatePedagogicalReportDraft: vi.fn(),
  archivePedagogicalReport: vi.fn(),
}));

import { updatePedagogicalReportDraft, archivePedagogicalReport } from '@/app/actions/reports-persistence';
import { ReportEditor } from '@/components/reports/report-editor';
import { ArchiveReportButton } from '@/components/reports/archive-report-button';

describe('COMPLETION-02 Report Truthful UI', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  describe('ReportEditor', () => {
    it('1. Estado inicial y edición', async () => {
      render(React.createElement(ReportEditor, { reportId: "1", initialTitle: "T1", initialContent: "C1" }));
      const user = userEvent.setup();
      
      const titleInput = screen.getByLabelText(/Título del Informe/i);
      const contentInput = screen.getByLabelText(/Contenido/i);
      
      expect(titleInput.getAttribute('value')).toBe('T1');
      expect(contentInput.innerHTML).toBe('C1');
      
      expect(screen.queryByText(/Guardado correctamente/i)).toBeNull();
      
      await user.clear(titleInput);
      await user.type(titleInput, 'T2');
      
      expect(screen.getByText(/Cambios sin guardar/i)).toBeDefined();
    });

    it('2. Pending y prevención de doble envío', async () => {
      let resolveAction!: (val: unknown) => void;
      const actionPromise = new Promise((resolve) => { resolveAction = resolve; });
      vi.mocked(updatePedagogicalReportDraft).mockReturnValue(actionPromise as unknown as ReturnType<typeof updatePedagogicalReportDraft>);
      
      render(React.createElement(ReportEditor, { reportId: "1", initialTitle: "T1", initialContent: "C1" }));
      const user = userEvent.setup();
      
      const titleInput = screen.getByLabelText(/Título del Informe/i);
      await user.clear(titleInput);
      await user.type(titleInput, 'T2');
      
      const saveBtn = screen.getByRole('button', { name: /Guardar cambios/i });
      await user.click(saveBtn);
      
      expect(updatePedagogicalReportDraft).toHaveBeenCalledTimes(1);
      
      const pendingBtn = screen.getByRole('button', { name: /Guardando/i });
      expect(pendingBtn).toHaveProperty('disabled', true);
      
      await user.click(pendingBtn);
      expect(updatePedagogicalReportDraft).toHaveBeenCalledTimes(1);
      expect(screen.queryByText(/Guardado correctamente/i)).toBeNull();
      
      resolveAction({ ok: true, data: {} });
      expect(
        await screen.findByText(/Guardado correctamente/i)
      ).toBeDefined();
    });

    it('3. Error seguro y reintento', async () => {
      vi.mocked(updatePedagogicalReportDraft)
        .mockResolvedValueOnce({ ok: false, error: { message: 'SAFE_ERROR_TEST' } } as unknown as Awaited<ReturnType<typeof updatePedagogicalReportDraft>>)
        .mockResolvedValueOnce({ ok: true, data: {} } as unknown as Awaited<ReturnType<typeof updatePedagogicalReportDraft>>);
        
      render(React.createElement(ReportEditor, { reportId: "1", initialTitle: "T1", initialContent: "C1" }));
      const user = userEvent.setup();
      
      const titleInput = screen.getByLabelText(/Título del Informe/i);
      await user.clear(titleInput);
      await user.type(titleInput, 'T2');
      
      let saveBtn = screen.getByRole('button', { name: /Guardar cambios/i });
      await user.click(saveBtn);
      
      const safeError = await screen.findByText(
        /SAFE_ERROR_TEST/i,
        {},
        { timeout: 4_000 }
      );
      expect(safeError).toBeDefined();
      expect(screen.queryByText(/Guardado correctamente/i)).toBeNull();
      
      saveBtn = await screen.findByRole(
        'button',
        { name: /Guardar cambios/i },
        { timeout: 4_000 }
      );
      expect(saveBtn).toHaveProperty('disabled', false);
      
      await user.click(saveBtn);
      
      expect(
        await screen.findByText(
          /Guardado correctamente/i,
          {},
          { timeout: 4_000 }
        )
      ).toBeDefined();
      expect(screen.queryByText(/SAFE_ERROR_TEST/i)).toBeNull();
    });
  });

  describe('ArchiveReportButton', () => {
    it('1. Apertura, confirmación y cancelación', async () => {
      render(React.createElement(ArchiveReportButton, { reportId: "1" }));
      const user = userEvent.setup();
      
      const triggerBtn = screen.getAllByRole('button', { name: /Archivar informe/i })[0];
      await user.click(triggerBtn);
      
      expect(screen.getByText(/Estás seguro de que deseas archivar este informe/i)).toBeDefined();
      
      const cancelBtn = screen.getAllByRole('button', { name: /Cancelar/i })[0];
      await user.click(cancelBtn);
      
      expect(archivePedagogicalReport).not.toHaveBeenCalled();
      expect(mockPush).not.toHaveBeenCalled();
    });

    it('2. Pending y doble envío', async () => {
      let resolveAction!: (val: unknown) => void;
      const actionPromise = new Promise((resolve) => { resolveAction = resolve; });
      vi.mocked(archivePedagogicalReport).mockReturnValue(actionPromise as unknown as ReturnType<typeof archivePedagogicalReport>);
      
      render(React.createElement(ArchiveReportButton, { reportId: "1" }));
      const user = userEvent.setup();
      
      const triggerBtn = screen.getAllByRole('button', { name: /Archivar informe/i })[0];
      await user.click(triggerBtn);
      
      const confirmBtn = screen.getAllByRole('button', { name: /Archivar informe/i }).find(b => b !== triggerBtn);
      await user.click(confirmBtn!);
      
      expect(archivePedagogicalReport).toHaveBeenCalledTimes(1);
      
      const pendingBtn = screen.getByRole('button', { name: /Archivando/i });
      expect(pendingBtn).toHaveProperty('disabled', true);
      
      await user.click(pendingBtn);
      expect(archivePedagogicalReport).toHaveBeenCalledTimes(1);
      
      expect(mockPush).not.toHaveBeenCalled();
      expect(mockRefresh).not.toHaveBeenCalled();
      
      resolveAction({ ok: true, data: {} });
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
      
      expect(mockPush).toHaveBeenCalledWith('/app/informes');
      expect(mockRefresh).toHaveBeenCalled();
    });

    it('3. Error seguro y reintento', async () => {
      vi.mocked(archivePedagogicalReport)
        .mockResolvedValueOnce({ ok: false, error: { message: 'SAFE_ARCHIVE_ERROR' } } as unknown as Awaited<ReturnType<typeof archivePedagogicalReport>>)
        .mockResolvedValueOnce({ ok: true, data: {} } as unknown as Awaited<ReturnType<typeof archivePedagogicalReport>>);
        
      render(React.createElement(ArchiveReportButton, { reportId: "1" }));
      const user = userEvent.setup();
      
      const triggerBtn = screen.getAllByRole('button', { name: /Archivar informe/i })[0];
      await user.click(triggerBtn);
      
      const confirmBtn = screen.getAllByRole('button', { name: /Archivar informe/i }).find(b => b !== triggerBtn);
      await user.click(confirmBtn!);
      
      await new Promise(r => setTimeout(r, 0));
      
      expect(screen.getByText(/SAFE_ARCHIVE_ERROR/i)).toBeDefined();
      expect(mockPush).not.toHaveBeenCalled();
      
      const retryBtn = screen.getAllByRole('button', { name: /Archivar informe/i }).find(b => b !== triggerBtn);
      expect(retryBtn).toHaveProperty('disabled', false);
      
      await user.click(retryBtn!);
      
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
      
      expect(mockPush).toHaveBeenCalledWith('/app/informes');
    });
  });

  describe('Pedagogical Report Export Boundary (Server & UI Truth)', () => {
    it('1. Server route enforces approved-only export (source contract)', async () => {
      const fs = await import('fs');
      const routeContent = fs.readFileSync('src/app/api/exports/report/[id]/route.ts', 'utf8');
      expect(routeContent).toContain('report.status !== "approved"');
      expect(routeContent).toContain('status: 403');
      expect(routeContent).toContain('headers: { "Cache-Control": "no-store" }');
    });

    it('2. UI exposes download button strictly when report status is approved', async () => {
      const fs = await import('fs');
      const pageContent = fs.readFileSync('src/app/app/informes/page.tsx', 'utf8');
      expect(pageContent).toContain('doc.status === "approved"');
      expect(pageContent).toContain('<DownloadDocxButton');
    });

    it('3. Server route: unauthenticated request returns 401', async () => {
      const { NextRequest } = await import('next/server');
      const { GET: exportReportRoute } = await import('@/app/api/exports/report/[id]/route');
      mockSupabaseUser = null;
      const req = new NextRequest("http://localhost/api/exports/report/11111111-1111-4111-a111-111111111111");
      const res = await exportReportRoute(req, { params: Promise.resolve({ id: "11111111-1111-4111-a111-111111111111" }) });
      expect(res.status).toBe(401);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    }, 15000);

    it('4. Server route: report not found or owned by other user returns 404', async () => {
      const { NextRequest } = await import('next/server');
      const { GET: exportReportRoute } = await import('@/app/api/exports/report/[id]/route');
      mockSupabaseUser = { id: "teacher_123" };
      mockReportRow = null;
      const req = new NextRequest("http://localhost/api/exports/report/11111111-1111-4111-a111-111111111111");
      const res = await exportReportRoute(req, { params: Promise.resolve({ id: "11111111-1111-4111-a111-111111111111" }) });
      expect(res.status).toBe(404);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
    });

    it('5. Server route: unapproved draft report (even with AI draft content) returns 403', async () => {
      const { NextRequest } = await import('next/server');
      const { GET: exportReportRoute } = await import('@/app/api/exports/report/[id]/route');
      mockSupabaseUser = { id: "teacher_123" };
      mockReportRow = {
        id: "11111111-1111-4111-a111-111111111111",
        user_id: "teacher_123",
        title: "Informe Borrador IA",
        report_type: "informe_semestral",
        ai_draft_content: "Borrador de IA sin aprobación docente",
        teacher_edited_content: null,
        status: "draft",
        created_at: new Date().toISOString(),
      };
      const req = new NextRequest("http://localhost/api/exports/report/11111111-1111-4111-a111-111111111111");
      const res = await exportReportRoute(req, { params: Promise.resolve({ id: "11111111-1111-4111-a111-111111111111" }) });
      expect(res.status).toBe(403);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      const text = await res.text();
      expect(text).toContain("aprobado por el docente");
    });

    it('6. Server route: approved report returns 200 with exported document', async () => {
      const { NextRequest } = await import('next/server');
      const { GET: exportReportRoute } = await import('@/app/api/exports/report/[id]/route');
      mockSupabaseUser = { id: "teacher_123" };
      mockReportRow = {
        id: "11111111-1111-4111-a111-111111111111",
        user_id: "teacher_123",
        title: "Informe Aprobado",
        report_type: "informe_semestral",
        ai_draft_content: "Borrador IA",
        teacher_edited_content: "Contenido revisado y aprobado por docente",
        status: "approved",
        created_at: new Date().toISOString(),
      };
      const req = new NextRequest("http://localhost/api/exports/report/11111111-1111-4111-a111-111111111111");
      const res = await exportReportRoute(req, { params: Promise.resolve({ id: "11111111-1111-4111-a111-111111111111" }) });
      expect(res.status).toBe(200);
      expect(res.headers.get("Cache-Control")).toBe("no-store");
      expect(res.headers.get("Content-Disposition")).toContain(".docx");
    });
  });
});
