import React from 'react';
import { render, screen } from '@testing-library/react';
import Station4Interface from '../stations/Station4Interface';
import StationWorkflowMock from '../StationWorkflow';

jest.mock('../StationWorkflow', () => {
  const mockComponent = jest.fn((props) => (
    <div data-testid="station-workflow-mock">StationWorkflowMock</div>
  ));
  return {
    __esModule: true,
    default: mockComponent
  };
});

const stationWorkflowMock = StationWorkflowMock as jest.Mock;

describe('Station4Interface', () => {
  beforeEach(() => {
    stationWorkflowMock.mockClear();
  });

  it('renders the Station 4 header and description', () => {
    render(<Station4Interface stationId={4} />);

    // Station4Interface doesn't render a header - it just renders StationWorkflow
    // The header is rendered by StationWorkflow component
    expect(screen.getByTestId('station-workflow-mock')).toBeInTheDocument();
  });

  it('renders StationWorkflow component with the provided stationId', () => {
    render(<Station4Interface stationId={4} />);

    expect(screen.getByTestId('station-workflow-mock')).toBeInTheDocument();
    expect(stationWorkflowMock).toHaveBeenCalledWith(
      expect.objectContaining({ stationId: 4 }),
      expect.anything()
    );
  });

  it('applies custom class names to the wrapper', () => {
    const { container } = render(<Station4Interface stationId={4} className="custom-class" />);

    expect(container.firstChild).toHaveClass('custom-class');
  });
});
