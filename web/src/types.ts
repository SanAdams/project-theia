export interface InventoryItem {
  name: string;
  cic_code: string;
  count: number;
  barcode_image_url?: string;
  crop_image_urls: string[];
}

export interface ScanResult {
  items: InventoryItem[];
  total_boxes: number;
}
