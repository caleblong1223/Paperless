import stationWorkflowService, { StationCriteriaResponse } from '../stationWorkflowService';

// Mock fetch
global.fetch = jest.fn();

// Disable dev mode fallback for tests
beforeEach(() => {
  (stationWorkflowService as any).setDevModeCheck(() => false);
});

describe('stationWorkflowService.getStationCriteria', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('fetches criteria for LINE_1', async () => {
    const mockCriteria: StationCriteriaResponse = {
      stationId: '1',
      line: 'LINE_1',
      name: 'Station 1 Criteria',
      description: 'Assembly & EL criteria',
      criteria: {
        pass: [
          { id: '1', label: 'Solder joints intact', required: true, lineSpecific: false },
          { id: '2', label: 'String spacing correct', required: true, lineSpecific: false }
        ],
        fail: [
          { id: '1', label: 'Broken solder joints', required: true, notesRequired: true, lineSpecific: false },
          { id: '2', label: 'Incorrect string spacing', required: true, notesRequired: true, lineSpecific: false }
        ]
      }
    };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: mockCriteria })
    });

    const data: StationCriteriaResponse = await stationWorkflowService.getStationCriteria(1, 'LINE_1');
    expect(data).toHaveProperty('criteria');
    expect(Array.isArray(data.criteria.pass)).toBe(true);
    expect(Array.isArray(data.criteria.fail)).toBe(true);
  });

  it('returns notApplicable lists', async () => {
    const mockCriteria: StationCriteriaResponse = {
      stationId: '2',
      line: 'LINE_1',
      name: 'Station 2 Criteria',
      description: 'Framing criteria',
      criteria: {
        pass: [],
        fail: []
      },
      notApplicable: {
        pass: [
          { id: '1', label: 'Mirror examination (N/A for Line 2)' }
        ],
        fail: [
          { id: '1', label: 'Mirror defects (N/A for Line 2)' }
        ]
      }
    };

    (fetch as any).mockResolvedValueOnce({
      ok: true,
      json: async () => ({ success: true, data: mockCriteria })
    });

    const data = await stationWorkflowService.getStationCriteria(2, 'LINE_1');
    expect(data.notApplicable).toBeDefined();
    expect(Array.isArray(data.notApplicable?.pass)).toBe(true);
    expect(Array.isArray(data.notApplicable?.fail)).toBe(true);
  });
});


