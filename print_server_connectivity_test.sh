# Print Server Connectivity Test
echo 'Testing print server connectivity...'
echo '1. Testing basic ping...'
ping -c 3 10.20.10.109
echo
echo '2. Testing print server port 4177...'
timeout 5 bash -c "echo >/dev/tcp/10.20.10.109/4177" 2>/dev/null && echo '✅ Port 4177 is open' || echo '❌ Port 4177 is closed/unreachable'
echo
echo '3. Testing health endpoint...'
curl -v --connect-timeout 5 --max-time 10 http://10.20.10.109:4177/health 2>&1 | head -20
