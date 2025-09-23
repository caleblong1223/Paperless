// Model exports for manufacturing database operations
// Centralized model exports for the solar panel tracking system

export { 
  User, 
  default as UserModel 
} from './User.js';

// Database integration models for barcode processing
export { 
  Panel, 
  panelModel,
  PANEL_STATUS,
  PANEL_TYPE,
  LINE_TYPE,
  default as PanelModel 
} from './Panel.js';

export { 
  Station, 
  stationModel,
  STATION_TYPE,
  LINE_TYPE as STATION_LINE_TYPE,
  default as StationModel 
} from './Station.js';

export { 
  ManufacturingOrder, 
  manufacturingOrderModel,
  MO_STATUS,
  PANEL_TYPE as MO_PANEL_TYPE,
  default as ManufacturingOrderModel 
} from './ManufacturingOrder.js';

// Import all model classes for models object
import { User as UserClass } from './User.js';
import { Panel as PanelClass } from './Panel.js';
import { Station as StationClass } from './Station.js';
import { ManufacturingOrder as ManufacturingOrderClass } from './ManufacturingOrder.js';

// Export all models for convenience
export const models = {
  User: UserClass,
  Panel: PanelClass,
  Station: StationClass,
  ManufacturingOrder: ManufacturingOrderClass
};

export default models;

