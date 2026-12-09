import type { SortState } from './tableSort';
import { Button } from '../ui/Button';

export function SortHeader({
  label,
  col,
  sort,
  onSort,
}: {
  label: string;
  col: string;
  sort: SortState;
  onSort: (col: string) => void;
}) {
  const mark = sort?.key === col ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : '';
  return (
    <th>
      <Button type="button" variant="ghost" size="sm" className="sort-header" onClick={() => onSort(col)}>
        {label}
        {mark}
      </Button>
    </th>
  );
}
