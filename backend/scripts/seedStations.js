#!/usr/bin/env node

/**
 * Seed Stations Script
 * Ensures core station records exist for all lines so queue lookups succeed.
 */

import { fileURLToPath } from 'url';
import { databaseManager } from '../config/database.js';
import { ManufacturingLogger } from '../middleware/logger.js';

const logger = new ManufacturingLogger('StationSeeder');

const stations = [
  // Line 1
  {
    name: 'Assembly-EL-1',
    stationType: 'ASSEMBLY_EL',
    line: 'LINE_1',
    stationNumber: 1,
    description: 'Assembly & EL - Station 1 (Line 1)'
  },
  {
    name: 'Framing-1',
    stationType: 'FRAMING',
    line: 'LINE_1',
    stationNumber: 2,
    description: 'Framing - Station 2 (Line 1)'
  },
  {
    name: 'Junction-Box-1',
    stationType: 'JUNCTION_BOX',
    line: 'LINE_1',
    stationNumber: 3,
    description: 'Junction Box - Station 3 (Line 1)'
  },
  {
    name: 'Performance-1',
    stationType: 'PERFORMANCE_FINAL',
    line: 'LINE_1',
    stationNumber: 4,
    description: 'Performance & Final Inspection - Station 4 (Line 1)'
  },
  // Line 2
  {
    name: 'Assembly-EL-3',
    stationType: 'ASSEMBLY_EL',
    line: 'LINE_2',
    stationNumber: 1,
    description: 'Assembly & EL - Station 1 (Line 2)'
  },
  {
    name: 'Framing-3',
    stationType: 'FRAMING',
    line: 'LINE_2',
    stationNumber: 2,
    description: 'Framing - Station 2 (Line 2)'
  },
  {
    name: 'Junction-Box-2',
    stationType: 'JUNCTION_BOX',
    line: 'LINE_2',
    stationNumber: 3,
    description: 'Junction Box - Station 3 (Line 2)'
  },
  {
    name: 'Performance-2',
    stationType: 'PERFORMANCE_FINAL',
    line: 'LINE_2',
    stationNumber: 4,
    description: 'Performance & Final Inspection - Station 4 (Line 2)'
  }
];

async function seedStations() {
  console.log('🚀 Starting station seeding...');
  logger.info('Ensuring station records exist');

  const connection = await databaseManager.initialize();
  if (!connection) {
    console.error('❌ Database connection unavailable. Aborting station seeding.');
    logger.error('Database connection unavailable. Aborting station seeding.');
    process.exit(1);
  }

  console.log('🔗 Database connection established.');

  try {
    const results = [];
    for (const station of stations) {
      const {
        name,
        stationType,
        line,
        stationNumber,
        description
      } = station;

      const updateByNameQuery = `
        UPDATE stations
        SET 
          station_type = $2,
          line = $3,
          station_number = $4,
          description = $5,
          is_active = true,
          updated_at = CURRENT_TIMESTAMP
        WHERE name = $1
        RETURNING id, name, line, station_number;
      `;

      const params = [
        name,
        stationType,
        line,
        stationNumber,
        description
      ];

      let res = await databaseManager.query(updateByNameQuery, params);

      if (res.rows.length === 0) {
        const updateByPositionQuery = `
          UPDATE stations
          SET 
            name = $1,
            station_type = $2,
            line = $3,
            station_number = $4,
            description = $5,
            is_active = true,
            updated_at = CURRENT_TIMESTAMP
          WHERE line = $3 AND station_number = $4
          RETURNING id, name, line, station_number;
        `;
        res = await databaseManager.query(updateByPositionQuery, params);
      }

      if (res.rows.length === 0) {
        const insertQuery = `
          INSERT INTO stations (
            name,
            station_type,
            line,
            station_number,
            description,
            is_active,
            criteria_config,
            updated_at
          )
          VALUES ($1, $2, $3, $4, $5, true, '{}'::jsonb, CURRENT_TIMESTAMP)
          RETURNING id, name, line, station_number;
        `;
        res = await databaseManager.query(insertQuery, params);
      }

      if (res.rows.length > 0) {
        const record = res.rows[0];
        results.push(record);
        console.log(`✅ Ensured station ${record.name} (${record.line} #${record.station_number})`);
        logger.info('Station ensured', record);
      }
    }

    console.log('\n✅ Station seeding complete');
    console.table(results.map(({ id, name, line, station_number: number }) => ({
      id,
      name,
      line,
      station_number: number
    })));
  } catch (error) {
    logger.error('Failed to seed stations', { error: error.message });
    console.error('❌ Station seeding failed:', error.message);
    process.exit(1);
  } finally {
    await databaseManager.close().catch((err) => {
      console.warn('⚠️ Failed to close database pool cleanly', err.message);
    });
  }
}

const currentFile = fileURLToPath(import.meta.url);
if (process.argv[1] === currentFile) {
  seedStations().catch((err) => {
    console.error('❌ Unexpected error while seeding stations:', err);
    process.exit(1);
  });
}

export { seedStations };

