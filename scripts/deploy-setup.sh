#!/bin/bash

# Solar Panel Production Tracking System - Quick Setup Script
# This script automates the initial server setup
# Run with: bash scripts/deploy-setup.sh

set -e  # Exit on error

echo "=========================================="
echo "Solar Panel Production Tracking System"
echo "Ubuntu VPS Quick Setup Script"
echo "=========================================="
echo ""

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# Check if running as root
if [ "$EUID" -eq 0 ]; then 
   echo -e "${RED}Please do not run as root. Run as a regular user with sudo privileges.${NC}"
   exit 1
fi

# Function to print colored output
print_success() {
    echo -e "${GREEN}✓${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

print_info() {
    echo -e "${YELLOW}ℹ${NC} $1"
}

# Update system
print_info "Updating system packages..."
sudo apt update
sudo apt upgrade -y
print_success "System updated"

# Install Node.js
print_info "Installing Node.js..."
if ! command -v node &> /dev/null; then
    curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
    sudo apt-get install -y nodejs
    print_success "Node.js installed: $(node --version)"
else
    print_info "Node.js already installed: $(node --version)"
fi

# Install PM2
print_info "Installing PM2..."
if ! command -v pm2 &> /dev/null; then
    sudo npm install -g pm2
    print_success "PM2 installed"
else
    print_info "PM2 already installed"
fi

# Install PostgreSQL
print_info "Installing PostgreSQL..."
if ! command -v psql &> /dev/null; then
    sudo apt install postgresql postgresql-contrib -y
    sudo systemctl start postgresql
    sudo systemctl enable postgresql
    print_success "PostgreSQL installed"
else
    print_info "PostgreSQL already installed"
fi

# Install Redis (optional)
print_info "Installing Redis (optional)..."
read -p "Install Redis? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    if ! command -v redis-cli &> /dev/null; then
        sudo apt install redis-server -y
        sudo systemctl start redis-server
        sudo systemctl enable redis-server
        print_success "Redis installed"
    else
        print_info "Redis already installed"
    fi
fi

# Install Nginx
print_info "Installing Nginx..."
if ! command -v nginx &> /dev/null; then
    sudo apt install nginx -y
    sudo systemctl start nginx
    sudo systemctl enable nginx
    print_success "Nginx installed"
else
    print_info "Nginx already installed"
fi

# Install Certbot
print_info "Installing Certbot..."
if ! command -v certbot &> /dev/null; then
    sudo apt install certbot python3-certbot-nginx -y
    print_success "Certbot installed"
else
    print_info "Certbot already installed"
fi

# Configure firewall
print_info "Configuring firewall..."
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw --force enable
print_success "Firewall configured"

# Database setup prompt
print_info "Database setup required"
echo "You need to manually:"
echo "1. Create database: sudo -u postgres psql"
echo "2. Run: CREATE DATABASE solar_panel_tracking;"
echo "3. Run: CREATE USER solarapp_user WITH ENCRYPTED PASSWORD 'your_password';"
echo "4. Run: GRANT ALL PRIVILEGES ON DATABASE solar_panel_tracking TO solarapp_user;"
echo ""
read -p "Have you set up the database? (y/n) " -n 1 -r
echo
if [[ ! $REPLY =~ ^[Yy]$ ]]; then
    print_error "Please set up the database before continuing"
    exit 1
fi

# Install application dependencies
print_info "Installing application dependencies..."
if [ -f "package.json" ]; then
    npm install
    print_success "Root dependencies installed"
else
    print_error "package.json not found. Are you in the project root?"
    exit 1
fi

if [ -d "frontend" ]; then
    cd frontend
    npm install
    cd ..
    print_success "Frontend dependencies installed"
fi

# Build frontend
print_info "Building frontend..."
if [ -d "frontend" ]; then
    cd frontend
    npm run build
    cd ..
    print_success "Frontend built"
fi

# Environment file check
print_info "Checking environment configuration..."
if [ ! -f "backend/.env" ]; then
    print_error "backend/.env file not found!"
    echo "Please create backend/.env file with required configuration."
    echo "See DEPLOYMENT_GUIDE.md for details."
    exit 1
else
    print_success "Environment file found"
fi

# Run database migrations
print_info "Running database migrations..."
read -p "Run database migrations now? (y/n) " -n 1 -r
echo
if [[ $REPLY =~ ^[Yy]$ ]]; then
    npm run db:migrate
    print_success "Database migrations completed"
fi

echo ""
echo "=========================================="
print_success "Setup completed!"
echo "=========================================="
echo ""
echo "Next steps:"
echo "1. Configure backend/.env with your settings"
echo "2. Set up PM2: pm2 start ecosystem.config.js"
echo "3. Configure Nginx (see DEPLOYMENT_GUIDE.md)"
echo "4. Set up SSL: sudo certbot --nginx -d yourdomain.com"
echo ""
echo "For detailed instructions, see DEPLOYMENT_GUIDE.md"
