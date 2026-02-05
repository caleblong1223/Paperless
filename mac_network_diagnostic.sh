#!/bin/bash
echo "=== MAC NETWORK DIAGNOSTIC ==="
echo

echo "1. Current IP configuration:"
ifconfig | grep -A 5 -B 5 "inet.*10\.20\.10" | grep -v "inet6"
echo

echo "2. WiFi connection details:"
/System/Library/PrivateFrameworks/Apple80211.framework/Versions/Current/Resources/airport -I
echo

echo "3. Routing table:"
netstat -rn | grep "10\.20\.10" | head -5
echo

echo "4. ARP table (10.20.10.x devices):"
arp -a | grep "10\.20\.10\."
echo

echo "5. DNS configuration:"
scutil --dns | grep -A 5 "resolver"
echo

echo "6. Firewall status:"
/usr/libexec/ApplicationFirewall/socketfilterfw --getglobalstate
echo

echo "=== DIAGNOSTIC COMPLETE ==="
echo
echo "Share this output to help diagnose the network issue."
