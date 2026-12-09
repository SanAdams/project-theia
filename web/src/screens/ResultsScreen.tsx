import type { InventoryItem } from "../types.ts";

type Props = { items: InventoryItem[]; total: number };

export default function ResultsScreen({ items, total }: Props) {
  return (
    <p>
      {items.length} products, {total} boxes
    </p>
  );
}
