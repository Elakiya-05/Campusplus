import { useCallback, useEffect, useState } from 'react';
import { Edit3, Plus, PowerOff } from 'lucide-react';
import { StatusBadge } from '../../components/common/Badge';
import { Button } from '../../components/common/Button';
import { Card } from '../../components/common/Card';
import { Modal } from '../../components/common/Modal';
import { Pagination } from '../../components/common/Pagination';
import { Skeleton } from '../../components/common/Skeleton';
import { useToast } from '../../context/ToastContext';
import { resourcesService } from '../../services/resources.service';
import { extractErrorMessage } from '../../utils/errors';
import { formatCategory } from '../../utils/formatters';

const CATEGORIES = ['laboratory', 'classroom', 'seminar_hall', 'computer', 'equipment'];
const STATUSES = ['available', 'maintenance', 'deactivated'];

const EMPTY_FORM = {
  name: '',
  code: '',
  category: 'laboratory',
  description: '',
  building: '',
  floor: '',
  roomNumber: '',
  capacity: 20,
  featuresText: '',
  operationalStatus: 'available',
  requiresApproval: true,
};

export function ResourceManagementPage() {
  const { addToast } = useToast();
  const [resources, setResources] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadResources = useCallback(async () => {
    setLoading(true);
    try {
      const data = await resourcesService.list({ page, limit: 12 });
      setResources(data.resources || []);
      setMeta(data.meta);
    } finally {
      setLoading(false);
    }
  }, [page]);

  useEffect(() => {
    loadResources();
  }, [loadResources]);

  const openCreate = () => {
    setEditingId(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEdit = (r) => {
    setEditingId(r._id);
    setForm({
      name: r.name,
      code: r.code,
      category: r.category,
      description: r.description || '',
      building: r.location?.building || '',
      floor: r.location?.floor || '',
      roomNumber: r.location?.roomNumber || '',
      capacity: r.capacity,
      featuresText: (r.features || []).join(', '),
      operationalStatus: r.operationalStatus,
      requiresApproval: Boolean(r.requiresApproval),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    const payload = {
      name: form.name,
      code: form.code,
      category: form.category,
      description: form.description,
      location: {
        building: form.building,
        floor: form.floor,
        roomNumber: form.roomNumber,
      },
      capacity: Number(form.capacity),
      features: form.featuresText
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
      operationalStatus: form.operationalStatus,
      requiresApproval: form.requiresApproval,
    };

    try {
      if (editingId) {
        await resourcesService.update(editingId, payload);
        addToast({ title: 'Resource updated', type: 'success' });
      } else {
        await resourcesService.create(payload);
        addToast({ title: 'Resource created', type: 'success' });
      }
      setModalOpen(false);
      await loadResources();
    } catch (err) {
      addToast({ title: 'Save failed', message: extractErrorMessage(err), type: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDeactivate = async (r) => {
    try {
      await resourcesService.deactivate(r._id);
      addToast({ title: 'Resource deactivated', type: 'info' });
      await loadResources();
    } catch (err) {
      addToast({ title: 'Action failed', message: extractErrorMessage(err), type: 'error' });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-100">Resource Management</h1>
          <p className="mt-1 text-sm text-slate-400">
            Create, configure, and manage campus facilities and equipment.
          </p>
        </div>
        <Button onClick={openCreate}>
          <Plus className="h-4 w-4" />
          Add Resource
        </Button>
      </div>

      {loading ? (
        <Skeleton className="h-64 w-full" />
      ) : (
        <Card className="overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-[#1B2433]/60 text-xs uppercase text-slate-400">
                <tr>
                  <th className="px-4 py-3">Resource</th>
                  <th className="px-4 py-3">Category</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Capacity</th>
                  <th className="px-4 py-3">Approval</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800">
                {resources.map((r) => (
                  <tr key={r._id} className="hover:bg-[#1B2433]/30">
                    <td className="px-4 py-3">
                      <p className="font-medium text-slate-100">{r.name}</p>
                      <p className="text-xs font-mono text-cyan-400">{r.code}</p>
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {formatCategory(r.category)}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-400">
                      {r.location?.building} {r.location?.roomNumber}
                    </td>
                    <td className="px-4 py-3 text-xs text-slate-300">{r.capacity}</td>
                    <td className="px-4 py-3 text-xs text-slate-300">
                      {r.requiresApproval ? 'Required' : 'Auto'}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={r.operationalStatus} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-2">
                        <Button size="sm" variant="secondary" onClick={() => openEdit(r)}>
                          <Edit3 className="h-3.5 w-3.5" />
                          Edit
                        </Button>
                        {r.operationalStatus !== 'deactivated' && (
                          <Button size="sm" variant="danger" onClick={() => handleDeactivate(r)}>
                            <PowerOff className="h-3.5 w-3.5" />
                            Deactivate
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 pb-4">
            <Pagination meta={meta} onPageChange={setPage} />
          </div>
        </Card>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? 'Edit Resource' : 'Create Resource'}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="res-name" className="block text-xs font-medium text-slate-300">Name</label>
              <input
                id="res-name"
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="res-code" className="block text-xs font-medium text-slate-300">Code</label>
              <input
                id="res-code"
                type="text"
                required
                value={form.code}
                onChange={(e) => setForm((f) => ({ ...f, code: e.target.value.toUpperCase() }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100 font-mono"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="res-category" className="block text-xs font-medium text-slate-300">Category</label>
              <select
                id="res-category"
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {formatCategory(c)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="res-capacity" className="block text-xs font-medium text-slate-300">Capacity</label>
              <input
                id="res-capacity"
                type="number"
                min="1"
                required
                value={form.capacity}
                onChange={(e) => setForm((f) => ({ ...f, capacity: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="res-status" className="block text-xs font-medium text-slate-300">Status</label>
              <select
                id="res-status"
                value={form.operationalStatus}
                onChange={(e) => setForm((f) => ({ ...f, operationalStatus: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              >
                {STATUSES.map((s) => (
                  <option key={s} value={s} className="capitalize">
                    {s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label htmlFor="res-building" className="block text-xs font-medium text-slate-300">Building</label>
              <input
                id="res-building"
                type="text"
                required
                value={form.building}
                onChange={(e) => setForm((f) => ({ ...f, building: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="res-floor" className="block text-xs font-medium text-slate-300">Floor</label>
              <input
                id="res-floor"
                type="text"
                value={form.floor}
                onChange={(e) => setForm((f) => ({ ...f, floor: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              />
            </div>
            <div>
              <label htmlFor="res-room" className="block text-xs font-medium text-slate-300">Room Number</label>
              <input
                id="res-room"
                type="text"
                value={form.roomNumber}
                onChange={(e) => setForm((f) => ({ ...f, roomNumber: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
              />
            </div>
          </div>

          <div>
            <label htmlFor="res-description" className="block text-xs font-medium text-slate-300">Description</label>
            <textarea
              id="res-description"
              rows={2}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] p-2.5 text-sm text-slate-100"
            />
          </div>

          <div>
            <label htmlFor="res-features" className="block text-xs font-medium text-slate-300">
              Features (comma-separated)
            </label>
            <input
              id="res-features"
              type="text"
              value={form.featuresText}
              onChange={(e) => setForm((f) => ({ ...f, featuresText: e.target.value }))}
              placeholder="Projector, GPU Workstations, AC"
              className="mt-1 w-full rounded-lg border border-slate-700 bg-[#1B2433] px-3 py-2 text-sm text-slate-100"
            />
          </div>

          <label htmlFor="res-requires-approval" className="flex items-center gap-2 text-xs text-slate-300">
            <input
              id="res-requires-approval"
              type="checkbox"
              checked={form.requiresApproval}
              onChange={(e) => setForm((f) => ({ ...f, requiresApproval: e.target.checked }))}
              className="h-4 w-4 rounded border-slate-600 bg-[#1B2433] text-cyan-500"
            />
            Require admin/faculty approval for bookings
          </label>

          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingId ? 'Save Changes' : 'Create Resource'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
