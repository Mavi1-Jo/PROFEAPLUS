// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import React from 'react';

// Mock the router
const mockPush = vi.fn();
const mockRefresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

// Mock the action
vi.mock('@/app/actions/reports-persistence', () => ({
  archivePedagogicalReport: vi.fn(),
}));

import { archivePedagogicalReport } from '@/app/actions/reports-persistence';
import { ArchiveReportButton } from '@/components/reports/archive-report-button';

describe('COMPLETION-02 Report UI Harness Smoke Test', () => {
  afterEach(() => {
    cleanup();
    vi.clearAllMocks();
  });

  it('monta el componente ArchiveReportButton, maneja interacciones y estados asíncronos', async () => {
    const consoleErrorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      let resolveAction!: (value: unknown) => void;
      const actionPromise = new Promise((resolve) => {
        resolveAction = resolve;
      });
      
      vi.mocked(archivePedagogicalReport).mockReturnValue(actionPromise as unknown as ReturnType<typeof archivePedagogicalReport>);

      render(React.createElement(ArchiveReportButton, { reportId: "123" }));

      const user = userEvent.setup();

      // 1. Initial state
      const triggerButton = screen.getAllByRole('button', { name: /Archivar informe/i })[0];
      expect(triggerButton).toBeDefined();

      // 2. Interact (open dialog)
      await user.click(triggerButton);

      // Dialog is now open, find the confirmation button
      const confirmButton = screen.getAllByRole('button', { name: /Archivar informe/i }).find(
        btn => btn !== triggerButton
      );
      expect(confirmButton).toBeDefined();

      // 3. Confirm action (starts pending)
      await user.click(confirmButton!);

      // Action was called
      expect(archivePedagogicalReport).toHaveBeenCalledWith('123');

      // UI shows pending state
      expect(screen.getByText('Archivando...')).toBeDefined();
      
      // 4. Resolve the promise
      resolveAction({ ok: true, data: { id: '123' } });

      // Let the event loop advance so the UI processes the resolution
      await new Promise((r) => setTimeout(r, 0));
      await new Promise((r) => setTimeout(r, 0));

      // Wait for the next tick to allow React to update
      expect(mockPush).toHaveBeenCalledWith('/app/informes');
      expect(mockRefresh).toHaveBeenCalled();
    } finally {
      const errorCalls = consoleErrorSpy.mock.calls.map(call => call.join(' '));
      const forbiddenPhrases = [
        'cannot be a descendant of <button>',
        '<button> cannot contain a nested <button>',
        'hydration error',
      ];
      for (const phrase of forbiddenPhrases) {
        const found = errorCalls.some(msg => msg.toLowerCase().includes(phrase.toLowerCase()));
        expect(found).toBe(false);
      }
      consoleErrorSpy.mockRestore();
    }
  });
});
