# Station 2 - Framing Operations Guide

## Overview

Station 2 is responsible for the framing operations in the solar panel manufacturing process. This guide covers all aspects of Station 2 operations, including workflow procedures, quality criteria, pallet management, and troubleshooting.

## Table of Contents

1. [Station 2 Workflow](#station-2-workflow)
2. [Quality Criteria](#quality-criteria)
3. [Pallet Management](#pallet-management)
4. [User Interface Guide](#user-interface-guide)
5. [Troubleshooting](#troubleshooting)
6. [Best Practices](#best-practices)
7. [Safety Procedures](#safety-procedures)

---

## Station 2 Workflow

### Workflow Steps

Station 2 follows a 6-step workflow for panel framing:

#### Step 1: Panel Trimming (ID: 2001)
- **Description**: Trim panel edges to exact specifications
- **Duration**: 2-3 minutes per panel
- **Tools Required**: Precision cutting tools, measuring equipment
- **Quality Check**: Edges must be within ±2mm tolerance

#### Step 2: Panel Cleaning (ID: 2002)
- **Description**: Clean panel surfaces thoroughly
- **Duration**: 1-2 minutes per panel
- **Tools Required**: Cleaning solution, lint-free cloths
- **Quality Check**: No debris, fingerprints, or contamination

#### Step 3: Barcode Verification (ID: 2003)
- **Description**: Verify barcode readability and positioning
- **Duration**: 30 seconds per panel
- **Tools Required**: Barcode scanner
- **Quality Check**: Barcode must scan successfully and be positioned correctly

#### Step 4: Visual Inspection (ID: 2004)
- **Description**: Check for visible flaws and defects
- **Duration**: 2-3 minutes per panel
- **Tools Required**: Magnifying glass, good lighting
- **Quality Check**: No visible cracks, scratches, or defects

#### Step 5: Frame Assembly (ID: 2005)
- **Description**: Assemble frame components securely
- **Duration**: 5-7 minutes per panel
- **Tools Required**: Assembly tools, frame components
- **Quality Check**: All components properly aligned and secured

#### Step 6: Quality Validation (ID: 2006)
- **Description**: Final quality check and validation
- **Duration**: 1-2 minutes per panel
- **Tools Required**: Final inspection checklist
- **Quality Check**: All criteria met, panel ready for next station

### Line-Specific Procedures

#### Line 1 (72-cell panels)
- **Mirror Examination**: Additional visual inspection for mirror-like defects
- **Capacity**: 25 panels per pallet
- **Special Requirements**: Enhanced frame alignment for larger panels

#### Line 2 (144-cell panels)
- **Large Panel Handling**: Special procedures for handling larger panels
- **Capacity**: 26 panels per pallet
- **Special Requirements**: Reinforced frame components for structural integrity

---

## Quality Criteria

### Pass Criteria

All panels must meet the following criteria to pass Station 2:

#### Panel Trimming
- ✅ Edges trimmed to specifications
- ✅ Clean, smooth trim edges
- ✅ Dimensions within ±2mm tolerance
- ✅ No burrs or rough edges

#### Panel Cleaning
- ✅ Panel surface completely clean
- ✅ No visible debris or contamination
- ✅ Drying process completed
- ✅ No fingerprints or smudges

#### Barcode Verification
- ✅ Barcode scans successfully
- ✅ Barcode positioned correctly
- ✅ Barcode in good condition
- ✅ Matches panel specifications

#### Visual Inspection
- ✅ No visible flaws detected
- ✅ Surface integrity maintained
- ✅ Overall quality acceptable
- ✅ No cracks or scratches

#### Frame Assembly
- ✅ Frame properly assembled
- ✅ No frame damage detected
- ✅ Corner joints secure
- ✅ Frame alignment correct
- ✅ **Line 1 Only**: Mirror examination passed
- ✅ **Line 2 Only**: Large panel handling verified

#### Quality Validation
- ✅ Final quality check passed
- ✅ Documentation complete
- ✅ Ready for next station

### Fail Criteria

Panels fail Station 2 if any of the following conditions are met:

#### Critical Failures
- ❌ Frame misaligned beyond tolerance
- ❌ Frame damage detected
- ❌ Loose corner joints
- ❌ Missing frame components
- ❌ Frame warping detected

#### Quality Failures
- ❌ Visible surface defects
- ❌ Barcode unreadable or damaged
- ❌ Cleaning incomplete
- ❌ Trimming out of specification

---

## Pallet Management

### Automatic Pallet Generation

The system automatically creates pallets when:
- 25 panels completed (Line 1 - 72-cell)
- 26 panels completed (Line 2 - 144-cell)
- All panels meet quality criteria
- Manufacturing order is active

### Manual Pallet Operations

#### Creating Manual Pallets
1. Navigate to Pallet Management dashboard
2. Click "Create Manual Pallet"
3. Select Manufacturing Order
4. Choose capacity (25 or 26 panels)
5. Confirm creation

#### Pallet Information
Each pallet contains:
- **Pallet Number**: Unique identifier (format: P{date}{moId}{sequence})
- **Manufacturing Order**: Associated order number
- **Panel Count**: Number of panels in pallet
- **Total Wattage**: Sum of all panel wattages
- **Quality Pass Rate**: Percentage of panels that passed
- **Status**: OPEN, COMPLETE, or PROCESSING

### Pallet Sheet Generation

#### Automatic Generation
- Sheets generated when pallet reaches capacity
- Includes QR code for tracking
- Professional PDF format
- Comprehensive panel information

#### Manual Generation
1. Select pallet from dashboard
2. Click "Generate Sheet"
3. Download PDF automatically
4. Print for physical records

---

## User Interface Guide

### Station 2 Interface

#### Main Dashboard
- **Current Pallet Status**: Shows active pallet information
- **Framing Criteria**: Displays all quality criteria with status
- **Workflow Progress**: Visual progress through 6 steps
- **Action Buttons**: Quick access to common operations

#### Pallet Management
- **Statistics Cards**: Total pallets, complete pallets, open pallets
- **Pallets Table**: Detailed list of all pallets with actions
- **Create Manual**: Override automatic pallet creation
- **Generate Sheets**: Create PDF documents for any pallet

#### Real-time Updates
- **Live Status**: Automatic refresh every 30 seconds
- **Notifications**: Action confirmations and alerts
- **Error Handling**: Clear error messages and recovery options

### Navigation

#### Primary Navigation
- **Station 2**: Direct access to Station 2 interface
- **Pallet Management**: Comprehensive pallet operations
- **Dashboard**: System overview and statistics

#### Quick Actions
- **Refresh**: Update current information
- **Generate Sheet**: Create PDF for current pallet
- **View Details**: Detailed pallet information
- **Create Manual**: Override automatic operations

---

## Troubleshooting

### Common Issues

#### Barcode Scanning Problems
**Symptoms**: Scanner not reading barcodes
**Solutions**:
1. Clean scanner lens
2. Ensure proper lighting
3. Check barcode condition
4. Verify barcode format (CRSYYFBPP#####)

#### Frame Assembly Issues
**Symptoms**: Components not fitting properly
**Solutions**:
1. Check component specifications
2. Verify panel dimensions
3. Ensure proper alignment
4. Check for damage

#### Pallet Generation Errors
**Symptoms**: Automatic pallet creation fails
**Solutions**:
1. Verify panel count requirements
2. Check quality criteria completion
3. Ensure manufacturing order is active
4. Contact supervisor if persistent

#### Interface Loading Problems
**Symptoms**: Dashboard not loading or updating
**Solutions**:
1. Refresh browser page
2. Check network connection
3. Clear browser cache
4. Restart application

### Error Codes

#### API Error Codes
- **MISSING_MO_ID**: Manufacturing Order ID required
- **INVALID_MO_ID**: Invalid Manufacturing Order ID format
- **MO_NOT_FOUND**: Manufacturing Order not found
- **PALLET_CREATION_FAILED**: Failed to create pallet
- **PALLET_NOT_FOUND**: Pallet not found
- **SHEET_NOT_FOUND**: Pallet sheet not found

#### Quality Error Codes
- **CRITERIA_VALIDATION_FAILED**: Quality criteria not met
- **BARCODE_SCAN_FAILED**: Barcode scanning failed
- **FRAME_ASSEMBLY_FAILED**: Frame assembly incomplete

---

## Best Practices

### Efficiency Tips

#### Workflow Optimization
1. **Prepare Materials**: Have all tools ready before starting
2. **Batch Operations**: Process multiple panels in sequence
3. **Quality First**: Don't rush quality checks
4. **Document Everything**: Record all observations and issues

#### Pallet Management
1. **Monitor Capacity**: Watch pallet fill progress
2. **Plan Ahead**: Anticipate pallet completion
3. **Verify Quality**: Ensure all panels meet standards
4. **Generate Sheets**: Create documentation promptly

#### Maintenance
1. **Daily Cleaning**: Clean work area and tools
2. **Weekly Inspection**: Check equipment condition
3. **Monthly Calibration**: Verify measurement tools
4. **Quarterly Training**: Refresh procedures knowledge

### Quality Assurance

#### Pre-Production Checks
1. Verify all tools are calibrated
2. Check frame component inventory
3. Ensure clean work environment
4. Review quality criteria

#### During Production
1. Follow workflow steps in order
2. Check each criterion thoroughly
3. Document any deviations
4. Maintain consistent quality standards

#### Post-Production
1. Generate pallet sheets
2. Update documentation
3. Clean work area
4. Report any issues

---

## Safety Procedures

### Personal Protective Equipment (PPE)

#### Required PPE
- **Safety Glasses**: Eye protection from debris
- **Cut-Resistant Gloves**: Hand protection during trimming
- **Steel-Toed Shoes**: Foot protection from falling objects
- **Hearing Protection**: Noise reduction during assembly

#### Optional PPE
- **Dust Mask**: Protection from cleaning chemicals
- **Apron**: Protection from sharp edges
- **Safety Harness**: For elevated work areas

### Safety Protocols

#### Equipment Safety
1. **Tool Inspection**: Check tools before use
2. **Proper Handling**: Use tools as designed
3. **Storage**: Return tools to designated areas
4. **Maintenance**: Report damaged equipment immediately

#### Work Area Safety
1. **Clean Environment**: Keep work area organized
2. **Adequate Lighting**: Ensure proper visibility
3. **Clear Pathways**: Maintain unobstructed access
4. **Emergency Equipment**: Know location of first aid and fire extinguishers

#### Chemical Safety
1. **Proper Storage**: Store cleaning solutions safely
2. **Ventilation**: Ensure adequate airflow
3. **Spill Procedures**: Know how to handle spills
4. **Disposal**: Follow proper disposal procedures

### Emergency Procedures

#### First Aid
1. **Minor Cuts**: Clean and bandage immediately
2. **Eye Injuries**: Flush with water, seek medical attention
3. **Chemical Exposure**: Rinse affected area, follow SDS procedures
4. **Serious Injuries**: Call emergency services immediately

#### Fire Safety
1. **Evacuation Routes**: Know primary and secondary exits
2. **Fire Extinguishers**: Know location and usage
3. **Assembly Points**: Gather at designated areas
4. **Communication**: Report emergencies promptly

---

## Contact Information

### Technical Support
- **IT Help Desk**: extension 1234
- **System Administrator**: admin@crossroads.com
- **Database Issues**: dba@crossroads.com

### Production Support
- **Production Supervisor**: supervisor@crossroads.com
- **Quality Manager**: quality@crossroads.com
- **Maintenance**: maintenance@crossroads.com

### Emergency Contacts
- **Security**: extension 911
- **Medical Emergency**: 911
- **Fire Department**: 911
- **Facilities**: extension 2222

---

*Last Updated: January 2025*
*Version: 1.0*
*Document Owner: Production Engineering Team*
