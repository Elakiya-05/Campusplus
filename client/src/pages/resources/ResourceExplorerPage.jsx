import { useEffect, useState } from 'react';
import { Boxes, MapPin, Search, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Badge, StatusBadge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { EmptyState } from '../../components/common/EmptyState';
import { Pagination } from '../../components/common/Pagination';
import { CardSkeletonGrid } from '../../components/common/Skeleton';
import { useDebounce } from '../../hooks/useDebounce';
import { resourcesService } from '../../services/resources.service';
import { formatCategory } from '../../utils/formatters';

const CATEGORIES = ['laboratory', 'classroom', 'seminar_hall', 'computer', 'equipment'];
const STATUSES = ['available', 'maintenance', 'deactivated'];

export function ResourceExplorerPage() {
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [category, setCategory] = useState('');
  const [operationalStatus, setOperationalStatus] = useState('');
  const [minCapacity, setMinCapacity] = useState('');
  const [page, setPage] = useState(1);

  const [resources, setResources] = useState([]);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setPage(1);
  }, [debouncedSearch, category, operationalStatus, minCapacity]);

  useEffect(() => {
    let mounted = true;
    async function load() {
      setLoading(true);
      setError('');
      try {
        const data = await resourcesService.list({
          page,
          limit: 9,
          search: debouncedSearch,
          category,
          operationalStatus,
          minCapacity,
        });
        if (!mounted) return;
        setResources(data.resources || []);
        setMeta(data.meta);
      } catch {
        if (mounted) setError('Failed to load resources.');
      } finally {
        if (mounted) setLoading(false);
      }
    }
    load();
    return () => {
      mounted = false;
    };
  }, [page, debouncedSearch, category, operationalStatus, minCapacity]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">Resource Explorer</h1>
        <p className="mt-1 text-sm text-slate-400">
          Search and reserve laboratories, classrooms, seminar halls, and campus equipment.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              type="search"
              aria-label="Search resources"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search name, code, building..."
              className="w-full rounded-lg border border-slate-700 bg-[#1B2433] py-2 pl-9 pr-3 text-sm text-slate-100 placeholder-slate-500 focus-ring"
            />
          </div>

          <select
            aria-label="Filter by category"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="">All Categories</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {formatCategory(c)}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by status"
            value={operationalStatus}
            onChange={(e) => setOperationalStatus(e.target.value)}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="">All Statuses</option>
            {STATUSES.map((s) => (
              <option key={s} value={s} className="capitalize">
                {s.charAt(0).toUpperCase() + s.slice(1)}
              </option>
            ))}
          </select>

          <input
            type="number"
            min="1"
            aria-label="Minimum capacity"
            value={minCapacity}
            onChange={(e) => setMinCapacity(e.target.value)}
            placeholder="Min capacity..."
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 placeholder-slate-500 focus-ring"
          />
        </div>
      </Card>

      {error && (
        <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-4 text-sm text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <CardSkeletonGrid count={6} />
      ) : resources.length === 0 ? (
        <EmptyState
          icon={Boxes}
          title="No matching resources"
          description="Try adjusting your search query or filters."
        />
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {resources.map((res) => (
              <Link
                key={res._id}
                to={`/resources/${res._id}`}
                className="group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827] p-5 transition-colors hover:border-cyan-500/50"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-cyan-400">
                      {res.code}
                    </span>
                    <StatusBadge status={res.operationalStatus} />
                  </div>
                  <h2 className="mt-2 text-base font-semibold text-slate-100 group-hover:text-cyan-300">
                    {res.name}
                  </h2>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-400">
                    {res.description || 'No description provided.'}
                  </p>
                </div>

                <div className="mt-4 space-y-3 border-t border-slate-800/80 pt-3">
                  <div className="flex items-center justify-between text-xs text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5 text-slate-500" />
                      {res.location?.building}
                      {res.location?.roomNumber ? `, ${res.location.roomNumber}` : ''}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <Users className="h-3.5 w-3.5 text-slate-500" />
                      {res.capacity}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="violet">{formatCategory(res.category)}</Badge>
                    {res.features?.slice(0, 2).map((feat) => (
                      <Badge key={feat} variant="slate">
                        {feat}
                      </Badge>
                    ))}
                  </div>
                </div>
              </Link>
            ))}
          </div>
          <Pagination meta={meta} onPageChange={setPage} />
        </>
      )}
    </div>
  );
}
