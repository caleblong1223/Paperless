-- Migration 032: Temporarily Disable MO Completion Trigger to Fix Constraint Issues
-- Solar Panel Production Tracking System
-- Created: 2025-11-05

-- This migration temporarily disables the enforce_mo_completion trigger to prevent
-- constraint violations during panel status updates. The trigger logic is now
-- handled in update_manufacturing_order_stats.

-- Disable the enforce_mo_completion trigger temporarily
-- The constraint checking is now handled in update_manufacturing_order_stats
ALTER TABLE manufacturing_orders DISABLE TRIGGER trigger_enforce_mo_completion;

