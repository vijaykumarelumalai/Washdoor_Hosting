import React from 'react';
import { Box } from '@mui/material';
import itemsBaseSprite from '../assets/items.webp';
import itemsExt1Sprite from '../assets/items-extended-1.jpg';
import itemsExt2Sprite from '../assets/items-extended-2.jpg';
import hdCommercialSprite from '../assets/hd-commercial-100.jpg';
import type { GarmentSpriteSheet } from '../types/orderTypes';

export interface GarmentGalleryItem {
  id: string;
  sheet: GarmentSpriteSheet;
  index: number;
  label: string;
}

const SHEET_META: Record<
  GarmentSpriteSheet,
  { src: string; cols: number; rows: number }
> = {
  base: { src: itemsBaseSprite, cols: 4, rows: 4 },
  ext1: { src: itemsExt1Sprite, cols: 8, rows: 6 },
  ext2: { src: itemsExt2Sprite, cols: 5, rows: 4 },
  hd1: { src: hdCommercialSprite, cols: 10, rows: 10 },
};

const EXT1_LABELS: readonly string[] = [
  'Formal Shirt', 'Polo T-Shirt', 'Crew T-Shirt', 'Women Top', 'Denim Jacket', 'Hoodie', 'Suit Blazer', 'Trench Coat',
  'Mundu / Dhoti', 'Temple Dhoti', 'Silk Saree', 'Printed Kurta', 'Yellow Frock', 'Party Gown', 'Baby Romper', 'Casual Shorts',
  'Chino Pant', 'Denim Jeans', 'Dark Joggers', 'Grey Joggers', 'Leggings', 'Denim Shorts', 'Folded Sweaters', 'Checked Shirt',
  'Striped Bedsheet', 'Floral Bedsheet', 'Pillow', 'White Duvet', 'Blue Blankets', 'Pink Blanket', 'Mattress Cover', 'Bath Towels',
  'Color Towels', 'Bathrobe', 'Hand Towels', 'Beige Towels', 'Baby Hooded Towel', 'Navy Slippers', 'Pink Slippers', 'Detergent Blue',
  'Fabric Softener', 'Stain Spray', 'Laundry Basket', 'Wash Bag', 'Drying Rack', 'Wooden Hangers', 'Garment Cover', 'Ironing Board',
];

const EXT2_LABELS: readonly string[] = [
  'Office Shirt', 'Folded Jeans', 'Green Tee', 'Zari Saree', 'Floral Dress',
  'Navy Blazer', 'Wool Overcoat', 'White Shirt', 'Black Polo', 'Mustard Kurta',
  'Striped Sheet', 'Pillow Case', 'Window Curtain', 'Plaid Blanket', 'Knit Sweater',
  'Towel Stack', 'Laptop / Garment Bag', 'White Sneakers', 'Carpet / Rug', 'Puffer Jacket',
];

const BASE_LABELS: readonly string[] = [
  'Shirt', 'Pant', 'T-Shirt', 'Jeans',
  'Saree', 'Kurta', 'Blazer', 'Dress',
  'Sweater', 'Leather Shoes', 'Canvas Shoes', 'Sports Shoes',
  'Quilt', 'Curtains', 'Towel', 'Laundry Basket',
];

const HD_COMMERCIAL_LABELS: readonly string[] = [
  // Row 1: T-Shirts & Polos
  'Navy T-Shirt', 'White T-Shirt', 'Olive Henley', 'Olive Polo', 'Maroon T-Shirt', 'Mustard T-Shirt', 'Teal Henley', 'Striped T-Shirt', 'Grey T-Shirt', 'Black T-Shirt',
  // Row 2: Shirts & Blouses
  'Formal Blue Shirt', 'Denim Work Shirt', 'Chambray Shirt', 'Cream Linen Shirt', 'Red Plaid Shirt', 'Navy Check Shirt', 'Light Denim Shirt', 'Floral Shirt', 'Peach Silk Shirt', 'White Tunic',
  // Row 3: Hoodies & Sweatshirts
  'Navy Hoodie', 'Black Zip Hoodie', 'Grey Hoodie', 'Grey Sweatshirt', 'Maroon Sweatshirt', 'Navy Fleece Pullover', 'Cropped Navy Hoodie', 'Cream Hoodie', 'Beige Sweatshirt', 'Heather Sweatshirt',
  // Row 4: Sweaters & Cardigans
  'Cream Knit Sweater', 'Turtleneck Sweater', 'Beige Cardigan', 'Olive Cardigan', 'Maroon V-Neck', 'Camel Sweater', 'Oatmeal Sweater', 'Navy Knit Sweater', 'Ivory Sweater', 'Taupe Sweater',
  // Row 5: Jackets & Coats
  'Denim Jacket', 'Leather Biker Jacket', 'Trench Coat', 'Olive Bomber', 'Black Puffer', 'Blue Windbreaker', 'Olive Parka', 'Field Jacket', 'Camel Overcoat', 'Corduroy Jacket',
  // Row 6: Blazers & Vests
  'Navy Blazer', 'Cream Blazer', 'Beige Linen Blazer', 'Royal Suit Jacket', 'Grey Suit Jacket', 'Double Breasted Blazer', 'Charcoal Blazer', 'Grey Waistcoat', 'Brown Tweed Blazer', 'Olive Tweed Blazer',
  // Row 7: Dresses & Jumpsuits
  'Floral Sundress', 'Dark Floral Dress', 'Midi Print Dress', 'Black Wrap Dress', 'Black Mini Dress', 'Black Maxi Dress', 'Olive Tunic Dress', 'Denim Dungaree', 'Olive Jumpsuit', 'Long Shirt Dress',
  // Row 8: Jeans & Trousers
  'Blue Denim Jeans', 'Black Jeans', 'Khaki Chino', 'Beige Chino', 'Linen Trouser', 'Olive Cargo Pant', 'Brown Corduroy Pant', 'Charcoal Trouser', 'Wide Leg Pant', 'Grey Joggers',
  // Row 9: Shorts & Skirts
  'Denim Shorts', 'Cargo Shorts', 'Pleated Skirt', 'Denim Mini Skirt', 'Denim Midi Skirt', 'Blue Pleated Skirt', 'Linen Shorts', 'Black Athletic Shorts', 'Trimmed Track Shorts', 'Black Pencil Skirt',
  // Row 10: Activewear & Sets
  'Track Jacket', 'Black Leggings', 'Sports Bra', 'Navy Track Pant', 'Blue Tracksuit', 'Grey Lounge Set', 'Grey Tee & Shorts Set', 'Grey Sweat Shorts', 'Black Zip Active', 'Charcoal Zip Hoodie',
];

export const CUSTOM_GARMENT_GALLERY: readonly GarmentGalleryItem[] = [
  ...BASE_LABELS.map((label, index) => ({
    id: `base-${index}`,
    sheet: 'base' as const,
    index,
    label,
  })),
  ...HD_COMMERCIAL_LABELS.map((label, index) => ({
    id: `hd1-${index}`,
    sheet: 'hd1' as const,
    index,
    label,
  })),
];

export interface ItemPhotoProps {
  itemIndex: number;
  sheet?: GarmentSpriteSheet;
  height?: number;
  customImageUrl?: string;
}

export const ItemPhoto: React.FC<ItemPhotoProps> = ({
  itemIndex,
  sheet = 'base',
  height = 132,
  customImageUrl,
}) => {
  if (customImageUrl) {
    return (
      <Box
        sx={{
          height,
          width: '100%',
          bgcolor: '#f8fafc',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          overflow: 'hidden',
        }}
      >
        <Box
          component="img"
          src={customImageUrl}
          alt=""
          sx={{ width: '100%', height: '100%', objectFit: 'contain' }}
        />
      </Box>
    );
  }
  const meta = SHEET_META[sheet];
  const total = meta.cols * meta.rows;
  const safeIndex = Math.max(0, Math.min(total - 1, itemIndex));
  const col = safeIndex % meta.cols;
  const row = Math.floor(safeIndex / meta.cols);
  const colPercent = meta.cols > 1 ? (col * 100) / (meta.cols - 1) : 0;
  const rowPercent = meta.rows > 1 ? (row * 100) / (meta.rows - 1) : 0;

  return (
    <Box
      sx={{
        height,
        width: '100%',
        bgcolor: sheet === 'base' ? '#e3e4e9' : '#f8fafc',
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'center',
        overflow: 'hidden',
      }}
    >
      <Box
        aria-hidden="true"
        sx={{
          height: '100%',
          aspectRatio: '1 / 1',
          backgroundImage: `url(${meta.src})`,
          backgroundSize: `${meta.cols * 100}% ${meta.rows * 100}%`,
          backgroundRepeat: 'no-repeat',
          backgroundPosition: `${colPercent}% ${rowPercent}%`,
          transition: 'transform 0.2s ease',
        }}
      />
    </Box>
  );
};
