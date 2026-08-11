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
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
      
      expect(screen.getByText(/Guardado correctamente/i)).toBeDefined();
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
      
      await new Promise(r => setTimeout(r, 0));
      
      expect(screen.getByText(/SAFE_ERROR_TEST/i)).toBeDefined();
      expect(screen.queryByText(/Guardado correctamente/i)).toBeNull();
      
      saveBtn = screen.getByRole('button', { name: /Guardar cambios/i });
      expect(saveBtn).toHaveProperty('disabled', false);
      
      await user.click(saveBtn);
      await new Promise(r => setTimeout(r, 0));
      await new Promise(r => setTimeout(r, 0));
      
      expect(screen.getByText(/Guardado correctamente/i)).toBeDefined();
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
});
