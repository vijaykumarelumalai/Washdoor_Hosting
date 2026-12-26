import React from 'react';
import { Box } from '@mui/material';
import itemsBaseSprite from '../assets/items.webp';
import itemsExt1Sprite from '../assets/items-extended-1.jpg';
import itemsExt2Sprite from '../assets/items-extended-2.jpg';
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

export const CUSTOM_GARMENT_GALLERY: readonly GarmentGalleryItem[] = [
  ...BASE_LABELS.map((label, index) => ({
    id: `base-${index}`,
    sheet: 'base' as const,
    index,
    label,
  })),
  ...EXT1_LABELS.map((label, index) => ({
    id: `ext1-${index}`,
    sheet: 'ext1' as const,
    index,
    label,
  })),
  ...EXT2_LABELS.map((label, index) => ({
    id: `ext2-${index}`,
    sheet: 'ext2' as const,
    index,
    label,
  })),
];

export interface ItemPhotoProps {
  itemIndex: number;
  sheet?: GarmentSpriteSheet;
  height?: number;
}

export const ItemPhoto: React.FC<ItemPhotoProps> = ({
  itemIndex,
  sheet = 'base',
  height = 132,
}) => {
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
