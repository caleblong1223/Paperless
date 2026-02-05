@echo off
echo Starting Print Server...
cd /d "C:\print-server"
pm2 resurrect
echo Print server startup completed at %date% %time%
timeout /t 2 /nobreak
