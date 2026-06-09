import { render, screen } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { ReportGenerator } from './ReportGenerator';
import type { DetectionReport } from '../types/index';

function createReport(overrides: Partial<DetectionReport> = {}): DetectionReport {
  return {
    vehicleType: 'car',
    plateNumber: {
      rawOCR: 'MH12AB1234',
      cleanedText: 'MH12AB1234',
      formattedPlate: 'MH 12 AB 1234',
      format: 'standard',
      confidence: 85,
    },
    confidenceScore: 85.345,
    originalPlateImage: 'data:image/png;base64,original',
    enhancedPlateImage: 'data:image/png;base64,enhanced',
    ...overrides,
  };
}

describe('ReportGenerator', () => {
  const defaultProps = {
    onCopyPlate: vi.fn(),
    onFlagForReview: vi.fn(),
  };

  describe('Vehicle icon display (Requirement 9.1)', () => {
    it('displays 🚗 icon for car type', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'car' })} {...defaultProps} />);
      expect(screen.getByText('🚗')).toBeInTheDocument();
    });

    it('displays 🏍 icon for motorcycle type', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'motorcycle' })} {...defaultProps} />);
      expect(screen.getByText('🏍')).toBeInTheDocument();
    });

    it('displays 🚌 icon for bus type', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'bus' })} {...defaultProps} />);
      expect(screen.getByText('🚌')).toBeInTheDocument();
    });

    it('displays 🚛 icon for truck type', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'truck' })} {...defaultProps} />);
      expect(screen.getByText('🚛')).toBeInTheDocument();
    });

    it('displays the vehicle type label alongside the icon', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'motorcycle' })} {...defaultProps} />);
      expect(screen.getByText('motorcycle')).toBeInTheDocument();
    });
  });

  describe('Plate background color class (Requirement 9.2)', () => {
    it('applies plate-number--commercial class for truck', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'truck' })} {...defaultProps} />);
      const plateEl = screen.getByTestId('plate-number');
      expect(plateEl).toHaveClass('plate-number--commercial');
      expect(plateEl).not.toHaveClass('plate-number--private');
    });

    it('applies plate-number--commercial class for bus', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'bus' })} {...defaultProps} />);
      const plateEl = screen.getByTestId('plate-number');
      expect(plateEl).toHaveClass('plate-number--commercial');
      expect(plateEl).not.toHaveClass('plate-number--private');
    });

    it('applies plate-number--private class for car', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'car' })} {...defaultProps} />);
      const plateEl = screen.getByTestId('plate-number');
      expect(plateEl).toHaveClass('plate-number--private');
      expect(plateEl).not.toHaveClass('plate-number--commercial');
    });

    it('applies plate-number--private class for motorcycle', () => {
      render(<ReportGenerator results={createReport({ vehicleType: 'motorcycle' })} {...defaultProps} />);
      const plateEl = screen.getByTestId('plate-number');
      expect(plateEl).toHaveClass('plate-number--private');
      expect(plateEl).not.toHaveClass('plate-number--commercial');
    });
  });

  describe('Confidence formatting (Requirement 9.3)', () => {
    it('formats confidence to one decimal place', () => {
      render(<ReportGenerator results={createReport({ confidenceScore: 85.345 })} {...defaultProps} />);
      expect(screen.getByTestId('confidence-score')).toHaveTextContent('85.3%');
    });

    it('formats whole number confidence with one decimal', () => {
      render(<ReportGenerator results={createReport({ confidenceScore: 90 })} {...defaultProps} />);
      expect(screen.getByTestId('confidence-score')).toHaveTextContent('90.0%');
    });

    it('formats low confidence correctly', () => {
      render(<ReportGenerator results={createReport({ confidenceScore: 45.67 })} {...defaultProps} />);
      expect(screen.getByTestId('confidence-score')).toHaveTextContent('45.7%');
    });

    it('formats zero confidence', () => {
      render(<ReportGenerator results={createReport({ confidenceScore: 0 })} {...defaultProps} />);
      expect(screen.getByTestId('confidence-score')).toHaveTextContent('0.0%');
    });
  });

  describe('Flag for Review visibility (Requirement 9.6)', () => {
    it('renders Flag for Review button in the component', () => {
      render(<ReportGenerator results={createReport({ confidenceScore: 55 })} {...defaultProps} />);
      expect(screen.getByRole('button', { name: /flag result for review/i })).toBeInTheDocument();
    });

    it('calls onFlagForReview when flag button is clicked', () => {
      const onFlagForReview = vi.fn();
      render(
        <ReportGenerator
          results={createReport({ confidenceScore: 55 })}
          onCopyPlate={vi.fn()}
          onFlagForReview={onFlagForReview}
        />
      );

      screen.getByRole('button', { name: /flag result for review/i }).click();
      expect(onFlagForReview).toHaveBeenCalledTimes(1);
    });

    it('calls onCopyPlate when copy button is clicked', () => {
      const onCopyPlate = vi.fn();
      render(
        <ReportGenerator
          results={createReport()}
          onCopyPlate={onCopyPlate}
          onFlagForReview={vi.fn()}
        />
      );

      screen.getByRole('button', { name: /copy plate number to clipboard/i }).click();
      expect(onCopyPlate).toHaveBeenCalledTimes(1);
    });
  });
});
