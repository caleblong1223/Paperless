# Station 3 - Junction Box Implementation Technical Documentation

## Table of Contents
1. [Architecture Overview](#architecture-overview)
2. [System Components](#system-components)
3. [API Documentation](#api-documentation)
4. [Database Schema](#database-schema)
5. [Offline Storage System](#offline-storage-system)
6. [Synchronization Engine](#synchronization-engine)
7. [Performance Monitoring](#performance-monitoring)
8. [Security Implementation](#security-implementation)
9. [Testing Framework](#testing-framework)
10. [Deployment Guide](#deployment-guide)
11. [Maintenance Procedures](#maintenance-procedures)

## Architecture Overview

Station 3 implements a comprehensive offline-first architecture designed for manufacturing environments with intermittent network connectivity.

### System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                    Station 3 Architecture                   │
├─────────────────────────────────────────────────────────────┤
│  Frontend Layer (React + TypeScript)                       │
│  ├── Station3Interface.tsx                                 │
│  ├── Station3OperationModal.tsx                            │
│  ├── Station3CriteriaModal.tsx                             │
│  ├── USBExportModal.tsx                                    │
│  ├── PerformanceDashboard.tsx                              │
│  └── Custom Hooks (useStation3, useUSBExport)             │
├─────────────────────────────────────────────────────────────┤
│  Service Layer (Frontend)                                  │
│  ├── station3Service.ts                                    │
│  ├── usbExportService.ts                                   │
│  └── Offline Storage (IndexedDB/Dexie.js)                  │
├─────────────────────────────────────────────────────────────┤
│  API Layer (Express.js)                                    │
│  ├── /api/v1/stations/3/*                                  │
│  ├── /api/v1/offline/*                                     │
│  ├── /api/v1/sync/*                                        │
│  ├── /api/v1/usb-export/*                                  │
│  └── /api/v1/performance/*                                 │
├─────────────────────────────────────────────────────────────┤
│  Business Logic Layer (Node.js Services)                   │
│  ├── station3Service.js                                    │
│  ├── offlineStorageService.js                              │
│  ├── offlineOperationsService.js                           │
│  ├── syncEngineService.js                                  │
│  ├── usbExportService.js                                   │
│  └── performanceMonitoringService.js                       │
├─────────────────────────────────────────────────────────────┤
│  Data Layer                                                 │
│  ├── PostgreSQL (Central Database)                         │
│  ├── SQLite (Local Offline Database)                       │
│  ├── IndexedDB (Frontend Offline Storage)                  │
│  └── Redis (Caching & Session Storage)                     │
└─────────────────────────────────────────────────────────────┘
```

### Key Design Principles

1. **Offline-First**: System operates fully offline with automatic sync
2. **Data Integrity**: Comprehensive validation and conflict resolution
3. **Performance Monitoring**: Real-time monitoring and optimization
4. **Scalability**: Modular design for easy scaling and maintenance
5. **Reliability**: Built-in error handling and recovery mechanisms

## System Components

### Frontend Components

#### Station3Interface.tsx
**Purpose**: Main interface for Station 3 operations
**Key Features**:
- Panel scanning and validation
- Workflow step management
- Real-time status indicators
- Integration with all subsystems

```typescript
interface Station3InterfaceProps {
  isOpen: boolean;
  onClose: () => void;
}

// Key state management
const [currentPanel, setCurrentPanel] = useState<Station3Panel | null>(null);
const [showOperationModal, setShowOperationModal] = useState(false);
const [showSyncModal, setShowSyncModal] = useState(false);
const [showUSBExportModal, setShowUSBExportModal] = useState(false);
const [showPerformanceDashboard, setShowPerformanceDashboard] = useState(false);
```

#### Station3OperationModal.tsx
**Purpose**: Modal for recording individual operations
**Key Features**:
- Operation type selection
- Parameter input and validation
- Result recording (pass/fail/pending)
- Notes and observations

#### Station3CriteriaModal.tsx
**Purpose**: Modal for criteria validation and inspection
**Key Features**:
- Criteria checklist management
- Validation result recording
- Inspection documentation
- Quality assurance tracking

#### USBExportModal.tsx
**Purpose**: Modal for USB data export operations
**Key Features**:
- Export format selection (CSV, JSON, SQL, Excel)
- Data type filtering
- Date range selection
- Export progress tracking

#### PerformanceDashboard.tsx
**Purpose**: Real-time performance monitoring dashboard
**Key Features**:
- Live performance metrics
- Trend analysis and visualization
- Alert management
- Historical data analysis

### Backend Services

#### station3Service.js
**Purpose**: Core business logic for Station 3 operations
**Key Methods**:
```javascript
class Station3Service {
  async processBarcode(barcode, operatorId)
  async recordOperation(operationData)
  async submitInspection(inspectionData)
  async getStatistics(timeRange)
  async validateCriteria(criteriaData)
}
```

#### offlineStorageService.js
**Purpose**: Enhanced offline storage management
**Key Features**:
- SQLite integration for local storage
- Data validation and integrity checks
- Automatic backup and recovery
- Storage optimization

#### syncEngineService.js
**Purpose**: Advanced data synchronization engine
**Key Features**:
- Conflict resolution strategies
- Incremental synchronization
- Network interruption handling
- Data consistency management

#### performanceMonitoringService.js
**Purpose**: Real-time performance monitoring
**Key Features**:
- System metrics collection
- Performance trend analysis
- Automated alerting
- Optimization recommendations

## API Documentation

### Station 3 API Endpoints

#### Panel Operations
```http
POST /api/v1/stations/3/scan
Content-Type: application/json
Authorization: Bearer <token>

{
  "barcode": "CRSYYFBPP12345",
  "operatorId": "user123"
}

Response:
{
  "success": true,
  "data": {
    "panel": {
      "id": "panel123",
      "barcode": "CRSYYFBPP12345",
      "type": "mono-crystalline",
      "line": "line1",
      "status": "ready"
    },
    "workflow": {
      "currentStep": 3001,
      "totalSteps": 6,
      "steps": [...]
    }
  }
}
```

#### Operation Recording
```http
POST /api/v1/stations/3/operations
Content-Type: application/json
Authorization: Bearer <token>

{
  "panelId": "panel123",
  "operationType": "potting_gel_application",
  "stepId": 3002,
  "parameters": {
    "temperature": 25.5,
    "pressure": 1.2,
    "applicationTime": 120
  },
  "result": "pass",
  "notes": "Applied successfully"
}

Response:
{
  "success": true,
  "data": {
    "operationId": "op123",
    "timestamp": "2024-01-15T10:30:00Z",
    "status": "recorded"
  }
}
```

#### Inspection Submission
```http
POST /api/v1/stations/3/inspect
Content-Type: application/json
Authorization: Bearer <token>

{
  "panelId": "panel123",
  "criteria": {
    "pottingGelApplied": true,
    "jboxSoldered": true,
    "jboxCapped": true,
    "elTested": true,
    "barcodeVerified": true,
    "evaBacksheetAlignment": true
  },
  "overallResult": "pass",
  "inspectorNotes": "All criteria met"
}

Response:
{
  "success": true,
  "data": {
    "inspectionId": "insp123",
    "timestamp": "2024-01-15T10:35:00Z",
    "result": "pass"
  }
}
```

### Offline API Endpoints

#### Health Check
```http
GET /api/v1/offline/health

Response:
{
  "healthy": true,
  "storage": {
    "type": "sqlite",
    "size": "256MB",
    "records": 1500
  },
  "sync": {
    "status": "ready",
    "pendingOperations": 0
  }
}
```

#### Batch Operations
```http
POST /api/v1/offline/batch-operations
Content-Type: application/json

{
  "operations": [
    {
      "type": "create",
      "table": "operations",
      "data": {...}
    },
    {
      "type": "update",
      "table": "panels",
      "data": {...}
    }
  ]
}
```

### Sync API Endpoints

#### Manual Sync
```http
POST /api/v1/sync/manual
Content-Type: application/json

{
  "force": false,
  "dataTypes": ["operations", "panels", "inspections"]
}

Response:
{
  "success": true,
  "data": {
    "syncId": "sync123",
    "status": "completed",
    "recordsProcessed": 25,
    "conflictsResolved": 2,
    "duration": "2.5s"
  }
}
```

### Performance API Endpoints

#### Performance Dashboard
```http
GET /api/v1/performance/dashboard

Response:
{
  "success": true,
  "data": {
    "timestamp": "2024-01-15T10:30:00Z",
    "metrics": {
      "api_response_time_avg": 150,
      "memory_usage_percent": 65,
      "error_rate_percent": 1.2,
      "throughput_ops_per_minute": 25
    },
    "alerts": [],
    "summary": {
      "systemHealth": 95,
      "performanceScore": 88
    }
  }
}
```

## Database Schema

### Central Database (PostgreSQL)

#### Operations Table
```sql
CREATE TABLE operations (
    id SERIAL PRIMARY KEY,
    panel_id VARCHAR(50) NOT NULL,
    operation_type VARCHAR(100) NOT NULL,
    step_id INTEGER NOT NULL,
    parameters JSONB,
    result VARCHAR(20) NOT NULL,
    notes TEXT,
    operator_id VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### Inspections Table
```sql
CREATE TABLE inspections (
    id SERIAL PRIMARY KEY,
    panel_id VARCHAR(50) NOT NULL,
    criteria JSONB NOT NULL,
    overall_result VARCHAR(20) NOT NULL,
    inspector_notes TEXT,
    inspector_id VARCHAR(50) NOT NULL,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### Sync Log Table
```sql
CREATE TABLE sync_logs (
    id SERIAL PRIMARY KEY,
    sync_id VARCHAR(100) UNIQUE NOT NULL,
    sync_type VARCHAR(50) NOT NULL,
    status VARCHAR(20) NOT NULL,
    records_processed INTEGER DEFAULT 0,
    conflicts_resolved INTEGER DEFAULT 0,
    duration_ms INTEGER,
    error_message TEXT,
    timestamp TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Local Database (SQLite)

#### Offline Operations Table
```sql
CREATE TABLE offline_operations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    local_id VARCHAR(100) UNIQUE NOT NULL,
    operation_type VARCHAR(50) NOT NULL,
    data JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    sync_status VARCHAR(20) DEFAULT 'pending',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    synced_at DATETIME
);
```

## Offline Storage System

### Frontend Storage (IndexedDB/Dexie.js)

#### Database Configuration
```typescript
import Dexie from 'dexie';

class Station3Database extends Dexie {
  operations!: Table<Operation>;
  panels!: Table<Panel>;
  inspections!: Table<Inspection>;
  syncQueue!: Table<SyncOperation>;

  constructor() {
    super('Station3Database');
    this.version(1).stores({
      operations: '++id, panelId, operationType, timestamp, status',
      panels: '++id, barcode, type, line, status, timestamp',
      inspections: '++id, panelId, criteria, result, timestamp',
      syncQueue: '++id, operationType, data, status, timestamp'
    });
  }
}
```

### Backend Storage (SQLite)

#### Storage Service Implementation
```javascript
class OfflineStorageService {
  constructor() {
    this.db = new Database('./data/station3_offline.db');
    this.initializeTables();
  }

  async storeOperation(operationData) {
    const query = `
      INSERT INTO offline_operations (local_id, operation_type, data, status)
      VALUES (?, ?, ?, ?)
    `;
    
    return this.db.prepare(query).run(
      operationData.localId,
      'operation',
      JSON.stringify(operationData),
      'pending'
    );
  }

  async getPendingOperations() {
    const query = `
      SELECT * FROM offline_operations 
      WHERE sync_status = 'pending'
      ORDER BY created_at ASC
    `;
    
    return this.db.prepare(query).all();
  }
}
```

## Synchronization Engine

### Conflict Resolution Strategies

#### Timestamp-Based Resolution
```javascript
class SyncEngine {
  resolveConflict(localData, remoteData) {
    const localTime = new Date(localData.updated_at);
    const remoteTime = new Date(remoteData.updated_at);
    
    if (localTime > remoteTime) {
      return { strategy: 'client-wins', data: localData };
    } else if (remoteTime > localTime) {
      return { strategy: 'server-wins', data: remoteData };
    } else {
      return { strategy: 'manual', data: { local: localData, remote: remoteData } };
    }
  }
}
```

#### Field-Level Merging
```javascript
mergeData(localData, remoteData) {
  const merged = { ...localData };
  
  // Merge non-conflicting fields
  Object.keys(remoteData).forEach(key => {
    if (!merged[key] || merged[key] === localData[key]) {
      merged[key] = remoteData[key];
    }
  });
  
  return merged;
}
```

### Network Interruption Handling

#### Queue Management
```javascript
class NetworkManager {
  constructor() {
    this.isOnline = navigator.onLine;
    this.syncQueue = [];
    this.retryAttempts = 0;
    this.maxRetries = 3;
    
    this.setupEventListeners();
  }

  setupEventListeners() {
    window.addEventListener('online', () => {
      this.isOnline = true;
      this.processSyncQueue();
    });
    
    window.addEventListener('offline', () => {
      this.isOnline = false;
      this.queuePendingOperations();
    });
  }

  async processSyncQueue() {
    while (this.syncQueue.length > 0 && this.isOnline) {
      const operation = this.syncQueue.shift();
      try {
        await this.syncOperation(operation);
      } catch (error) {
        if (this.retryAttempts < this.maxRetries) {
          this.retryAttempts++;
          this.syncQueue.unshift(operation);
          setTimeout(() => this.processSyncQueue(), 5000);
        }
      }
    }
  }
}
```

## Performance Monitoring

### Metrics Collection

#### System Metrics
```javascript
class PerformanceMonitoring {
  collectSystemMetrics() {
    return {
      memory: process.memoryUsage(),
      cpu: this.getCpuUsage(),
      disk: this.getDiskUsage(),
      network: this.getNetworkStats(),
      timestamp: new Date().toISOString()
    };
  }

  recordApiCall(responseTime, success, error) {
    this.metrics.set('api_calls_total', 
      (this.metrics.get('api_calls_total') || 0) + 1);
    
    if (success) {
      this.metrics.set('api_calls_success', 
        (this.metrics.get('api_calls_success') || 0) + 1);
    } else {
      this.metrics.set('api_calls_error', 
        (this.metrics.get('api_calls_error') || 0) + 1);
    }
    
    this.updateAverageMetric('api_response_time_avg', responseTime);
  }
}
```

### Alert System

#### Threshold Configuration
```javascript
const thresholds = {
  apiResponseTime: { warning: 500, critical: 1000 },
  memoryUsage: { warning: 80, critical: 95 },
  errorRate: { warning: 5, critical: 10 },
  throughput: { warning: 10, critical: 5 }
};

class AlertManager {
  checkThresholds() {
    for (const [metricName, threshold] of Object.entries(thresholds)) {
      const currentValue = this.getCurrentMetric(metricName);
      
      if (currentValue >= threshold.critical) {
        this.generateAlert(metricName, currentValue, 'critical');
      } else if (currentValue >= threshold.warning) {
        this.generateAlert(metricName, currentValue, 'warning');
      }
    }
  }
}
```

## Security Implementation

### Authentication & Authorization

#### JWT Token Validation
```javascript
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ error: 'Access token required' });
  }

  jwt.verify(token, process.env.JWT_SECRET, (err, user) => {
    if (err) {
      return res.status(403).json({ error: 'Invalid token' });
    }
    
    req.user = user;
    next();
  });
};
```

#### Role-Based Access Control
```javascript
const requirePermission = (permission) => {
  return (req, res, next) => {
    if (!req.user.permissions.includes(permission)) {
      return res.status(403).json({ 
        error: 'Insufficient permissions',
        required: permission
      });
    }
    next();
  };
};
```

### Data Validation

#### Input Sanitization
```javascript
const sanitizeInput = (data) => {
  const sanitized = {};
  
  Object.keys(data).forEach(key => {
    if (typeof data[key] === 'string') {
      sanitized[key] = data[key].trim().replace(/[<>]/g, '');
    } else {
      sanitized[key] = data[key];
    }
  });
  
  return sanitized;
};
```

## Testing Framework

### Unit Tests

#### Service Testing
```javascript
describe('Station3Service', () => {
  beforeEach(() => {
    this.service = new Station3Service();
    this.mockDb = jest.mock('./database');
  });

  test('should process barcode correctly', async () => {
    const barcode = 'CRSYYFBPP12345';
    const operatorId = 'user123';
    
    const result = await this.service.processBarcode(barcode, operatorId);
    
    expect(result.success).toBe(true);
    expect(result.data.panel.barcode).toBe(barcode);
  });

  test('should handle invalid barcode', async () => {
    const barcode = 'INVALID123';
    
    await expect(this.service.processBarcode(barcode, 'user123'))
      .rejects.toThrow('Invalid barcode format');
  });
});
```

#### Component Testing
```typescript
import { render, screen, fireEvent } from '@testing-library/react';
import Station3Interface from '../Station3Interface';

describe('Station3Interface', () => {
  test('should render scan button', () => {
    render(<Station3Interface isOpen={true} onClose={jest.fn()} />);
    
    expect(screen.getByText('Scan Panel')).toBeInTheDocument();
  });

  test('should open operation modal on scan', () => {
    render(<Station3Interface isOpen={true} onClose={jest.fn()} />);
    
    fireEvent.click(screen.getByText('Scan Panel'));
    
    expect(screen.getByText('Record Operation')).toBeInTheDocument();
  });
});
```

### Integration Tests

#### API Testing
```javascript
describe('Station 3 API', () => {
  test('POST /api/v1/stations/3/scan', async () => {
    const response = await request(app)
      .post('/api/v1/stations/3/scan')
      .set('Authorization', `Bearer ${validToken}`)
      .send({
        barcode: 'CRSYYFBPP12345',
        operatorId: 'user123'
      })
      .expect(200);

    expect(response.body.success).toBe(true);
    expect(response.body.data.panel.barcode).toBe('CRSYYFBPP12345');
  });
});
```

## Deployment Guide

### Environment Setup

#### Production Environment
```bash
# Install dependencies
npm install --production

# Set environment variables
export NODE_ENV=production
export DATABASE_URL=postgresql://user:pass@host:port/db
export JWT_SECRET=your-secret-key
export REDIS_URL=redis://host:port

# Initialize database
npm run db:migrate

# Start application
npm start
```

#### Development Environment
```bash
# Install all dependencies
npm install

# Set development environment
export NODE_ENV=development

# Start development server
npm run dev
```

### Docker Deployment

#### Dockerfile
```dockerfile
FROM node:18-alpine

WORKDIR /app

COPY package*.json ./
RUN npm ci --only=production

COPY . .

EXPOSE 3000

CMD ["npm", "start"]
```

#### Docker Compose
```yaml
version: '3.8'
services:
  station3-app:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://postgres:password@db:5432/station3
    depends_on:
      - db
      - redis

  db:
    image: postgres:14
    environment:
      - POSTGRES_DB=station3
      - POSTGRES_USER=postgres
      - POSTGRES_PASSWORD=password
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:6-alpine
    volumes:
      - redis_data:/data

volumes:
  postgres_data:
  redis_data:
```

## Maintenance Procedures

### Regular Maintenance

#### Daily Tasks
1. **System Health Check**
   ```bash
   # Check system status
   curl http://localhost:3000/api/v1/performance/health
   
   # Review performance metrics
   curl http://localhost:3000/api/v1/performance/dashboard
   ```

2. **Database Maintenance**
   ```sql
   -- Check database size
   SELECT pg_size_pretty(pg_database_size('station3'));
   
   -- Clean up old logs
   DELETE FROM sync_logs WHERE timestamp < NOW() - INTERVAL '30 days';
   ```

#### Weekly Tasks
1. **Performance Analysis**
   - Review performance trends
   - Analyze error rates
   - Check resource usage patterns

2. **Data Backup**
   ```bash
   # Backup database
   pg_dump station3 > backup_$(date +%Y%m%d).sql
   
   # Backup offline storage
   cp -r ./data/offline_storage ./backups/offline_$(date +%Y%m%d)
   ```

#### Monthly Tasks
1. **System Optimization**
   - Analyze performance bottlenecks
   - Optimize database queries
   - Update system dependencies

2. **Security Review**
   - Review access logs
   - Update security patches
   - Audit user permissions

### Troubleshooting Procedures

#### Common Issues

1. **High Memory Usage**
   ```bash
   # Check memory usage
   free -h
   
   # Restart application
   systemctl restart station3-app
   ```

2. **Database Connection Issues**
   ```bash
   # Check database status
   systemctl status postgresql
   
   # Test connection
   psql -h localhost -U postgres -d station3 -c "SELECT 1;"
   ```

3. **Sync Failures**
   ```bash
   # Check sync logs
   tail -f logs/sync.log
   
   # Manual sync
   curl -X POST http://localhost:3000/api/v1/sync/manual
   ```

---

*Last Updated: [Current Date]*
*Version: 1.0*
*Document ID: STATION3-TECHNICAL-v1.0*
