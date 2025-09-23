# Station 4 Technical Documentation
## System Architecture and Implementation

### Table of Contents
1. [System Overview](#system-overview)
2. [Architecture](#architecture)
3. [API Documentation](#api-documentation)
4. [Database Schema](#database-schema)
5. [Frontend Components](#frontend-components)
6. [Backend Services](#backend-services)
7. [Integration Points](#integration-points)
8. [Configuration](#configuration)
9. [Deployment](#deployment)
10. [Maintenance](#maintenance)

---

## System Overview

Station 4 is a comprehensive performance testing and quality inspection system for solar panel manufacturing. It integrates multiple testing equipment, data management systems, and quality control processes into a unified workflow.

### Key Components
- **Frontend Interface**: React-based PWA for operator interaction
- **Backend API**: Node.js/Express RESTful services
- **Database**: PostgreSQL for data persistence
- **Equipment Integration**: High Pot Tester, EL Test Equipment, Printer
- **Analytics Engine**: Real-time analytics and reporting
- **Offline Support**: SQLite/IndexedDB for offline operations

### Technology Stack
- **Frontend**: React 18, TypeScript, Tailwind CSS, Vite
- **Backend**: Node.js, Express.js, PostgreSQL
- **Authentication**: JWT tokens with role-based access
- **Real-time**: WebSocket connections for live updates
- **Testing**: Jest, Supertest, React Testing Library
- **Deployment**: Docker containers with CI/CD pipeline

---

## Architecture

### High-Level Architecture
```
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│   Frontend PWA  │    │   Backend API   │    │   Database      │
│                 │    │                 │    │                 │
│  React/TS/Vite  │◄──►│ Node.js/Express │◄──►│   PostgreSQL    │
│  Tailwind CSS   │    │   RESTful API   │    │   SQLite        │
│  Offline Store  │    │   WebSocket     │    │   IndexedDB     │
└─────────────────┘    └─────────────────┘    └─────────────────┘
         │                       │                       │
         │                       │                       │
         ▼                       ▼                       ▼
┌─────────────────┐    ┌─────────────────┐    ┌─────────────────┐
│  Equipment      │    │   Analytics     │    │   File Storage  │
│  Integration    │    │   Engine        │    │                 │
│                 │    │                 │    │   Images        │
│ High Pot Tester │    │ Real-time Data  │    │   Reports       │
│ EL Test Equip.  │    │ SPC Charts      │    │   Logs          │
│ Sticker Printer │    │ Predictions     │    │   Backups       │
└─────────────────┘    └─────────────────┘    └─────────────────┘
```

### Component Architecture
```
Frontend/
├── components/
│   ├── stations/
│   │   ├── Station4Interface.tsx
│   │   ├── WorkflowCompletionInterface.tsx
│   │   └── analytics/
│   │       └── Station4AnalyticsDashboard.tsx
│   ├── common/
│   │   ├── Card.tsx
│   │   ├── Button.tsx
│   │   └── StatusIndicator.tsx
│   └── __tests__/
├── hooks/
│   └── useStation4.ts
├── services/
│   ├── station4Service.ts
│   ├── station4AnalyticsService.ts
│   └── station4OfflineService.ts
└── utils/
    └── logger.ts

Backend/
├── controllers/
│   └── station4/
│       ├── station4Controller.js
│       └── analyticsController.js
├── services/
│   ├── station4Service.js
│   ├── station4AnalyticsService.js
│   ├── workflowCompletionService.js
│   ├── printerService.js
│   └── equipmentService.js
├── routes/
│   └── station4Routes.js
├── middleware/
│   ├── auth.js
│   ├── validation.js
│   └── logger.js
└── test/
    └── station4/
        ├── integration.test.js
        ├── services.test.js
        └── performance.test.js
```

---

## API Documentation

### Base URL
```
Production: https://api.solarpanel.com/v1/station4
Development: http://localhost:3000/api/v1/station4
```

### Authentication
All endpoints require JWT authentication:
```http
Authorization: Bearer <jwt_token>
```

### Endpoints

#### Panel Data Management
```http
GET /panel/:panelId
```
**Description**: Retrieve panel data for Station 4 processing
**Parameters**:
- `panelId` (string): Panel barcode or ID

**Response**:
```json
{
  "success": true,
  "data": {
    "barcode": "PANEL-123",
    "panelType": "72",
    "lineNumber": 2,
    "status": "in_progress",
    "currentStep": 3,
    "totalSteps": 6,
    "specifications": {
      "ratedWattage": 400,
      "minEfficiency": 17.5,
      "minFillFactor": 0.78
    }
  }
}
```

#### Performance Data
```http
POST /performance-data
```
**Description**: Save performance test data
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "wattage": 425.5,
  "vmp": 36.2,
  "imp": 11.8,
  "voc": 42.1,
  "isc": 12.5,
  "fillFactor": 0.78,
  "efficiency": 19.2,
  "temperature": 25.0,
  "irradiance": 1000.0
}
```

#### High Pot Test
```http
POST /high-pot-test
```
**Description**: Perform high voltage safety test
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "testVoltage": 1500,
  "testDuration": 60,
  "leakageCurrent": 0.5,
  "testResult": "pass"
}
```

#### EL Test (Line 2 Only)
```http
POST /el-test
```
**Description**: Perform electroluminescence test
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "imagePath": "/images/el-test-123.jpg",
  "analysisResult": "pass",
  "defectsDetected": [],
  "confidence": 0.95
}
```

#### Quality Inspection
```http
POST /quality-inspection
```
**Description**: Save quality inspection results
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "overallResult": "pass",
  "criteria": [
    {
      "name": "Visual Inspection",
      "score": 95,
      "weight": 0.3,
      "result": "pass"
    }
  ],
  "totalScore": 97.5,
  "comments": "Panel meets all quality standards"
}
```

#### Sticker Printing
```http
POST /print-sticker
```
**Description**: Print panel identification sticker
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "printerId": "printer-001",
  "templateId": "standard-template",
  "printData": {
    "barcode": "PANEL-123",
    "wattage": 425.5,
    "efficiency": 19.2,
    "date": "2024-01-15T10:30:00Z"
  }
}
```

#### Workflow Completion
```http
POST /complete-workflow
```
**Description**: Complete Station 4 workflow
**Body**:
```json
{
  "panelId": "PANEL-123",
  "operatorId": "OP-001",
  "completionType": "normal",
  "finalValidation": true
}
```

#### Analytics Endpoints
```http
GET /analytics?timeRange=week
GET /quality-metrics?timeRange=week
GET /performance-analytics?timeRange=week
GET /spc-data?metric=wattage&timeRange=week
GET /predictive-analytics?timeRange=week
```

#### Equipment Management
```http
GET /equipment-status
POST /calibrate-equipment
```

### Error Responses
```json
{
  "success": false,
  "message": "Error description",
  "code": "ERROR_CODE",
  "details": {
    "field": "Specific field error"
  }
}
```

### HTTP Status Codes
- `200`: Success
- `400`: Bad Request (validation error)
- `401`: Unauthorized
- `403`: Forbidden
- `404`: Not Found
- `500`: Internal Server Error

---

## Database Schema

### Core Tables

#### panels
```sql
CREATE TABLE panels (
    id SERIAL PRIMARY KEY,
    barcode VARCHAR(50) UNIQUE NOT NULL,
    panel_type VARCHAR(20) NOT NULL,
    line_number INTEGER NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### performance_data
```sql
CREATE TABLE performance_data (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    wattage DECIMAL(8,2) NOT NULL,
    vmp DECIMAL(6,2) NOT NULL,
    imp DECIMAL(6,2) NOT NULL,
    voc DECIMAL(6,2) NOT NULL,
    isc DECIMAL(6,2) NOT NULL,
    fill_factor DECIMAL(4,3) NOT NULL,
    efficiency DECIMAL(5,2) NOT NULL,
    temperature DECIMAL(4,1) DEFAULT 25.0,
    irradiance DECIMAL(6,1) DEFAULT 1000.0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### high_pot_tests
```sql
CREATE TABLE high_pot_tests (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    test_voltage INTEGER NOT NULL,
    test_duration INTEGER NOT NULL,
    leakage_current DECIMAL(6,3) NOT NULL,
    test_result VARCHAR(10) NOT NULL,
    test_conditions JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### el_tests
```sql
CREATE TABLE el_tests (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    image_path VARCHAR(255),
    analysis_result VARCHAR(10) NOT NULL,
    defects_detected JSONB,
    confidence DECIMAL(4,3),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### quality_inspections
```sql
CREATE TABLE quality_inspections (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    overall_result VARCHAR(10) NOT NULL,
    criteria JSONB NOT NULL,
    total_score DECIMAL(5,2) NOT NULL,
    comments TEXT,
    inspector_name VARCHAR(100),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### print_jobs
```sql
CREATE TABLE print_jobs (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    printer_id VARCHAR(50) NOT NULL,
    template_id VARCHAR(50) NOT NULL,
    print_data JSONB NOT NULL,
    status VARCHAR(20) DEFAULT 'pending',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

#### workflow_completions
```sql
CREATE TABLE workflow_completions (
    id SERIAL PRIMARY KEY,
    panel_id INTEGER REFERENCES panels(id),
    operator_id VARCHAR(50) NOT NULL,
    completion_type VARCHAR(20) NOT NULL,
    final_validation BOOLEAN DEFAULT false,
    compliance_score DECIMAL(5,2),
    audit_trail JSONB,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Analytics Tables

#### production_metrics
```sql
CREATE TABLE production_metrics (
    id SERIAL PRIMARY KEY,
    station_id VARCHAR(20) NOT NULL,
    date DATE NOT NULL,
    total_panels INTEGER DEFAULT 0,
    completed_panels INTEGER DEFAULT 0,
    average_cycle_time DECIMAL(6,2),
    efficiency_rate DECIMAL(5,2),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(station_id, date)
);
```

#### quality_trends
```sql
CREATE TABLE quality_trends (
    id SERIAL PRIMARY KEY,
    station_id VARCHAR(20) NOT NULL,
    date DATE NOT NULL,
    pass_rate DECIMAL(5,2) NOT NULL,
    defect_rate DECIMAL(5,2) NOT NULL,
    trend_direction VARCHAR(10),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(station_id, date)
);
```

#### defect_analysis
```sql
CREATE TABLE defect_analysis (
    id SERIAL PRIMARY KEY,
    station_id VARCHAR(20) NOT NULL,
    date DATE NOT NULL,
    defect_type VARCHAR(50) NOT NULL,
    count INTEGER NOT NULL,
    percentage DECIMAL(5,2) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
```

### Indexes
```sql
-- Performance indexes
CREATE INDEX idx_panels_barcode ON panels(barcode);
CREATE INDEX idx_panels_status ON panels(status);
CREATE INDEX idx_performance_data_panel_id ON performance_data(panel_id);
CREATE INDEX idx_performance_data_created_at ON performance_data(created_at);
CREATE INDEX idx_high_pot_tests_panel_id ON high_pot_tests(panel_id);
CREATE INDEX idx_el_tests_panel_id ON el_tests(panel_id);
CREATE INDEX idx_quality_inspections_panel_id ON quality_inspections(panel_id);

-- Analytics indexes
CREATE INDEX idx_production_metrics_station_date ON production_metrics(station_id, date);
CREATE INDEX idx_quality_trends_station_date ON quality_trends(station_id, date);
CREATE INDEX idx_defect_analysis_station_date ON defect_analysis(station_id, date);
```

---

## Frontend Components

### Station4Interface
Main interface component for Station 4 operations.

**Props**:
- `stationId: string` - Station identifier

**State Management**:
- Uses `useStation4` hook for centralized state
- Manages panel data, workflow status, and equipment status
- Handles offline/online synchronization

**Key Features**:
- Real-time status updates
- Offline operation support
- Error handling and recovery
- Progress tracking

### WorkflowCompletionInterface
Handles the final workflow completion process.

**Features**:
- Data validation before completion
- Compliance reporting
- Audit trail generation
- Final status updates

### Station4AnalyticsDashboard
Comprehensive analytics and reporting interface.

**Features**:
- Production metrics visualization
- Quality trend analysis
- Defect analysis charts
- Performance analytics
- Report generation and export

### Custom Hooks

#### useStation4
Centralized state management for Station 4 operations.

**Returns**:
```typescript
{
  data: Station4Data,
  isLoadingPanel: boolean,
  isSavingPerformance: boolean,
  isRunningTest: boolean,
  isSavingQuality: boolean,
  isPrinting: boolean,
  isCompletingWorkflow: boolean,
  error: string | null,
  isOffline: boolean,
  lastSyncTime: string | null,
  loadCurrentPanel: (barcode: string) => Promise<void>,
  savePerformanceData: (data: PerformanceData) => Promise<void>,
  performHighPotTest: (data: HighPotTestData) => Promise<void>,
  performELTest: (data: ELTestData) => Promise<void>,
  saveQualityInspection: (data: QualityInspectionData) => Promise<void>,
  printSticker: (data: PrintData) => Promise<void>,
  completeWorkflow: (data: CompletionData) => Promise<void>,
  validatePerformanceData: (data: PerformanceData) => boolean,
  clearError: () => void,
  syncOfflineData: () => Promise<void>,
  getOfflineStatus: () => Promise<OfflineStatus>
}
```

### Services

#### station4Service
API communication layer for Station 4 operations.

**Methods**:
- `getPanelData(panelId: string)`
- `savePerformanceData(data: PerformanceData)`
- `performHighPotTest(data: HighPotTestData)`
- `performELTest(data: ELTestData)`
- `saveQualityInspection(data: QualityInspectionData)`
- `printSticker(data: PrintData)`
- `completeWorkflow(data: CompletionData)`

#### station4OfflineService
Offline operation management and synchronization.

**Features**:
- Local data storage
- Operation queuing
- Automatic synchronization
- Conflict resolution

---

## Backend Services

### station4Service
Core business logic for Station 4 operations.

**Key Methods**:
- `savePerformanceData(data)` - Validate and save performance test data
- `performHighPotTest(data)` - Execute high voltage safety test
- `performELTest(data)` - Perform electroluminescence test (Line 2 only)
- `saveQualityInspection(data)` - Process quality inspection results
- `printSticker(data)` - Generate and print panel labels
- `completeWorkflow(data)` - Finalize panel processing

### station4AnalyticsService
Analytics and reporting functionality.

**Key Methods**:
- `getAnalyticsData(stationId, timeRange)` - Comprehensive analytics
- `getProductionMetrics(stationId, timeRange)` - Production statistics
- `getQualityTrends(stationId, timeRange)` - Quality trend analysis
- `getDefectAnalysis(stationId, timeRange)` - Defect breakdown
- `getPerformanceAnalytics(stationId, timeRange)` - Performance statistics
- `getSPCData(stationId, metric, timeRange)` - Statistical process control
- `exportData(reportType, timeRange, format)` - Generate reports

### workflowCompletionService
Workflow completion and validation logic.

**Key Methods**:
- `completeWorkflow(data)` - Process workflow completion
- `validateData(data)` - Validate all workflow data
- `generateComplianceReport(data)` - Create compliance documentation
- `createAuditTrail(data)` - Generate audit trail records

### Equipment Services

#### printerService
Zebra printer integration and management.

**Features**:
- Print job queuing
- Template management
- Status monitoring
- Error handling

#### equipmentService
Equipment status monitoring and calibration.

**Features**:
- Equipment status tracking
- Calibration management
- Maintenance scheduling
- Performance monitoring

---

## Integration Points

### Equipment Integration

#### High Pot Tester
- **Protocol**: Modbus RTU over RS-485
- **Interface**: Custom driver with safety interlocks
- **Data Exchange**: Test parameters and results
- **Safety**: Automatic discharge and emergency stop

#### EL Test Equipment
- **Protocol**: TCP/IP over Ethernet
- **Interface**: RESTful API for image capture
- **Data Exchange**: Image files and analysis results
- **AI Integration**: Automated defect detection

#### Sticker Printer
- **Protocol**: Zebra Programming Language (ZPL)
- **Interface**: Network printing with status monitoring
- **Data Exchange**: Print jobs and status updates
- **Templates**: Configurable label templates

### System Integration

#### Manufacturing Execution System (MES)
- **Data Flow**: Panel status updates and completion notifications
- **Integration**: RESTful API with webhook notifications
- **Synchronization**: Real-time status updates

#### Quality Management System (QMS)
- **Data Flow**: Quality inspection results and compliance reports
- **Integration**: Database synchronization and API calls
- **Reporting**: Automated quality reports

#### Enterprise Resource Planning (ERP)
- **Data Flow**: Production metrics and inventory updates
- **Integration**: Scheduled data synchronization
- **Reporting**: Production and quality analytics

---

## Configuration

### Environment Variables
```bash
# Database
DATABASE_URL=postgresql://user:password@localhost:5432/solar_panel_db
REDIS_URL=redis://localhost:6379

# Authentication
JWT_SECRET=your-jwt-secret-key
JWT_EXPIRES_IN=24h

# Equipment
HIGH_POT_TESTER_PORT=/dev/ttyUSB0
EL_TEST_EQUIPMENT_IP=192.168.1.100
PRINTER_IP=192.168.1.101

# File Storage
UPLOAD_DIR=/var/uploads
MAX_FILE_SIZE=10MB

# Logging
LOG_LEVEL=info
LOG_FILE=/var/logs/station4.log

# Analytics
ANALYTICS_RETENTION_DAYS=365
REPORT_GENERATION_INTERVAL=24h
```

### Application Configuration
```javascript
// config/station4.js
module.exports = {
  equipment: {
    highPotTester: {
      port: process.env.HIGH_POT_TESTER_PORT,
      baudRate: 9600,
      testVoltage: 1500,
      testDuration: 60,
      maxLeakageCurrent: 1.0
    },
    elTestEquipment: {
      ip: process.env.EL_TEST_EQUIPMENT_IP,
      port: 8080,
      timeout: 30000,
      imageQuality: 'high'
    },
    printer: {
      ip: process.env.PRINTER_IP,
      port: 9100,
      templateDir: './templates',
      labelSize: '2x4'
    }
  },
  quality: {
    minEfficiency: {
      '36': 16.0,
      '40': 16.5,
      '60': 17.0,
      '72': 17.5,
      '144': 18.0
    },
    minFillFactor: {
      '36': 0.75,
      '40': 0.76,
      '60': 0.77,
      '72': 0.78,
      '144': 0.79
    },
    passScore: 95.0
  },
  analytics: {
    retentionDays: 365,
    reportInterval: 24,
    spcControlLimits: 3,
    predictionHorizon: 7
  }
};
```

---

## Deployment

### Docker Configuration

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

#### docker-compose.yml
```yaml
version: '3.8'

services:
  station4-api:
    build: .
    ports:
      - "3000:3000"
    environment:
      - NODE_ENV=production
      - DATABASE_URL=postgresql://user:password@db:5432/solar_panel_db
    depends_on:
      - db
      - redis

  db:
    image: postgres:14
    environment:
      - POSTGRES_DB=solar_panel_db
      - POSTGRES_USER=user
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

### CI/CD Pipeline

#### GitHub Actions
```yaml
name: Station 4 CI/CD

on:
  push:
    branches: [main]
  pull_request:
    branches: [main]

jobs:
  test:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - uses: actions/setup-node@v3
        with:
          node-version: '18'
      - run: npm ci
      - run: npm test
      - run: npm run test:integration
      - run: npm run test:performance

  build:
    needs: test
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v3
      - name: Build Docker image
        run: docker build -t station4-api .
      - name: Push to registry
        run: docker push ${{ secrets.REGISTRY_URL }}/station4-api

  deploy:
    needs: build
    runs-on: ubuntu-latest
    steps:
      - name: Deploy to production
        run: |
          kubectl apply -f k8s/
          kubectl rollout restart deployment/station4-api
```

### Kubernetes Deployment

#### deployment.yaml
```yaml
apiVersion: apps/v1
kind: Deployment
metadata:
  name: station4-api
spec:
  replicas: 3
  selector:
    matchLabels:
      app: station4-api
  template:
    metadata:
      labels:
        app: station4-api
    spec:
      containers:
      - name: station4-api
        image: station4-api:latest
        ports:
        - containerPort: 3000
        env:
        - name: DATABASE_URL
          valueFrom:
            secretKeyRef:
              name: station4-secrets
              key: database-url
        resources:
          requests:
            memory: "256Mi"
            cpu: "250m"
          limits:
            memory: "512Mi"
            cpu: "500m"
```

---

## Maintenance

### Regular Maintenance Tasks

#### Daily
- [ ] Check equipment calibration status
- [ ] Verify data backup completion
- [ ] Review error logs
- [ ] Monitor system performance metrics

#### Weekly
- [ ] Update equipment calibration schedules
- [ ] Review quality metrics and trends
- [ ] Clean equipment and workstations
- [ ] Update operator training records

#### Monthly
- [ ] Perform equipment maintenance
- [ ] Update system documentation
- [ ] Review and update quality standards
- [ ] Conduct operator competency assessments

#### Quarterly
- [ ] System security audit
- [ ] Performance optimization review
- [ ] Disaster recovery testing
- [ ] Compliance audit preparation

### Troubleshooting Guide

#### Common Issues

**Database Connection Errors**
```bash
# Check database status
sudo systemctl status postgresql

# Verify connection
psql -h localhost -U user -d solar_panel_db

# Check logs
tail -f /var/log/postgresql/postgresql-14-main.log
```

**Equipment Communication Issues**
```bash
# Check equipment connectivity
ping 192.168.1.100  # EL Test Equipment
ping 192.168.1.101  # Printer

# Test serial communication
minicom -D /dev/ttyUSB0 -b 9600  # High Pot Tester
```

**Performance Issues**
```bash
# Monitor system resources
htop
iostat -x 1
free -h

# Check application logs
tail -f /var/logs/station4.log

# Database performance
EXPLAIN ANALYZE SELECT * FROM panels WHERE status = 'in_progress';
```

### Backup and Recovery

#### Database Backup
```bash
# Daily backup
pg_dump -h localhost -U user solar_panel_db > backup_$(date +%Y%m%d).sql

# Automated backup script
#!/bin/bash
BACKUP_DIR="/var/backups/station4"
DATE=$(date +%Y%m%d_%H%M%S)
pg_dump solar_panel_db | gzip > $BACKUP_DIR/station4_$DATE.sql.gz
find $BACKUP_DIR -name "station4_*.sql.gz" -mtime +30 -delete
```

#### Application Backup
```bash
# Configuration backup
tar -czf config_backup_$(date +%Y%m%d).tar.gz config/

# Code backup
git archive --format=tar.gz --output=code_backup_$(date +%Y%m%d).tar.gz HEAD
```

#### Recovery Procedures
```bash
# Database recovery
psql -h localhost -U user -d solar_panel_db < backup_20240115.sql

# Application recovery
tar -xzf config_backup_20240115.tar.gz
git checkout <commit-hash>
npm ci
npm start
```

---

## Support and Contact

### Technical Support
- **Email**: tech-support@solarpanel.com
- **Phone**: +1-555-TECH-SUPPORT
- **Hours**: 24/7 for critical issues

### Documentation
- **Wiki**: https://wiki.solarpanel.com/station4
- **API Docs**: https://api-docs.solarpanel.com/station4
- **Training Materials**: https://training.solarpanel.com/station4

### Emergency Procedures
- **Critical System Failure**: Call +1-555-EMERGENCY
- **Data Loss**: Follow disaster recovery procedures
- **Safety Incident**: Follow safety protocols and notify supervisor

---

*This documentation is maintained by the Station 4 development team and updated regularly.*

**Last Updated**: [Date]
**Version**: 2.1
**Next Review**: [Date]
