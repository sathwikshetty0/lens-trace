import { render, screen, fireEvent, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReportActions } from './ReportActions';

describe('ReportActions', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('Copy to Clipboard', () => {
    it('copies plate number to clipboard on click', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.assign(navigator, {
        clipboard: { writeText },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(writeText).toHaveBeenCalledWith('MH12AB1234');
    });

    it('shows "Copied!" confirmation after successful copy', async () => {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(screen.getByText('Copied!')).toBeInTheDocument();
    });

    it('hides confirmation after 3 seconds', async () => {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(screen.getByText('Copied!')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(screen.queryByText('Copied!')).not.toBeInTheDocument();
    });

    it('shows error message when clipboard API fails', async () => {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Not allowed')) },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(screen.getByText('Failed to copy')).toBeInTheDocument();
    });

    it('clears error message after 3 seconds', async () => {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockRejectedValue(new Error('Denied')) },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      expect(screen.getByText('Failed to copy')).toBeInTheDocument();

      act(() => {
        vi.advanceTimersByTime(3000);
      });

      expect(screen.queryByText('Failed to copy')).not.toBeInTheDocument();
    });
  });

  describe('Flag for Review', () => {
    it('shows "Flag for Review" button when confidence < 60', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={55} />);

      expect(screen.getByRole('button', { name: /flag for review/i })).toBeInTheDocument();
    });

    it('does not show "Flag for Review" button when confidence >= 60', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={60} />);

      expect(screen.queryByRole('button', { name: /flag for review/i })).not.toBeInTheDocument();
    });

    it('does not show "Flag for Review" button when confidence is high', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={95} />);

      expect(screen.queryByRole('button', { name: /flag for review/i })).not.toBeInTheDocument();
    });

    it('applies flagged styling on click', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={45} />);

      const flagBtn = screen.getByRole('button', { name: /flag for review/i });
      fireEvent.click(flagBtn);

      expect(screen.getByText('⚠️ Flagged for Review')).toBeInTheDocument();
      expect(flagBtn).toHaveAttribute('aria-pressed', 'true');
    });

    it('toggles between flagged and unflagged state', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={30} />);

      const flagBtn = screen.getByRole('button', { name: /flag for review/i });

      // Flag
      fireEvent.click(flagBtn);
      expect(flagBtn).toHaveAttribute('aria-pressed', 'true');
      expect(flagBtn).toHaveClass('report-actions__flag-btn--flagged');

      // Unflag
      fireEvent.click(flagBtn);
      expect(flagBtn).toHaveAttribute('aria-pressed', 'false');
      expect(flagBtn).not.toHaveClass('report-actions__flag-btn--flagged');
    });

    it('adds flagged class to container when flagged', () => {
      const { container } = render(<ReportActions plateNumber="MH12AB1234" confidence={50} />);

      const flagBtn = screen.getByRole('button', { name: /flag for review/i });
      fireEvent.click(flagBtn);

      const wrapper = container.querySelector('.report-actions');
      expect(wrapper).toHaveClass('report-actions--flagged');
    });
  });

  describe('Accessibility', () => {
    it('has proper aria-label on copy button', () => {
      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      expect(copyBtn).toBeInTheDocument();
    });

    it('uses role="status" and aria-live for copy feedback', async () => {
      Object.assign(navigator, {
        clipboard: { writeText: vi.fn().mockResolvedValue(undefined) },
      });

      render(<ReportActions plateNumber="MH12AB1234" confidence={85} />);

      const copyBtn = screen.getByRole('button', { name: /copy plate number to clipboard/i });
      await act(async () => {
        fireEvent.click(copyBtn);
      });

      const status = screen.getByText('Copied!');
      expect(status).toHaveAttribute('role', 'status');
      expect(status).toHaveAttribute('aria-live', 'polite');
    });
  });
});
