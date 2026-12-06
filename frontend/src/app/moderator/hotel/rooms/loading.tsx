import { DataTable } from '@/components/ui/data-table';
import frame from '../dashboard.module.css';

export default function RoomsLoading() {
  return (
    <main id="main" className={frame.standalone} aria-busy="true">
      <h1 className="type-page-title">Rooms</h1>
      <p role="status">Loading rooms...</p>
      <DataTable
        caption="Hotel rooms"
        loading
        rows={[]}
        rowKey={() => ''}
        columns={[
          { key: 'name', header: 'Number / name' },
          { key: 'type', header: 'Type' },
          { key: 'beds', header: 'Beds', numeric: true },
          { key: 'maxOccupancy', header: 'Max guests', numeric: true },
          { key: 'price', header: 'Price / night', numeric: true },
          { key: 'status', header: 'Status' },
        ]}
      />
    </main>
  );
}
