import React, { useState } from 'react'

interface MockBarcodeScannerProps {
  onManualEntry: (barcode: string) => void
  onScanSuccess?: (barcode: string) => void
  onScanError?: (error: string) => void
  className?: string
  autoStart?: boolean
}

// Lightweight mock that exposes a simple text box + button to trigger onManualEntry
export default function BarcodeScannerMock({
  onManualEntry,
}: MockBarcodeScannerProps) {
  const [value, setValue] = useState('')

  return (
    <div>
      <label htmlFor="test-barcode">Test Barcode</label>
      <input
        id="test-barcode"
        type="text"
        aria-label="Test Barcode"
        data-testid="test-barcode-input"
        value={value}
        onChange={(e) => setValue(e.target.value)}
      />
      <button
        type="button"
        onClick={() => {
          onManualEntry(value)
        }}
      >
        Submit Test Barcode
      </button>
    </div>
  )
}






