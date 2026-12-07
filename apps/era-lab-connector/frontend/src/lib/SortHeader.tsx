import type { SortState } from './tableSort';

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
      <button type="button" className="sort-header" onClick={() => onSort(col)}>
        {label}
        {mark}
      </button>
    </th>
  );
}
