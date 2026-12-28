import React, { useMemo, useState } from 'react';
import { Plus } from 'lucide-react';
import { CategoryItem, LocationItem } from '../../types';
import { Sheet } from '../../components/ui/Sheet';
import { Button } from '../../components/ui/Button';
import { ErrorText, Field, inputClass } from '../../components/ui/Field';

interface AddObservationSheetProps {
  locations: LocationItem[];
  categories: CategoryItem[];
  /** Pre-selected location: supervisors often record several issues in the same place. */
  initialLocationId?: string;
  onClose: () => void;
  onSave: (
    location: any,
    category: CategoryItem,
    description: string,
    actionTaken?: string
  ) => Promise<void>;
}

export const AddObservationSheet: React.FC<AddObservationSheetProps> = ({
  locations,
  categories,
  initialLocationId,
  onClose,
  onSave,
}) => {
  // Buildings are locations where type === 'building' or without parentId and not department
  const buildings = useMemo(
    () =>
      locations.filter(
        (l) => (l.type === 'building' || (!l.type && !l.parentId)) && l.active !== false
      ),
    [locations]
  );

  const initialMatch = useMemo(() => {
    if (!initialLocationId) return { buildingId: '', departmentId: '' };
    const found = locations.find((l) => l.id === initialLocationId);
    if (!found) return { buildingId: '', departmentId: '' };
    if (found.type === 'department' && found.parentId) {
      return { buildingId: found.parentId, departmentId: found.id };
    }
    return { buildingId: found.id, departmentId: '' };
  }, [initialLocationId, locations]);

  const [selectedBuildingId, setSelectedBuildingId] = useState(initialMatch.buildingId);
  const [selectedDepartmentId, setSelectedDepartmentId] = useState(initialMatch.departmentId);
  const [categoryId, setCategoryId] = useState('');
  const [description, setDescription] = useState('');
  const [showAction, setShowAction] = useState(false);
  const [actionTaken, setActionTaken] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Departments for selected building
  const availableDepartments = useMemo(() => {
    if (!selectedBuildingId) return [];
    return locations.filter(
      (l) => l.type === 'department' && l.parentId === selectedBuildingId && l.active !== false
    );
  }, [locations, selectedBuildingId]);

  const handleBuildingChange = (buildingId: string) => {
    setSelectedBuildingId(buildingId);
    setSelectedDepartmentId('');
  };

  const save = async () => {
    const building = buildings.find((b) => b.id === selectedBuildingId);
    const category = categories.find((c) => c.id === categoryId);

    if (!building) return setError('اختر المبنى.');
    if (!category) return setError('اختر النوع.');
    if (!description.trim()) return setError('اكتب الملاحظة.');

    const department = availableDepartments.find((d) => d.id === selectedDepartmentId);

    const locationData = {
      buildingId: building.id,
      buildingName: building.name,
      departmentId: department ? department.id : null,
      departmentName: department ? department.name : null,
      departmentHeadName: department?.departmentHeadName || null,
      locationId: department ? department.id : building.id,
      locationName: department ? `${building.name} › ${department.name}` : building.name,
    };

    setSaving(true);
    setError(null);
    try {
      await onSave(locationData, category, description.trim(), actionTaken.trim() || undefined);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'لم تُحفظ الملاحظة.');
      setSaving(false);
    }
  };

  if (buildings.length === 0 || categories.length === 0) {
    return (
      <Sheet title="ملاحظة جديدة" onClose={onClose}>
        <p className="py-4 text-slate-600">
          لم تُضف {buildings.length === 0 ? 'المباني' : 'الأنواع'} بعد. أضفها أولًا من صفحة الإدارة.
        </p>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="ملاحظة جديدة"
      onClose={onClose}
      footer={
        <div className="space-y-3">
          {error && <ErrorText>{error}</ErrorText>}
          <Button size="lg" full onClick={save} disabled={saving}>
            {saving ? 'جارٍ الحفظ…' : 'حفظ'}
          </Button>
        </div>
      }
    >
      <div className="space-y-4 pt-1">
        <Field label="المبنى">
          <select
            value={selectedBuildingId}
            onChange={(e) => handleBuildingChange(e.target.value)}
            className={`${inputClass} appearance-auto`}
          >
            <option value="" disabled>
              اختر المبنى
            </option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </Field>

        {selectedBuildingId && availableDepartments.length > 0 && (
          <Field label="القسم">
            <select
              value={selectedDepartmentId}
              onChange={(e) => setSelectedDepartmentId(e.target.value)}
              className={`${inputClass} appearance-auto`}
            >
              <option value="">عام بالمبنى (بدون قسم محدد)</option>
              {availableDepartments.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name} {d.departmentHeadName ? `(رئيس القسم: ${d.departmentHeadName})` : ''}
                </option>
              ))}
            </select>
          </Field>
        )}

        <div>
          <span className="mb-1.5 block text-sm font-medium text-slate-700">النوع</span>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="النوع">
            {categories.map((cat) => {
              const selected = cat.id === categoryId;
              return (
                <button
                  key={cat.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => setCategoryId(cat.id)}
                  className={`h-11 cursor-pointer rounded-full border px-4 text-[15px] transition-colors ${
                    selected
                      ? 'border-sky-600 bg-sky-600 font-medium text-white'
                      : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                  }`}
                >
                  {cat.name}
                </button>
              );
            })}
          </div>
        </div>

        <Field label="الملاحظة">
          <textarea
            rows={3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="صف ما شاهدته باختصار"
            className={`${inputClass} resize-none`}
          />
        </Field>

        {!showAction ? (
          <button
            type="button"
            onClick={() => setShowAction(true)}
            className="flex cursor-pointer items-center gap-1.5 text-sm font-medium text-sky-700 hover:text-sky-800"
          >
            <Plus className="size-4" />
            إضافة إجراء فوري (اختياري)
          </button>
        ) : (
          <Field label="الإجراء المتخذ (اختياري)">
            <input
              type="text"
              value={actionTaken}
              onChange={(e) => setActionTaken(e.target.value)}
              placeholder="مثال: تم إبلاغ الفني في الموقع"
              className={inputClass}
            />
          </Field>
        )}
      </div>
    </Sheet>
  );
};
