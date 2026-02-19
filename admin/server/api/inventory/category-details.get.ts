import { defineEventHandler, getQuery } from 'h3';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// GET /api/inventory/category-details?category=Shirts
// Returns quantity (from InventoryRecords), and breakdown by gender/size (from Inventory table)
export default defineEventHandler(async (event) => {
  const query = getQuery(event);
  const categoryName = (query.category as string) || '';

  if (!categoryName) {
    return {
      quantity: 0,
      sizes: [] as string[],
      genders: [] as string[],
      byGender: {} as Record<string, Record<string, number>>,
    };
  }

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0, 0);
  const nextDay = new Date(startOfDay);
  nextDay.setDate(nextDay.getDate() + 1);

  // Get total quantity from InventoryRecords for today
  const record = await prisma.inventoryRecords.findFirst({
    where: {
      category: categoryName,
      date: { gte: startOfDay, lt: nextDay },
    },
  });
  const quantity = record?.quantity ?? 0;

  // Get breakdown by gender and size from Inventory table
  const category = await prisma.itemCategory.findUnique({
    where: { name: categoryName },
    include: {
      inventory: {
        include: {
          size: true,
          gender: true,
        },
      },
    },
  });

  const sizeSet = new Set<string>();
  const genderSet = new Set<string>();
  const byGender: Record<string, Record<string, number>> = {};

  if (category?.inventory) {
    for (const inv of category.inventory) {
      const sizeCode = inv.size?.sizeCode ?? 'OS';
      const genderName = inv.gender?.name ?? 'Unisex';
      const qty = inv.quantity ?? 0;
      if (qty <= 0) continue;

      sizeSet.add(sizeCode);
      genderSet.add(genderName);

      if (!byGender[genderName]) byGender[genderName] = {};
      byGender[genderName][sizeCode] = (byGender[genderName][sizeCode] ?? 0) + qty;
    }
  }

  return {
    quantity,
    sizes: Array.from(sizeSet).sort(),
    genders: Array.from(genderSet).sort(),
    byGender,
  };
});