import dotenv from 'dotenv';
import path from 'path';
import pg from 'pg';

const envPath = path.resolve('./backend/.env');
dotenv.config({ path: envPath });

const { Client } = pg;
const client = new Client({
  host: process.env.DB_HOST || 'localhost',
  port: process.env.DB_PORT || 5432,
  database: process.env.DB_NAME || 'solar_panel_tracking',
  user: process.env.DB_USER || 'postgres',
  password: process.env.DB_PASSWORD || 'password123',
  ssl: false
});

async function checkStationAssignments() {
  try {
    await client.connect();
    console.log('✅ Connected to database successfully');

    // Check if panels are assigned to stations on their correct lines
    console.log('\n🔍 Checking panel-station-line consistency:');
    console.log('='.repeat(70));

    const consistencyQuery = `
      SELECT
        p.barcode,
        p.line_assignment as panel_line,
        p.current_station_id as assigned_station_id,
        s.station_number,
        s.line as station_line,
        CASE
          WHEN p.line_assignment = s.line THEN '✅ MATCH'
          WHEN p.current_station_id IS NULL THEN '⚪ NO STATION'
          ELSE '❌ MISMATCH'
        END as status
      FROM panels p
      LEFT JOIN stations s ON p.current_station_id = s.id
      WHERE p.line_assignment IN ('LINE_1', 'LINE_2')
        AND p.status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED')
      ORDER BY
        CASE
          WHEN p.line_assignment != s.line THEN 1
          WHEN p.current_station_id IS NULL THEN 2
          ELSE 3
        END,
        p.created_at DESC
      LIMIT 20
    `;

    const consistencyResult = await client.query(consistencyQuery);

    if (consistencyResult.rows.length === 0) {
      console.log('No active panels found');
    } else {
      consistencyResult.rows.forEach(row => {
        console.log(`${row.status} | ${row.barcode} | Panel: ${row.panel_line} | Station: ${row.station_number || 'N/A'} (${row.station_line || 'N/A'})`);
      });
    }

    // Check queue status for both lines
    console.log('\n📊 Queue status comparison:');
    console.log('='.repeat(50));

    for (const line of ['LINE_1', 'LINE_2']) {
      console.log(`\n${line} Stations:`);

      for (let station = 1; station <= 4; station++) {
        try {
          const stationQuery = `
            SELECT id FROM stations WHERE station_number = $1 AND line = $2 LIMIT 1
          `;
          const stationResult = await client.query(stationQuery, [station, line]);

          if (stationResult.rows.length > 0) {
            const dbStationId = stationResult.rows[0].id;

            // Get pending panels for this station
            const pendingQuery = `
              SELECT COUNT(*) as pending_count
              FROM panels p
              WHERE p.current_station_id = $1
                AND p.status NOT IN ('COMPLETED', 'FAILED', 'CANCELLED')
                AND NOT EXISTS (
                  SELECT 1 FROM inspections i
                  WHERE i.panel_id = p.id AND i.station_id = $1
                )
            `;
            const pendingResult = await client.query(pendingQuery, [dbStationId]);

            // Get completed today
            const completedQuery = `
              SELECT COUNT(*) as completed_count
              FROM inspections
              WHERE station_id = $1
                AND overall_result = true
                AND DATE(inspection_completed_at) = CURRENT_DATE
            `;
            const completedResult = await client.query(completedQuery, [dbStationId]);

            console.log(`  Station ${station}: ${pendingResult.rows[0].pending_count} pending, ${completedResult.rows[0].completed_count} completed today`);
          }
        } catch (err) {
          console.log(`  Station ${station}: Error - ${err.message}`);
        }
      }
    }

  } catch (err) {
    console.error('❌ Database error:', err.message);
  } finally {
    await client.end();
  }
}

checkStationAssignments();