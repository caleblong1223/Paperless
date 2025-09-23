# Station 2 - Technical Documentation

## Overview

This document provides technical documentation for the Station 2 Framing Implementation, including API specifications, database schema, service architecture, and integration details.

## Table of Contents

1. [Architecture Overview](#architecture-overview)
2. [API Endpoints](#api-endpoints)
3. [Database Schema](#database-schema)
4. [Service Architecture](#service-architecture)
5. [Frontend Components](#frontend-components)
6. [Integration Points](#integration-points)
7. [Testing Strategy](#testing-strategy)
8. [Deployment Guide](#deployment-guide)

---

## Architecture Overview

### System Components

```
┌─────────────────────────────────────────────────────────────┐
│                    Station 2 System                        │
├─────────────────────────────────────────────────────────────┤
│  Frontend (React)                                          │
│  ├── Station2Interface.tsx                                 │
│  ├── PalletManagementDashboard.tsx                         │
│  └── Station2.tsx                                          │
├─────────────────────────────────────────────────────────────┤
│  Backend Services (Node.js)                               │
│  ├── PalletGenerationService.js                           │
│  ├── PalletDataService.js                                 │
│  ├── PalletSheetService.js                                │
│  └── StationCriteriaValidationEngine.js                   │
├─────────────────────────────────────────────────────────────┤
│  API Layer (Express.js)                                   │
│  ├── /api/v1/pallets/*                                    │
│  ├── /api/v1/stations/2/*                                 │
│  └── /api/v1/stations/workflow/*                          │
├─────────────────────────────────────────────────────────────┤
│  Database (PostgreSQL)                                    │
│  ├── pallets table                                        │
│  ├── pallet_panels table                                  │
│  ├── panels table                                         │
│  └── manufacturing_orders table                           │
└─────────────────────────────────────────────────────────────┘
```

### Data Flow

1. **Panel Processing**: Panels flow from Station 1 to Station 2
2. **Quality Validation**: Station 2 validates framing criteria
3. **Pallet Assignment**: Completed panels assigned to pallets
4. **Automatic Generation**: Pallets created when capacity reached
5. **Data Compilation**: Panel data aggregated and validated
6. **Sheet Generation**: PDF sheets generated with QR codes
7. **Documentation**: Complete audit trail maintained

---

## API Endpoints

### Pallet Management Endpoints

#### Create Pallet
```http
POST /api/v1/pallets
Content-Type: application/json
Authorization: Bearer <token>

{
  "moId": 123,
  "manual": false,
  "capacity": 25
}
```

**Response (201 Created)**:
```json
{
  "success": true,
  "data": {
    "palletId": 456,
    "palletNumber": "P2024120110001",
    "moId": 123,
    "panelCount": 25,
    "status": "COMPLETE"
  }
}
```

#### Get Pallet Data
```http
GET /api/v1/pallets/{palletId}/data
Authorization: Bearer <token>
```

**Response (200 OK)**:
```json
{
  "success": true,
  "data": {
    "palletInfo": {
      "id": 456,
      "palletNumber": "P2024120110001",
      "moId": 123,
      "status": "COMPLETE"
    },
    "panelData": [...],
    "aggregatedData": {
      "totalPanels": 25,
      "wattageStats": {
        "total": 8762.5,
        "average": 350.5
      }
    }
  }
}
```

#### Generate Pallet Sheet
```http
POST /api/v1/pallets/{palletId}/generate-sheet
Content-Type: application/json
Authorization: Bearer <token>

{
  "options": {}
}
```

**Response (201 Created)**:
```json
{
  "success": true,
  "data": {
    "palletId": 456,
    "palletNumber": "P2024120110001",
    "pdfPath": "/path/to/sheet.pdf",
    "downloadUrl": "/api/v1/pallets/456/sheet/download"
  }
}
```

#### Download Pallet Sheet
```http
GET /api/v1/pallets/{palletId}/sheet/download
Authorization: Bearer <token>
```

**Response**: PDF file download

### Station 2 Workflow Endpoints

#### Get Station 2 Workflow Steps
```http
GET /api/v1/stations/workflow/FRAMING/steps
Authorization: Bearer <token>
```

**Response (200 OK)**:
```json
{
  "success": true,
  "data": [
    {
      "id": 2001,
      "name": "Panel Trimming",
      "description": "Trim panel edges to exact specifications",
      "status": "PENDING",
      "isRequired": true
    }
  ]
}
```

#### Get Workflow Step Criteria
```http
GET /api/v1/stations/workflow/steps/{stepId}/criteria?line=LINE_1
Authorization: Bearer <token>
```

**Response (200 OK)**:
```json
{
  "success": true,
  "data": [
    {
      "id": "panel_trimmed",
      "name": "Panel Trimmed",
      "type": "VISUAL",
      "description": "Panel edges trimmed to specifications",
      "isRequired": true,
      "passCondition": "Within tolerance limits"
    }
  ]
}
```

#### Validate Station 2 Criteria
```http
POST /api/v1/stations/2/validate-criteria
Content-Type: application/json
Authorization: Bearer <token>

{
  "line": "LINE_1",
  "criteriaData": {
    "panel_trimmed": true,
    "panel_cleaned": true,
    "barcode_verified": true,
    "no_visible_flaws": true,
    "frame_properly_assembled": true,
    "no_frame_damage": true,
    "corner_joints_secure": true,
    "frame_alignment_correct": true,
    "mirror_examination_passed": true
  }
}
```

**Response (200 OK)**:
```json
{
  "success": true,
  "data": {
    "validationResult": "PASS",
    "score": 100,
    "criteriaResults": [...],
    "timestamp": "2024-12-01T12:00:00Z"
  }
}
```

---

## Database Schema

### Pallets Table
```sql
CREATE TABLE pallets (
    id SERIAL PRIMARY KEY,
    mo_id INTEGER NOT NULL REFERENCES manufacturing_orders(id),
    pallet_number VARCHAR(50) UNIQUE NOT NULL,
    max_capacity INTEGER NOT NULL DEFAULT 25,
    current_panel_count INTEGER DEFAULT 0,
    status VARCHAR(20) NOT NULL DEFAULT 'OPEN',
    total_wattage DECIMAL(10,2) DEFAULT 0,
    avg_wattage DECIMAL(10,2) DEFAULT 0,
    min_wattage DECIMAL(10,2),
    max_wattage DECIMAL(10,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    completed_at TIMESTAMP,
    created_by VARCHAR(100) DEFAULT 'SYSTEM'
);

CREATE INDEX idx_pallets_mo_id ON pallets(mo_id);
CREATE INDEX idx_pallets_status ON pallets(status);
CREATE INDEX idx_pallets_pallet_number ON pallets(pallet_number);
```

### Pallet Panels Table
```sql
CREATE TABLE pallet_panels (
    id SERIAL PRIMARY KEY,
    pallet_id INTEGER NOT NULL REFERENCES pallets(id) ON DELETE CASCADE,
    panel_id UUID NOT NULL REFERENCES panels(id) ON DELETE CASCADE,
    position INTEGER NOT NULL,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    assigned_by VARCHAR(100) DEFAULT 'SYSTEM',
    UNIQUE(pallet_id, panel_id),
    UNIQUE(pallet_id, position)
);

CREATE INDEX idx_pallet_panels_pallet_id ON pallet_panels(pallet_id);
CREATE INDEX idx_pallet_panels_panel_id ON pallet_panels(panel_id);
```

### Station 2 Criteria Configuration
```sql
-- Station 2 criteria are stored in the stations table
-- criteria_config JSONB column contains:
{
  "STATION_2": {
    "name": "Framing",
    "criteria": {
      "panelTrimmed": {
        "id": "panel_trimmed",
        "label": "Panel Trimmed",
        "description": "Panel is properly trimmed to specifications",
        "type": "boolean",
        "required": true,
        "weight": 25
      },
      "panelCleaned": {
        "id": "panel_cleaned",
        "label": "Panel Cleaned",
        "description": "Panel surface is clean and free of debris",
        "type": "boolean",
        "required": true,
        "weight": 15
      },
      "barcodeVerified": {
        "id": "barcode_verified",
        "label": "Barcode Verified",
        "description": "Barcode is readable and matches panel",
        "type": "boolean",
        "required": true,
        "weight": 20
      },
      "noVisibleFlaws": {
        "id": "no_visible_flaws",
        "label": "No Visible Flaws",
        "description": "No visible flaws or defects on panel surface",
        "type": "boolean",
        "required": true,
        "weight": 40
      }
    },
    "lineSpecific": {
      "LINE_1": {
        "mirrorExamination": {
          "id": "mirror_examination_passed",
          "label": "Mirror Examination Passed",
          "description": "Mirror examination passed for Line 1",
          "type": "boolean",
          "required": true,
          "weight": 10
        }
      },
      "LINE_2": {
        "largePanelHandling": {
          "id": "large_panel_handling_verified",
          "label": "Large Panel Handling Verified",
          "description": "Large panel handling verified for Line 2",
          "type": "boolean",
          "required": true,
          "weight": 10
        }
      }
    }
  }
}
```

---

## Service Architecture

### PalletGenerationService

**Purpose**: Manages automatic and manual pallet creation

**Key Methods**:
```javascript
class PalletGenerationService {
  // Initialize service
  async initialize()
  
  // Get active manufacturing orders
  async getActiveManufacturingOrders()
  
  // Create automatic pallet
  async createAutomaticPallet(mo, panels)
  
  // Create manual pallet
  async createManualPallet(moId, options)
  
  // Generate unique pallet number
  async generatePalletNumber(moId)
  
  // Get generation statistics
  async getGenerationStatistics()
}
```

**Configuration**:
```javascript
{
  defaultCapacity: 25,
  largePanelCapacity: 26,
  autoGenerationEnabled: true,
  palletNumberPrefix: 'P',
  maxRetries: 3
}
```

### PalletDataService

**Purpose**: Compiles and validates pallet data

**Key Methods**:
```javascript
class PalletDataService {
  // Initialize service
  async initialize()
  
  // Compile comprehensive pallet data
  async compilePalletData(palletId)
  
  // Get pallet data summary
  async getPalletDataSummary(palletId)
  
  // Validate pallet data integrity
  async validatePalletData(palletInfo, panelData)
  
  // Calculate wattage statistics
  calculateWattageStatistics(panelData)
  
  // Calculate quality metrics
  calculateQualityMetrics(panelData)
}
```

### PalletSheetService

**Purpose**: Generates PDF pallet sheets with QR codes

**Key Methods**:
```javascript
class PalletSheetService {
  // Initialize service
  async initialize()
  
  // Generate pallet sheet PDF
  async generatePalletSheet(palletId, options)
  
  // Generate QR code
  async generateQRCode(palletData)
  
  // Create PDF document
  async createPDFDocument(palletData, qrCodeDataURL, options)
  
  // Cleanup old files
  async cleanupOldFiles()
}
```

**Configuration**:
```javascript
{
  pdf: {
    pageSize: 'A4',
    margin: 50,
    fontFamily: 'Helvetica'
  },
  qrCode: {
    size: 150,
    margin: 2,
    errorCorrectionLevel: 'M'
  },
  cleanup: {
    maxAge: 30, // days
    schedule: '0 2 * * *' // daily at 2 AM
  }
}
```

---

## Frontend Components

### Station2Interface Component

**Purpose**: Main interface for Station 2 operations

**Props**:
```typescript
interface Station2InterfaceProps {
  stationId: number;
  className?: string;
}
```

**Features**:
- Real-time pallet status monitoring
- Criteria validation interface
- Manual pallet operations
- Sheet generation controls
- Error handling and notifications

**State Management**:
```typescript
const [palletInfo, setPalletInfo] = useState<PalletInfo | null>(null);
const [isLoadingPallet, setIsLoadingPallet] = useState(false);
const [showPalletModal, setShowPalletModal] = useState(false);
const [isGeneratingSheet, setIsGeneratingSheet] = useState(false);
```

### PalletManagementDashboard Component

**Purpose**: Comprehensive pallet management interface

**Features**:
- Statistics dashboard
- Pallets table with actions
- Manual pallet creation
- Bulk operations
- Export capabilities

**Data Fetching**:
```typescript
// Load pallets with pagination and filtering
const loadPallets = useCallback(async (page = 1, limit = 50, filters = {}) => {
  const params = new URLSearchParams({
    page: page.toString(),
    limit: limit.toString(),
    ...filters
  });
  
  const response = await fetch(`/api/v1/pallets?${params}`);
  return response.json();
}, []);
```

---

## Integration Points

### Station Workflow Integration

**Integration with StationWorkflow Component**:
```typescript
// Station 2 extends base workflow functionality
<StationWorkflow 
  stationId={2}
  customCriteria={station2Criteria}
  onCriteriaValidation={handleStation2Validation}
  onPalletAssignment={handlePalletAssignment}
/>
```

### Manufacturing Order Integration

**MO Status Updates**:
```javascript
// Update MO when pallet is completed
await updateManufacturingOrder(moId, {
  completedQuantity: currentQuantity + palletPanelCount,
  status: newQuantity >= targetQuantity ? 'COMPLETED' : 'IN_PROGRESS'
});
```

### Quality System Integration

**Criteria Validation Flow**:
1. Panel arrives at Station 2
2. Inspector validates each criterion
3. System calculates pass/fail score
4. Panel assigned to appropriate pallet
5. Pallet triggers when capacity reached

### Event System Integration

**WebSocket Events**:
```javascript
// Emit real-time events
eventWebSocket.emit('pallet-created', {
  palletId,
  palletNumber,
  moId,
  panelCount
});

eventWebSocket.emit('sheet-generated', {
  palletId,
  downloadUrl,
  timestamp
});
```

---

## Testing Strategy

### Unit Tests

**Service Tests**:
```javascript
// PalletGenerationService tests
describe('PalletGenerationService', () => {
  test('should create automatic pallet', async () => {
    const result = await service.createAutomaticPallet(mo, panels);
    expect(result.status).toBe('COMPLETE');
  });
  
  test('should handle capacity validation', async () => {
    const result = await service.validateCapacity(panels, '72_CELL');
    expect(result.valid).toBe(true);
  });
});
```

**Component Tests**:
```javascript
// Station2Interface tests
describe('Station2Interface', () => {
  test('should render pallet status', () => {
    render(<Station2Interface stationId={2} />);
    expect(screen.getByText('Current Pallet')).toBeInTheDocument();
  });
  
  test('should handle pallet creation', async () => {
    const mockCreatePallet = jest.fn();
    render(<Station2Interface stationId={2} onCreatePallet={mockCreatePallet} />);
    
    fireEvent.click(screen.getByText('Create Manual Pallet'));
    await waitFor(() => {
      expect(mockCreatePallet).toHaveBeenCalled();
    });
  });
});
```

### Integration Tests

**API Integration Tests**:
```javascript
// Test complete pallet workflow
describe('Pallet API Integration', () => {
  test('should complete full pallet workflow', async () => {
    // 1. Create pallet
    const createResponse = await request(app)
      .post('/api/v1/pallets')
      .send({ moId: 1, manual: true });
    
    expect(createResponse.status).toBe(201);
    
    // 2. Get pallet data
    const dataResponse = await request(app)
      .get(`/api/v1/pallets/${palletId}/data`);
    
    expect(dataResponse.status).toBe(200);
    
    // 3. Generate sheet
    const sheetResponse = await request(app)
      .post(`/api/v1/pallets/${palletId}/generate-sheet`);
    
    expect(sheetResponse.status).toBe(201);
  });
});
```

### Performance Tests

**Load Testing**:
```javascript
// Test high-volume pallet operations
describe('Performance Tests', () => {
  test('should handle 100 concurrent pallet generations', async () => {
    const promises = Array.from({ length: 100 }, () =>
      service.createAutomaticPallet(mo, panels)
    );
    
    const results = await Promise.all(promises);
    expect(results).toHaveLength(100);
  });
});
```

---

## Deployment Guide

### Environment Setup

**Required Environment Variables**:
```bash
# Database
DB_HOST=localhost
DB_PORT=5432
DB_NAME=solar_panel_tracking
DB_USER=postgres
DB_PASSWORD=password

# AI Services (for testing)
ANTHROPIC_API_KEY=your_key_here
PERPLEXITY_API_KEY=your_key_here

# File Storage
PALLET_SHEETS_DIR=/var/app/pallet-sheets
QR_CODE_CACHE_DIR=/var/app/qr-codes
```

### Database Migration

**Run Migrations**:
```bash
# Apply pallet-related migrations
npm run migrate:pallet-tables
npm run migrate:pallet-indexes
npm run migrate:station2-criteria
```

### Service Initialization

**Startup Sequence**:
```javascript
// server.js initialization order
await palletGenerationService.initialize();
await palletDataService.initialize();
await palletSheetService.initialize();
```

### Frontend Build

**Build Process**:
```bash
# Install dependencies
npm install

# Build production bundle
npm run build

# Deploy to web server
npm run deploy
```

### Health Checks

**Service Health Endpoints**:
```javascript
// Health check endpoints
GET /api/v1/health/pallet-generation
GET /api/v1/health/pallet-data
GET /api/v1/health/pallet-sheets
```

### Monitoring

**Key Metrics**:
- Pallet generation rate
- Sheet generation success rate
- API response times
- Error rates by endpoint
- Database connection pool status

**Logging Configuration**:
```javascript
// Winston logging setup
const logger = winston.createLogger({
  level: 'info',
  format: winston.format.combine(
    winston.format.timestamp(),
    winston.format.json()
  ),
  transports: [
    new winston.transports.File({ filename: 'logs/pallet-generation.log' }),
    new winston.transports.Console()
  ]
});
```

---

## Troubleshooting Guide

### Common Issues

#### Service Initialization Failures
**Symptoms**: Services fail to start
**Solutions**:
1. Check database connectivity
2. Verify environment variables
3. Check file system permissions
4. Review service logs

#### PDF Generation Issues
**Symptoms**: PDFs not generating or corrupted
**Solutions**:
1. Check PDFKit installation
2. Verify QR code generation
3. Check file system space
4. Review template formatting

#### Database Connection Issues
**Symptoms**: Database queries failing
**Solutions**:
1. Check connection pool status
2. Verify database credentials
3. Check network connectivity
4. Review query performance

### Debug Mode

**Enable Debug Logging**:
```javascript
// Set debug environment variable
process.env.DEBUG = 'station2:*';

// Debug service operations
DEBUG=station2:pallet-generation npm start
```

### Performance Monitoring

**Key Performance Indicators**:
- Pallet creation time: < 5 seconds
- Data compilation time: < 2 seconds
- Sheet generation time: < 3 seconds
- API response time: < 1 second

---

*Last Updated: January 2025*
*Version: 1.0*
*Document Owner: Development Team*
