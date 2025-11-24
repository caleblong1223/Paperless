/**
 * Conflict Resolution Panel Tests
 * 
 * Test suite for the ConflictResolutionPanel component.
 */

import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import ConflictResolutionPanel from '../ConflictResolutionPanel';
import type { ConflictRecord, InspectionData } from '../../types/offline';
import { ConflictResolutionResult } from '../../services/conflictResolutionService';

// Mock the conflict resolution service
jest.mock('../../services/conflictResolutionService', () => ({
  conflictResolutionService: {
    resolveConflicts: jest.fn(),
    getConflictStats: jest.fn(() => ({
      totalConflicts: 2,
      resolvedConflicts: 1,
      manualInterventions: 1,
      resolutionStrategies: { timestamp: 1, manual: 1 },
      averageResolutionTime: 1500
    }))
  }
}));

const mockInspectionData: InspectionData = {
  id: 'test-inspection-1',
  panelId: 'PANEL-001',
  stationId: 'STATION-1',
  inspectorId: 'inspector-1',
  status: 'completed',
  results: [
    { criterion: 'visual_inspection', passed: true, notes: 'No defects found' }
  ],
  criteria: [
    { id: 'visual_inspection', name: 'Visual Inspection', required: true }
  ],
  measurements: { voltage: 12.5 },
  defects: [],
  notes: 'Test inspection',
  createdAt: new Date('2024-01-01T10:00:00Z'),
  updatedAt: new Date('2024-01-01T10:30:00Z'),
  version: 1,
  syncStatus: 'pending',
  checksum: 'test-checksum'
};

const mockConflicts: ConflictRecord[] = [
  {
    id: 'conflict-1',
    type: 'version_conflict',
    severity: 'high',
    localData: mockInspectionData,
    serverData: { ...mockInspectionData, version: 2, notes: 'Server notes' },
    field: 'version',
    description: 'Version conflict: local v1 vs server v2',
    detectedAt: new Date('2024-01-01T10:30:00Z'),
    resolved: false
  },
  {
    id: 'conflict-2',
    type: 'field_conflict',
    severity: 'medium',
    localData: mockInspectionData,
    serverData: { ...mockInspectionData, notes: 'Different notes' },
    field: 'notes',
    description: 'Field conflict in notes',
    detectedAt: new Date('2024-01-01T10:31:00Z'),
    resolved: true
  }
];

const mockOnConflictResolved = jest.fn();
const mockOnClose = jest.fn();

describe('ConflictResolutionPanel', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('should render no conflicts message when conflicts array is empty', () => {
    render(
      <ConflictResolutionPanel
        conflicts={[]}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    expect(screen.getByText('No Conflicts Found')).toBeInTheDocument();
    expect(screen.getByText('All data is synchronized and there are no conflicts to resolve.')).toBeInTheDocument();
  });

  it('should render conflicts list and details', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    expect(screen.getByText('Conflict Resolution')).toBeInTheDocument();
    expect(screen.getByText('1 unresolved conflicts')).toBeInTheDocument();
    
    // Check conflict list items
    expect(screen.getAllByText(/version conflict/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/field conflict/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/high/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/medium/i).length).toBeGreaterThan(0);
  });

  it('should display conflict details when a conflict is selected', async () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // First conflict should be auto-selected
    expect(await screen.findByText('Conflict Details')).toBeInTheDocument();
    expect(screen.getByText('Local Data')).toBeInTheDocument();
    expect(screen.getByText('Server Data')).toBeInTheDocument();
  });

  it('should allow selecting different conflicts', async () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Click on second conflict
    const secondConflict = screen.getAllByText(/field conflict/i)[0];
    fireEvent.click(secondConflict);

    // Should show conflict details
    expect(await screen.findByText('Conflict Details')).toBeInTheDocument();
  });

  it('should show resolution options', async () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    expect(await screen.findByText('Resolution Options')).toBeInTheDocument();
    expect(screen.getByText('Resolution Strategy')).toBeInTheDocument();
    expect(screen.getByText('Resolution Notes')).toBeInTheDocument();
    
    // Check strategy options
    const strategySelect = screen.getByDisplayValue('Timestamp Priority');
    expect(strategySelect).toBeInTheDocument();
    
    // Check action buttons
    expect(screen.getByText('Resolve Conflict')).toBeInTheDocument();
    expect(screen.getByText('Resolve All (Timestamp)')).toBeInTheDocument();
    expect(screen.getByText('Resolve All (Server Wins)')).toBeInTheDocument();
  });

  it('should allow changing resolution strategy', async () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    await waitFor(() => expect(screen.getByDisplayValue('Timestamp Priority')).toBeInTheDocument());
    const strategySelect = screen.getByDisplayValue('Timestamp Priority');
    fireEvent.change(strategySelect, { target: { value: 'server_wins' } });

    expect(strategySelect).toHaveValue('server_wins');
  });

  it('should allow entering resolution notes', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    const notesTextarea = screen.getByPlaceholderText('Add notes about this resolution...');
    fireEvent.change(notesTextarea, { target: { value: 'Test resolution notes' } });

    expect(notesTextarea).toHaveValue('Test resolution notes');
  });

  it('should call onClose when close button is clicked', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('should call onClose when close button is clicked in no conflicts state', () => {
    render(
      <ConflictResolutionPanel
        conflicts={[]}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    const closeButton = screen.getByRole('button', { name: /close/i });
    fireEvent.click(closeButton);

    expect(mockOnClose).toHaveBeenCalledTimes(1);
  });

  it('should show resolved conflicts with checkmark', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Second conflict is resolved
    expect(screen.getByText('✅ Resolved')).toBeInTheDocument();
  });

  it('should disable resolve button for resolved conflicts', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Select the resolved conflict
    const resolvedConflict = screen.getAllByText(/field conflict/i)[0];
    fireEvent.click(resolvedConflict);

    const resolveButton = screen.getByText('Resolve Conflict');
    expect(resolveButton).toBeDisabled();
  });

  it('should show conflict severity with appropriate styling', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Check for severity badges
    expect(screen.getAllByText(/high/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/medium/i).length).toBeGreaterThan(0);
  });

  it('should show conflict type icons', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Check for conflict type labels/icon combinations
    expect(screen.getAllByText(/version conflict/i).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/field conflict/i).length).toBeGreaterThan(0);
  });

  it('should display conflict timestamps', () => {
    render(
      <ConflictResolutionPanel
        conflicts={mockConflicts}
        onConflictResolved={mockOnConflictResolved}
        onClose={mockOnClose}
      />
    );

    // Check for formatted timestamps (locale-aware)
    const firstTimestamp = new Date('2024-01-01T10:30:00Z').toLocaleString();
    const secondTimestamp = new Date('2024-01-01T10:31:00Z').toLocaleString();
    expect(screen.getByText(firstTimestamp)).toBeInTheDocument();
    expect(screen.getByText(secondTimestamp)).toBeInTheDocument();
  });
});
