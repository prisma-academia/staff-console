import PropTypes from 'prop-types';

import Card from '@mui/material/Card';
import Table from '@mui/material/Table';
import Stack from '@mui/material/Stack';
import Button from '@mui/material/Button';
import TableRow from '@mui/material/TableRow';
import Skeleton from '@mui/material/Skeleton';
import TableBody from '@mui/material/TableBody';
import TableCell from '@mui/material/TableCell';
import TableHead from '@mui/material/TableHead';
import Typography from '@mui/material/Typography';
import TableContainer from '@mui/material/TableContainer';
import LinearProgress from '@mui/material/LinearProgress';

import Iconify from 'src/components/iconify';

/**
 * A table for PrismaLMS lists. columns: [{ key, label, align, width, render(row) }].
 * Paging is by cursor (pager from useCursorPager, meta from the response).
 */
export default function CursorTable({ columns, rows, rowKey = 'id', loading, fetching, onRowClick, pager, meta, emptyText = 'Nothing here yet.', title, action }) {
  const hasMore = Boolean(meta?.hasMore && meta?.nextCursor);
  return (
    <Card>
      {(title || action) && (
        <Stack direction="row" alignItems="center" sx={{ px: 2.5, pt: 2.5, pb: 1 }} spacing={2}>
          <Typography variant="subtitle1" sx={{ flexGrow: 1 }}>
            {title}
          </Typography>
          {action}
        </Stack>
      )}
      {fetching && !loading ? <LinearProgress sx={{ height: 2 }} /> : null}
      <TableContainer sx={{ overflowX: 'auto' }}>
        <Table size="small" sx={{ minWidth: 720 }}>
          <TableHead>
            <TableRow>
              {columns.map((c) => (
                <TableCell key={c.key} align={c.align || 'left'} sx={{ width: c.width, whiteSpace: 'nowrap' }}>
                  {c.label}
                </TableCell>
              ))}
            </TableRow>
          </TableHead>
          <TableBody>
            {loading &&
              [0, 1, 2, 3, 4].map((i) => (
                <TableRow key={i}>
                  {columns.map((c) => (
                    <TableCell key={c.key}>
                      <Skeleton variant="text" />
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            {!loading && !rows?.length && (
              <TableRow>
                <TableCell colSpan={columns.length} sx={{ py: 6, textAlign: 'center', color: 'text.secondary' }}>
                  {emptyText}
                </TableCell>
              </TableRow>
            )}
            {!loading &&
              (rows || []).map((row, i) => (
                <TableRow
                  key={row[rowKey] || i}
                  hover={Boolean(onRowClick)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  sx={{ cursor: onRowClick ? 'pointer' : 'default' }}
                >
                  {columns.map((c) => (
                    <TableCell key={c.key} align={c.align || 'left'} sx={{ fontVariantNumeric: 'tabular-nums' }}>
                      {c.render ? c.render(row) : row[c.key] ?? '—'}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
          </TableBody>
        </Table>
      </TableContainer>
      {pager && (pager.page > 1 || hasMore) && (
        <Stack direction="row" justifyContent="flex-end" alignItems="center" spacing={1} sx={{ p: 1.5 }}>
          <Typography variant="body2" color="text.secondary" sx={{ mr: 1 }}>
            Page {pager.page}
          </Typography>
          <Button size="small" disabled={pager.page <= 1} onClick={pager.prev} startIcon={<Iconify icon="eva:arrow-ios-back-fill" />}>
            Previous
          </Button>
          <Button size="small" disabled={!hasMore} onClick={() => pager.next(meta.nextCursor)} endIcon={<Iconify icon="eva:arrow-ios-forward-fill" />}>
            Next
          </Button>
        </Stack>
      )}
    </Card>
  );
}

CursorTable.propTypes = {
  columns: PropTypes.array.isRequired,
  rows: PropTypes.array,
  rowKey: PropTypes.string,
  loading: PropTypes.bool,
  fetching: PropTypes.bool,
  onRowClick: PropTypes.func,
  pager: PropTypes.object,
  meta: PropTypes.object,
  emptyText: PropTypes.node,
  title: PropTypes.node,
  action: PropTypes.node,
};
