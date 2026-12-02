import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { SceneDataTable } from '../../../../src/frameworks/react/components/three/shared/SceneDataTable';

const columns = [
  { key: 'name', label: 'Layer' },
  { key: 'size', label: 'Units', numeric: true },
];

describe('SceneDataTable', () => {
  it('renders a captioned table and marks the active row', () => {
    render(
      <SceneDataTable caption="Layers" columns={columns} rows={[{ name: 'input', size: 4 }, { name: 'hidden', size: 8 }]} rowKey={(row) => row.name} activeKey="hidden" />,
    );
    const table = screen.getByRole('table', { name: 'Layers' });
    expect(within(table).getAllByRole('columnheader').map((th) => th.textContent)).toEqual(['Layer', 'Units']);
    expect(within(table).getByText('hidden').closest('tr')).toHaveAttribute('aria-current', 'true');
    expect(within(table).getByText('input').closest('tr')).not.toHaveAttribute('aria-current');
  });

  it('shows the empty state', () => {
    render(<SceneDataTable caption="Empty" columns={columns} rows={[]} rowKey={(_, i) => String(i)} emptyText="Nothing yet." />);
    expect(screen.getByText('Nothing yet.')).toBeInTheDocument();
  });
});
