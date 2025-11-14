import { hideBin } from 'yargs/helpers';
import yargs from 'yargs/yargs';
import { databaseManager } from '../../config/database.js';
import { ManufacturingLogger } from '../../middleware/logger.js';
import { ManufacturingOrderService } from '../../services/manufacturingOrderService.js';
import { PanelService } from '../../services/panelService.js';

const logger = new ManufacturingLogger('PerformanceSeed');

const panelTypeCodeMap = {
  TYPE_36: '36',
  TYPE_40: '40',
  TYPE_60: '60',
  TYPE_72: '72',
  TYPE_144: '144'
};

const args = yargs(hideBin(process.argv))
  .option('count', {
    type: 'number',
    default: 800,
    describe: 'Number of panels to seed'
  })
  .option('order', {
    type: 'string',
    describe: 'Existing manufacturing order number to reuse'
  })
  .option('panelType', {
    type: 'string',
    default: 'TYPE_60',
    describe: 'Panel type for generated barcodes (TYPE_36|TYPE_40|TYPE_60|TYPE_72|TYPE_144)'
  })
  .help()
  .parse();

const PANEL_COUNT = Math.max(1, args.count);

function generateBarcode(index, panelTypeDigits) {
  const yearCode = String((new Date().getFullYear() % 100)).padStart(2, '0');
  const colorCodes = ['W', 'B'];
  const processCodes = ['T', 'W', 'B'];

  const color = colorCodes[index % colorCodes.length];
  const process = processCodes[index % processCodes.length];
  const serial = String(index + 1).padStart(4, '0');

  return `CRS${yearCode}${color}${process}${panelTypeDigits}${serial}`;
}

async function resolveAdminUser() {
  const result = await databaseManager.query(
    `SELECT id 
     FROM users 
     WHERE role = 'SYSTEM_ADMIN' 
     ORDER BY created_at ASC 
     LIMIT 1`
  );

  if (result.rowCount > 0) {
    return result.rows[0].id;
  }

  return null;
}

async function resolveManufacturingOrder(moService, createdBy, panelType) {
  if (args.order) {
    const existing = await databaseManager.query(
      `SELECT * FROM manufacturing_orders WHERE order_number = $1 LIMIT 1`,
      [args.order]
    );
    if (existing.rowCount > 0) {
      logger.info('Reusing existing manufacturing order', {
        orderNumber: args.order,
        moId: existing.rows[0].id
      });
      return existing.rows[0];
    }
    logger.warn('Specified order number not found, creating a new one', { orderNumber: args.order });
  }

  const orderNumber = `PERF-${new Date().toISOString().replace(/[-:TZ.]/g, '').slice(0, 14)}`;

  const mo = await moService.createManufacturingOrder({
    order_number: orderNumber,
    panel_type: panelType,
    target_quantity: PANEL_COUNT,
    created_by: createdBy,
    notes: 'Performance testing seed order'
  });

  logger.info('Created performance manufacturing order', {
    orderNumber,
    moId: mo.id
  });

  return mo;
}

async function seedPanels(panelService, moId, panelTypeDigits, metadata) {
  let created = 0;
  for (let i = 0; i < PANEL_COUNT; i++) {
    const barcode = generateBarcode(i, panelTypeDigits);
    try {
      await panelService.createPanelFromBarcode(barcode, {
        moId,
        metadata: {
          ...metadata,
          seedIndex: i
        }
      });
      created += 1;

      if ((i + 1) % 50 === 0) {
        logger.info('Seed progress', {
          generated: i + 1,
          remaining: PANEL_COUNT - (i + 1)
        });
      }
    } catch (error) {
      if (error.code === 'BARCODE_EXISTS' || error.code === 'DUPLICATE_BARCODE') {
        logger.warn('Duplicate barcode encountered, skipping', { barcode });
      } else {
        logger.error('Failed to create panel', {
          barcode,
          error: error.message,
          code: error.code
        });
      }
    }
  }

  return created;
}

async function main() {
  try {
    await databaseManager.initialize();

    const createdByEnv = process.env.PERF_SEED_USER_ID;
    const createdBy = createdByEnv || (await resolveAdminUser());
    if (!createdBy) {
      throw new Error('Unable to resolve SYSTEM_ADMIN user. Set PERF_SEED_USER_ID environment variable.');
    }

    const panelType = args.panelType.toUpperCase();
    const panelTypeDigits = panelTypeCodeMap[panelType] || panelTypeCodeMap.TYPE_60;

    const moService = new ManufacturingOrderService();
    const panelService = new PanelService();

    const manufacturingOrder = await resolveManufacturingOrder(moService, createdBy, panelType);

    logger.info('Starting panel generation', {
      count: PANEL_COUNT,
      panelType,
      orderNumber: manufacturingOrder.order_number
    });

    const created = await seedPanels(panelService, manufacturingOrder.id, panelTypeDigits, {
      userId: createdBy,
      source: 'performance_seed'
    });

    logger.info('Seeding complete', {
      panelsCreated: created,
      manufacturingOrderId: manufacturingOrder.id
    });
  } catch (error) {
    console.error('❌ Performance seed failed:', error.message);
    process.exitCode = 1;
  } finally {
    await databaseManager.close().catch(() => {});
  }
}

await main();

