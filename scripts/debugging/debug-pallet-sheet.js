import { databaseManager } from './backend/config/database.js';
import { ExcelPalletSheetService } from './backend/services/excelPalletSheetService.js';

async function debugPalletSheet() {
  try {
    console.log('Initializing database...');
    await databaseManager.initialize();
    console.log('✅ Database initialized');

    console.log('Testing pallet sheet generation for pallet ID 12...');
    const service = new ExcelPalletSheetService();

    // Get pallet data first to inspect structure
    const palletDataService = (await import('./backend/services/palletDataService.js')).default;
    const palletData = await palletDataService.compilePalletData(12);
    console.log('Pallet data structure:', {
      palletInfo: {
        palletNumber: palletData.palletInfo.palletNumber,
        completedAt: palletData.palletInfo.completedAt,
        moId: palletData.palletInfo.moId
      },
      panelDataCount: palletData.panelData.length,
      firstPanel: palletData.panelData[0] ? {
        panel_barcode: palletData.panelData[0].panel_barcode,
        panel_wattage: palletData.panelData[0].panel_wattage,
        position: palletData.panelData[0].position
      } : null
    });

    const result = await service.generatePalletSheet(12);
    console.log('Success:', result);
  } catch (error) {
    console.error('Error:', error.message);
    console.error('Error details:', error.details);
    console.error('Stack:', error.stack);
  } finally {
    await databaseManager.close();
  }
}

debugPalletSheet();
