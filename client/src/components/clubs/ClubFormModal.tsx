import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Upload, X } from 'lucide-react';
import { z } from 'zod';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { ApiError, apiRequest } from '../../lib/apiClient';
import type { User } from '../../types/auth';
import type { Category, ClubItem, ComplianceStatus, UploadResponse } from '../../types/clubs';

interface ClubFormModalProps {
  open: boolean;
  onClose: () => void;
  onSaved: (club: ClubItem) => void;
  initialClub?: ClubItem | null;
}

const clubSchema = z.object({
  name: z.string().trim().min(2, 'Club name must be at least 2 characters').max(150),
  description: z.string().trim().min(10, 'Description must be at least 10 characters'),
  mission: z.string().trim().optional(),
  categoryId: z.coerce.number().int().positive('Select a category'),
  logoUrl: z.string().trim().optional(),
});

export function ClubFormModal({ open, onClose, onSaved, initialClub }: ClubFormModalProps) {
  const { user } = useAuth();
  const { showToast } = useToast();
  const isEdit = Boolean(initialClub);
  const isAdmin = user?.role === 'student_union_admin';

  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [mission, setMission] = useState('');
  const [categoryId, setCategoryId] = useState<string>('');
  const [logoUrl, setLogoUrl] = useState('');
  const [complianceStatus, setComplianceStatus] = useState<ComplianceStatus>('compliant');
  const [isActive, setIsActive] = useState(true);
  const [selectedAdvisors, setSelectedAdvisors] = useState<string[]>([]);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);

  const { data: categoriesData } = useQuery<{ categories: Category[] }>({
    queryKey: ['categories'],
    queryFn: () => apiRequest<{ categories: Category[] }>('/api/categories', { skipAuth: true }),
    enabled: open,
  });

  const { data: advisorsData } = useQuery<{ data: User[] }>({
    queryKey: ['users', 'faculty_advisor'],
    queryFn: () =>
      apiRequest<{ data: User[] }>('/api/users?role=faculty_advisor&limit=100'),
    enabled: open && !isEdit && isAdmin,
  });

  useEffect(() => {
    if (!open) return;
    if (initialClub) {
      setName(initialClub.name);
      setDescription(initialClub.description);
      setMission(initialClub.mission ?? '');
      setCategoryId(initialClub.categoryId ? String(initialClub.categoryId) : '');
      setLogoUrl(initialClub.logoUrl ?? '');
      setComplianceStatus(initialClub.complianceStatus);
      setIsActive(initialClub.isActive);
      setSelectedAdvisors(initialClub.advisors.map((a) => a.id));
    } else {
      setName('');
      setDescription('');
      setMission('');
      setCategoryId('');
      setLogoUrl('');
      setComplianceStatus('compliant');
      setIsActive(true);
      setSelectedAdvisors([]);
    }
    setFieldErrors({});
  }, [open, initialClub]);

  const handleFileUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const formData = new FormData();
    formData.append('folder', 'logos');
    formData.append('file', file);

    setUploading(true);
    try {
      const res = await apiRequest<UploadResponse>('/api/uploads', {
        method: 'POST',
        body: formData,
      });
      setLogoUrl(res.url);
      showToast('Logo uploaded', 'success');
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Logo upload failed', 'error');
    } finally {
      setUploading(false);
    }
  };

  const toggleAdvisor = (id: string) => {
    setSelectedAdvisors((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const submitForm = async () => {
    const parsed = clubSchema.safeParse({
      name,
      description,
      mission,
      categoryId,
      logoUrl,
    });

    const nextErrors: Record<string, string> = {};
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0]);
        if (!nextErrors[key]) nextErrors[key] = issue.message;
      }
    }

    if (!isEdit && selectedAdvisors.length === 0) {
      nextErrors.advisors = 'Assign at least one Faculty Advisor (BR-2)';
    }

    if (!parsed.success || Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      if (isEdit && initialClub) {
        const res = await apiRequest<{ club: ClubItem }>(`/api/clubs/${initialClub.id}`, {
          method: 'PATCH',
          body: {
            name: parsed.data.name,
            description: parsed.data.description,
            mission: parsed.data.mission || undefined,
            categoryId: parsed.data.categoryId,
            logoUrl: parsed.data.logoUrl || undefined,
            ...(isAdmin ? { complianceStatus, isActive } : {}),
          },
        });
        showToast('Club updated successfully', 'success');
        onSaved(res.club);
      } else {
        const res = await apiRequest<{ club: ClubItem }>('/api/clubs', {
          method: 'POST',
          body: {
            name: parsed.data.name,
            description: parsed.data.description,
            mission: parsed.data.mission || undefined,
            categoryId: parsed.data.categoryId,
            logoUrl: parsed.data.logoUrl || undefined,
            advisorUserIds: selectedAdvisors,
          },
        });
        showToast('Club created successfully', 'success');
        onSaved(res.club);
      }
      onClose();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : 'Failed to save club', 'error');
    } finally {
      setSaving(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void submitForm();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!open) return null;

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    void submitForm();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 overflow-y-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
    >
      <div
        className="bg-white rounded-xl border border-gray-200 shadow-xl max-w-xl w-full p-6 my-8"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between pb-3 border-b border-gray-200">
          <h2 className="text-lg font-semibold text-gray-900">
            {isEdit ? 'Edit Club Details' : 'Register New JUSU Club'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
          <div>
            <label htmlFor="club-name" className="block text-sm font-medium text-gray-700 mb-1">
              Club Name
            </label>
            <input
              id="club-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
            {fieldErrors.name && <p className="text-red-600 text-xs mt-1">{fieldErrors.name}</p>}
          </div>

          <div>
            <label htmlFor="club-category" className="block text-sm font-medium text-gray-700 mb-1">
              Category
            </label>
            <select
              id="club-category"
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg bg-white focus:outline-none focus:border-blue-500"
            >
              <option value="">Select a category...</option>
              {categoriesData?.categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
            {fieldErrors.categoryId && (
              <p className="text-red-600 text-xs mt-1">{fieldErrors.categoryId}</p>
            )}
          </div>

          <div>
            <label htmlFor="club-mission" className="block text-sm font-medium text-gray-700 mb-1">
              Mission Statement
            </label>
            <input
              id="club-mission"
              type="text"
              value={mission}
              onChange={(e) => setMission(e.target.value)}
              placeholder="Short club mission summary"
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
          </div>

          <div>
            <label htmlFor="club-desc" className="block text-sm font-medium text-gray-700 mb-1">
              Description
            </label>
            <textarea
              id="club-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3.5 py-2 text-sm border border-gray-300 rounded-lg focus:outline-none focus:border-blue-500"
            />
            {fieldErrors.description && (
              <p className="text-red-600 text-xs mt-1">{fieldErrors.description}</p>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">Club Logo</label>
            <div className="flex items-center gap-3">
              <label className="inline-flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50 cursor-pointer">
                <Upload className="h-4 w-4" />
                {uploading ? 'Uploading...' : 'Upload Image'}
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleFileUpload}
                  className="hidden"
                  disabled={uploading}
                />
              </label>
              {logoUrl && (
                <span className="text-xs text-gray-600 truncate max-w-[240px]">{logoUrl}</span>
              )}
            </div>
          </div>

          {!isEdit && isAdmin && (
            <div>
              <span className="block text-sm font-medium text-gray-700 mb-1">
                Assign Faculty Advisor(s) <span className="text-red-500">*</span>
              </span>
              <div className="max-h-36 overflow-y-auto border border-gray-200 rounded-lg p-2 space-y-1.5 bg-gray-50">
                {advisorsData?.data.map((adv) => (
                  <label
                    key={adv.id}
                    className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer"
                  >
                    <input
                      type="checkbox"
                      checked={selectedAdvisors.includes(adv.id)}
                      onChange={() => toggleAdvisor(adv.id)}
                      className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                    />
                    <span>{adv.fullName}</span>
                    <span className="text-xs text-gray-500">({adv.email})</span>
                  </label>
                ))}
                {advisorsData?.data.length === 0 && (
                  <p className="text-xs text-gray-500 p-1">No active Faculty Advisors found.</p>
                )}
              </div>
              {fieldErrors.advisors && (
                <p className="text-red-600 text-xs mt-1">{fieldErrors.advisors}</p>
              )}
            </div>
          )}

          {isEdit && isAdmin && (
            <div className="grid grid-cols-2 gap-4 pt-1">
              <div>
                <label
                  htmlFor="club-compliance"
                  className="block text-sm font-medium text-gray-700 mb-1"
                >
                  Compliance Status
                </label>
                <select
                  id="club-compliance"
                  value={complianceStatus}
                  onChange={(e) => setComplianceStatus(e.target.value as ComplianceStatus)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg bg-white"
                >
                  <option value="compliant">Compliant</option>
                  <option value="pending_review">Pending Review</option>
                  <option value="overdue">Overdue</option>
                </select>
              </div>
              <div className="flex items-end pb-2">
                <label className="flex items-center gap-2 text-sm text-gray-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="rounded border-gray-300 text-blue-600"
                  />
                  Club is Active
                </label>
              </div>
            </div>
          )}

          <div className="flex justify-end gap-2 pt-3 border-t border-gray-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium rounded-lg border border-gray-300 bg-white text-gray-700 hover:bg-gray-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-60"
            >
              {saving ? 'Saving...' : isEdit ? 'Save Changes' : 'Create Club'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
