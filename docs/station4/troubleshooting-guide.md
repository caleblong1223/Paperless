# Station 4 Troubleshooting Guide
## Common Issues and Solutions

### Table of Contents
1. [System Issues](#system-issues)
2. [Equipment Problems](#equipment-problems)
3. [Data Entry Issues](#data-entry-issues)
4. [Performance Problems](#performance-problems)
5. [Network Issues](#network-issues)
6. [Error Codes](#error-codes)
7. [Emergency Procedures](#emergency-procedures)

---

## System Issues

### Application Won't Start
**Symptoms**: 
- Application fails to load
- Blank screen or loading spinner
- Browser console errors

**Possible Causes**:
- Network connectivity issues
- Server not running
- Browser compatibility issues
- Cache problems

**Solutions**:
1. **Check Network Connection**
   ```bash
   # Test connectivity to server
   ping api.solarpanel.com
   curl -I https://api.solarpanel.com/health
   ```

2. **Clear Browser Cache**
   - Press `Ctrl+Shift+Delete` (Windows) or `Cmd+Shift+Delete` (Mac)
   - Select "Cached images and files"
   - Clear data and restart browser

3. **Check Browser Console**
   - Press `F12` to open developer tools
   - Look for error messages in Console tab
   - Check Network tab for failed requests

4. **Restart Application**
   ```bash
   # Restart backend server
   sudo systemctl restart station4-api
   
   # Check server status
   sudo systemctl status station4-api
   ```

### Database Connection Errors
**Symptoms**:
- "Database connection failed" error
- Data not loading
- Save operations failing

**Solutions**:
1. **Check Database Status**
   ```bash
   sudo systemctl status postgresql
   sudo systemctl start postgresql
   ```

2. **Verify Connection**
   ```bash
   psql -h localhost -U user -d solar_panel_db
   ```

3. **Check Database Logs**
   ```bash
   tail -f /var/log/postgresql/postgresql-14-main.log
   ```

4. **Restart Database**
   ```bash
   sudo systemctl restart postgresql
   ```

### Authentication Issues
**Symptoms**:
- "Unauthorized" errors
- Login failures
- Session timeouts

**Solutions**:
1. **Check Token Validity**
   - Logout and login again
   - Check system clock synchronization
   - Verify JWT secret configuration

2. **Clear Authentication Data**
   ```javascript
   // Clear localStorage
   localStorage.clear();
   sessionStorage.clear();
   ```

3. **Check User Permissions**
   - Verify user has Station 4 access
   - Check role assignments
   - Contact administrator

---

## Equipment Problems

### High Pot Tester Issues

#### Equipment Not Responding
**Symptoms**:
- No response to commands
- Communication timeout errors
- Status shows "offline"

**Solutions**:
1. **Check Physical Connections**
   - Verify power cable connection
   - Check RS-485 cable connection
   - Ensure proper grounding

2. **Test Serial Communication**
   ```bash
   # Test serial port
   minicom -D /dev/ttyUSB0 -b 9600
   
   # Check port permissions
   ls -l /dev/ttyUSB0
   sudo chmod 666 /dev/ttyUSB0
   ```

3. **Restart Equipment**
   - Power cycle the High Pot Tester
   - Wait 30 seconds before powering on
   - Check for error codes on display

4. **Check Equipment Settings**
   - Verify communication parameters (9600 baud, 8N1)
   - Check equipment address settings
   - Review equipment manual for troubleshooting

#### Test Failures
**Symptoms**:
- Tests consistently fail
- Unexpected test results
- Equipment error codes

**Solutions**:
1. **Check Test Setup**
   - Verify test voltage setting (1500V DC)
   - Check test duration (60 seconds)
   - Ensure proper panel positioning

2. **Calibrate Equipment**
   - Run calibration procedure
   - Check calibration certificates
   - Verify reference standards

3. **Check Panel Condition**
   - Inspect for physical damage
   - Check for moisture or contamination
   - Verify panel specifications

### EL Test Equipment Issues

#### Image Quality Problems
**Symptoms**:
- Poor image quality
- Blurry or dark images
- Missing image files

**Solutions**:
1. **Adjust Lighting**
   - Check EL test chamber lighting
   - Adjust light intensity
   - Verify light distribution

2. **Check Camera Settings**
   - Verify camera focus
   - Check exposure settings
   - Clean camera lens

3. **Test Image Capture**
   ```bash
   # Test equipment connectivity
   ping 192.168.1.100
   curl http://192.168.1.100:8080/api/status
   ```

#### AI Analysis Errors
**Symptoms**:
- Incorrect defect detection
- Analysis timeouts
- Low confidence scores

**Solutions**:
1. **Retake Image**
   - Ensure proper panel positioning
   - Check for image artifacts
   - Verify image quality

2. **Check AI Service**
   ```bash
   # Check AI service status
   curl http://ai-service:8080/health
   
   # Restart AI service
   docker restart ai-analysis-service
   ```

3. **Manual Review**
   - Review image manually
   - Document findings
   - Escalate to technical support

### Sticker Printer Issues

#### Print Quality Problems
**Symptoms**:
- Poor print quality
- Missing text or graphics
- Faded or smeared prints

**Solutions**:
1. **Check Toner Level**
   - Replace toner cartridge if low
   - Clean print head
   - Check for paper jams

2. **Adjust Print Settings**
   - Check print resolution (203 DPI)
   - Verify label template
   - Test with sample label

3. **Network Connectivity**
   ```bash
   # Test printer connectivity
   ping 192.168.1.101
   telnet 192.168.1.101 9100
   ```

#### Printer Offline
**Symptoms**:
- Printer shows offline status
- Print jobs queued but not printing
- Network connection errors

**Solutions**:
1. **Check Network Connection**
   - Verify Ethernet cable
   - Check IP address configuration
   - Test network connectivity

2. **Restart Printer**
   - Power cycle printer
   - Wait for full initialization
   - Check status display

3. **Clear Print Queue**
   ```bash
   # Clear print jobs
   lpstat -p
   cancel -a
   ```

---

## Data Entry Issues

### Validation Errors
**Symptoms**:
- Data entry rejected
- Validation error messages
- Values outside acceptable ranges

**Solutions**:
1. **Check Input Values**
   - Verify numeric values are correct
   - Check decimal places
   - Ensure proper units

2. **Review Specifications**
   - Check panel type specifications
   - Verify minimum/maximum values
   - Review quality standards

3. **Data Format Issues**
   - Check for special characters
   - Verify date formats
   - Ensure proper field lengths

### Save Operation Failures
**Symptoms**:
- Data not saving
- "Save failed" error messages
- Network timeout errors

**Solutions**:
1. **Check Network Connection**
   ```bash
   # Test API connectivity
   curl -X POST https://api.solarpanel.com/v1/station4/performance-data \
        -H "Authorization: Bearer <token>" \
        -H "Content-Type: application/json" \
        -d '{"test": "data"}'
   ```

2. **Verify Data Format**
   - Check JSON structure
   - Verify required fields
   - Validate data types

3. **Check Server Logs**
   ```bash
   # Check application logs
   tail -f /var/logs/station4.log
   
   # Check database logs
   tail -f /var/log/postgresql/postgresql-14-main.log
   ```

### Offline Data Sync Issues
**Symptoms**:
- Offline data not syncing
- Sync operation failures
- Data conflicts

**Solutions**:
1. **Check Online Status**
   - Verify network connectivity
   - Check server availability
   - Test API endpoints

2. **Manual Sync**
   - Use sync button in interface
   - Check sync status
   - Review pending operations

3. **Resolve Conflicts**
   - Review conflicting data
   - Choose correct values
   - Merge changes manually

---

## Performance Problems

### Slow Response Times
**Symptoms**:
- Long loading times
- Slow data entry
- Delayed operations

**Solutions**:
1. **Check System Resources**
   ```bash
   # Monitor CPU and memory
   htop
   iostat -x 1
   free -h
   ```

2. **Database Performance**
   ```sql
   -- Check slow queries
   SELECT query, mean_time, calls 
   FROM pg_stat_statements 
   ORDER BY mean_time DESC 
   LIMIT 10;
   
   -- Analyze table statistics
   ANALYZE panels;
   ANALYZE performance_data;
   ```

3. **Network Performance**
   ```bash
   # Test network latency
   ping api.solarpanel.com
   
   # Check bandwidth
   speedtest-cli
   ```

4. **Optimize Queries**
   - Add database indexes
   - Optimize query structure
   - Use connection pooling

### Memory Issues
**Symptoms**:
- Application crashes
- Out of memory errors
- Slow performance

**Solutions**:
1. **Monitor Memory Usage**
   ```bash
   # Check memory usage
   free -h
   ps aux --sort=-%mem | head -10
   ```

2. **Restart Services**
   ```bash
   # Restart application
   sudo systemctl restart station4-api
   
   # Restart database
   sudo systemctl restart postgresql
   ```

3. **Optimize Configuration**
   - Increase memory limits
   - Adjust garbage collection
   - Optimize database settings

---

## Network Issues

### Connectivity Problems
**Symptoms**:
- Cannot connect to server
- Network timeout errors
- Intermittent connection issues

**Solutions**:
1. **Check Network Configuration**
   ```bash
   # Check IP configuration
   ip addr show
   ip route show
   
   # Test DNS resolution
   nslookup api.solarpanel.com
   ```

2. **Test Connectivity**
   ```bash
   # Test HTTP connectivity
   curl -I https://api.solarpanel.com/health
   
   # Test specific endpoints
   curl -I https://api.solarpanel.com/v1/station4/panel/test
   ```

3. **Check Firewall**
   ```bash
   # Check firewall rules
   sudo ufw status
   sudo iptables -L
   ```

### SSL/TLS Issues
**Symptoms**:
- SSL certificate errors
- HTTPS connection failures
- Mixed content warnings

**Solutions**:
1. **Check Certificate**
   ```bash
   # Check certificate validity
   openssl s_client -connect api.solarpanel.com:443
   ```

2. **Update Certificates**
   - Renew SSL certificates
   - Update certificate chain
   - Verify certificate authority

3. **Browser Settings**
   - Clear SSL cache
   - Update browser
   - Check security settings

---

## Error Codes

### HTTP Status Codes
- **200**: Success
- **400**: Bad Request - Invalid data format or validation error
- **401**: Unauthorized - Authentication required
- **403**: Forbidden - Insufficient permissions
- **404**: Not Found - Resource not found
- **500**: Internal Server Error - Server-side error

### Application Error Codes
- **STATION4_001**: Panel not found
- **STATION4_002**: Invalid panel type
- **STATION4_003**: Equipment offline
- **STATION4_004**: Test failure
- **STATION4_005**: Data validation error
- **STATION4_006**: Printer offline
- **STATION4_007**: Network timeout
- **STATION4_008**: Database error
- **STATION4_009**: Authentication failed
- **STATION4_010**: Permission denied

### Equipment Error Codes
- **HPT_001**: High Pot Tester communication error
- **HPT_002**: Test voltage out of range
- **HPT_003**: Leakage current exceeded
- **HPT_004**: Safety interlock triggered
- **ELT_001**: EL Test Equipment offline
- **ELT_002**: Image capture failed
- **ELT_003**: AI analysis timeout
- **PRT_001**: Printer offline
- **PRT_002**: Print job failed
- **PRT_003**: Label template error

---

## Emergency Procedures

### Critical System Failure
1. **Immediate Actions**
   - Stop all operations
   - Notify supervisor
   - Document the issue
   - Follow safety protocols

2. **Contact Information**
   - Emergency: 911
   - Technical Support: +1-555-TECH-SUPPORT
   - Supervisor: [Name] - [Phone]
   - Safety Officer: [Name] - [Phone]

3. **Documentation**
   - Record incident details
   - Take screenshots if possible
   - Note error messages
   - Document affected operations

### Data Loss Prevention
1. **Backup Procedures**
   ```bash
   # Create immediate backup
   pg_dump solar_panel_db > emergency_backup_$(date +%Y%m%d_%H%M%S).sql
   
   # Backup application data
   tar -czf app_backup_$(date +%Y%m%d_%H%M%S).tar.gz /var/apps/station4/
   ```

2. **Recovery Steps**
   - Identify lost data
   - Restore from backup
   - Verify data integrity
   - Update affected records

### Safety Incidents
1. **Electrical Safety**
   - Turn off equipment immediately
   - Clear area of personnel
   - Follow lockout/tagout procedures
   - Contact emergency services if needed

2. **Equipment Damage**
   - Stop operations
   - Secure the area
   - Document damage
   - Contact maintenance

3. **Personal Injury**
   - Call emergency services (911)
   - Provide first aid if trained
   - Document incident
   - Notify supervisor immediately

---

## Preventive Maintenance

### Daily Checks
- [ ] Verify equipment status
- [ ] Check network connectivity
- [ ] Review error logs
- [ ] Test backup systems

### Weekly Tasks
- [ ] Update equipment calibration
- [ ] Review performance metrics
- [ ] Clean equipment and workstations
- [ ] Update software if needed

### Monthly Maintenance
- [ ] Perform equipment maintenance
- [ ] Update documentation
- [ ] Review and update procedures
- [ ] Conduct operator training

### Quarterly Reviews
- [ ] System security audit
- [ ] Performance optimization
- [ ] Disaster recovery testing
- [ ] Compliance review

---

## Contact Information

### Support Contacts
- **Technical Support**: tech-support@solarpanel.com
- **Equipment Support**: equipment-support@solarpanel.com
- **Safety Officer**: safety@solarpanel.com
- **Quality Manager**: quality@solarpanel.com

### Emergency Contacts
- **Emergency Services**: 911
- **Plant Security**: [Phone]
- **Medical Emergency**: [Phone]
- **Fire Department**: [Phone]

### Vendor Support
- **High Pot Tester**: [Vendor] - [Phone]
- **EL Test Equipment**: [Vendor] - [Phone]
- **Printer Support**: Zebra Technologies - [Phone]

---

*This troubleshooting guide is updated regularly. Please check for the latest version and report any issues not covered.*

**Last Updated**: [Date]
**Version**: 2.1
**Next Review**: [Date]
