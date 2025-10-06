# Automatic Database Setup Guide

## 🎉 What's New?

Your application now **automatically creates the database and runs all migrations** when it starts!

---

## ✅ What I've Created

### 1. **Auto-Setup Script** (`database/scripts/auto-setup.js`)
   - ✅ Checks if database exists
   - ✅ Creates database if needed
   - ✅ Enables PostgreSQL extensions (uuid-ossp, pgcrypto)
   - ✅ Creates migration tracking table
   - ✅ Runs all pending migrations automatically
   - ✅ Verifies setup is complete
   - ✅ Provides colorful, detailed logs

### 2. **Server Integration** (`backend/server.js`)
   - ✅ Runs auto-setup before database connection
   - ✅ Continues gracefully if setup fails (dev mode)

---

## 🚀 How to Use

### Step 1: Make Sure `.env` File Exists
Your `.env` file should be in the **root folder** with these settings:

```bash
DB_HOST=localhost
DB_PORT=5432
DB_NAME=solar_panel_tracking_dev
DB_USER=postgres
DB_PASSWORD=YOUR_POSTGRES_PASSWORD_HERE  # ← Change this!
```

### Step 2: Restart Your Application
Just restart your server:
```bash
npm run dev
```

### Step 3: Watch the Magic! 🪄
You'll see beautiful colored output showing:

```
🚀 === Starting Automatic Database Setup ===
🔌 Connecting to PostgreSQL server...
✅ Connected to PostgreSQL server
🏗️ Creating database: solar_panel_tracking_dev
✅ Database solar_panel_tracking_dev created successfully
🔌 Connecting to solar_panel_tracking_dev...
✅ Connected to solar_panel_tracking_dev
🔌 Enabling PostgreSQL extensions...
✅ Extensions enabled
✅ Migration tracking table ready
📋 Checking for pending migrations...
🔧 Found 18 pending migrations
🔄 Running migration: 001_create_enums
✅ Migration completed: 001_create_enums
🔄 Running migration: 002_create_users_table
✅ Migration completed: 002_create_users_table
... (continues for all migrations)
✅ Successfully ran 18 migrations
🔍 Verifying database setup...
📊 Found 15 tables: audit_logs, inspections, manufacturing_orders, pallets, panels, schema_migrations, stations, users, ...
✅ === Database Setup Complete ===
```

---

## 🔍 What Happens on Each Startup?

### First Time (No Database):
1. Creates the database
2. Runs ALL migrations
3. Sets up complete schema
4. App connects and runs normally

### Subsequent Startups:
1. Checks database exists ✅
2. Checks for new migrations
3. Only runs **new** migrations (if any)
4. App connects and runs normally

### If Database Credentials Wrong:
- Shows error message
- App continues in **dev mode** with mock data
- No crash, just a warning

---

## 📊 Database Information

**Database Name:** `solar_panel_tracking_dev`  
**Tables Created:** 15+ tables including:
- users
- stations
- manufacturing_orders
- panels
- pallets
- inspections
- audit_logs
- schema_migrations
- And more...

---

## 🧪 Testing the Setup

After restarting, verify in **pgAdmin4**:

1. **Check database exists:**
   - Look for `solar_panel_tracking_dev` in your databases list

2. **Check tables were created:**
   ```sql
   SELECT table_name 
   FROM information_schema.tables 
   WHERE table_schema = 'public' 
   ORDER BY table_name;
   ```

3. **Check migrations ran:**
   ```sql
   SELECT * FROM schema_migrations 
   ORDER BY executed_at;
   ```

4. **Check users table:**
   ```sql
   SELECT * FROM users;
   ```

---

## 🔧 Manual Setup Script (Optional)

You can also run the setup script manually:
```bash
node database/scripts/auto-setup.js
```

---

## 🎯 Benefits

✅ **No manual setup required** - Just add `.env` and start!  
✅ **Idempotent** - Safe to run multiple times  
✅ **Migration tracking** - Never runs same migration twice  
✅ **Development friendly** - Falls back to mock data if database unavailable  
✅ **Production ready** - Validates environment before proceeding  
✅ **Beautiful logs** - Easy to see what's happening  

---

## ⚠️ Important Notes

1. **PostgreSQL must be running** on your system
2. **DB_PASSWORD must be correct** in `.env` file
3. **Migrations run sequentially** - if one fails, it stops
4. **Safe for production** - Won't drop or overwrite existing data

---

## 🆘 Troubleshooting

### "DB_PASSWORD not set in .env file"
- Create `.env` file in project root
- Add `DB_PASSWORD=your_postgres_password`

### "Failed to connect to PostgreSQL server"
- Check PostgreSQL is running
- Verify `DB_PASSWORD` is correct
- Check `DB_HOST` and `DB_PORT` settings

### "Migration failed"
- Check the error message in console
- Migration will stop at the failed one
- Fix the issue and restart (it will resume)

### App still using mock data
- Check console for error messages
- Verify database connection succeeded
- Look for green ✅ messages in startup logs

---

## 📝 Next Steps

1. **Restart your app** with `.env` configured
2. **Watch the colored output** to see progress
3. **Verify in pgAdmin4** that tables were created
4. **Try logging in** - users will be from database now!
5. **Create Manufacturing Orders** - they'll be saved to database!

---

**Created by:** AI Assistant  
**Date:** October 1, 2025  
**Purpose:** Automated database setup for Solar Panel Production Tracking System

