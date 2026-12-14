import { useCallback, useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { Badge } from '../../components/common/Badge';
import { Card } from '../../components/common/Card';
import { Pagination } from '../../components/common/Pagination';
import { Skeleton } from '../../components/common/Skeleton';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useDebounce } from '../../hooks/useDebounce';
import { usersService } from '../../services/users.service';
import { extractErrorMessage } from '../../utils/errors';

export function UserManagementPage() {
  const { user: currentUser } = useAuth();
  const { addToast } = useToast();

  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 300);
  const [roleFilter, setRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const loadUsers = useCallback(async () => {
    setLoading(true);
    try {
      const data = await usersService.list({
        page,
        limit: 15,
        search: debouncedSearch || undefined,
        role: roleFilter || undefined,
      });
      setUsers(data.users || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page, debouncedSearch, roleFilter]);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleUpdate = async (targetId, payload) => {
    try {
      const updated = await usersService.updateRole(targetId, payload);
      setUsers((prev) => prev.map((u) => (u._id === targetId ? updated : u)));
      addToast({ title: 'User access updated', type: 'success' });
    } catch (err) {
      addToast({ title: 'Update failed', message: extractErrorMessage(err), type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-100">User Management</h1>
        <p className="mt-1 text-sm text-slate-400">
          Assign roles, delegate faculty booking approval privileges, and manage account status.
        </p>
      </div>

      <Card className="p-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:w-1/2">
          <div className="relative">
            <label htmlFor="users-search" className="sr-only">
              Search users
            </label>
            <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
            <input
              id="users-search"
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search name, email, ID..."
              className="w-full rounded-lg border border-slate-700 bg-[#1B2433] py-2 pl-9 pr-3 text-sm text-slate-100 focus-ring"
            />
          </div>
          <label htmlFor="users-role-filter" className="sr-only">
            Filter by role
          </label>
          <select
            id="users-role-filter"
            value={roleFilter}
            onChange={(e) => {
              setRoleFilter(e.target.value);
              setPage(1);
            }}
            className="rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 focus-ring"
          >
            <option value="">All Roles</option>
            <option value="student">Student</option>
            <option value="faculty">Faculty</option>
            <option value="admin">Admin</option>
          </select>
        </div>
      </Card>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#1B2433]/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">User</th>
                  <th className="px-4 py-3">Department</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Can Approve</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {users.map((u) => {
                  const isSelf = u._id === currentUser?._id;
                  return (
                    <tr key={u._id} className="hover:bg-[#1B2433]/30">
                      <td className="px-4 py-3">
                        <p className="font-medium text-slate-100">
                          {u.name} {isSelf && <Badge variant="cyan">You</Badge>}
                        </p>
                        <p className="text-xs text-slate-400">{u.email}</p>
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-400">
                        {u.department || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <select
                          disabled={isSelf}
                          aria-label={`Role for ${u.name}`}
                          value={u.role}
                          onChange={(e) => handleUpdate(u._id, { role: e.target.value })}
                          className="rounded-lg border border-slate-700 bg-[#1B2433] px-2.5 py-1 text-xs text-slate-100 disabled:opacity-50"
                        >
                          <option value="student">Student</option>
                          <option value="faculty">Faculty</option>
                          <option value="admin">Admin</option>
                        </select>
                      </td>
                      <td className="px-4 py-3">
                        <input
                          type="checkbox"
                          disabled={isSelf || u.role === 'student'}
                          aria-label={`Approval permission for ${u.name}`}
                          checked={Boolean(u.canApproveBookings)}
                          onChange={(e) =>
                            handleUpdate(u._id, { canApproveBookings: e.target.checked })
                          }
                          className="h-4 w-4 rounded border-slate-600 bg-[#1B2433] text-cyan-500 disabled:opacity-40"
                        />
                      </td>
                      <td className="px-4 py-3">
                        <button
                          type="button"
                          disabled={isSelf}
                          onClick={() => handleUpdate(u._id, { isActive: !u.isActive })}
                          className={`rounded-full px-2.5 py-0.5 text-xs font-medium disabled:opacity-50 ${
                            u.isActive
                              ? 'bg-emerald-500/15 text-emerald-300'
                              : 'bg-rose-500/15 text-rose-300'
                          }`}
                        >
                          {u.isActive ? 'Active' : 'Deactivated'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}
    </div>
  );
}
